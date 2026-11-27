import { PaymentMode, Prisma } from "@prisma/client";
import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { computeGstLine } from "@/lib/math";
import { getItemStockBase } from "./inventory";

const FACTORY_STATE_CODE = "33"; // Tamil Nadu

function getIndianFinancialYear(date: Date): string {
    const year = date.getFullYear();
    const month = date.getMonth(); // 0-indexed: 3 = April
    const startYear = month >= 3 ? year : year - 1;
    const endYearShort = String((startYear + 1) % 100).padStart(2, "0");
    return `${startYear}-${endYearShort}`;
}

export interface OrderLineInput {
    finishedItemId: bigint;
    qtyPackets: number;
    unitPricePaise?: bigint;
}

/**
 * 1. Salesman Order Submission (supports offline clientOrderUuid idempotency)
 */
export async function submitSalesOrder(params: {
    customerId: bigint;
    salesmanId: bigint;
    orderDate: Date;
    clientOrderUuid?: string;
    lines: OrderLineInput[];
}) {
    if (params.lines.length === 0) {
        throw new Error("Sales order must contain at least one item.");
    }

    // Idempotency guard for offline mobile sync retries
    if (params.clientOrderUuid) {
        const existing = await prisma.salesOrder.findUnique({
            where: { clientOrderUuid: params.clientOrderUuid },
            include: { lines: { include: { finishedItem: true } }, customer: true },
        });
        if (existing) {
            return { order: existing, deduplicated: true };
        }
    }

    const order = await prisma.$transaction(async (tx) => {
        const preparedLines: Array<{
            finishedItemId: bigint;
            qtyPackets: number;
            unitPricePaise: bigint;
        }> = [];

        for (const line of params.lines) {
            if (line.qtyPackets <= 0) {
                throw new Error("Order quantity must be greater than zero.");
            }
            const item = await tx.item.findUniqueOrThrow({
                where: { id: line.finishedItemId },
            });
            if (item.itemType !== "FINISHED_GOOD") {
                throw new Error(`${item.name} is not a sellable finished good.`);
            }

            const unitPrice = line.unitPricePaise ?? item.sellingPricePaise;
            if (!unitPrice || unitPrice <= 0n) {
                throw new Error(`Selling price is not configured for ${item.name}.`);
            }

            preparedLines.push({
                finishedItemId: item.id,
                qtyPackets: line.qtyPackets,
                unitPricePaise: unitPrice,
            });
        }

        const count = await tx.salesOrder.count();
        const orderNumber = `SO/${new Date().getFullYear()}/${String(count + 1).padStart(4, "0")}`;

        const created = await tx.salesOrder.create({
            data: {
                orderNumber,
                clientOrderUuid: params.clientOrderUuid ?? null,
                customerId: params.customerId,
                salesmanId: params.salesmanId,
                orderDate: params.orderDate,
                status: "SUBMITTED",
                lines: {
                    create: preparedLines,
                },
            },
            include: {
                lines: { include: { finishedItem: true } },
                customer: true,
            },
        });

        await tx.auditLog.create({
            data: {
                entityTable: "sales_orders",
                entityId: created.id,
                action: "CREATE",
                newData: {
                    orderNumber,
                    customerId: params.customerId.toString(),
                    lineCount: preparedLines.length,
                },
                changedBy: params.salesmanId,
            },
        });

        return created;
    });

    return { order, deduplicated: false };
}

/**
 * 2. Admin Stock Verification & Order Approval / Rejection
 */
