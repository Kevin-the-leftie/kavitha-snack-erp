import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../src/lib/prisma";
import { formatBps, formatPaise } from "../src/lib/math";
import { getAllStockSummaries, getItemStockBase } from "../src/services/inventory";
import { recordPurchase } from "../src/services/procurement";
import { executeProductionRun } from "../src/services/production";
import {
    dispatchInvoice,
    generateGstInvoice,
    recordPayment,
    reviewSalesOrder,
    submitSalesOrder,
} from "../src/services/sales";
import {
    getCustomerReceivables,
    getExecutiveDashboardSummary,
} from "../src/services/reports";

async function verifyBenchmark() {
    console.log("=== Running Section 5 Order-to-Audit ERP Verification ===\n");

    const [admin, prodUser, salesmanA, salesmanB] = await Promise.all([
        prisma.user.findUniqueOrThrow({ where: { email: "admin@factory.local" } }),
        prisma.user.findUniqueOrThrow({ where: { email: "prod@factory.local" } }),
        prisma.user.findUniqueOrThrow({ where: { email: "salesman.a@factory.local" } }),
        prisma.user.findUniqueOrThrow({ where: { email: "salesman.b@factory.local" } }),
    ]);

    const [flour, oil, spice, pouch, carton, murukku] = await Promise.all([
        prisma.item.findUniqueOrThrow({ where: { skuCode: "RM-FLOUR" } }),
        prisma.item.findUniqueOrThrow({ where: { skuCode: "RM-OIL" } }),
        prisma.item.findUniqueOrThrow({ where: { skuCode: "RM-SPICE" } }),
        prisma.item.findUniqueOrThrow({ where: { skuCode: "PKG-POUCH-200" } }),
        prisma.item.findUniqueOrThrow({ where: { skuCode: "PKG-CARTON-20" } }),
        prisma.item.findUniqueOrThrow({ where: { skuCode: "FG-MUR-200" } }),
    ]);

    const supplier = await prisma.supplier.findFirstOrThrow();
    const retailerA = await prisma.customer.findFirstOrThrow({
        where: { stateCode: "33" },
    });
    const distributorB = await prisma.customer.findFirstOrThrow({
        where: { stateCode: "29" },
    });

    // 1. Purchase 60 kg Flour @ ₹45/kg -> Weighted Avg Cost should become 4.3125 paise/g (₹43.125/kg)
    const purchase = await recordPurchase({
        supplierId: supplier.id,
        purchaseDate: new Date("2026-11-27"),
        invoiceRef: "SUP-INV-2026-88",
        createdBy: admin.id,
        lines: [
            {
                itemId: flour.id,
                displayQty: 60, // 60 kg
                unitRateRupees: 45, // ₹45/kg
                batchCode: "PUR-FLR-02",
            },
        ],
    });

    const updatedFlour = await prisma.item.findUniqueOrThrow({
        where: { id: flour.id },
    });
    const flourStockAfterPurchase = await getItemStockBase(flour.id);
    assert.equal(updatedFlour.weightedAvgCostPaise.toFixed(4), "4.3125");
    assert.equal(flourStockAfterPurchase.toFixed(0), "160000");
    console.log(
        `[PASS] Step 1 Procurement (${purchase.purchaseNumber}): Flour WAC = ${updatedFlour.weightedAvgCostPaise.toFixed(4)} paise/g (₹43.125/kg), Stock = 160 kg`
    );

    // 2. Execute Production Run (Expected: 200 pkts, Actual: 188 pkts, Oil: 10.5 L, Pouches: 188+6 waste, Cartons: 9)
    const run = await executeProductionRun({
        finishedItemId: murukku.id,
        runDate: new Date("2026-11-27"),
        expectedPackets: 200,
        actualGoodPackets: 188,
        rawMaterials: [
            { itemId: flour.id, actualDisplayQty: 40 }, // Planned 40 kg (0.00%)
            { itemId: oil.id, actualDisplayQty: 10.5 }, // Planned 10 L (+5.00% -> FLAGGED)
            { itemId: spice.id, actualDisplayQty: 1.2 }, // Planned 1.2 kg (0.00%)
        ],
        packaging: [
            { itemId: pouch.id, actualUsedDisplayQty: 188, wastageDisplayQty: 6 }, // Planned 200 (-3.00%)
            { itemId: carton.id, actualUsedDisplayQty: 9, wastageDisplayQty: 0 }, // Planned 10 (-10.00% -> FLAGGED)
        ],
        overheads: [
            { overheadType: "LABOUR", description: "Batch frying & packing crew", amountRupees: 1200 },
            { overheadType: "GAS_POWER", description: "Commercial LPG & sealer power", amountRupees: 600 },
        ],
        batchCode: "MUR-20261127-A",
        createdBy: prodUser.id,
    });

    assert.equal(run.yieldVarianceBps, -600);
    assert.equal(run.yieldFlagged, true);
    assert.equal(run.rmCostPaise, 343500n); // ₹3,435.00
    assert.equal(run.pkgCostPaise, 62000n); // ₹620.00
    assert.equal(run.overheadCostPaise, 180000n); // ₹1,800.00
    assert.equal(run.totalRunCostPaise, 585500n); // ₹5,855.00
    assert.equal(run.costPerPacketPaise, 3114n); // ₹31.14/packet
    console.log(
        `[PASS] Step 2 Production (${run.runNumber}): Yield ${formatBps(run.yieldVarianceBps)} (Flagged=${run.yieldFlagged}), Total=${formatPaise(run.totalRunCostPaise)}, Unit Cost=${formatPaise(run.costPerPacketPaise)}/pkt`
    );

    // 3. Field Sales Orders + Offline UUID Idempotency Check
    const offlineUuid = crypto.randomUUID();
    const order1First = await submitSalesOrder({
        customerId: retailerA.id,
        salesmanId: salesmanA.id,
        orderDate: new Date("2026-11-27"),
        clientOrderUuid: offlineUuid,
        lines: [{ finishedItemId: murukku.id, qtyPackets: 80 }],
    });
    const order1Retry = await submitSalesOrder({
        customerId: retailerA.id,
        salesmanId: salesmanA.id,
        orderDate: new Date("2026-11-27"),
        clientOrderUuid: offlineUuid,
        lines: [{ finishedItemId: murukku.id, qtyPackets: 80 }],
    });
    assert.equal(order1First.deduplicated, false);
    assert.equal(order1Retry.deduplicated, true);
    assert.equal(order1First.order.id, order1Retry.order.id);

    const order2 = await submitSalesOrder({
        customerId: distributorB.id,
        salesmanId: salesmanB.id,
        orderDate: new Date("2026-11-27"),
        lines: [{ finishedItemId: murukku.id, qtyPackets: 120 }],
    });
    console.log(
        `[PASS] Step 3 Sales Orders: ${order1First.order.orderNumber} (80 pkts, UUID deduplicated) & ${order2.order.orderNumber} (120 pkts)`
    );

    // 4. Admin Approval & GST Invoicing (Intra-state CGST+SGST vs Inter-state IGST)
    await reviewSalesOrder({
        salesOrderId: order1First.order.id,
        reviewerId: admin.id,
        decision: "APPROVE",
    });
    await reviewSalesOrder({
        salesOrderId: order2.order.id,
        reviewerId: admin.id,
        decision: "APPROVE",
    });

    const inv1 = await generateGstInvoice({
        salesOrderId: order1First.order.id,
        invoiceDate: new Date("2026-11-27"),
        createdBy: admin.id,
    });
    assert.equal(inv1.isInterstate, false);
    assert.equal(inv1.taxableValuePaise, 400000n); // ₹4,000.00
    assert.equal(inv1.cgstPaise, 10000n); // ₹100.00 (2.5%)
    assert.equal(inv1.sgstPaise, 10000n); // ₹100.00 (2.5%)
    assert.equal(inv1.igstPaise, 0n);
    assert.equal(inv1.grandTotalPaise, 420000n); // ₹4,200.00

    const inv2 = await generateGstInvoice({
        salesOrderId: order2.order.id,
        invoiceDate: new Date("2026-11-27"),
        createdBy: admin.id,
    });
    assert.equal(inv2.isInterstate, true);
    assert.equal(inv2.taxableValuePaise, 600000n); // ₹6,000.00
    assert.equal(inv2.cgstPaise, 0n);
    assert.equal(inv2.sgstPaise, 0n);
    assert.equal(inv2.igstPaise, 30000n); // ₹300.00 (5.0%)
    assert.equal(inv2.grandTotalPaise, 630000n); // ₹6,300.00
    console.log(
        `[PASS] Step 4 GST Invoices: ${inv1.invoiceNumber} Intra-TN (${formatPaise(inv1.grandTotalPaise)}) & ${inv2.invoiceNumber} Inter-KA (${formatPaise(inv2.grandTotalPaise)})`
    );

    // 5. Dispatch & Ledger Stock Verification (50 opening + 188 produced - 80 - 120 = 38 packets)
    await dispatchInvoice({
        invoiceId: inv1.id,
        dispatchDate: new Date("2026-11-27"),
        vehicleNumber: "TN-45-BZ-4190",
        dispatchedBy: admin.id,
    });
    await dispatchInvoice({
        invoiceId: inv2.id,
        dispatchDate: new Date("2026-11-27"),
        vehicleNumber: "KA-01-MG-8821",
        dispatchedBy: admin.id,
    });

    const closingMurukkuStock = await getItemStockBase(murukku.id);
    assert.equal(closingMurukkuStock.toFixed(0), "38");
    console.log(
        `[PASS] Step 5 Dispatches: Closing Murukku 200 g stock = ${closingMurukkuStock.toFixed(0)} packets (50 + 188 - 200)`
    );

    // 6. Collections & Executive Audit Summary
    await recordPayment({
        customerId: retailerA.id,
        invoiceId: inv1.id,
        paymentDate: new Date("2026-11-27"),
        amountRupees: 4200,
        paymentMode: "UPI",
        referenceNote: "UPI-6331990412",
        recordedBy: admin.id,
    });
    await recordPayment({
        customerId: distributorB.id,
        invoiceId: inv2.id,
        paymentDate: new Date("2026-11-27"),
        amountRupees: 3000,
        paymentMode: "NEFT_RTGS",
        referenceNote: "NEFT-HDFC-99201",
        recordedBy: admin.id,
    });

    const receivables = await getCustomerReceivables();
    const summary = await getExecutiveDashboardSummary();
    const stocks = await getAllStockSummaries();

    assert.equal(summary.financials.revenueExGstPaise, 1000000n); // ₹10,000.00
    assert.equal(summary.financials.totalCgstPaise, 10000n);
    assert.equal(summary.financials.totalSgstPaise, 10000n);
    assert.equal(summary.financials.totalIgstPaise, 30000n);

    console.log("\n=== Executive Financial & Audit Summary ===");
    console.log({
        revenueExGst: formatPaise(summary.financials.revenueExGstPaise),
        cogs: formatPaise(summary.financials.cogsPaise),
        grossProfit: formatPaise(summary.financials.grossProfitPaise),
        grossMargin: `${summary.financials.grossMarginPct}%`,
        wastageCost: formatPaise(summary.financials.wastageCostPaise),
        gstCollected: {
            cgst: formatPaise(summary.financials.totalCgstPaise),
            sgst: formatPaise(summary.financials.totalSgstPaise),
            igst: formatPaise(summary.financials.totalIgstPaise),
        },
        inventoryValuation: formatPaise(summary.financials.inventoryValuationPaise),
        receivables: receivables.map((r) => ({
            customer: r.customerName,
            billed: formatPaise(r.totalInvoicedPaise),
            paid: formatPaise(r.totalPaidPaise),
            outstanding: formatPaise(r.outstandingPaise),
        })),
        closingStockCount: stocks.length,
        auditLogEntries: summary.auditLogs.length,
    });
}

verifyBenchmark()
    .catch((err) => {
        console.error("Verification failed:", err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });