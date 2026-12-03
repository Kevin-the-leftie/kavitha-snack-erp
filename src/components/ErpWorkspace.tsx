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

function SkuBadge({ skuCode = "", name }: { skuCode?: string; name: string }) {
  const key = `${skuCode} ${name}`.toLowerCase();
  if (key.includes("murukku") || key.includes("mur")) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
        <svg className="h-3.5 w-3.5 shrink-0 text-amber-600" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M10 10c0-1.1.9-2 2-2s2 .9 2 2-.9 3-3 3-4-1.8-4-4 .9-5 5-5 6 2.7 6 6-2.7 7-7 7-8-3.6-8-8" strokeLinecap="round" />
        </svg>
        <span>{name}</span>
      </span>
    );
  }
  if (key.includes("banana") || key.includes("ban") || key.includes("chip")) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-yellow-300 bg-yellow-50 px-2.5 py-0.5 text-xs font-semibold text-yellow-900">
        <svg className="h-3.5 w-3.5 shrink-0 text-yellow-600" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
          <ellipse cx="9" cy="10" rx="5.5" ry="4" transform="rotate(-20 9 10)" />
          <ellipse cx="12" cy="11" rx="4.5" ry="3.2" transform="rotate(15 12 11)" />
        </svg>
        <span>{name}</span>
      </span>
    );
  }
  if (key.includes("mixture") || key.includes("mix") || key.includes("sev")) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-300 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-900">
        <svg className="h-3.5 w-3.5 shrink-0 text-orange-600" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 10h12l-1.5 5h-9L4 10Z" />
          <circle cx="7.5" cy="7.5" r="1" fill="currentColor" /><circle cx="10.5" cy="6.5" r="1" fill="currentColor" /><circle cx="13" cy="7.8" r="1" fill="currentColor" />
        </svg>
        <span>{name}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
      <svg className="h-3.5 w-3.5 shrink-0 text-slate-500" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
        <rect x="5" y="3" width="10" height="14" rx="2" /><path d="M5 7h10M8 11h4" />
      </svg>
      <span>{name}</span>
    </span>
  );
}