export async function reviewSalesOrder(params: {
    salesOrderId: bigint;
    reviewerId: bigint;
    decision: "APPROVE" | "REJECT";
    rejectionReason?: string;
}) {
    return prisma.$transaction(async (tx) => {
        const order = await tx.salesOrder.findUniqueOrThrow({
            where: { id: params.salesOrderId },
            include: { lines: { include: { finishedItem: true } } },
        });

        if (order.status !== "SUBMITTED") {
            throw new Error(
                `Order ${order.orderNumber} is already ${order.status} and cannot be reviewed.`
            );
        }

        if (params.decision === "REJECT") {
            if (!params.rejectionReason?.trim()) {
                throw new Error("A rejection reason is required.");
            }

            const rejected = await tx.salesOrder.update({
                where: { id: order.id },
                data: {
                    status: "REJECTED",
                    rejectionReason: params.rejectionReason.trim(),
                    approvedBy: params.reviewerId,
                    approvedAt: new Date(),
                },
            });

            await tx.auditLog.create({
                data: {
                    entityTable: "sales_orders",
                    entityId: order.id,
                    action: "REJECT",
                    oldData: { status: order.status },
                    newData: {
                        status: "REJECTED",
                        rejectionReason: params.rejectionReason.trim(),
                    },
                    changedBy: params.reviewerId,
                },
            });

            return rejected;
        }

        // Verify physical finished-good stock availability from stock_ledger
        for (const line of order.lines) {
            const availableBase = await getItemStockBase(line.finishedItemId, tx);
            if (availableBase.lt(line.qtyPackets)) {
                throw new Error(
                    `Insufficient stock for ${line.finishedItem.name}. Requested: ${line.qtyPackets} pkts, Available: ${availableBase.toFixed(0)} pkts.`
                );
            }
        }

        const approved = await tx.salesOrder.update({
            where: { id: order.id },
            data: {
                status: "APPROVED",
                approvedBy: params.reviewerId,
                approvedAt: new Date(),
            },
        });

        await tx.auditLog.create({
            data: {
                entityTable: "sales_orders",
                entityId: order.id,
                action: "APPROVE",
                oldData: { status: order.status },
                newData: { status: "APPROVED" },
                changedBy: params.reviewerId,
            },
        });

        return approved;
    });
}

/**
 * 3. GST Tax Invoice Generation (Intra-state CGST+SGST vs Inter-state IGST)
 */
export async function generateGstInvoice(params: {
    salesOrderId: bigint;
    invoiceDate: Date;
    createdBy: bigint;
}) {
    return prisma.$transaction(async (tx) => {
        const order = await tx.salesOrder.findUniqueOrThrow({
            where: { id: params.salesOrderId },
            include: {
                customer: true,
                lines: { include: { finishedItem: true } },
            },
        });

        if (order.status !== "APPROVED") {
            throw new Error(
                `Order ${order.orderNumber} must be APPROVED before invoicing (current: ${order.status}).`
            );
        }

        const placeOfSupplyStateCode = order.customer.stateCode;
        const isInterstate = FACTORY_STATE_CODE !== placeOfSupplyStateCode;
        const financialYear = getIndianFinancialYear(params.invoiceDate);

        let taxableValuePaise = 0n;
        let cgstPaise = 0n;
        let sgstPaise = 0n;
        let igstPaise = 0n;
        let grandTotalPaise = 0n;

        const invoiceLinesData = order.lines.map((line) => {
            const gstRateBps = line.finishedItem.gstRateBps ?? 500;
            const calc = computeGstLine({
                qtyPackets: line.qtyPackets,
                unitPricePaise: line.unitPricePaise,
                gstRateBps,
                factoryStateCode: FACTORY_STATE_CODE,
                placeOfSupplyStateCode,
            });

            taxableValuePaise += calc.taxableValuePaise;
            cgstPaise += calc.cgstPaise;
            sgstPaise += calc.sgstPaise;
            igstPaise += calc.igstPaise;
            grandTotalPaise += calc.lineTotalPaise;

            return {
                finishedItemId: line.finishedItemId,
                hsnCode: line.finishedItem.hsnCode ?? "21069099",
                qtyPackets: line.qtyPackets,
                unitPricePaise: line.unitPricePaise,
                taxableValuePaise: calc.taxableValuePaise,
                gstRateBps,
                cgstPaise: calc.cgstPaise,
                sgstPaise: calc.sgstPaise,
                igstPaise: calc.igstPaise,
                lineTotalPaise: calc.lineTotalPaise,
            };
        });

        const fyInvoiceCount = await tx.invoice.count({
            where: { financialYear, documentType: "TAX_INVOICE" },
        });
        const invoiceNumber = `INV/${financialYear}/${String(fyInvoiceCount + 1).padStart(4, "0")}`;

        const invoice = await tx.invoice.create({
            data: {
                invoiceNumber,
                financialYear,
                documentType: "TAX_INVOICE",
                salesOrderId: order.id,
                customerId: order.customerId,
                invoiceDate: params.invoiceDate,
                factoryStateCode: FACTORY_STATE_CODE,
                placeOfSupplyStateCode,
                isInterstate,
                taxableValuePaise,
                cgstPaise,
                sgstPaise,
                igstPaise,
                grandTotalPaise,
                status: "POSTED",
                createdBy: params.createdBy,
                lines: {
                    create: invoiceLinesData,
                },
            },
            include: {
                lines: { include: { finishedItem: true } },
                customer: true,
            },
        });

        await tx.salesOrder.update({
            where: { id: order.id },
            data: { status: "INVOICED" },
        });

        await tx.auditLog.create({
            data: {
                entityTable: "invoices",
                entityId: invoice.id,
                action: "CREATE",
                newData: {
                    invoiceNumber,
                    isInterstate,
                    taxableValuePaise: taxableValuePaise.toString(),
                    cgstPaise: cgstPaise.toString(),
                    sgstPaise: sgstPaise.toString(),
                    igstPaise: igstPaise.toString(),
                    grandTotalPaise: grandTotalPaise.toString(),
                },
                changedBy: params.createdBy,
            },
        });

        return invoice;
    });
}

/**
 * 4. Dispatch & Finished Goods Stock Deduction
 */
export async function dispatchInvoice(params: {
    invoiceId: bigint;
    dispatchDate: Date;
    vehicleNumber?: string;
    dispatchedBy: bigint;
}) {
    return prisma.$transaction(async (tx) => {
        const invoice = await tx.invoice.findUniqueOrThrow({
            where: { id: params.invoiceId },
            include: {
                lines: { include: { finishedItem: true } },
                dispatches: true,
            },
        });

        if (invoice.status !== "POSTED" || invoice.documentType !== "TAX_INVOICE") {
            throw new Error("Only posted tax invoices can be dispatched.");
        }
        if (invoice.dispatches.length > 0) {
            throw new Error(
                `Invoice ${invoice.invoiceNumber} has already been dispatched.`
            );
        }

        // Verify physical stock before deducting
        for (const line of invoice.lines) {
            const availableBase = await getItemStockBase(line.finishedItemId, tx);
            if (availableBase.lt(line.qtyPackets)) {
                throw new Error(
                    `Insufficient stock to dispatch ${line.finishedItem.name}. Required: ${line.qtyPackets}, Available: ${availableBase.toFixed(0)}.`
                );
            }
        }

        const dispatchCount = await tx.dispatch.count();
        const dispatchNumber = `DSP/${new Date().getFullYear()}/${String(dispatchCount + 1).padStart(4, "0")}`;

        const dispatch = await tx.dispatch.create({
            data: {
                dispatchNumber,
                invoiceId: invoice.id,
                dispatchDate: params.dispatchDate,
                vehicleNumber: params.vehicleNumber ?? null,
                dispatchedBy: params.dispatchedBy,
            },
        });

        // Deduct finished goods from stock_ledger valued at Weighted Average Cost (COGS)
        for (const line of invoice.lines) {
            const unitCostPaise = new Decimal(
                line.finishedItem.weightedAvgCostPaise.toString()
            );
            const cogsDec = new Decimal(line.qtyPackets)
                .mul(unitCostPaise)
                .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

            await tx.stockLedger.create({
                data: {
                    itemId: line.finishedItemId,
                    movementType: "SALES_DISPATCH",
                    qtyDeltaBase: new Prisma.Decimal(-line.qtyPackets),
                    unitCostPaise: new Prisma.Decimal(unitCostPaise.toFixed(4)),
                    totalValuePaise: BigInt(cogsDec.toFixed(0)),
                    sourceType: "DISPATCH",
                    sourceId: dispatch.id,
                    createdBy: params.dispatchedBy,
                },
            });
        }

        if (invoice.salesOrderId) {
            await tx.salesOrder.update({
                where: { id: invoice.salesOrderId },
                data: { status: "DISPATCHED" },
            });
        }

        await tx.auditLog.create({
            data: {
                entityTable: "dispatches",
                entityId: dispatch.id,
                action: "CREATE",
                newData: {
                    dispatchNumber,
                    invoiceNumber: invoice.invoiceNumber,
                    vehicleNumber: params.vehicleNumber ?? null,
                },
                changedBy: params.dispatchedBy,
            },
        });

        return dispatch;
    });
}

