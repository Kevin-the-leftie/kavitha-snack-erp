import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { getAllStockSummaries } from "./inventory";

/**
 * Customer Accounts Receivable (Invoiced vs Collected vs Outstanding)
 */
export async function getCustomerReceivables() {
    const customers = await prisma.customer.findMany({
        include: {
            salesman: { select: { fullName: true } },
            invoices: { where: { status: "POSTED" } },
            payments: true,
        },
        orderBy: { name: "asc" },
    });

    return customers.map((cust) => {
        let totalInvoicedPaise = 0n;
        for (const inv of cust.invoices) {
            if (inv.documentType === "TAX_INVOICE") {
                totalInvoicedPaise += inv.grandTotalPaise;
            } else {
                totalInvoicedPaise -= inv.grandTotalPaise;
            }
        }

        const totalPaidPaise = cust.payments.reduce(
            (sum, p) => sum + p.amountPaise,
            0n
        );
        const outstandingPaise = totalInvoicedPaise - totalPaidPaise;

        return {
            customerId: cust.id,
            customerName: cust.name,
            customerType: cust.customerType,
            stateName: cust.stateName,
            stateCode: cust.stateCode,
            gstin: cust.gstin,
            salesmanName: cust.salesman?.fullName ?? "Unassigned",
            totalInvoicedPaise,
            totalPaidPaise,
            outstandingPaise,
        };
    });
}

/**
 * Executive P&L, GST Tax Register & Inventory Valuation Summary
 */
export async function getExecutiveDashboardSummary() {
    const [invoices, dispatchLedger, wastageLedger, stockSummaries, recentRuns, auditLogs] =
        await Promise.all([prisma.invoice.findMany({
            where: { status: "POSTED" },
            include: {
          customer: true,
          dispatches: true,
          linkedInvoice: true,
          lines: { include: { finishedItem: true } },
        },
            orderBy: { createdAt: "desc" },
        }),
            prisma.stockLedger.aggregate({
                where: { movementType: "SALES_DISPATCH" },
                _sum: { totalValuePaise: true },
            }),
            prisma.stockLedger.aggregate({
                where: { movementType: "PROD_PKG_WASTAGE" },
                _sum: { totalValuePaise: true },
            }),
            getAllStockSummaries(),
            prisma.productionRun.findMany({
                include: {
                    finishedItem: true,
                    consumptions: { include: { item: true } },
                    overheads: true,
                },
                orderBy: { createdAt: "desc" },
                take: 10,
            }),
            prisma.auditLog.findMany({
                include: { user: { select: { fullName: true, role: true } } },
                orderBy: { changedAt: "desc" },
                take: 25,
            }),
        ]);

    let revenueExGstPaise = 0n;
    let totalCgstPaise = 0n;
    let totalSgstPaise = 0n;
    let totalIgstPaise = 0n;
    let grossBilledPaise = 0n;

    for (const inv of invoices) {
        const sign = inv.documentType === "TAX_INVOICE" ? 1n : -1n;
        revenueExGstPaise += inv.taxableValuePaise * sign;
        totalCgstPaise += inv.cgstPaise * sign;
        totalSgstPaise += inv.sgstPaise * sign;
        totalIgstPaise += inv.igstPaise * sign;
        grossBilledPaise += inv.grandTotalPaise * sign;
    }

    const cogsPaise = dispatchLedger._sum.totalValuePaise ?? 0n;
    const wastageCostPaise = wastageLedger._sum.totalValuePaise ?? 0n;
    const grossProfitPaise = revenueExGstPaise - cogsPaise;

    const grossMarginPct =
        revenueExGstPaise > 0n
            ? new Decimal(grossProfitPaise.toString())
                .div(revenueExGstPaise.toString())
                .mul(100)
                .toFixed(2)
            : "0.00";

    let inventoryValuationPaise = 0n;
    for (const item of stockSummaries) {
        const valDec = item.closingBase
            .mul(item.weightedAvgCostPaise.toString())
            .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
        inventoryValuationPaise += BigInt(valDec.toFixed(0));
    }

    return {
        financials: {
            revenueExGstPaise,
            cogsPaise,
            grossProfitPaise,
            grossMarginPct,
            wastageCostPaise,
            totalCgstPaise,
            totalSgstPaise,
            totalIgstPaise,
            grossBilledPaise,
            inventoryValuationPaise,
        },
        stockSummaries,
        invoices,
        recentRuns,
        auditLogs,
    };
}