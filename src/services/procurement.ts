import { Prisma } from "@prisma/client";
import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { calcWeightedAvgCostPaise, toBaseQty } from "@/lib/math";
import { getItemStockBase } from "./inventory";

export interface PurchaseLineInput {
    itemId: bigint;
    displayQty: Decimal.Value; // e.g., 60 (kg)
    unitRateRupees: Decimal.Value; // e.g., 45 (₹45/kg)
    batchCode?: string;
    expiryDate?: Date;
}

export async function recordPurchase(params: {
    supplierId?: bigint;
    purchaseDate: Date;
    invoiceRef?: string;
    createdBy: bigint;
    lines: PurchaseLineInput[];
}) {
    return prisma.$transaction(async (tx) => {
        const count = await tx.purchase.count();
        const purchaseNumber = `PUR/${new Date().getFullYear()}/${String(count + 1).padStart(4, "0")}`;

        let totalTaxablePaise = 0n;
        const preparedLines: Array<{
            itemId: bigint;
            qtyBase: Decimal;
            unitCostPaisePerBase: Decimal;
            lineTotalPaise: bigint;
            newAvgCostPaise: Decimal;
            batchCode?: string;
            expiryDate?: Date;
        }> = [];

        for (const line of params.lines) {
            const item = await tx.item.findUniqueOrThrow({
                where: { id: line.itemId },
            });

            const factor = new Decimal(item.uomToBaseFactor.toString());
            const qtyBase = toBaseQty(line.displayQty, factor);

            // Convert ₹ per display unit (e.g., ₹45/kg) -> paise per 1 base unit (4.5000 paise/g)
            const ratePaiseDisplay = new Decimal(line.unitRateRupees).mul(100);
            const unitCostPaisePerBase = ratePaiseDisplay
                .div(factor)
                .toDecimalPlaces(4);

            const lineTotalDec = new Decimal(line.displayQty)
                .mul(ratePaiseDisplay)
                .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
            const lineTotalPaise = BigInt(lineTotalDec.toFixed(0));
            totalTaxablePaise += lineTotalPaise;

            const existingQtyBase = await getItemStockBase(item.id, tx);
            const newAvgCostPaise = calcWeightedAvgCostPaise(
                existingQtyBase,
                item.weightedAvgCostPaise.toString(),
                qtyBase,
                unitCostPaisePerBase
            );

            preparedLines.push({
                itemId: item.id,
                qtyBase,
                unitCostPaisePerBase,
                lineTotalPaise,
                newAvgCostPaise,
                batchCode: line.batchCode,
                expiryDate: line.expiryDate,
            });
        }

        const purchase = await tx.purchase.create({
            data: {
                purchaseNumber,
                supplierId: params.supplierId ?? null,
                purchaseDate: params.purchaseDate,
                invoiceRef: params.invoiceRef ?? null,
                totalTaxablePaise,
                totalGstPaise: 0n,
                grandTotalPaise: totalTaxablePaise,
                createdBy: params.createdBy,
                lines: {
                    create: preparedLines.map((l) => ({
                        itemId: l.itemId,
                        qtyBase: new Prisma.Decimal(l.qtyBase.toFixed(4)),
                        unitCostPaise: new Prisma.Decimal(l.unitCostPaisePerBase.toFixed(4)),
                        lineTotalPaise: l.lineTotalPaise,
                        batchCode: l.batchCode ?? null,
                        expiryDate: l.expiryDate ?? null,
                    })),
                },
            },
        });

        for (const l of preparedLines) {
            await tx.item.update({
                where: { id: l.itemId },
                data: {
                    weightedAvgCostPaise: new Prisma.Decimal(l.newAvgCostPaise.toFixed(4)),
                },
            });

            await tx.stockLedger.create({
                data: {
                    itemId: l.itemId,
                    movementType: "PURCHASE_RECEIPT",
                    qtyDeltaBase: new Prisma.Decimal(l.qtyBase.toFixed(4)),
                    unitCostPaise: new Prisma.Decimal(l.unitCostPaisePerBase.toFixed(4)),
                    totalValuePaise: l.lineTotalPaise,
                    sourceType: "PURCHASE",
                    sourceId: purchase.id,
                    batchCode: l.batchCode ?? null,
                    expiryDate: l.expiryDate ?? null,
                    createdBy: params.createdBy,
                },
            });
        }

        await tx.auditLog.create({
            data: {
                entityTable: "purchases",
                entityId: purchase.id,
                action: "CREATE",
                newData: {
                    purchaseNumber,
                    grandTotalPaise: totalTaxablePaise.toString(),
                },
                changedBy: params.createdBy,
            },
        });

        return purchase;
    });
}