/**
 * 5. Record Customer Payment Receipt
 */
export async function recordPayment(params: {
    customerId: bigint;
    invoiceId?: bigint;
    paymentDate: Date;
    amountRupees: Decimal.Value;
    paymentMode: PaymentMode;
    referenceNote?: string;
    recordedBy: bigint;
}) {
    const amountPaiseDec = new Decimal(params.amountRupees)
        .mul(100)
        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const amountPaise = BigInt(amountPaiseDec.toFixed(0));

    if (amountPaise <= 0n) {
        throw new Error("Payment amount must be greater than zero.");
    }

    return prisma.$transaction(async (tx) => {
        const count = await tx.payment.count();
        const receiptNumber = `RCP/${new Date().getFullYear()}/${String(count + 1).padStart(4, "0")}`;

        const payment = await tx.payment.create({
            data: {
                receiptNumber,
                customerId: params.customerId,
                invoiceId: params.invoiceId ?? null,
                paymentDate: params.paymentDate,
                amountPaise,
                paymentMode: params.paymentMode,
                referenceNote: params.referenceNote ?? null,
                recordedBy: params.recordedBy,
            },
        });

        await tx.auditLog.create({
            data: {
                entityTable: "payments",
                entityId: payment.id,
                action: "CREATE",
                newData: {
                    receiptNumber,
                    customerId: params.customerId.toString(),
                    amountPaise: amountPaise.toString(),
                    paymentMode: params.paymentMode,
                },
                changedBy: params.recordedBy,
            },
        });

        return payment;
    });
}
/**
 * 6. Sales Return & GST Credit Note (Reverses Tax Liability & Restores Ledger Stock)
 */
