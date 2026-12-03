import { Suspense } from "react";
import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { formatBps, formatPaise, toDisplayQty } from "@/lib/math";
import {
  getCustomerReceivables,
  getExecutiveDashboardSummary,
} from "@/services/reports";
import { ErpWorkspace } from "@/components/ErpWorkspace";

async function wakeDatabase() {
  const delays = [1000, 1500, 2000, 3000, 4000];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return;
    } catch (err) {
      if (attempt === delays.length) throw err;
      await new Promise((r) => setTimeout(r, delays[attempt]));
    }
  }
}

async function ErpDashboardLoader() {
  await wakeDatabase();

  const [users, suppliers, customers, murukkuSku, orders, ledgerEntries, execSummary, receivables] =
    await Promise.all([
      prisma.user.findMany({ orderBy: { id: "asc" } }),
      prisma.supplier.findMany({ orderBy: { name: "asc" } }),
      prisma.customer.findMany({ orderBy: { name: "asc" } }),
      prisma.item.findFirst({
        where: { skuCode: "FG-MUR-200" },
        include: {
          recipe: { include: { recipeLines: { include: { rawItem: true } } } },
          finishedPackaging: { include: { packagingItem: true } },
        },
      }),
      prisma.salesOrder.findMany({
        include: {
          customer: true,
          salesman: true,
          lines: { include: { finishedItem: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.stockLedger.findMany({
        include: { item: true },
        orderBy: { id: "desc" },
        take: 30,
      }),
      getExecutiveDashboardSummary(),
      getCustomerReceivables(),
    ]);

  const serializedStocks = execSummary.stockSummaries.map((item) => {
    const ratePerDisplayPaise = new Decimal(item.weightedAvgCostPaise.toString()).mul(
      item.uomToBaseFactor.toString()
    );
    return {
      id: item.id.toString(),
      skuCode: item.skuCode,
      name: item.name,
      itemType: item.itemType,
      displayUom: item.displayUom,
      baseUom: item.baseUom,
      closingDisplay: item.closingDisplay.toDecimalPlaces(2).toString(),
      closingBase: item.closingBase.toDecimalPlaces(0).toString(),
      weightedAvgCostFormatted: `${formatPaise(ratePerDisplayPaise.toFixed(0))}/${item.displayUom}`,
      sellingPriceFormatted: item.sellingPricePaise
        ? formatPaise(item.sellingPricePaise)
        : null,
      isLowStock: item.isLowStock,
    };
  });

  const finishedGoods = execSummary.stockSummaries
    .filter((i) => i.itemType === "FINISHED_GOOD")
    .map((fg) => ({
      id: fg.id.toString(),
      name: fg.name,
      skuCode: fg.skuCode,
      sellingPriceFormatted: fg.sellingPricePaise
        ? formatPaise(fg.sellingPricePaise)
        : "₹0.00",
    }));

  const recipeRawLines =
    murukkuSku?.recipe?.recipeLines.map((rl) => ({
      itemId: rl.rawItem.id.toString(),
      skuCode: rl.rawItem.skuCode,
      name: rl.rawItem.name,
      displayUom: rl.rawItem.displayUom,
      stdDisplayQty: toDisplayQty(
        rl.stdQtyBase.toString(),
        rl.rawItem.uomToBaseFactor.toString()
      ).toString(),
    })) ?? [];

  const recipePkgLines =
    murukkuSku?.finishedPackaging.map((pl) => ({
      itemId: pl.packagingItem.id.toString(),
      skuCode: pl.packagingItem.skuCode,
      name: pl.packagingItem.name,
      displayUom: pl.packagingItem.displayUom,
      stdDisplayQty: new Decimal(pl.qtyPerPacketBase.toString()).mul(200).toFixed(0),
    })) ?? [];

  const serializedOrders = orders.map((ord) => {
    const totalPaise = ord.lines.reduce(
      (sum, l) => sum + BigInt(l.qtyPackets) * l.unitPricePaise,
      0n
    );
    return {
      id: ord.id.toString(),
      orderNumber: ord.orderNumber,
      customerName: ord.customer.name,
      stateName: ord.customer.stateName,
      stateCode: ord.customer.stateCode,
      salesmanName: ord.salesman.fullName,
      status: ord.status,
      rejectionReason: ord.rejectionReason,
      orderDate: ord.orderDate.toISOString().slice(0, 10),
      linesSummary: ord.lines
        .map((l) => `${l.finishedItem.name} × ${l.qtyPackets} pkts`)
        .join(", "),
      totalFormatted: formatPaise(totalPaise),
    };
  });

  const serializedInvoices = execSummary.invoices.map((inv) => ({
    id: inv.id.toString(),
    invoiceNumber: inv.invoiceNumber,
    documentType: inv.documentType,
    invoiceDate: inv.invoiceDate.toISOString().slice(0, 10),
    linkedInvoiceNumber: inv.linkedInvoice?.invoiceNumber ?? null,
    customerName: inv.customer.name,
    customerId: inv.customerId.toString(),
    customerGstin: inv.customer.gstin,
    customerStateName: inv.customer.stateName,
    stateCode: inv.placeOfSupplyStateCode,
    isInterstate: inv.isInterstate,
    totalPackets: inv.lines.reduce((sum, l) => sum + l.qtyPackets, 0),
    taxableFormatted: formatPaise(inv.taxableValuePaise),
    cgstFormatted: formatPaise(inv.cgstPaise),
    sgstFormatted: formatPaise(inv.sgstPaise),
    igstFormatted: formatPaise(inv.igstPaise),
    grandTotalFormatted: formatPaise(inv.grandTotalPaise),
    isDispatched: inv.dispatches.length > 0,
    dispatchNumber: inv.dispatches[0]?.dispatchNumber ?? null,
    lines: inv.lines.map((line) => ({
      id: line.id.toString(),
      skuCode: line.finishedItem.skuCode,
      itemName: line.finishedItem.name,
      hsnCode: line.hsnCode,
      qtyPackets: line.qtyPackets,
      unitPriceFormatted: formatPaise(line.unitPricePaise),
      taxableFormatted: formatPaise(line.taxableValuePaise),
      gstRatePct: `${new Decimal(line.gstRateBps).div(100).toFixed(2)}%`,
      cgstFormatted: formatPaise(line.cgstPaise),
      sgstFormatted: formatPaise(line.sgstPaise),
      igstFormatted: formatPaise(line.igstPaise),
      lineTotalFormatted: formatPaise(line.lineTotalPaise),
    })),
  }));

  const serializedRuns = execSummary.recentRuns.map((run) => ({
    id: run.id.toString(),
    runNumber: run.runNumber,
    finishedItemName: run.finishedItem.name,
    expectedPackets: run.expectedPackets,
    actualGoodPackets: run.actualGoodPackets,
    yieldVarianceFormatted: formatBps(run.yieldVarianceBps),
    yieldFlagged: run.yieldFlagged,
    totalCostFormatted: formatPaise(run.totalRunCostPaise),
    costPerPacketFormatted: formatPaise(run.costPerPacketPaise),
    consumptions: run.consumptions.map((c) => {
      const factor = c.item.uomToBaseFactor.toString();
      const plannedDisp = toDisplayQty(c.plannedQtyBase.toString(), factor).toDecimalPlaces(2);
      const actualDisp = toDisplayQty(c.actualUsedBase.toString(), factor).toDecimalPlaces(2);
      const wasteDisp = toDisplayQty(c.wastageQtyBase.toString(), factor).toDecimalPlaces(2);
      return {
        itemName: c.item.name,
        plannedDisplay: `${plannedDisp} ${c.item.displayUom}`,
        actualDisplay: `${actualDisp} ${c.item.displayUom}`,
        wastageDisplay: `${wasteDisp} ${c.item.displayUom}`,
        varianceFormatted: formatBps(c.varianceBps),
        isFlagged: c.isFlagged,
      };
    }),
  }));

  return (
    <ErpWorkspace
      users={users.map((u) => ({
        id: u.id.toString(),
        fullName: u.fullName,
        email: u.email,
        role: u.role,
      }))}
      suppliers={suppliers.map((s) => ({ id: s.id.toString(), name: s.name }))}
      customers={customers.map((c) => ({
        id: c.id.toString(),
        name: c.name,
        stateName: c.stateName,
        stateCode: c.stateCode,
        assignedSalesman: c.assignedSalesman?.toString() ?? null,
      }))}
      stocks={serializedStocks}
      finishedGoods={finishedGoods}
      recipeRawLines={recipeRawLines}
      recipePkgLines={recipePkgLines}
      orders={serializedOrders}
      invoices={serializedInvoices}
      runs={serializedRuns}
      receivables={receivables.map((r) => ({
        customerId: r.customerId.toString(),
        customerName: r.customerName,
        stateName: r.stateName,
        gstin: r.gstin,
        billedFormatted: formatPaise(r.totalInvoicedPaise),
        paidFormatted: formatPaise(r.totalPaidPaise),
        outstandingFormatted: formatPaise(r.outstandingPaise),
      }))}
      ledgerRows={ledgerEntries.map((row) => {
        const disp = toDisplayQty(
          row.qtyDeltaBase.toString(),
          row.item.uomToBaseFactor.toString()
        ).toDecimalPlaces(2);
        const signed = disp.gt(0) ? `+${disp}` : disp.toString();
        return {
          id: row.id.toString(),
          createdAt: row.createdAt.toISOString(),
          skuCode: row.item.skuCode,
          itemName: row.item.name,
          movementType: row.movementType,
          qtyDeltaDisplay: `${signed} ${row.item.displayUom}`,
          totalValueFormatted: formatPaise(row.totalValuePaise),
          sourceType: row.sourceType,
          batchCode: row.batchCode,
        };
      })}
      auditLogs={execSummary.auditLogs.map((log) => ({
        id: log.id.toString(),
        changedAt: log.changedAt.toISOString(),
        entityTable: log.entityTable,
        entityId: log.entityId.toString(),
        action: log.action,
        actorName: log.user.fullName,
        actorRole: log.user.role,
        summary: JSON.stringify(log.newData ?? {}),
      }))}
      financials={{
        revenueExGst: formatPaise(execSummary.financials.revenueExGstPaise),
        cogs: formatPaise(execSummary.financials.cogsPaise),
        grossProfit: formatPaise(execSummary.financials.grossProfitPaise),
        grossMarginPct: execSummary.financials.grossMarginPct,
        wastageCost: formatPaise(execSummary.financials.wastageCostPaise),
        cgst: formatPaise(execSummary.financials.totalCgstPaise),
        sgst: formatPaise(execSummary.financials.totalSgstPaise),
        igst: formatPaise(execSummary.financials.totalIgstPaise),
        inventoryValuation: formatPaise(execSummary.financials.inventoryValuationPaise),
      }}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-600">
          Loading Kavitha Traditional Foods ERP Ledger...
        </div>
      }
    >
      <ErpDashboardLoader />
    </Suspense>
  );
}