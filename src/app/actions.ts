"use server";

import { revalidatePath } from "next/cache";
import { PaymentMode } from "@prisma/client";
import { recordPurchase } from "@/services/procurement";
import { executeProductionRun } from "@/services/production";
import {
    dispatchInvoice,
    generateGstInvoice,
    issueCreditNoteAndReturn,
    recordPayment,
    reviewSalesOrder,
    submitSalesOrder,
} from "@/services/sales";

export async function createPurchaseAction(formData: FormData) {
    const userId = BigInt(String(formData.get("userId")));
    const supplierIdRaw = String(formData.get("supplierId") || "");
    const itemId = BigInt(String(formData.get("itemId")));
    const displayQty = Number(formData.get("displayQty"));
    const unitRateRupees = Number(formData.get("unitRateRupees"));
    const invoiceRef = String(formData.get("invoiceRef") || "");
    const batchCode = String(formData.get("batchCode") || "");

    await recordPurchase({
        supplierId: supplierIdRaw ? BigInt(supplierIdRaw) : undefined,
        purchaseDate: new Date(),
        invoiceRef: invoiceRef || undefined,
        createdBy: userId,
        lines: [
            {
                itemId,
                displayQty,
                unitRateRupees,
                batchCode: batchCode || undefined,
            },
        ],
    });

    revalidatePath("/");
}

export async function executeProductionAction(formData: FormData) {
    const userId = BigInt(String(formData.get("userId")));
    const finishedItemId = BigInt(String(formData.get("finishedItemId")));
    const expectedPackets = Number(formData.get("expectedPackets"));
    const actualGoodPackets = Number(formData.get("actualGoodPackets"));
    const batchCode = String(formData.get("batchCode") || "");

    const rmIds = formData.getAll("rmItemId").map((v) => BigInt(String(v)));
    const rmQtys = formData.getAll("rmActualQty").map((v) => Number(v));

    const pkgIds = formData.getAll("pkgItemId").map((v) => BigInt(String(v)));
    const pkgUsed = formData.getAll("pkgUsedQty").map((v) => Number(v));
    const pkgWaste = formData.getAll("pkgWasteQty").map((v) => Number(v));

    const labourRupees = Number(formData.get("labourRupees") || 0);
    const gasPowerRupees = Number(formData.get("gasPowerRupees") || 0);

    await executeProductionRun({
        finishedItemId,
        runDate: new Date(),
        expectedPackets,
        actualGoodPackets,
        rawMaterials: rmIds.map((itemId, idx) => ({
            itemId,
            actualDisplayQty: rmQtys[idx] ?? 0,
        })),
        packaging: pkgIds.map((itemId, idx) => ({
            itemId,
            actualUsedDisplayQty: pkgUsed[idx] ?? 0,
            wastageDisplayQty: pkgWaste[idx] ?? 0,
        })),
        overheads: [
            ...(labourRupees > 0
                ? [{ overheadType: "LABOUR" as const, description: "Direct labour", amountRupees: labourRupees }]
                : []),
            ...(gasPowerRupees > 0
                ? [{ overheadType: "GAS_POWER" as const, description: "Gas & electricity", amountRupees: gasPowerRupees }]
                : []),
        ],
        batchCode: batchCode || undefined,
        createdBy: userId,
    });

    revalidatePath("/");
}

export async function submitOrderAction(formData: FormData) {
    const salesmanId = BigInt(String(formData.get("salesmanId")));
    const customerId = BigInt(String(formData.get("customerId")));
    const finishedItemId = BigInt(String(formData.get("finishedItemId")));
    const qtyPackets = Number(formData.get("qtyPackets"));
    const clientOrderUuid = String(formData.get("clientOrderUuid") || "");

    await submitSalesOrder({
        customerId,
        salesmanId,
        orderDate: new Date(),
        clientOrderUuid: clientOrderUuid || undefined,
        lines: [{ finishedItemId, qtyPackets }],
    });

    revalidatePath("/");
}

export async function reviewOrderAction(formData: FormData) {
    const reviewerId = BigInt(String(formData.get("reviewerId")));
    const salesOrderId = BigInt(String(formData.get("salesOrderId")));
    const decision = String(formData.get("decision")) as "APPROVE" | "REJECT";
    const rejectionReason = String(formData.get("rejectionReason") || "");

    await reviewSalesOrder({
        salesOrderId,
        reviewerId,
        decision,
        rejectionReason: rejectionReason || undefined,
    });

    revalidatePath("/");
}

export async function generateInvoiceAction(formData: FormData) {
    const userId = BigInt(String(formData.get("userId")));
    const salesOrderId = BigInt(String(formData.get("salesOrderId")));

    await generateGstInvoice({
        salesOrderId,
        invoiceDate: new Date(),
        createdBy: userId,
    });

    revalidatePath("/");
}

export async function dispatchInvoiceAction(formData: FormData) {
    const userId = BigInt(String(formData.get("userId")));
    const invoiceId = BigInt(String(formData.get("invoiceId")));
    const vehicleNumber = String(formData.get("vehicleNumber") || "");

    await dispatchInvoice({
        invoiceId,
        dispatchDate: new Date(),
        vehicleNumber: vehicleNumber || undefined,
        dispatchedBy: userId,
    });

    revalidatePath("/");
}

export async function recordPaymentAction(formData: FormData) {
    const userId = BigInt(String(formData.get("userId")));
    const customerId = BigInt(String(formData.get("customerId")));
    const invoiceIdRaw = String(formData.get("invoiceId") || "");
    const amountRupees = Number(formData.get("amountRupees"));
    const paymentMode = String(formData.get("paymentMode")) as PaymentMode;
    const referenceNote = String(formData.get("referenceNote") || "");

    await recordPayment({
        customerId,
        invoiceId: invoiceIdRaw ? BigInt(invoiceIdRaw) : undefined,
        paymentDate: new Date(),
        amountRupees,
        paymentMode,
        referenceNote: referenceNote || undefined,
        recordedBy: userId,
    });

    revalidatePath("/");
}

export async function issueCreditNoteAction(formData: FormData) {
    const userId = BigInt(String(formData.get("userId")));
    const originalInvoiceId = BigInt(String(formData.get("originalInvoiceId")));
    const returnQtyPackets = Number(formData.get("returnQtyPackets"));
    const reason = String(formData.get("reason") || "");

    await issueCreditNoteAndReturn({
        originalInvoiceId,
        returnDate: new Date(),
        returnQtyPackets,
        reason: reason || undefined,
        createdBy: userId,
    });

    revalidatePath("/");
}