export async function issueCreditNoteAndReturn(params: {
    originalInvoiceId: bigint;
    returnDate: Date;
    returnQtyPackets: number;
    reason?: string;
    createdBy: bigint;
}) {
    if (params.returnQtyPackets <= 0) {
        throw new Error("Return quantity must be greater than zero.");
    }

    return prisma.$transaction(async (tx) => {
        const original = await tx.invoice.findUniqueOrThrow({
            where: { id: params.originalInvoiceId },
            include: {
                lines: { include: { finishedItem: true } },
                dispatches: true,
                creditNotes: {
                    where: { status: "POSTED" },
                    include: { lines: true },
                },
            },
        });

        if (original.documentType !== "TAX_INVOICE" || original.status !== "POSTED") {
            throw new Error("Credit notes can only be issued against a posted Tax Invoice.");
        }
        if (original.dispatches.length === 0) {
            throw new Error("Cannot record a sales return before the invoice is dispatched.");
        }

        const primaryLine = original.lines[0];
        if (!primaryLine) {
            throw new Error("Original invoice has no line items.");
        }

        const alreadyReturnedPackets = original.creditNotes.reduce(
            (sum, cn) => sum + cn.lines.reduce((lSum, l) => lSum + l.qtyPackets, 0),
            0
        );
        const maxReturnable = primaryLine.qtyPackets - alreadyReturnedPackets;

        if (params.returnQtyPackets > maxReturnable) {
            throw new Error(
                `Return quantity (${params.returnQtyPackets}) exceeds remaining returnable packets (${maxReturnable}).`
            );
        }

        const calc = computeGstLine({
            qtyPackets: params.returnQtyPackets,
            unitPricePaise: primaryLine.unitPricePaise,
            gstRateBps: primaryLine.gstRateBps,
            factoryStateCode: original.factoryStateCode,
            placeOfSupplyStateCode: original.placeOfSupplyStateCode,
        });

        const financialYear = getIndianFinancialYear(params.returnDate);
        const cnCount = await tx.invoice.count({
            where: { financialYear, documentType: "CREDIT_NOTE" },
        });
        const creditNoteNumber = `CN/${financialYear}/${String(cnCount + 1).padStart(4, "0")}`;

        const creditNote = await tx.invoice.create({
            data: {
                invoiceNumber: creditNoteNumber,
                financialYear,
                documentType: "CREDIT_NOTE",
                linkedInvoiceId: original.id,
                salesOrderId: original.salesOrderId,
                customerId: original.customerId,
                invoiceDate: params.returnDate,
                factoryStateCode: original.factoryStateCode,
                placeOfSupplyStateCode: original.placeOfSupplyStateCode,
                isInterstate: original.isInterstate,
                taxableValuePaise: calc.taxableValuePaise,
                cgstPaise: calc.cgstPaise,
                sgstPaise: calc.sgstPaise,
                igstPaise: calc.igstPaise,
                grandTotalPaise: calc.lineTotalPaise,
                status: "POSTED",
                createdBy: params.createdBy,
                lines: {
                    create: [
                        {
                            finishedItemId: primaryLine.finishedItemId,
                            hsnCode: primaryLine.hsnCode,
                            qtyPackets: params.returnQtyPackets,
                            unitPricePaise: primaryLine.unitPricePaise,
                            taxableValuePaise: calc.taxableValuePaise,
                            gstRateBps: primaryLine.gstRateBps,
                            cgstPaise: calc.cgstPaise,
                            sgstPaise: calc.sgstPaise,
                            igstPaise: calc.igstPaise,
                            lineTotalPaise: calc.lineTotalPaise,
                        },
                    ],
                },
            },
        });

        // Restore returned finished goods back into stock_ledger
        const unitCostPaise = new Decimal(
            primaryLine.finishedItem.weightedAvgCostPaise.toString()
        );
        const returnValDec = new Decimal(params.returnQtyPackets)
            .mul(unitCostPaise)
            .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

        await tx.stockLedger.create({
            data: {
                itemId: primaryLine.finishedItemId,
                movementType: "SALES_RETURN",
                qtyDeltaBase: new Prisma.Decimal(params.returnQtyPackets),
                unitCostPaise: new Prisma.Decimal(unitCostPaise.toFixed(4)),
                totalValuePaise: BigInt(returnValDec.toFixed(0)),
                sourceType: "CREDIT_NOTE",
                sourceId: creditNote.id,
                createdBy: params.createdBy,
            },
        });

        await tx.auditLog.create({
            data: {
                entityTable: "invoices",
                entityId: creditNote.id,
                action: "CREDIT_NOTE",
                newData: {
                    creditNoteNumber,
                    linkedInvoice: original.invoiceNumber,
                    returnQtyPackets: params.returnQtyPackets,
                    grandTotalPaise: calc.lineTotalPaise.toString(),
                    reason: params.reason ?? "Customer return",
                },
                changedBy: params.createdBy,
            },
        });

        return creditNote;
    });
}