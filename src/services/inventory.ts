import { Prisma } from "@prisma/client";
import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { toDisplayQty } from "@/lib/math";

type TxClient = Prisma.TransactionClient | typeof prisma;

/** Derive exact closing stock in canonical base units (G, ML, PCS) from stock_ledger */
export async function getItemStockBase(
    itemId: bigint,
    db: TxClient = prisma
): Promise<Decimal> {
    const agg = await db.stockLedger.aggregate({
        where: { itemId },
        _sum: { qtyDeltaBase: true },
    });
    return new Decimal(agg._sum.qtyDeltaBase?.toString() ?? "0");
}

/** Fetch all active items with their live ledger balances in both base and display units */
export async function getAllStockSummaries(db: TxClient = prisma) {
    const items = await db.item.findMany({
        where: { isActive: true },
        orderBy: [{ itemType: "asc" }, { skuCode: "asc" }],
    });

    const grouped = await db.stockLedger.groupBy({
        by: ["itemId"],
        _sum: { qtyDeltaBase: true },
    });

    const balanceMap = new Map<string, Decimal>();
    for (const row of grouped) {
        balanceMap.set(
            row.itemId.toString(),
            new Decimal(row._sum.qtyDeltaBase?.toString() ?? "0")
        );
    }

    return items.map((item) => {
        const closingBase = balanceMap.get(item.id.toString()) ?? new Decimal(0);
        const closingDisplay = toDisplayQty(
            closingBase,
            item.uomToBaseFactor.toString()
        );
        const isLowStock = closingBase.lte(item.reorderLevelBase.toString());

        return {
            ...item,
            closingBase,
            closingDisplay,
            isLowStock,
        };
    });
}