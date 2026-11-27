import { Prisma } from "@prisma/client";
import Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import {
    calcVarianceBps,
    calcWeightedAvgCostPaise,
    toBaseQty,
} from "@/lib/math";
import { getItemStockBase } from "./inventory";

export interface RawMaterialInput {
    itemId: bigint;
    actualDisplayQty: Decimal.Value; // e.g., 40 kg flour, 10.5 L oil, 1.2 kg spice
}

export interface PackagingInput {
    itemId: bigint;
    actualUsedDisplayQty: Decimal.Value; // e.g., 188 pouches, 9 cartons
    wastageDisplayQty: Decimal.Value; // e.g., 6 damaged pouches
}

export interface OverheadInput {
    overheadType: "LABOUR" | "GAS_POWER" | "OTHER";
    description?: string;
    amountRupees: Decimal.Value; // e.g., 1200, 600
}

export async function executeProductionRun(params: {
    finishedItemId: bigint;
    runDate: Date;
    expectedPackets: number; // e.g., 200
    actualGoodPackets: number; // e.g., 188
    rawMaterials: RawMaterialInput[];
    packaging: PackagingInput[];
    overheads: OverheadInput[];
    batchCode?: string;
    expiryDate?: Date;
    createdBy: bigint;
}) {
    if (params.actualGoodPackets <= 0) {
        throw new Error("Actual good packets produced must be greater than zero.");
    }

    return prisma.$transaction(async (tx) => {
        const finishedItem = await tx.item.findUniqueOrThrow({
            where: { id: params.finishedItemId },
            include: {
                recipe: { include: { recipeLines: true } },
                finishedPackaging: true,
            },
        });

        if (!finishedItem.recipe || !finishedItem.netWeightG) {
            throw new Error("Selected item does not have an assigned BOM recipe.");
        }

        const recipe = finishedItem.recipe;
        const toleranceBps = recipe.varianceToleranceBps; // 300 bps = 3.00%

        // Multi-pack BOM scaling: (expectedPackets * packWeightG) / standardBatchYieldG
        const totalPlannedWeightG = new Decimal(params.expectedPackets).mul(
            finishedItem.netWeightG.toString()
        );
        const batchMultiplier = totalPlannedWeightG
            .div(recipe.standardBatchYieldG.toString())
            .toDecimalPlaces(4);

        // Yield variance: (188 - 200) / 200 = -600 bps (-6.00%)
        const yieldVarianceBps = calcVarianceBps(
            params.actualGoodPackets,
            params.expectedPackets
        );
        const yieldFlagged = Math.abs(yieldVarianceBps) > toleranceBps;

        let rmCostPaise = 0n;
        let pkgCostPaise = 0n;

        const consumptionRows: Array<{
            itemId: bigint;
            isPackaging: boolean;
            plannedQtyBase: Decimal;
            actualUsedBase: Decimal;
            wastageQtyBase: Decimal;
            varianceBps: number;
            isFlagged: boolean;
            unitCostPaise: Decimal;
            totalCostPaise: bigint;
        }> = [];

        // 1. Process Raw Materials
        const recipeMap = new Map(
            recipe.recipeLines.map((rl) => [
                rl.rawItemId.toString(),
                new Decimal(rl.stdQtyBase.toString()),
            ])
        );

        for (const rmInput of params.rawMaterials) {
            const item = await tx.item.findUniqueOrThrow({
                where: { id: rmInput.itemId },
            });
            const actualUsedBase = toBaseQty(
                rmInput.actualDisplayQty,
                item.uomToBaseFactor.toString()
            );

            const availableBase = await getItemStockBase(item.id, tx);
            if (availableBase.lt(actualUsedBase)) {
                throw new Error(
                    `Insufficient stock for ${item.name}. Available: ${availableBase.toFixed(2)} ${item.baseUom}`
                );
            }

            const stdBatchQty = recipeMap.get(item.id.toString()) ?? new Decimal(0);
            const plannedQtyBase = stdBatchQty.mul(batchMultiplier);
            const varianceBps = calcVarianceBps(actualUsedBase, plannedQtyBase);
            const isFlagged = Math.abs(varianceBps) > toleranceBps;

            const unitCostPaise = new Decimal(item.weightedAvgCostPaise.toString());
            const costDec = actualUsedBase
                .mul(unitCostPaise)
                .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
            const totalCostPaise = BigInt(costDec.toFixed(0));
            rmCostPaise += totalCostPaise;

            consumptionRows.push({
                itemId: item.id,
                isPackaging: false,
                plannedQtyBase,
                actualUsedBase,
                wastageQtyBase: new Decimal(0),
                varianceBps,
                isFlagged,
                unitCostPaise,
                totalCostPaise,
            });
        }

        // 2. Process Packaging Materials (Good Used + Damaged Wastage)
        const pkgMap = new Map(
            finishedItem.finishedPackaging.map((pl) => [
                pl.packagingItemId.toString(),
                new Decimal(pl.qtyPerPacketBase.toString()),
            ])
        );

        for (const pkgInput of params.packaging) {
            const item = await tx.item.findUniqueOrThrow({
                where: { id: pkgInput.itemId },
            });
            const factor = item.uomToBaseFactor.toString();
            const actualUsedBase = toBaseQty(pkgInput.actualUsedDisplayQty, factor);
            const wastageQtyBase = toBaseQty(pkgInput.wastageDisplayQty, factor);
            const totalOutflowBase = actualUsedBase.plus(wastageQtyBase);

            const availableBase = await getItemStockBase(item.id, tx);
            if (availableBase.lt(totalOutflowBase)) {
                throw new Error(
                    `Insufficient packaging stock for ${item.name}. Available: ${availableBase.toFixed(0)} ${item.baseUom}`
                );
            }

            const perPacketQty = pkgMap.get(item.id.toString()) ?? new Decimal(0);
            const plannedQtyBase = perPacketQty.mul(params.expectedPackets);
            const varianceBps = calcVarianceBps(totalOutflowBase, plannedQtyBase);
            const isFlagged = Math.abs(varianceBps) > toleranceBps;

            const unitCostPaise = new Decimal(item.weightedAvgCostPaise.toString());
            const costDec = totalOutflowBase
                .mul(unitCostPaise)
                .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
            const totalCostPaise = BigInt(costDec.toFixed(0));
            pkgCostPaise += totalCostPaise;

            consumptionRows.push({
                itemId: item.id,
                isPackaging: true,
                plannedQtyBase,
                actualUsedBase,
                wastageQtyBase,
                varianceBps,
                isFlagged,
                unitCostPaise,
                totalCostPaise,
            });
        }

        // 3. Process Direct Overheads (Labour, Gas/Power)
        const overheadRows = params.overheads.map((oh) => {
            const amountDec = new Decimal(oh.amountRupees)
                .mul(100)
                .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
            return {
                overheadType: oh.overheadType,
                description: oh.description ?? null,
                amountPaise: BigInt(amountDec.toFixed(0)),
            };
        });

        const overheadCostPaise = overheadRows.reduce(
            (sum, row) => sum + row.amountPaise,
            0n
        );

        const totalRunCostPaise = rmCostPaise + pkgCostPaise + overheadCostPaise;
        const costPerPacketDec = new Decimal(totalRunCostPaise.toString())
            .div(params.actualGoodPackets)
            .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
        const costPerPacketPaise = BigInt(costPerPacketDec.toFixed(0));

        // 4. Create Production Run Record
        const runCount = await tx.productionRun.count();
        const runNumber = `RUN/${new Date().getFullYear()}/${String(runCount + 1).padStart(4, "0")}`;

        const run = await tx.productionRun.create({
            data: {
                runNumber,
                finishedItemId: finishedItem.id,
                runDate: params.runDate,
                batchMultiplier: new Prisma.Decimal(batchMultiplier.toFixed(4)),
                expectedPackets: params.expectedPackets,
                actualGoodPackets: params.actualGoodPackets,
                yieldVarianceBps,
                yieldFlagged,
                rmCostPaise,
                pkgCostPaise,
                overheadCostPaise,
                totalRunCostPaise,
                costPerPacketPaise,
                batchCode: params.batchCode ?? `BATCH-${runCount + 1}`,
                expiryDate: params.expiryDate ?? null,
                createdBy: params.createdBy,
                consumptions: {
                    create: consumptionRows.map((c) => ({
                        itemId: c.itemId,
                        plannedQtyBase: new Prisma.Decimal(c.plannedQtyBase.toFixed(4)),
                        actualUsedBase: new Prisma.Decimal(c.actualUsedBase.toFixed(4)),
                        wastageQtyBase: new Prisma.Decimal(c.wastageQtyBase.toFixed(4)),
                        varianceBps: c.varianceBps,
                        isFlagged: c.isFlagged,
                        unitCostPaise: new Prisma.Decimal(c.unitCostPaise.toFixed(4)),
                        totalCostPaise: c.totalCostPaise,
                    })),
                },
                overheads: {
                    create: overheadRows,
                },
            },
            include: {
                consumptions: { include: { item: true } },
                overheads: true,
            },
        });

        // 5. Post Outflows to StockLedger
        for (const c of consumptionRows) {
            if (!c.isPackaging) {
                await tx.stockLedger.create({
                    data: {
                        itemId: c.itemId,
                        movementType: "PROD_RM_ISSUE",
                        qtyDeltaBase: new Prisma.Decimal(c.actualUsedBase.neg().toFixed(4)),
                        unitCostPaise: new Prisma.Decimal(c.unitCostPaise.toFixed(4)),
                        totalValuePaise: c.totalCostPaise,
                        sourceType: "PRODUCTION_RUN",
                        sourceId: run.id,
                        createdBy: params.createdBy,
                    },
                });
            } else {
                const goodValDec = c.actualUsedBase
                    .mul(c.unitCostPaise)
                    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
                await tx.stockLedger.create({
                    data: {
                        itemId: c.itemId,
                        movementType: "PROD_PKG_ISSUE",
                        qtyDeltaBase: new Prisma.Decimal(c.actualUsedBase.neg().toFixed(4)),
                        unitCostPaise: new Prisma.Decimal(c.unitCostPaise.toFixed(4)),
                        totalValuePaise: BigInt(goodValDec.toFixed(0)),
                        sourceType: "PRODUCTION_RUN",
                        sourceId: run.id,
                        createdBy: params.createdBy,
                    },
                });

                if (c.wastageQtyBase.gt(0)) {
                    const wasteValDec = c.wastageQtyBase
                        .mul(c.unitCostPaise)
                        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
                    await tx.stockLedger.create({
                        data: {
                            itemId: c.itemId,
                            movementType: "PROD_PKG_WASTAGE",
                            qtyDeltaBase: new Prisma.Decimal(
                                c.wastageQtyBase.neg().toFixed(4)
                            ),
                            unitCostPaise: new Prisma.Decimal(c.unitCostPaise.toFixed(4)),
                            totalValuePaise: BigInt(wasteValDec.toFixed(0)),
                            sourceType: "PRODUCTION_RUN",
                            sourceId: run.id,
                            createdBy: params.createdBy,
                        },
                    });
                }
            }
        }

        // 6. Update Finished Good Weighted Average Cost & Post Output to StockLedger
        const existingFgQty = await getItemStockBase(finishedItem.id, tx);
        const newFgAvgCostPaise = calcWeightedAvgCostPaise(
            existingFgQty,
            finishedItem.weightedAvgCostPaise.toString(),
            params.actualGoodPackets,
            costPerPacketPaise.toString()
        );

        await tx.item.update({
            where: { id: finishedItem.id },
            data: {
                weightedAvgCostPaise: new Prisma.Decimal(
                    newFgAvgCostPaise.toFixed(4)
                ),
            },
        });

        await tx.stockLedger.create({
            data: {
                itemId: finishedItem.id,
                movementType: "PROD_FG_OUTPUT",
                qtyDeltaBase: new Prisma.Decimal(params.actualGoodPackets),
                unitCostPaise: new Prisma.Decimal(costPerPacketPaise.toString()),
                totalValuePaise: totalRunCostPaise,
                sourceType: "PRODUCTION_RUN",
                sourceId: run.id,
                batchCode: run.batchCode,
                expiryDate: run.expiryDate,
                createdBy: params.createdBy,
            },
        });

        await tx.auditLog.create({
            data: {
                entityTable: "production_runs",
                entityId: run.id,
                action: "CREATE",
                newData: {
                    runNumber,
                    actualGoodPackets: params.actualGoodPackets,
                    costPerPacketPaise: costPerPacketPaise.toString(),
                },
                changedBy: params.createdBy,
            },
        });

        return run;
    });
}