function ShelfCapacityBar({ closing, reorder, uom = "", isLow = false }: { closing: string | number; reorder?: string | number; uom?: string; isLow?: boolean }) {
  const cur = Number(String(closing).replace(/[^0-9.-]/g, "")) || 0;
  const min = Number(String(reorder ?? 0).replace(/[^0-9.-]/g, "")) || 0;
  const cap = Math.max(min * 2.5, cur * 1.25, 100);
  const pct = Math.min(100, Math.max(4, Math.round((cur / cap) * 100)));
  const barColor = isLow || pct <= 25 ? "bg-rose-500" : pct <= 55 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="min-w-[116px]">
      <div className="mb-1 flex items-center justify-between text-[10px] font-medium text-slate-500">
        <span>Shelf {pct}%</span>
        <span>{cur} {uom}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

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

export interface SerializedInvoiceLine {
  id: string;
  skuCode: string;
  itemName: string;
  hsnCode: string;
  qtyPackets: number;
  unitPriceFormatted: string;
  taxableFormatted: string;
  gstRatePct: string;
  cgstFormatted: string;
  sgstFormatted: string;
  igstFormatted: string;
  lineTotalFormatted: string;
}

export interface SerializedInvoice {
  id: string;
  invoiceNumber: string;
  documentType: "TAX_INVOICE" | "CREDIT_NOTE";
  invoiceDate: string;
  linkedInvoiceNumber: string | null;
  customerName: string;
  customerId: string;
  customerGstin: string | null;
  customerStateName: string;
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
  lines: SerializedInvoiceLine[];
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
    customers: Array<{
        id: string;
        name: string;
        stateName: string;
        stateCode: string;
        assignedSalesman: string | null;
    }>;
    stocks: SerializedStockItem[];
    finishedGoods: Array<{
        id: string;
        name: string;
        skuCode: string;
        sellingPriceFormatted: string;
    }>;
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

type WorkspaceTab =
    | "overview"
    | "procurement_production"
    | "sales_gst"
    | "inventory_audit";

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

function defaultTabForRole(role: SerializedUser["role"]): WorkspaceTab {
    if (role === "SALESMAN") return "sales_gst";
    if (role === "PRODUCTION") return "procurement_production";
    return "overview";
}

export function ErpWorkspace(props: Props) {
    const initialUser =
        props.users.find((u) => u.role === "ADMIN") ?? props.users[0];
    const [selectedUserId, setSelectedUserId] = useState<string>(
        initialUser?.id ?? ""
    );
    const [activeTab, setActiveTab] = useState<WorkspaceTab>(
        defaultTabForRole(initialUser?.role ?? "ADMIN")
    );
  const [previewInvoice, setPreviewInvoice] = useState<SerializedInvoice | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [successMsg, setSuccessMsg] = useState<string | null>(null);
    const [isPending, startTransition] = useTransition();

    const activeUser =
        props.users.find((u) => u.id === selectedUserId) ?? props.users[0];
    const role = activeUser?.role ?? "ADMIN";
    const isReadOnly = role === "AUDITOR";
    const canExportAudit =
        role === "AUDITOR" || role === "OWNER" || role === "ADMIN";

    // Live sidebar badge counters
    const pendingOrdersCount = props.orders.filter(
        (o) => o.status === "SUBMITTED" || o.status === "APPROVED"
    ).length;
    const flaggedRunsCount = props.runs.filter((r) => r.yieldFlagged).length;
    const lowStockCount = props.stocks.filter((s) => s.isLowStock).length;

    function handleRoleChange(newUserId: string) {
        setSelectedUserId(newUserId);
        setErrorMsg(null);
        setSuccessMsg(null);
        const nextUser = props.users.find((u) => u.id === newUserId);
        if (nextUser) {
            setActiveTab(defaultTabForRole(nextUser.role));
        }
    }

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
            [
                "Document Number",
                "Type",
                "Customer",
                "Place of Supply",
                "Supply Type",
                "Taxable Value",
                "CGST",
                "SGST",
                "IGST",
                "Grand Total",
            ],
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
            [
                "Entry ID",
                "Timestamp",
                "SKU",
                "Item",
                "Movement",
                "Signed Delta",
                "Total Value",
                "Source",
                "Batch",
            ],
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

    const navItems: Array<{
        id: WorkspaceTab;
        label: string;
        subtitle: string;
        badge?: number;
        badgeTone?: "amber" | "red";
    }> = [
            {
                id: "overview",
                label: "Overview",
                subtitle: "P&L, GST & KPIs",
            },
            {
                id: "procurement_production",
                label: "Procurement & Production",
                subtitle: "Purchases, BOM & Yield",
                badge: flaggedRunsCount > 0 ? flaggedRunsCount : undefined,
                badgeTone: "red",
            },
            {
                id: "sales_gst",
                label: "Sales & GST",
                subtitle: "Orders, Invoices & Cash",
                badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
                badgeTone: "amber",
            },
            {
                id: "inventory_audit",
                label: "Inventory & Audit",
                subtitle: "Stock Ledger & Logs",
                badge: lowStockCount > 0 ? lowStockCount : undefined,
                badgeTone: "red",
            },
        ];

    return (
        <div className="min-h-screen bg-[#fdfbf7] text-slate-900" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22120%22%20height%3D%22120%22%20viewBox%3D%220%200%20120%20120%22%20fill%3D%22none%22%20stroke%3D%22%23b45309%22%20stroke-width%3D%221.2%22%20stroke-opacity%3D%220.07%22%3E%3Crect%20x%3D%2214%22%20y%3D%2218%22%20width%3D%2228%22%20height%3D%2236%22%20rx%3D%224%22%2F%3E%3Cpath%20d%3D%22M20%2018v-4a8%208%200%200%201%2016%200v4%22%2F%3E%3Cpath%20d%3D%22M18%2032h20M22%2042h12%22%2F%3E%3Cpath%20d%3D%22M72%2024h32l-4%2022H76l-4-22Z%22%2F%3E%3Ccircle%20cx%3D%2280%22%20cy%3D%2252%22%20r%3D%223%22%2F%3E%3Ccircle%20cx%3D%2296%22%20cy%3D%2252%22%20r%3D%223%22%2F%3E%3Cpath%20d%3D%22M68%2020h6l2%204%22%2F%3E%3Crect%20x%3D%2218%22%20y%3D%2276%22%20width%3D%2234%22%20height%3D%2226%22%20rx%3D%223%22%2F%3E%3Cpath%20d%3D%22M18%2085h34M26%2076v26M42%2076v26%22%2F%3E%3Cpath%20d%3D%22M78%2074h22v28H78z%22%2F%3E%3Cpath%20d%3D%22M83%2080h12M83%2086h8M83%2094h12%22%2F%3E%3C%2Fsvg%3E")` }}>
            {/* Top Governance & Role Bar */}
            <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3.5 shadow-xs lg:px-6">
                <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600 text-sm font-black text-white">
                            KT
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                                    Kavitha Traditional Foods Pvt. Ltd.
                                </h1>
                                <span className="hidden rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 sm:inline-block">
                                    GSTIN: 33AABCK4412M1Z8
                                </span>
                            </div>
                            <p className="text-xs text-slate-500">
                                Order-to-Audit Manufacturing ERP • Append-Only Stock & Tax Ledger
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {canExportAudit && (
                            <div className="hidden gap-2 sm:flex">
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

                        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                Role:
                            </span>
                            <select
                                value={selectedUserId}
                                onChange={(e) => handleRoleChange(e.target.value)}
                                className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none sm:text-sm"
                            >
                                {props.users.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.fullName} [{u.role}]
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {/* Mobile / Tablet Compact Tab Strip */}
                <nav className="mt-3 flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-2.5 lg:hidden">
                    {navItems.map((item) => {
                        const active = activeTab === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setActiveTab(item.id)}
                                className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${active
                                        ? "bg-slate-900 text-white"
                                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                                    }`}
                            >
                                <span>{item.label}</span>
                                {item.badge !== undefined && (
                                    <span
                                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${item.badgeTone === "red"
                                                ? "bg-red-500 text-white"
                                                : "bg-amber-500 text-white"
                                            }`}
                                    >
                                        {item.badge}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </nav>
            </header>

            {/* Main Two-Column Shell: Left Navigation Sidebar + Focused Workspace */}
            <div className="mx-auto flex max-w-[1440px] gap-6 px-4 py-6 lg:px-6">
                {/* Desktop Left Navigation Sidebar */}
                <aside className="hidden w-64 shrink-0 lg:block">
                    <div className="sticky top-24 space-y-4">
                        <nav className="rounded-xl border border-slate-200 bg-white p-2 shadow-2xs">
                            <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                ERP Modules
                            </div>
                            <div className="space-y-1">
                                {navItems.map((item) => {
                                    const active = activeTab === item.id;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => setActiveTab(item.id)}
                                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left transition ${active
                                                    ? "bg-amber-50 text-amber-950 ring-1 ring-amber-300"
                                                    : "text-slate-700 hover:bg-slate-50"
                                                }`}
                                        >
                                            <div>
                                                <div
                                                    className={`text-sm font-semibold ${active ? "text-amber-900" : "text-slate-900"
                                                        }`}
                                                >
                                                    {item.label}
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    {item.subtitle}
                                                </div>
                                            </div>
                                            {item.badge !== undefined && (
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${item.badgeTone === "red"
                                                            ? "bg-red-100 text-red-700"
                                                            : "bg-amber-100 text-amber-800"
                                                        }`}
                                                >
                                                    {item.badge}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </nav>

                        {/* Active Session & Quick Audit Card */}
                        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-2xs">
                            <div className="font-bold uppercase tracking-wider text-slate-400">
                                Active Session
                            </div>
                            <div className="mt-1.5 font-semibold text-slate-900">
                                {activeUser?.fullName}
                            </div>
                            <div className="text-slate-500">{activeUser?.email}</div>
                            <div className="mt-2 inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                                ROLE: {role}
                            </div>

                            {canExportAudit && (
                                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3">
                                    <button
                                        type="button"
                                        onClick={handleExportGstr1}
                                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                        ↓ Download GSTR-1 Register
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleExportLedger}
                                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                        ↓ Download Stock Ledger
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </aside>

                {/* Focused Active Tab Content */}
                <main className="min-w-0 flex-1 space-y-6">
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
                            Auditor Read-Only Mode: Mutation controls are locked across all tabs. Full immutable stock ledger, variance flags, GST splits, CSV exports, and audit trail are active.
                        </div>
                    )}

                    {/* ============================================================
              TAB 1: OVERVIEW (Executive P&L, GST Summary & Operational Pulse)
             ============================================================ */}
                    {activeTab === "overview" && (
                        <div className="space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900">
                                        Executive & Operational Overview
                                    </h2>
                                    <p className="text-xs text-slate-500">
                                        Real-time P&L, GST liability splits, stock valuation, and action queues
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab("procurement_production")}
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                        Go to Production →
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab("sales_gst")}
                                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                                    >
                                        Go to Sales & GST →
                                    </button>
                                </div>
                            </div>

                            {(role === "ADMIN" || role === "OWNER" || role === "AUDITOR") ? (
                                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                                        <div className="text-xs font-medium text-slate-500">
                                            Net Revenue (Ex-GST)
                                        </div>
                                        <div className="mt-1 text-xl font-bold text-slate-900">
                                            {props.financials.revenueExGst}
                                        </div>
                                        <div className="mt-1 text-xs text-slate-500">
                                            COGS: {props.financials.cogs}
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                                        <div className="text-xs font-medium text-slate-500">
                                            Gross Profit & Margin
                                        </div>
                                        <div className="mt-1 text-xl font-bold text-emerald-700">
                                            {props.financials.grossProfit}
                                        </div>
                                        <div className="mt-1 text-xs font-semibold text-emerald-700">
                                            Margin: {props.financials.grossMarginPct}%
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                                        <div className="text-xs font-medium text-slate-500">
                                            Intra-State GST (TN - 33)
                                        </div>
                                        <div className="mt-1 text-sm font-bold text-slate-900">
                                            CGST: {props.financials.cgst}
                                        </div>
                                        <div className="text-sm font-bold text-slate-900">
                                            SGST: {props.financials.sgst}
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                                        <div className="text-xs font-medium text-slate-500">
                                            Inter-State GST & Scrap
                                        </div>
                                        <div className="mt-1 text-xl font-bold text-indigo-700">
                                            IGST: {props.financials.igst}
                                        </div>
                                        <div className="mt-1 text-xs text-slate-500">
                                            Wastage: {props.financials.wastageCost}
                                        </div>
                                    </div>
                                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                                        <div className="text-xs font-medium text-slate-500">
                                            Closing Inventory Value
                                        </div>
                                        <div className="mt-1 text-xl font-bold text-amber-800">
                                            {props.financials.inventoryValuation}
                                        </div>
                                        <div className="mt-1 text-xs text-slate-500">
                                            Ledger-derived WAC
                                        </div>
                                    </div>
                                </section>
                            ) : (
                                <section className="rounded-xl border border-slate-200 bg-white p-5">
                                    <div className="text-sm font-semibold text-slate-900">
                                        Role Workspace Summary ({role})
                                    </div>
                                    <p className="mt-1 text-xs text-slate-600">
                                        Financial P&L totals are restricted to Admin, Owner, and Auditor roles. Use the left sidebar to manage your operational workflows and inspect live stock balances below.
                                    </p>
                                </section>
                            )}

                            {/* Overview Split: Stock Health Snapshot & Customer Receivables */}
                            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                                    <div className="mb-3 flex items-center justify-between">
                                        <h3 className="text-sm font-bold text-slate-900">
                                            Stock Health Snapshot
                                        </h3>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab("inventory_audit")}
                                            className="text-xs font-semibold text-amber-700 hover:underline"
                                        >
                                            Full Ledger →
                                        </button>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead className="border-b border-slate-200 uppercase text-slate-500">
                                                <tr>
                                                    <th className="py-2 pr-3">Item</th>
                                                    <th className="py-2 pr-3">Balance</th>
                                                    <th className="py-2 pr-3">WAC</th>
                                                    <th className="py-2">Status</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {props.stocks.map((item) => (
                                                    <tr key={item.id}>
                                                        <td className="py-2 pr-3 font-medium">
                                                            <SkuBadge skuCode={item.skuCode} name={item.name} />
                                                        </td>
                                                        <td className="py-2 pr-3 font-semibold">
                                                            {item.closingDisplay} {item.displayUom}
                                                        </td>
                                                        <td className="py-2 pr-3 text-slate-600">
                                                            {item.weightedAvgCostFormatted}
                                                        </td>
                                                        <td className="py-2">
                                                            <div className="space-y-1.5"><ShelfCapacityBar closing={item.closingDisplay} reorder={(item as unknown as { reorderLevel?: string | number }).reorderLevel} uom={item.displayUom} isLow={item.isLowStock} />{item.isLowStock ? (
                                                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                                                    LOW
                                                                </span>
                                                            ) : (
                                                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                                                    OK
                                                                </span>
                                                            )}</div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>

                                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
                                    <div className="mb-3 flex items-center justify-between">
                                        <h3 className="text-sm font-bold text-slate-900">
                                            Customer Receivables
                                        </h3>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab("sales_gst")}
                                            className="text-xs font-semibold text-amber-700 hover:underline"
                                        >
                                            Collect Payments →
                                        </button>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead className="border-b border-slate-200 uppercase text-slate-500">
                                                <tr>
                                                    <th className="py-2 pr-3">Customer</th>
                                                    <th className="py-2 pr-3">Net Billed</th>
                                                    <th className="py-2 pr-3">Paid</th>
                                                    <th className="py-2">Outstanding</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {props.receivables.map((rec) => (
                                                    <tr key={rec.customerId}>
                                                        <td className="py-2 pr-3 font-medium">
                                                            {rec.customerName}
                                                        </td>
                                                        <td className="py-2 pr-3">{rec.billedFormatted}</td>
                                                        <td className="py-2 pr-3 text-emerald-700">
                                                            {rec.paidFormatted}
                                                        </td>
                                                        <td className="py-2 font-bold text-amber-800">
                                                            {rec.outstandingFormatted}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            </div>
                        </div>
                    )}

                    {/* ============================================================
              TAB 2: PROCUREMENT & PRODUCTION
             ============================================================ */}
                    {activeTab === "procurement_production" && (
                        <div className="space-y-6">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900">
                                    Procurement & BOM Production
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Record supplier receipts with automatic Weighted Average Costing and execute multi-pack BOM runs
                                </p>
                            </div>

                            {(role === "PRODUCTION" ||
                                role === "ADMIN" ||
                                role === "OWNER") && (
                                    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                                        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                            <h3 className="mb-4 text-base font-bold text-slate-900">
                                                1. Record Raw Material / Packaging Purchase
                                            </h3>
                                            <form
                                                action={runAction(
                                                    createPurchaseAction,
                                                    "Purchase receipt"
                                                )}
                                                className="space-y-3"
                                            >
                                                <input type="hidden" name="userId" value={activeUser.id} />
                                                <div>
                                                    <label className="block text-xs font-semibold text-slate-600">
                                                        Supplier
                                                    </label>
                                                    <select
                                                        name="supplierId"
                                                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                                    >
                                                        {props.suppliers.map((s) => (
                                                            <option key={s.id} value={s.id}>
                                                                {s.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-semibold text-slate-600">
                                                        Item
                                                    </label>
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
                                                        <label className="block text-xs font-semibold text-slate-600">
                                                            Supplier Invoice Ref
                                                        </label>
                                                        <input
                                                            type="text"
                                                            name="invoiceRef"
                                                            placeholder="SUP-INV-2026-01"
                                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-semibold text-slate-600">
                                                            Batch Code
                                                        </label>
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

                                        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                            <h3 className="mb-4 text-base font-bold text-slate-900">
                                                2. Execute BOM Production Run (Murukku 200 g)
                                            </h3>
                                            <form
                                                action={runAction(
                                                    executeProductionAction,
                                                    "Production run"
                                                )}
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
                                                        <div
                                                            key={rm.itemId}
                                                            className="mb-2 flex items-center justify-between gap-2"
                                                        >
                                                            <input
                                                                type="hidden"
                                                                name="rmItemId"
                                                                value={rm.itemId}
                                                            />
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
                                                        <div
                                                            key={pkg.itemId}
                                                            className="mb-2 grid grid-cols-3 items-center gap-2"
                                                        >
                                                            <input
                                                                type="hidden"
                                                                name="pkgItemId"
                                                                value={pkg.itemId}
                                                            />
                                                            <span className="text-xs font-medium">
                                                                {pkg.name}
                                                            </span>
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
                                                        <label className="block text-xs font-semibold text-slate-600">
                                                            Labour Overhead (₹)
                                                        </label>
                                                        <input
                                                            type="number"
                                                            name="labourRupees"
                                                            defaultValue={1200}
                                                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-xs font-semibold text-slate-600">
                                                            Gas & Power (₹)
                                                        </label>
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

                            {/* Production Runs & Variance History */}
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                <h3 className="mb-4 text-base font-bold text-slate-900">
                                    Production Runs, Variance Flags (±3% Tolerance) & Cost Per Packet
                                </h3>
                                {props.runs.length === 0 ? (
                                    <p className="text-sm text-slate-500">
                                        No production runs recorded yet.
                                    </p>
                                ) : (
                                    <div className="space-y-4">
                                        {props.runs.map((r) => (
                                            <div
                                                key={r.id}
                                                className="rounded-lg border border-slate-200 p-4"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div>
                                                        <span className="font-mono text-xs font-bold">
                                                            {r.runNumber}
                                                        </span>{" "}
                                                        —{" "}
                                                        <span className="font-semibold">
                                                            {r.finishedItemName}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-3 text-xs">
                                                        <span>
                                                            Output: <strong>{r.actualGoodPackets}</strong> /{" "}
                                                            {r.expectedPackets} pkts
                                                        </span>
                                                        <span
                                                            className={`rounded px-2 py-0.5 font-semibold ${r.yieldFlagged
                                                                    ? "bg-red-100 text-red-700"
                                                                    : "bg-emerald-100 text-emerald-700"
                                                                }`}
                                                        >
                                                            Yield Variance: {r.yieldVarianceFormatted}
                                                        </span>
                                                        <span>
                                                            Total Cost:{" "}
                                                            <strong>{r.totalCostFormatted}</strong>
                                                        </span>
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
                                                            <div>
                                                                Planned: {c.plannedDisplay} | Used:{" "}
                                                                {c.actualDisplay}
                                                            </div>
                                                            <div>Wastage: {c.wastageDisplay}</div>
                                                            <div className="mt-1 font-bold">
                                                                Var: {c.varianceFormatted}{" "}
                                                                {c.isFlagged ? "⚠ FLAGGED" : ""}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </section>
                        </div>
                    )}

                    {/* ============================================================
              TAB 3: SALES & GST
             ============================================================ */}
                    {activeTab === "sales_gst" && (
                        <div className="space-y-6">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900">
                                    Sales Orders, GST Invoicing & Collections
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Capture field orders, verify physical stock, generate intra/inter-state GST invoices, dispatch, collect payments, and issue credit notes
                                </p>
                            </div>

                            {(role === "SALESMAN" || role === "ADMIN" || role === "OWNER") && (
                                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                    <h3 className="mb-4 text-base font-bold text-slate-900">
                                        Field Sales Order Submission (Offline-Safe Idempotent Capture)
                                    </h3>
                                    <form
                                        action={runAction(
                                            submitOrderAction,
                                            "Sales order submission"
                                        )}
                                        className="grid grid-cols-1 gap-4 md:grid-cols-4"
                                    >
                                        <input
                                            type="hidden"
                                            name="salesmanId"
                                            value={activeUser.id}
                                        />
                                        <div>
                                            <label className="block text-xs font-semibold text-slate-600">
                                                Customer
                                            </label>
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
                                            <label className="block text-xs font-semibold text-slate-600">
                                                Finished SKU
                                            </label>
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
                                            <label className="block text-xs font-semibold text-slate-600">
                                                Quantity (Packets)
                                            </label>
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

                            {/* Sales Orders & Approval Queue */}
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                <h3 className="mb-4 text-base font-bold text-slate-900">
                                    Sales Orders & Approval Queue
                                </h3>
                                {props.orders.length === 0 ? (
                                    <p className="text-sm text-slate-500">
                                        No sales orders submitted yet.
                                    </p>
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
                                                        <td className="py-2.5 pr-4 font-mono text-xs font-semibold">
                                                            {ord.orderNumber}
                                                        </td>
                                                        <td className="py-2.5 pr-4">
                                                            <div className="font-medium">
                                                                {ord.customerName}
                                                            </div>
                                                            <div className="text-xs text-slate-500">
                                                                {ord.stateName} ({ord.stateCode}) —{" "}
                                                                {ord.stateCode === "33"
                                                                    ? "Intra-State CGST+SGST"
                                                                    : "Inter-State IGST"}
                                                            </div>
                                                        </td>
                                                        <td className="py-2.5 pr-4 text-xs">
                                                            {ord.linesSummary}
                                                        </td>
                                                        <td className="py-2.5 pr-4 font-semibold">
                                                            {ord.totalFormatted}
                                                        </td>
                                                        <td className="py-2.5 pr-4">
                                                            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                                                                {ord.status}
                                                            </span>
                                                        </td>
                                                        <td className="py-2.5">
                                                            {!isReadOnly &&
                                                                (role === "ADMIN" || role === "OWNER") &&
                                                                ord.status === "SUBMITTED" && (
                                                                    <div className="flex gap-2">
                                                                        <form
                                                                            action={runAction(
                                                                                reviewOrderAction,
                                                                                "Order approval"
                                                                            )}
                                                                        >
                                                                            <input
                                                                                type="hidden"
                                                                                name="reviewerId"
                                                                                value={activeUser.id}
                                                                            />
                                                                            <input
                                                                                type="hidden"
                                                                                name="salesOrderId"
                                                                                value={ord.id}
                                                                            />
                                                                            <input
                                                                                type="hidden"
                                                                                name="decision"
                                                                                value="APPROVE"
                                                                            />
                                                                            <button className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700">
                                                                                Verify Stock & Approve
                                                                            </button>
                                                                        </form>
                                                                        <form
                                                                            action={runAction(
                                                                                reviewOrderAction,
                                                                                "Order rejection"
                                                                            )}
                                                                        >
                                                                            <input
                                                                                type="hidden"
                                                                                name="reviewerId"
                                                                                value={activeUser.id}
                                                                            />
                                                                            <input
                                                                                type="hidden"
                                                                                name="salesOrderId"
                                                                                value={ord.id}
                                                                            />
                                                                            <input
                                                                                type="hidden"
                                                                                name="decision"
                                                                                value="REJECT"
                                                                            />
                                                                            <input
                                                                                type="hidden"
                                                                                name="rejectionReason"
                                                                                value="Insufficient stock or credit hold"
                                                                            />
                                                                            <button className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700">
                                                                                Reject
                                                                            </button>
                                                                        </form>
                                                                    </div>
                                                                )}
                                                            {!isReadOnly &&
                                                                (role === "ADMIN" || role === "OWNER") &&
                                                                ord.status === "APPROVED" && (
                                                                    <form
                                                                        action={runAction(
                                                                            generateInvoiceAction,
                                                                            "GST invoice generation"
                                                                        )}
                                                                    >
                                                                        <input
                                                                            type="hidden"
                                                                            name="userId"
                                                                            value={activeUser.id}
                                                                        />
                                                                        <input
                                                                            type="hidden"
                                                                            name="salesOrderId"
                                                                            value={ord.id}
                                                                        />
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

                            {/* GST Invoices, Credit Notes, Dispatch & Payment Receipts */}
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-base font-bold text-slate-900">
                                        GST Tax Invoices, Credit Notes, Dispatch & Collections
                                    </h3>
                                    {canExportAudit && (
                                        <button
                                            type="button"
                                            onClick={handleExportGstr1}
                                            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                        >
                                            Export GSTR-1 CSV
                                        </button>
                                    )}
                                </div>
                                {props.invoices.length === 0 ? (
                                    <p className="text-sm text-slate-500">
                                        No GST documents posted yet.
                                    </p>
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
                                                    const isCreditNote =
                                                        inv.documentType === "CREDIT_NOTE";
                                                    return (
                                                        <tr
                                                            key={inv.id}
                                                            className={isCreditNote ? "bg-rose-50/60" : ""}
                                                        >
                                                            <td className="py-2.5 pr-4 font-mono text-xs font-semibold">
                                                                <div>{inv.invoiceNumber}</div>
                                                                <span
                                                                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${isCreditNote
                                                                            ? "bg-rose-100 text-rose-800"
                                                                            : "bg-slate-100 text-slate-700"
                                                                        }`}
                                                                >
                                                                    {isCreditNote
                                                                        ? "CREDIT NOTE (-)"
                                                                        : "TAX INVOICE"}
                                                                </span>
                                                            </td>
                                                            <td className="py-2.5 pr-4">
                                                                {inv.customerName}
                                                            </td>
                                                            <td className="py-2.5 pr-4">
                                                                {inv.taxableFormatted}
                                                            </td>
                                                            <td className="py-2.5 pr-4">
                                                                {inv.cgstFormatted}
                                                            </td>
                                                            <td className="py-2.5 pr-4">
                                                                {inv.sgstFormatted}
                                                            </td>
                                                            <td className="py-2.5 pr-4">
                                                                {inv.igstFormatted}
                                                            </td>
                                                            <td className="py-2.5 pr-4 font-bold">
                                                                {inv.grandTotalFormatted}
                                                            </td>
                                                            <td className="py-2.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewInvoice(inv)}
                                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                                  >
                                    View / Print
                                  </button>

                                  {isCreditNote ? (
                                    <span className="text-xs font-medium text-rose-700">
                                      Stock restored ({inv.totalPackets} pkts) &
                                      GST reversed
                                    </span>
                                  ) : (
                                    <>
                                      {inv.isDispatched ? (
                                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                                          Dispatched ({inv.dispatchNumber})
                                        </span>
                                      ) : (
                                        !isReadOnly &&
                                        (role === "ADMIN" ||
                                          role === "OWNER") && (
                                          <form
                                            action={runAction(
                                              dispatchInvoiceAction,
                                              "Dispatch"
                                            )}
                                          >
                                            <input
                                              type="hidden"
                                              name="userId"
                                              value={activeUser.id}
                                            />
                                            <input
                                              type="hidden"
                                              name="invoiceId"
                                              value={inv.id}
                                            />
                                            <input
                                              type="hidden"
                                              name="vehicleNumber"
                                              value="TN-45-BZ-4190"
                                            />
                                            <button className="rounded bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700">
                                              Dispatch & Deduct Stock
                                            </button>
                                          </form>
                                        )
                                      )}

                                      {!isReadOnly &&
                                        (role === "ADMIN" ||
                                          role === "OWNER") && (
                                          <form
                                            action={runAction(
                                              recordPaymentAction,
                                              "Payment receipt"
                                            )}
                                            className="flex items-center gap-1"
                                          >
                                            <input
                                              type="hidden"
                                              name="userId"
                                              value={activeUser.id}
                                            />
                                            <input
                                              type="hidden"
                                              name="customerId"
                                              value={inv.customerId}
                                            />
                                            <input
                                              type="hidden"
                                              name="invoiceId"
                                              value={inv.id}
                                            />
                                            <input
                                              type="number"
                                              step="0.01"
                                              name="amountRupees"
                                              placeholder="? Pay"
                                              required
                                              className="w-20 rounded border border-slate-300 px-2 py-1 text-xs"
                                            />
                                            <select
                                              name="paymentMode"
                                              className="rounded border border-slate-300 px-1.5 py-1 text-xs"
                                            >
                                              <option value="UPI">UPI</option>
                                              <option value="NEFT_RTGS">
                                                NEFT
                                              </option>
                                              <option value="CASH">CASH</option>
                                              <option value="CHEQUE">
                                                CHEQUE
                                              </option>
                                            </select>
                                            <button className="rounded bg-slate-800 px-2 py-1 text-xs font-semibold text-white hover:bg-slate-700">
                                              Collect
                                            </button>
                                          </form>
                                        )}

                                      {!isReadOnly &&
                                        inv.isDispatched &&
                                        (role === "ADMIN" ||
                                          role === "OWNER") && (
                                          <form
                                            action={runAction(
                                              issueCreditNoteAction,
                                              "Sales return & Credit Note"
                                            )}
                                            className="flex items-center gap-1"
                                          >
                                            <input
                                              type="hidden"
                                              name="userId"
                                              value={activeUser.id}
                                            />
                                            <input
                                              type="hidden"
                                              name="originalInvoiceId"
                                              value={inv.id}
                                            />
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
                                    </>
                                  )}
                                </div>
                              </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </section>

                            {/* Customer Receivables */}
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                <h3 className="mb-4 text-base font-bold text-slate-900">
                                    Customer Receivables Ledger
                                </h3>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                                            <tr>
                                                <th className="py-2 pr-4">Customer</th>
                                                <th className="py-2 pr-4">State</th>
                                                <th className="py-2 pr-4">GSTIN</th>
                                                <th className="py-2 pr-4">Net Billed</th>
                                                <th className="py-2 pr-4">Collected</th>
                                                <th className="py-2">Outstanding</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {props.receivables.map((rec) => (
                                                <tr key={rec.customerId}>
                                                    <td className="py-2.5 pr-4 font-medium">
                                                        {rec.customerName}
                                                    </td>
                                                    <td className="py-2.5 pr-4 text-xs text-slate-500">
                                                        {rec.stateName}
                                                    </td>
                                                    <td className="py-2.5 pr-4 font-mono text-xs">
                                                        {rec.gstin ?? "Unregistered"}
                                                    </td>
                                                    <td className="py-2.5 pr-4">{rec.billedFormatted}</td>
                                                    <td className="py-2.5 pr-4 text-emerald-700">
                                                        {rec.paidFormatted}
                                                    </td>
                                                    <td className="py-2.5 font-bold text-amber-800">
                                                        {rec.outstandingFormatted}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        </div>
                    )}

                    {/* ============================================================
              TAB 4: INVENTORY & AUDIT
             ============================================================ */}
                    {activeTab === "inventory_audit" && (
                        <div className="space-y-6">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900">
                                        Inventory Balances & Immutable Audit Trail
                                    </h2>
                                    <p className="text-xs text-slate-500">
                                        All stock balances are dynamically summed from append-only ledger entries
                                    </p>
                                </div>
                                {canExportAudit && (
                                    <button
                                        type="button"
                                        onClick={handleExportLedger}
                                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                        Export Stock Ledger CSV
                                    </button>
                                )}
                            </div>

                            {/* Live Ledger-Derived Stock Summary */}
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                <div className="mb-4 flex items-center justify-between">
                                    <h3 className="text-base font-bold text-slate-900">
                                        Live Inventory Balances (Derived from Immutable Stock Ledger)
                                    </h3>
                                    <span className="font-mono text-xs text-slate-500">
                                        SUM(qty_delta_base)
                                    </span>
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
                                                    <td className="py-2.5 pr-4 font-mono text-xs">
                                                        {item.skuCode}
                                                    </td>
                                                    <td className="py-2.5 pr-4 font-medium">
                                                        <SkuBadge skuCode={item.skuCode} name={item.name} />
                                                    </td>
                                                    <td className="py-2.5 pr-4 text-xs text-slate-500">
                                                        {item.itemType}
                                                    </td>
                                                    <td className="py-2.5 pr-4 font-semibold">
                                                        {item.closingDisplay} {item.displayUom} (
                                                        {item.closingBase} {item.baseUom})
                                                    </td>
                                                    <td className="py-2.5 pr-4">
                                                        {item.weightedAvgCostFormatted}
                                                    </td>
                                                    <td className="py-2.5">
                                                        <div className="space-y-1.5"><ShelfCapacityBar closing={item.closingDisplay} reorder={(item as unknown as { reorderLevel?: string | number }).reorderLevel} uom={item.displayUom} isLow={item.isLowStock} />{item.isLowStock ? (
                                                            <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                                                                LOW STOCK
                                                            </span>
                                                        ) : (
                                                            <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                                                                HEALTHY
                                                            </span>
                                                        )}</div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            {/* Immutable Stock Ledger */}
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                <h3 className="mb-4 text-base font-bold text-slate-900">
                                    Immutable Stock Ledger (Append-Only Audit Log)
                                </h3>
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
                                                    <td className="py-2 pr-3 font-semibold">
                                                        {row.movementType}
                                                    </td>
                                                    <td className="py-2 pr-3">
                                                        {row.skuCode} — {row.itemName}
                                                    </td>
                                                    <td className="py-2 pr-3 font-mono font-bold">
                                                        {row.qtyDeltaDisplay}
                                                    </td>
                                                    <td className="py-2 pr-3">
                                                        {row.totalValueFormatted}
                                                    </td>
                                                    <td className="py-2 pr-3">{row.sourceType}</td>
                                                    <td className="py-2">{row.batchCode ?? "-"}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>

                            {/* Immutable Audit Trail */}
                            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs">
                                <h3 className="mb-4 text-base font-bold text-slate-900">
                                    Immutable Audit Trail (Recent 25 Governance Events)
                                </h3>
                                <div className="max-h-80 space-y-2 overflow-y-auto text-xs">
                                    {props.auditLogs.map((log) => (
                                        <div
                                            key={log.id}
                                            className="rounded border border-slate-100 bg-slate-50 p-2.5"
                                        >
                                            <div className="flex justify-between font-semibold">
                                                <span>
                                                    [{log.action}] {log.entityTable} #{log.entityId}
                                                </span>
                                                <span className="text-slate-500">
                                                    {log.actorName} ({log.actorRole})
                                                </span>
                                            </div>
                                            <div className="mt-1 font-mono text-[11px] text-slate-600">
                                                {log.summary}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        </div>
                    )}
                        </main>
      </div>

      {/* Printable Indian GST Tax Invoice / Credit Note Modal */}
      {previewInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setPreviewInvoice(null)}
        >
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #printable-gst-invoice,
              #printable-gst-invoice * {
                visibility: visible !important;
              }
              #printable-gst-invoice {
                position: fixed !important;
                inset: 0 !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 !important;
                padding: 24px !important;
                box-shadow: none !important;
                border: none !important;
                background: #ffffff !important;
              }
              .no-print {
                display: none !important;
              }
            }
          `}</style>

          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-300 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-3.5">
              <div className="flex items-center gap-2">
                <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
                  GST DOCUMENT PREVIEW
                </span>
                <span className="font-mono text-xs font-semibold text-slate-600">
                  {previewInvoice.invoiceNumber}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInvoice(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Close
                </button>
              </div>
            </div>

            <div id="printable-gst-invoice" className="p-8 text-slate-900">
              <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-amber-800">
                    {previewInvoice.documentType === "CREDIT_NOTE"
                      ? "GST CREDIT NOTE (SECTION 34)"
                      : "TAX INVOICE (RULE 46 CGST RULES)"}
                  </div>
                  <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900">
                    Kavitha Traditional Foods Pvt. Ltd.
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Traditional Snack Manufacturing Division ? Tiruchirappalli, Tamil Nadu
                  </p>
                  <div className="mt-2 flex flex-wrap gap-4 text-xs">
                    <span>
                      <strong>Supplier GSTIN:</strong>{" "}
                      <span className="font-mono">33AABCK4412M1Z8</span>
                    </span>
                    <span>
                      <strong>Origin State:</strong> Tamil Nadu (Code: 33)
                    </span>
                  </div>
                </div>

                <div className="text-right text-xs">
                  <div className="rounded border border-slate-300 bg-slate-50 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Document Number
                    </div>
                    <div className="font-mono text-sm font-bold text-slate-900">
                      {previewInvoice.invoiceNumber}
                    </div>
                    <div className="mt-1.5 text-slate-600">
                      <strong>Date:</strong> {previewInvoice.invoiceDate}
                    </div>
                    {previewInvoice.linkedInvoiceNumber && (
                      <div className="mt-0.5 text-rose-700">
                        <strong>Orig. Invoice:</strong>{" "}
                        <span className="font-mono">
                          {previewInvoice.linkedInvoiceNumber}
                        </span>
                      </div>
                    )}
                    <div className="mt-0.5 text-slate-600">
                      <strong>Dispatch:</strong>{" "}
                      {previewInvoice.dispatchNumber ?? "Pending Dispatch"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 rounded-lg border border-slate-300 bg-slate-50/60 p-4 text-xs sm:grid-cols-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Details of Receiver (Billed To)
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900">
                    {previewInvoice.customerName}
                  </div>
                  <div className="mt-1 text-slate-700">
                    <strong>Customer GSTIN:</strong>{" "}
                    <span className="font-mono">
                      {previewInvoice.customerGstin ?? "Unregistered (B2C)"}
                    </span>
                  </div>
                </div>

                <div className="sm:border-l sm:border-slate-200 sm:pl-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Place of Supply & Tax Treatment
                  </div>
                  <div className="mt-1 font-semibold text-slate-900">
                    {previewInvoice.customerStateName} (State Code:{" "}
                    {previewInvoice.stateCode})
                  </div>
                  <div className="mt-1 text-slate-700">
                    <strong>Supply Type:</strong>{" "}
                    {previewInvoice.isInterstate
                      ? "Inter-State Supply (IGST Applicable)"
                      : "Intra-State Supply (CGST + SGST Applicable)"}
                  </div>
                  <div className="mt-0.5 text-slate-600">
                    <strong>Reverse Charge:</strong> No
                  </div>
                </div>
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full border-collapse border border-slate-300 text-left text-xs">
                  <thead className="bg-slate-100 text-[11px] uppercase text-slate-700">
                    <tr>
                      <th className="border border-slate-300 px-2.5 py-2">#</th>
                      <th className="border border-slate-300 px-2.5 py-2">
                        Description of Goods (SKU)
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2">
                        HSN Code
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-right">
                        Qty (Pkts)
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-right">
                        Rate / Pkt
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-right">
                        Taxable Val
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-right">
                        GST %
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-right">
                        CGST
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-right">
                        SGST
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-right">
                        IGST
                      </th>
                      <th className="border border-slate-300 px-2.5 py-2 text-right">
                        Line Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewInvoice.lines.map((line, index) => (
                      <tr key={line.id}>
                        <td className="border border-slate-300 px-2.5 py-2">
                          {index + 1}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2">
                          <div className="font-semibold text-slate-900">
                            {line.itemName}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500">
                            {line.skuCode}
                          </div>
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 font-mono">
                          {line.hsnCode}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-right font-semibold">
                          {line.qtyPackets}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-right">
                          {line.unitPriceFormatted}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-right">
                          {line.taxableFormatted}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-right">
                          {line.gstRatePct}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-right">
                          {line.cgstFormatted}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-right">
                          {line.sgstFormatted}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-right">
                          {line.igstFormatted}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-right font-bold">
                          {line.lineTotalFormatted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div className="flex flex-col justify-between text-xs text-slate-600">
                  <div>
                    <div className="font-bold text-slate-800">
                      Declaration & Audit Verification
                    </div>
                    <p className="mt-1 leading-relaxed">
                      Certified that the particulars given above are true and correct, and the amount indicated represents the price actually charged.
                    </p>
                  </div>
                  <div className="mt-6 border-t border-slate-300 pt-2">
                    <div className="font-bold text-slate-900">
                      For Kavitha Traditional Foods Pvt. Ltd.
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Authorized Signatory ? Ledger Record #{previewInvoice.id}
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-300 bg-slate-50 p-4 text-xs">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">Total Taxable Value</span>
                    <span className="font-semibold">
                      {previewInvoice.taxableFormatted}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">Add: CGST (Intra-State)</span>
                    <span className="font-semibold">
                      {previewInvoice.cgstFormatted}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">Add: SGST (Intra-State)</span>
                    <span className="font-semibold">
                      {previewInvoice.sgstFormatted}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">Add: IGST (Inter-State)</span>
                    <span className="font-semibold">
                      {previewInvoice.igstFormatted}
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between border-t-2 border-slate-900 pt-2 text-sm font-black text-slate-900">
                    <span>
                      {previewInvoice.documentType === "CREDIT_NOTE"
                        ? "Total Credit Note Value"
                        : "Grand Total (Incl. GST)"}
                    </span>
                    <span>{previewInvoice.grandTotalFormatted}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
