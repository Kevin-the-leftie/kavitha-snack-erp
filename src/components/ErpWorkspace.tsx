"use client";

import React, { useState, useTransition } from "react";
import {
    createPurchaseAction,
    dispatchInvoiceAction,
    executeProductionAction,
    generateInvoiceAction,
    issueCreditNoteAction,
    recordPaymentAction,
    reviewOrderAction,
    submitOrderAction,
} from "@/app/actions";

export interface SerializedUser {
    id: string;
    fullName: string;
    email: string;
    role: "SALESMAN" | "ADMIN" | "PRODUCTION" | "AUDITOR" | "OWNER";
}

export interface SerializedStockItem {
    id: string;
    skuCode: string;
    name: string;
    itemType: string;
    displayUom: string;
    baseUom: string;
    closingDisplay: string;
    closingBase: string;
    weightedAvgCostFormatted: string;
    sellingPriceFormatted: string | null;
    isLowStock: boolean;
}

export interface SerializedBomLine {
    itemId: string;
    skuCode: string;
    name: string;
    displayUom: string;
    stdDisplayQty: string;
}

export interface SerializedOrder {
    id: string;
    orderNumber: string;
    customerName: string;
    stateName: string;
    stateCode: string;
    salesmanName: string;
    status: string;
    rejectionReason: string | null;
    orderDate: string;
    linesSummary: string;
    totalFormatted: string;
}

export interface SerializedInvoice {
    id: string;
    invoiceNumber: string;
    documentType: "TAX_INVOICE" | "CREDIT_NOTE";
    customerName: string;
    customerId: string;
    stateCode: string;
    isInterstate: boolean;
    totalPackets: number;
    taxableFormatted: string;
    cgstFormatted: string;
    sgstFormatted: string;
    igstFormatted: string;
    grandTotalFormatted: string;
    isDispatched: boolean;
    dispatchNumber: string | null;
}

export interface SerializedRun {
    id: string;
    runNumber: string;
    finishedItemName: string;
    expectedPackets: number;
    actualGoodPackets: number;
    yieldVarianceFormatted: string;
    yieldFlagged: boolean;
    totalCostFormatted: string;
    costPerPacketFormatted: string;
    consumptions: Array<{
        itemName: string;
        plannedDisplay: string;
        actualDisplay: string;
        wastageDisplay: string;
        varianceFormatted: string;
        isFlagged: boolean;
    }>;
}

export interface SerializedReceivable {
    customerId: string;
    customerName: string;
    stateName: string;
    gstin: string | null;
    billedFormatted: string;
    paidFormatted: string;
    outstandingFormatted: string;
}

export interface SerializedLedgerRow {
    id: string;
    createdAt: string;
    skuCode: string;
    itemName: string;
    movementType: string;
    qtyDeltaDisplay: string;
    totalValueFormatted: string;
    sourceType: string;
    batchCode: string | null;
}

export interface SerializedAuditRow {
    id: string;
    changedAt: string;
    entityTable: string;
    entityId: string;
    action: string;
    actorName: string;
    actorRole: string;
    summary: string;
}

interface Props {
    users: SerializedUser[];
    suppliers: Array<{ id: string; name: string }>;
    customers: Array<{ id: string; name: string; stateName: string; stateCode: string; assignedSalesman: string | null }>;
    stocks: SerializedStockItem[];
    finishedGoods: Array<{ id: string; name: string; skuCode: string; sellingPriceFormatted: string }>;
    recipeRawLines: SerializedBomLine[];
    recipePkgLines: SerializedBomLine[];
    orders: SerializedOrder[];
    invoices: SerializedInvoice[];
    runs: SerializedRun[];
    receivables: SerializedReceivable[];
    ledgerRows: SerializedLedgerRow[];
    auditLogs: SerializedAuditRow[];
    financials: {
        revenueExGst: string;
        cogs: string;
        grossProfit: string;
        grossMarginPct: string;
        wastageCost: string;
        cgst: string;
        sgst: string;
        igst: string;
        inventoryValuation: string;
    };
}

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
    const escapeCell = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const csv = [
        headers.map(escapeCell).join(","),
        ...rows.map((r) => r.map(escapeCell).join(",")),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}

