import Decimal from "decimal.js";

// Configure high precision for manufacturing & tax math
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

/** Convert display quantity (e.g., 40 kg) to canonical base quantity (40000 G) */
export function toBaseQty(
    displayQty: Decimal.Value,
    uomToBaseFactor: Decimal.Value
): Decimal {
    return new Decimal(displayQty).mul(new Decimal(uomToBaseFactor));
}

/** Convert canonical base quantity (e.g., 19500 ML) to display quantity (19.5 L) */
export function toDisplayQty(
    baseQty: Decimal.Value,
    uomToBaseFactor: Decimal.Value
): Decimal {
    return new Decimal(baseQty).div(new Decimal(uomToBaseFactor));
}

/** Format integer paise (BigInt) as Indian Rupees, e.g., 787500n -> "₹7,875.00" */
export function formatPaise(paise: bigint | number | string): string {
    const value = new Decimal(paise.toString()).div(100);
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value.toNumber());
}

/**
 * Compute percentage variance in basis points (1% = 100 bps).
 * Example: actual 188 vs planned 200 -> -600 bps (-6.00%)
 */
export function calcVarianceBps(
    actual: Decimal.Value,
    planned: Decimal.Value
): number {
    const plan = new Decimal(planned);
    if (plan.isZero()) return 0;
    return new Decimal(actual)
        .minus(plan)
        .div(plan)
        .mul(10000)
        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
        .toNumber();
}

/** Format basis points as signed percentage string, e.g., -600 -> "-6.00%" */
export function formatBps(bps: number): string {
    const pct = new Decimal(bps).div(100).toFixed(2);
    return bps > 0 ? `+${pct}%` : `${pct}%`;
}

/**
 * Compute new Weighted Average Cost (paise per 1 base_uom) after a purchase receipt.
 * Example: 100,000 G @ 4.2 paise/G + 60,000 G @ 4.5 paise/G = 4.3125 paise/G (₹43.125/kg)
 */
export function calcWeightedAvgCostPaise(
    existingQtyBase: Decimal.Value,
    existingAvgCostPaise: Decimal.Value,
    receivedQtyBase: Decimal.Value,
    receivedUnitCostPaise: Decimal.Value
): Decimal {
    const oldQty = new Decimal(existingQtyBase);
    const newQty = new Decimal(receivedQtyBase);
    const totalQty = oldQty.plus(newQty);

    if (totalQty.lte(0)) return new Decimal(receivedUnitCostPaise);

    const oldVal = oldQty.mul(new Decimal(existingAvgCostPaise));
    const newVal = newQty.mul(new Decimal(receivedUnitCostPaise));
    return oldVal.plus(newVal).div(totalQty).toDecimalPlaces(4);
}

/**
 * Compute GST breakdown in integer paise.
 * Intra-state (factoryState === supplyState): splits GST 50/50 into CGST + SGST.
 * Inter-state (factoryState !== supplyState): applies 100% IGST.
 */
export function computeGstLine(params: {
    qtyPackets: number;
    unitPricePaise: bigint;
    gstRateBps: number;
    factoryStateCode: string;
    placeOfSupplyStateCode: string;
}) {
    const taxablePaise = BigInt(params.qtyPackets) * params.unitPricePaise;
    const isInterstate =
        params.factoryStateCode !== params.placeOfSupplyStateCode;

    const totalTaxDec = new Decimal(taxablePaise.toString())
        .mul(params.gstRateBps)
        .div(10000)
        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

    const totalTaxPaise = BigInt(totalTaxDec.toFixed(0));

    let cgstPaise = 0n;
    let sgstPaise = 0n;
    let igstPaise = 0n;

    if (isInterstate) {
        igstPaise = totalTaxPaise;
    } else {
        cgstPaise = totalTaxPaise / 2n;
        sgstPaise = totalTaxPaise - cgstPaise;
    }

    return {
        isInterstate,
        taxableValuePaise: taxablePaise,
        cgstPaise,
        sgstPaise,
        igstPaise,
        lineTotalPaise: taxablePaise + totalTaxPaise,
    };
}