import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_COSTING_LIMITS } from "../constants/service.js";
import type { ServiceCostEstimate, ServiceUnitEconomics } from "../contracts/service-costing.js";

function fail(field: string, reason: string): never {
  throw new TypeError(field + " " + reason);
}

function readRecord(value: unknown, field: string): Record<string, unknown> {
  let plain = false;
  try {
    plain = isPlainRecord(value);
  } catch {
    fail(field, "cannot be inspected safely.");
  }
  if (!plain) fail(field, "must be a plain object.");
  const output = value as Record<string, unknown>;
  const allowed = new Set([
    "currency", "lines", "fixedCostTotal", "variableCostTotal",
    "directCostTotal", "indirectCostTotal", "totalCost"
  ]);
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(output);
  } catch {
    fail(field, "contains unreadable properties.");
  }
  for (const key of keys) {
    if (typeof key !== "string" || !allowed.has(key)) {
      fail(field, "contains an unsupported field: " + String(key) + ".");
    }
    const descriptor = Object.getOwnPropertyDescriptor(output, key);
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      fail(field + "." + String(key), "must be an enumerable own data property.");
    }
  }
  for (const key of allowed) {
    if (!Object.prototype.hasOwnProperty.call(output, key)) fail(field + "." + key, "is required.");
  }
  return output;
}

function readNonNegativeMoney(value: unknown, field: string, currency: string): MajikMoney {
  if (!(value instanceof MajikMoney)) fail(field, "must be a MajikMoney instance.");
  const keys = Reflect.ownKeys(value);
  const amountDescriptor = Object.getOwnPropertyDescriptor(value, "amount");
  const currencyDescriptor = Object.getOwnPropertyDescriptor(value, "currency");
  if (
    keys.length !== 2 ||
    !keys.includes("amount") ||
    !keys.includes("currency") ||
    amountDescriptor === undefined ||
    !("value" in amountDescriptor) ||
    currencyDescriptor === undefined ||
    !("value" in currencyDescriptor) ||
    Object.getOwnPropertyDescriptor(value, "toMinorString") !== undefined ||
    Object.getOwnPropertyDescriptor(value, "isNegative") !== undefined
  ) {
    fail(field, "must be an unmodified MajikMoney instance.");
  }
  const currencyValue = currencyDescriptor.value;
  if (typeof currencyValue !== "object" || currencyValue === null) {
    fail(field, "must have a supported currency.");
  }
  const code = Object.getOwnPropertyDescriptor(currencyValue, "code")?.value;
  if (
    typeof code !== "string" ||
    !Object.prototype.hasOwnProperty.call(CURRENCIES, code) ||
    CURRENCIES[code] !== currencyValue
  ) {
    fail(field, "must have a supported canonical currency.");
  }
  if (code !== currency) fail(field, "must use currency " + currency + ".");
  let amount: string;
  let negative: boolean;
  try {
    amount = MajikMoney.prototype.toMinorString.call(value);
    negative = MajikMoney.prototype.isNegative.call(value);
  } catch {
    fail(field, "must contain a valid finite amount.");
  }
  if (!/^(0|-?[1-9][0-9]*)$/.test(amount) || negative) {
    fail(field, "must be a non-negative finite MajikMoney amount.");
  }
  return value;
}

function validRatio(numerator: MajikMoney, denominator: MajikMoney): number | null {
  if (denominator.toMinorBigInt() === 0n) return null;
  const value = numerator.ratio(denominator);
  if (!Number.isFinite(value)) throw new RangeError("A unit-economics ratio exceeds the supported numeric range.");
  return value;
}

function assertUnits(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > MAJIK_SERVICE_COSTING_LIMITS.maximumQuantity
  ) {
    throw new RangeError("units must be a positive safe integer within the supported maximum.");
  }
  return value;
}

function breakEvenCount(fixed: MajikMoney, contribution: MajikMoney, units: number): number | null {
  if (contribution.toMinorBigInt() <= 0n) return null;
  if (fixed.toMinorBigInt() === 0n) return 0;
  const raw = fixed.multiply(units).ratio(contribution);
  if (!Number.isFinite(raw) || raw < 0) {
    throw new RangeError("Break-even units exceed the supported numeric range.");
  }
  const nearest = Math.round(raw);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(raw)) * 8;
  const result = Math.abs(raw - nearest) <= tolerance ? nearest : Math.ceil(raw);
  if (
    !Number.isSafeInteger(result) ||
    result > MAJIK_SERVICE_COSTING_LIMITS.maximumQuantity
  ) {
    throw new RangeError("Break-even units exceed the supported maximum.");
  }
  return result;
}

/** Derive unit economics from aggregate revenue and a cost estimate for the same scope. */
/** Calculate profitability, contribution, margins, per-unit values and break-even from an aggregate cost estimate. */
export function calculateServiceUnitEconomics(
  costValue: ServiceCostEstimate,
  revenueValue: MajikMoney,
  unitsValue: number
): ServiceUnitEconomics {
  const cost = readRecord(costValue, "costEstimate");
  const currency = cost.currency;
  if (typeof currency !== "string" || !Object.prototype.hasOwnProperty.call(CURRENCIES, currency)) {
    fail("costEstimate.currency", "must be a supported MajikMoney currency code.");
  }
  if (!Array.isArray(cost.lines) || cost.lines.length > MAJIK_SERVICE_COSTING_LIMITS.components) {
    fail("costEstimate.lines", "must be a bounded array.");
  }
  const fixedCostTotal = readNonNegativeMoney(cost.fixedCostTotal, "costEstimate.fixedCostTotal", currency);
  const variableCostTotal = readNonNegativeMoney(cost.variableCostTotal, "costEstimate.variableCostTotal", currency);
  const directCostTotal = readNonNegativeMoney(cost.directCostTotal, "costEstimate.directCostTotal", currency);
  const indirectCostTotal = readNonNegativeMoney(cost.indirectCostTotal, "costEstimate.indirectCostTotal", currency);
  const totalCost = readNonNegativeMoney(cost.totalCost, "costEstimate.totalCost", currency);
  if (
    fixedCostTotal.add(variableCostTotal).toMinorString() !== totalCost.toMinorString() ||
    directCostTotal.add(indirectCostTotal).toMinorString() !== totalCost.toMinorString()
  ) {
    fail("costEstimate", "contains totals that do not reconcile.");
  }
  const units = assertUnits(unitsValue);
  const revenue = readNonNegativeMoney(revenueValue, "revenue", currency);
  const grossProfit = revenue.subtract(directCostTotal);
  const contribution = revenue.subtract(variableCostTotal);
  const estimatedProfit = revenue.subtract(totalCost);
  const breakEvenUnits = breakEvenCount(fixedCostTotal, contribution, units);
  const breakEvenRevenue = breakEvenUnits === null
    ? null
    : revenue.multiply(breakEvenUnits).divide(units);

  return {
    currency,
    units,
    revenueTotal: revenue,
    fixedCostTotal,
    variableCostTotal,
    directCostTotal,
    indirectCostTotal,
    totalCost,
    grossProfit,
    grossMargin: validRatio(grossProfit, revenue),
    contribution,
    contributionMargin: validRatio(contribution, revenue),
    estimatedProfit,
    estimatedProfitMargin: validRatio(estimatedProfit, revenue),
    markup: validRatio(estimatedProfit, totalCost),
    revenuePerUnit: revenue.divide(units),
    costPerUnit: totalCost.divide(units),
    profitPerUnit: estimatedProfit.divide(units),
    contributionPerUnit: contribution.divide(units),
    breakEvenUnits,
    breakEvenRevenue
  };
}