export function ErpWorkspace(props: Props) {
    const [selectedUserId, setSelectedUserId] = useState<string>(
        props.users.find((u) => u.role === "ADMIN")?.id ?? props.users[0]?.id ?? ""
    );
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    const activeUser =
        props.users.find((u) => u.id === selectedUserId) ?? props.users[0];
    const role = activeUser?.role ?? "ADMIN";
    const isReadOnly = role === "AUDITOR";

    function runAction(fn: (fd: FormData) => Promise<void>, label: string) {
        return (formData: FormData) => {
            setErrorMsg(null);
            setSuccessMsg(null);
            startTransition(async () => {
                try {
                    await fn(formData);
                    setSuccessMsg(`${label} completed and posted to ledger.`);
                } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : "Operation failed.");
                }
            });
        };
    }

    function handleExportGstr1() {
        downloadCsv(
            `GSTR1_Register_${new Date().toISOString().slice(0, 10)}.csv`,
            ["Document Number", "Type", "Customer", "Place of Supply", "Supply Type", "Taxable Value", "CGST", "SGST", "IGST", "Grand Total"],
            props.invoices.map((inv) => [
                inv.invoiceNumber,
                inv.documentType,
                inv.customerName,
                inv.stateCode,
                inv.isInterstate ? "Inter-State" : "Intra-State",
                inv.taxableFormatted,
                inv.cgstFormatted,
                inv.sgstFormatted,
                inv.igstFormatted,
                inv.grandTotalFormatted,
            ])
        );
    }

    function handleExportLedger() {
        downloadCsv(
            `Stock_Ledger_Audit_${new Date().toISOString().slice(0, 10)}.csv`,
            ["Entry ID", "Timestamp", "SKU", "Item", "Movement", "Signed Delta", "Total Value", "Source", "Batch"],
            props.ledgerRows.map((r) => [
                r.id,
                r.createdAt,
                r.skuCode,
                r.itemName,
                r.movementType,
                r.qtyDeltaDisplay,
                r.totalValueFormatted,
                r.sourceType,
                r.batchCode ?? "",
            ])
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            {/* Top Role & Governance Bar */}
            <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-6 py-4 shadow-xs">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
                    <div>
                        <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                            ORDER-TO-AUDIT MANUFACTURING ERP
                        </span>
                        <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                            Kavitha Traditional Foods Pvt. Ltd. (GSTIN: 33AABCK4412M1Z8)
                        </h1>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        {(role === "AUDITOR" || role === "OWNER" || role === "ADMIN") && (
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={handleExportGstr1}
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                    Export GSTR-1 CSV
                                </button>
                                <button
                                    type="button"
                                    onClick={handleExportLedger}
                                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                    Export Stock Ledger CSV
                                </button>
                            </div>
                        )}

                        <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Active Role:
                        </label>
                        <select
                            value={selectedUserId}
                            onChange={(e) => {
                                setSelectedUserId(e.target.value);
                                setErrorMsg(null);
                                setSuccessMsg(null);
                            }}
                            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-amber-600 focus:outline-none"
                        >
                            {props.users.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.fullName} — [{u.role}]
                                </option>
                            ))}
                        </select>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-7xl space-y-8 px-6 py-8">
                {errorMsg && (
                    <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
                        Error: {errorMsg}
                    </div>
                )}
                {successMsg && (
                    <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                        {successMsg}
                    </div>
                )}
                {isReadOnly && (
                    <div className="rounded-lg border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900">
                        Auditor Read-Only Mode: Mutation controls are locked. Full immutable stock ledger, variance flags, GST splits, CSV exports, and audit trail are active.
                    </div>
                )}

                {/* Executive Financial & GST Strip */}
                {(role === "ADMIN" || role === "OWNER" || role === "AUDITOR") && (
                    <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="text-xs font-medium text-slate-500">Net Revenue (Ex-GST)</div>
                            <div className="mt-1 text-xl font-bold text-slate-900">{props.financials.revenueExGst}</div>
                            <div className="mt-1 text-xs text-slate-500">COGS: {props.financials.cogs}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="text-xs font-medium text-slate-500">Gross Profit & Margin</div>
                            <div className="mt-1 text-xl font-bold text-emerald-700">{props.financials.grossProfit}</div>
                            <div className="mt-1 text-xs text-emerald-700">Margin: {props.financials.grossMarginPct}%</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="text-xs font-medium text-slate-500">Intra-State GST (TN)</div>
                            <div className="mt-1 text-sm font-bold text-slate-900">CGST: {props.financials.cgst}</div>
                            <div className="text-sm font-bold text-slate-900">SGST: {props.financials.sgst}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="text-xs font-medium text-slate-500">Inter-State GST</div>
                            <div className="mt-1 text-xl font-bold text-indigo-700">IGST: {props.financials.igst}</div>
                            <div className="mt-1 text-xs text-slate-500">Wastage: {props.financials.wastageCost}</div>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="text-xs font-medium text-slate-500">Closing Inventory Value</div>
                            <div className="mt-1 text-xl font-bold text-amber-800">{props.financials.inventoryValuation}</div>
                            <div className="mt-1 text-xs text-slate-500">Ledger-derived WAC</div>
                        </div>
                    </section>
                )}

                {/* Live Ledger-Derived Stock Summary */}
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-base font-bold text-slate-900">
                            Live Inventory Balances (Derived from Immutable Stock Ledger)
                        </h2>
                        <span className="text-xs text-slate-500">SUM(qty_delta_base)</span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                                <tr>
                                    <th className="py-2 pr-4">SKU</th>
                                    <th className="py-2 pr-4">Item</th>
                                    <th className="py-2 pr-4">Type</th>
                                    <th className="py-2 pr-4">Closing Stock</th>
                                    <th className="py-2 pr-4">Weighted Avg Cost</th>
                                    <th className="py-2">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {props.stocks.map((item) => (
                                    <tr key={item.id}>
                                        <td className="py-2.5 pr-4 font-mono text-xs">{item.skuCode}</td>
                                        <td className="py-2.5 pr-4 font-medium">{item.name}</td>
                                        <td className="py-2.5 pr-4 text-xs text-slate-500">{item.itemType}</td>
                                        <td className="py-2.5 pr-4 font-semibold">
                                            {item.closingDisplay} {item.displayUom} ({item.closingBase} {item.baseUom})
                                        </td>
                                        <td className="py-2.5 pr-4">{item.weightedAvgCostFormatted}</td>
                                        <td className="py-2.5">
                                            {item.isLowStock ? (
                                                <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                                                    LOW STOCK
                                                </span>
                                            ) : (
                                                <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                                    HEALTHY
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* SALESMAN VIEW: Field Order Capture */}
                {(role === "SALESMAN" || role === "ADMIN" || role === "OWNER") && (
                    <section className="rounded-xl border border-slate-200 bg-white p-6">
                        <h2 className="mb-4 text-base font-bold text-slate-900">
                            Field Sales Order Submission (Offline-Safe Idempotent Capture)
                        </h2>
                        <form
                            action={runAction(submitOrderAction, "Sales order submission")}
                            className="grid grid-cols-1 gap-4 md:grid-cols-4"
                        >
                            <input type="hidden" name="salesmanId" value={activeUser.id} />
                            <div>
                                <label className="block text-xs font-semibold text-slate-600">Customer</label>
                                <select
                                    name="customerId"
                                    required
                                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    {props.customers.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name} ({c.stateName} - {c.stateCode})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600">Finished SKU</label>
                                <select
                                    name="finishedItemId"
                                    required
                                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    {props.finishedGoods.map((fg) => (
                                        <option key={fg.id} value={fg.id}>
                                            {fg.name} ({fg.sellingPriceFormatted}/pkt)
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-600">Quantity (Packets)</label>
                                <input
                                    type="number"
                                    name="qtyPackets"
                                    min={1}
                                    defaultValue={80}
                                    required
                                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </div>
                            <div className="flex items-end">
                                <button
                                    type="submit"
                                    disabled={isPending || isReadOnly}
                                    className="w-full rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                                >
                                    {isPending ? "Submitting..." : "Submit Order"}
                                </button>
                            </div>
                        </form>
                    </section>
                )}

                {/* PROCUREMENT & PRODUCTION VIEW */}
                {(role === "PRODUCTION" || role === "ADMIN" || role === "OWNER") && (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                        <section className="rounded-xl border border-slate-200 bg-white p-6">
                            <h2 className="mb-4 text-base font-bold text-slate-900">
                                1. Record Raw Material / Packaging Purchase
                            </h2>
                            <form
                                action={runAction(createPurchaseAction, "Purchase receipt")}
                                className="space-y-3"
                            >
                                <input type="hidden" name="userId" value={activeUser.id} />
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600">Supplier</label>
                                    <select
                                        name="supplierId"
                                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    >
                                        {props.suppliers.map((s) => (
                                            <option key={s.id} value={s.id}>{s.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-600">Item</label>
                                    <select
                                        name="itemId"
                                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    >
                                        {props.stocks
                                            .filter((s) => s.itemType !== "FINISHED_GOOD")
                                            .map((item) => (
                                                <option key={item.id} value={item.id}>
                                                    {item.name} ({item.displayUom})
                                                </option>
                                            ))}
                                    </select>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">
                                            Quantity (Display UOM)
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            name="displayQty"
                                            defaultValue={60}
                                            required
                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">
                                            Rate (₹ per Display UOM)
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            name="unitRateRupees"
                                            defaultValue={45}
                                            required
                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">Supplier Invoice Ref</label>
                                        <input
                                            type="text"
                                            name="invoiceRef"
                                            placeholder="SUP-INV-2026-01"
                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">Batch Code</label>
                                        <input
                                            type="text"
                                            name="batchCode"
                                            placeholder="BATCH-RM-01"
                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                </div>
                                <button
                                    type="submit"
                                    disabled={isPending || isReadOnly}
                                    className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                    Post Purchase & Recalculate WAC
                                </button>
                            </form>
                        </section>

                        <section className="rounded-xl border border-slate-200 bg-white p-6">
                            <h2 className="mb-4 text-base font-bold text-slate-900">
                                2. Execute BOM Production Run (Murukku 200 g)
                            </h2>
                            <form
                                action={runAction(executeProductionAction, "Production run")}
                                className="space-y-3"
                            >
                                <input type="hidden" name="userId" value={activeUser.id} />
                                <input
                                    type="hidden"
                                    name="finishedItemId"
                                    value={props.finishedGoods[0]?.id ?? ""}
                                />
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">
                                            Expected Yield (Packets)
                                        </label>
                                        <input
                                            type="number"
                                            name="expectedPackets"
                                            defaultValue={200}
                                            required
                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">
                                            Actual Good Packets
                                        </label>
                                        <input
                                            type="number"
                                            name="actualGoodPackets"
                                            defaultValue={188}
                                            required
                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                </div>

                                <div className="rounded-lg bg-slate-50 p-3">
                                    <div className="mb-2 text-xs font-bold uppercase text-slate-600">
                                        Raw Material Actuals (BOM Standard in Brackets)
                                    </div>
                                    {props.recipeRawLines.map((rm) => (
                                        <div key={rm.itemId} className="mb-2 flex items-center justify-between gap-2">
                                            <input type="hidden" name="rmItemId" value={rm.itemId} />
                                            <span className="text-xs font-medium">
                                                {rm.name} (Std: {rm.stdDisplayQty} {rm.displayUom})
                                            </span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                name="rmActualQty"
                                                defaultValue={rm.stdDisplayQty}
                                                required
                                                className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-right text-xs"
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div className="rounded-lg bg-slate-50 p-3">
                                    <div className="mb-2 text-xs font-bold uppercase text-slate-600">
                                        Packaging Used & Wastage (Pieces)
                                    </div>
                                    {props.recipePkgLines.map((pkg, idx) => (
                                        <div key={pkg.itemId} className="mb-2 grid grid-cols-3 items-center gap-2">
                                            <input type="hidden" name="pkgItemId" value={pkg.itemId} />
                                            <span className="text-xs font-medium">{pkg.name}</span>
                                            <input
                                                type="number"
                                                name="pkgUsedQty"
                                                defaultValue={idx === 0 ? 188 : 9}
                                                placeholder="Used"
                                                required
                                                className="rounded border border-slate-300 bg-white px-2 py-1 text-right text-xs"
                                            />
                                            <input
                                                type="number"
                                                name="pkgWasteQty"
                                                defaultValue={idx === 0 ? 6 : 0}
                                                placeholder="Wastage"
                                                required
                                                className="rounded border border-slate-300 bg-white px-2 py-1 text-right text-xs"
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">Labour Overhead (₹)</label>
                                        <input
                                            type="number"
                                            name="labourRupees"
                                            defaultValue={1200}
                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">Gas & Power (₹)</label>
                                        <input
                                            type="number"
                                            name="gasPowerRupees"
                                            defaultValue={600}
                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={isPending || isReadOnly}
                                    className="w-full rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                                >
                                    Execute Production & Post Ledger Movements
                                </button>
                            </form>
                        </section>
                    </div>
                )}

                {/* ADMIN ORDER APPROVAL & GST INVOICING PIPELINE */}
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="mb-4 text-base font-bold text-slate-900">
                        Sales Orders & Approval Queue
                    </h2>
                    {props.orders.length === 0 ? (
                        <p className="text-sm text-slate-500">No sales orders submitted yet.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                                    <tr>
                                        <th className="py-2 pr-4">Order #</th>
                                        <th className="py-2 pr-4">Customer & Place of Supply</th>
                                        <th className="py-2 pr-4">Items</th>
                                        <th className="py-2 pr-4">Taxable Value</th>
                                        <th className="py-2 pr-4">Status</th>
                                        <th className="py-2">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {props.orders.map((ord) => (
                                        <tr key={ord.id}>
                                            <td className="py-2.5 pr-4 font-mono text-xs font-semibold">{ord.orderNumber}</td>
                                            <td className="py-2.5 pr-4">
                                                <div className="font-medium">{ord.customerName}</div>
                                                <div className="text-xs text-slate-500">
                                                    {ord.stateName} ({ord.stateCode}) — {ord.stateCode === "33" ? "Intra-State CGST+SGST" : "Inter-State IGST"}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-4 text-xs">{ord.linesSummary}</td>
                                            <td className="py-2.5 pr-4 font-semibold">{ord.totalFormatted}</td>
                                            <td className="py-2.5 pr-4">
                                                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                                                    {ord.status}
                                                </span>
                                            </td>
                                            <td className="py-2.5">
                                                {!isReadOnly && (role === "ADMIN" || role === "OWNER") && ord.status === "SUBMITTED" && (
                                                    <div className="flex gap-2">
                                                        <form action={runAction(reviewOrderAction, "Order approval")}>
                                                            <input type="hidden" name="reviewerId" value={activeUser.id} />
                                                            <input type="hidden" name="salesOrderId" value={ord.id} />
                                                            <input type="hidden" name="decision" value="APPROVE" />
                                                            <button className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                                                                Verify Stock & Approve
                                                            </button>
                                                        </form>
                                                        <form action={runAction(reviewOrderAction, "Order rejection")}>
                                                            <input type="hidden" name="reviewerId" value={activeUser.id} />
                                                            <input type="hidden" name="salesOrderId" value={ord.id} />
                                                            <input type="hidden" name="decision" value="REJECT" />
                                                            <input type="hidden" name="rejectionReason" value="Insufficient stock or credit hold" />
                                                            <button className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700">
                                                                Reject
                                                            </button>
                                                        </form>
                                                    </div>
                                                )}
                                                {!isReadOnly && (role === "ADMIN" || role === "OWNER") && ord.status === "APPROVED" && (
                                                    <form action={runAction(generateInvoiceAction, "GST invoice generation")}>
                                                        <input type="hidden" name="userId" value={activeUser.id} />
                                                        <input type="hidden" name="salesOrderId" value={ord.id} />
                                                        <button className="rounded bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700">
                                                            Generate GST Tax Invoice
                                                        </button>
                                                    </form>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {/* GST INVOICES, CREDIT NOTES, DISPATCH & PAYMENT RECEIPTS */}
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="mb-4 text-base font-bold text-slate-900">
                        GST Tax Invoices, Credit Notes, Dispatch & Collections
                    </h2>
                    {props.invoices.length === 0 ? (
                        <p className="text-sm text-slate-500">No GST documents posted yet.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                                    <tr>
                                        <th className="py-2 pr-4">Doc #</th>
                                        <th className="py-2 pr-4">Customer</th>
                                        <th className="py-2 pr-4">Taxable</th>
                                        <th className="py-2 pr-4">CGST</th>
                                        <th className="py-2 pr-4">SGST</th>
                                        <th className="py-2 pr-4">IGST</th>
                                        <th className="py-2 pr-4">Total</th>
                                        <th className="py-2">Dispatch / Payment / Return</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {props.invoices.map((inv) => {
                                        const isCreditNote = inv.documentType === "CREDIT_NOTE";
                                        return (
                                            <tr key={inv.id} className={isCreditNote ? "bg-rose-50/60" : ""}>
                                                <td className="py-2.5 pr-4 font-mono text-xs font-semibold">
                                                    <div>{inv.invoiceNumber}</div>
                                                    <span
                                                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${isCreditNote
                                                                ? "bg-rose-100 text-rose-800"
                                                                : "bg-slate-100 text-slate-700"
                                                            }`}
                                                    >
                                                        {isCreditNote ? "CREDIT NOTE (-)" : "TAX INVOICE"}
                                                    </span>
                                                </td>
                                                <td className="py-2.5 pr-4">{inv.customerName}</td>
                                                <td className="py-2.5 pr-4">{inv.taxableFormatted}</td>
                                                <td className="py-2.5 pr-4">{inv.cgstFormatted}</td>
                                                <td className="py-2.5 pr-4">{inv.sgstFormatted}</td>
                                                <td className="py-2.5 pr-4">{inv.igstFormatted}</td>
                                                <td className="py-2.5 pr-4 font-bold">{inv.grandTotalFormatted}</td>
                                                <td className="py-2.5">
                                                    {isCreditNote ? (
                                                        <span className="text-xs font-medium text-rose-700">
                                                            Stock restored ({inv.totalPackets} pkts) & GST reversed
                                                        </span>
                                                    ) : (
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            {inv.isDispatched ? (
                                                                <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                                                                    Dispatched ({inv.dispatchNumber})
                                                                </span>
                                                            ) : (
                                                                !isReadOnly &&
                                                                (role === "ADMIN" || role === "OWNER") && (
                                                                    <form action={runAction(dispatchInvoiceAction, "Dispatch")}>
                                                                        <input type="hidden" name="userId" value={activeUser.id} />
                                                                        <input type="hidden" name="invoiceId" value={inv.id} />
                                                                        <input type="hidden" name="vehicleNumber" value="TN-45-BZ-4190" />
                                                                        <button className="rounded bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700">
                                                                            Dispatch & Deduct Stock
                                                                        </button>
                                                                    </form>
                                                                )
                                                            )}

                                                            {!isReadOnly && (role === "ADMIN" || role === "OWNER") && (
                                                                <form
                                                                    action={runAction(recordPaymentAction, "Payment receipt")}
                                                                    className="flex items-center gap-1"
                                                                >
                                                                    <input type="hidden" name="userId" value={activeUser.id} />
                                                                    <input type="hidden" name="customerId" value={inv.customerId} />
                                                                    <input type="hidden" name="invoiceId" value={inv.id} />
                                                                    <input
                                                                        type="number"
                                                                        step="0.01"
                                                                        name="amountRupees"
                                                                        placeholder="₹ Pay"
                                                                        required
                                                                        className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
                                                                    />
                                                                    <select
                                                                        name="paymentMode"
                                                                        className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                                                                    >
                                                                        <option value="UPI">UPI</option>
                                                                        <option value="NEFT_RTGS">NEFT</option>
                                                                        <option value="CASH">CASH</option>
                                                                        <option value="CHEQUE">CHEQUE</option>
                                                                    </select>
                                                                    <button className="rounded bg-slate-800 px-2 py-1 text-xs font-semibold text-white hover:bg-slate-700">
                                                                        Collect
                                                                    </button>
                                                                </form>
                                                            )}

                                                            {!isReadOnly &&
                                                                inv.isDispatched &&
                                                                (role === "ADMIN" || role === "OWNER") && (
                                                                    <form
                                                                        action={runAction(issueCreditNoteAction, "Sales return & Credit Note")}
                                                                        className="flex items-center gap-1"
                                                                    >
                                                                        <input type="hidden" name="userId" value={activeUser.id} />
                                                                        <input type="hidden" name="originalInvoiceId" value={inv.id} />
                                                                        <input
                                                                            type="number"
                                                                            min={1}
                                                                            max={inv.totalPackets}
                                                                            name="returnQtyPackets"
                                                                            placeholder="Ret pkts"
                                                                            required
                                                                            className="w-20 rounded border border-rose-300 px-2 py-1 text-xs"
                                                                        />
                                                                        <button className="rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-700">
                                                                            Return / CN
                                                                        </button>
                                                                    </form>
                                                                )}
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {/* PRODUCTION VARIANCE & COSTING HISTORY */}
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="mb-4 text-base font-bold text-slate-900">
                        Production Runs, Variance Flags (±3% Tolerance) & Cost Per Packet
                    </h2>
                    {props.runs.length === 0 ? (
                        <p className="text-sm text-slate-500">No production runs recorded yet.</p>
                    ) : (
                        <div className="space-y-4">
                            {props.runs.map((r) => (
                                <div key={r.id} className="rounded-lg border border-slate-200 p-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <span className="font-mono text-xs font-bold">{r.runNumber}</span> —{" "}
                                            <span className="font-semibold">{r.finishedItemName}</span>
                                        </div>
                                        <div className="flex items-center gap-3 text-xs">
                                            <span>
                                                Output: <strong>{r.actualGoodPackets}</strong> / {r.expectedPackets} pkts
                                            </span>
                                            <span
                                                className={`rounded px-2 py-0.5 font-semibold ${r.yieldFlagged
                                                        ? "bg-red-100 text-red-700"
                                                        : "bg-emerald-100 text-emerald-700"
                                                    }`}
                                            >
                                                Yield Variance: {r.yieldVarianceFormatted}
                                            </span>
                                            <span>Total Cost: <strong>{r.totalCostFormatted}</strong></span>
                                            <span className="rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-900">
                                                Unit Cost: {r.costPerPacketFormatted}/pkt
                                            </span>
                                        </div>
                                    </div>
                                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                                        {r.consumptions.map((c, i) => (
                                            <div
                                                key={i}
                                                className={`rounded border p-2 text-xs ${c.isFlagged
                                                        ? "border-red-300 bg-red-50 text-red-900"
                                                        : "border-slate-200 bg-slate-50 text-slate-700"
                                                    }`}
                                            >
                                                <div className="font-semibold">{c.itemName}</div>
                                                <div>Planned: {c.plannedDisplay} | Used: {c.actualDisplay}</div>
                                                <div>Wastage: {c.wastageDisplay}</div>
                                                <div className="mt-1 font-bold">
                                                    Var: {c.varianceFormatted} {c.isFlagged ? "⚠ FLAGGED" : ""}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* CUSTOMER RECEIVABLES & AUDIT LOG */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <section className="rounded-xl border border-slate-200 bg-white p-6">
                        <h2 className="mb-4 text-base font-bold text-slate-900">Customer Receivables</h2>
                        <table className="w-full text-left text-sm">
                            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                                <tr>
                                    <th className="py-2">Customer</th>
                                    <th className="py-2">Net Billed</th>
                                    <th className="py-2">Collected</th>
                                    <th className="py-2">Outstanding</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {props.receivables.map((rec) => (
                                    <tr key={rec.customerId}>
                                        <td className="py-2 font-medium">{rec.customerName}</td>
                                        <td className="py-2">{rec.billedFormatted}</td>
                                        <td className="py-2 text-emerald-700">{rec.paidFormatted}</td>
                                        <td className="py-2 font-bold text-amber-800">{rec.outstandingFormatted}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>

                    <section className="rounded-xl border border-slate-200 bg-white p-6">
                        <h2 className="mb-4 text-base font-bold text-slate-900">
                            Immutable Audit Trail (Recent 25 Events)
                        </h2>
                        <div className="max-h-64 space-y-2 overflow-y-auto text-xs">
                            {props.auditLogs.map((log) => (
                                <div key={log.id} className="rounded border border-slate-100 bg-slate-50 p-2">
                                    <div className="flex justify-between font-semibold">
                                        <span>
                                            [{log.action}] {log.entityTable} #{log.entityId}
                                        </span>
                                        <span className="text-slate-500">
                                            {log.actorName} ({log.actorRole})
                                        </span>
                                    </div>
                                    <div className="mt-0.5 font-mono text-[11px] text-slate-600">{log.summary}</div>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>

                {/* IMMUTABLE STOCK LEDGER */}
                <section className="rounded-xl border border-slate-200 bg-white p-6">
                    <h2 className="mb-4 text-base font-bold text-slate-900">
                        Immutable Stock Ledger (Append-Only Audit Log)
                    </h2>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 uppercase text-slate-500">
                                <tr>
                                    <th className="py-2 pr-3">ID</th>
                                    <th className="py-2 pr-3">Movement</th>
                                    <th className="py-2 pr-3">SKU & Item</th>
                                    <th className="py-2 pr-3">Signed Delta</th>
                                    <th className="py-2 pr-3">Total Value</th>
                                    <th className="py-2 pr-3">Source</th>
                                    <th className="py-2">Batch</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {props.ledgerRows.map((row) => (
                                    <tr key={row.id}>
                                        <td className="py-2 pr-3 font-mono">{row.id}</td>
                                        <td className="py-2 pr-3 font-semibold">{row.movementType}</td>
                                        <td className="py-2 pr-3">{row.skuCode} — {row.itemName}</td>
                                        <td className="py-2 pr-3 font-mono font-bold">{row.qtyDeltaDisplay}</td>
                                        <td className="py-2 pr-3">{row.totalValueFormatted}</td>
                                        <td className="py-2 pr-3">{row.sourceType}</td>
                                        <td className="py-2">{row.batchCode ?? "-"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </main>
        </div>
    );
}