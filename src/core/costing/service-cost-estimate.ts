import { MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_COSTING_LIMITS } from "../constants/service.js";
import type {
  ServiceCostComponent,
  ServiceCostDriver,
  ServiceCostEstimate,
  ServiceCostEstimateInput,
  ServiceCostEstimateLine,
  ServiceCosting
} from "../contracts/service-costing.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";
import { normalizeServiceCosting } from "./service-costing.js";

function fail(field: string, reason: string): never {
  throw new TypeError(field + " " + reason);
}

function readRecord(
  value: unknown,
  field: string,
  allowed: readonly string[],
  required: readonly string[]
): Record<string, unknown> {
  let plain = false;
  try {
    plain = isPlainRecord(value);
  } catch {
    fail(field, "cannot be inspected safely.");
  }
  if (!plain) fail(field, "must be a plain object.");
  const output = value as Record<string, unknown>;
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(output);
  } catch {
    fail(field, "contains unreadable properties.");
  }
  const supported = new Set(allowed);
  for (const key of keys) {
    if (typeof key !== "string" || !supported.has(key)) {
      fail(field, "contains an unsupported field: " + String(key) + ".");
    }
    const descriptor = Object.getOwnPropertyDescriptor(output, key);
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      fail(field + "." + String(key), "must be an enumerable own data property.");
    }
  }
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(output, key)) fail(field + "." + key, "is required.");
  }
  return output;
}

function assertQuantity(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAJIK_SERVICE_COSTING_LIMITS.maximumQuantity
  ) {
    fail(field, "must be a non-negative finite quantity within the supported maximum.");
  }
  return value;
}

function roundIncrements(value: number, rounding: "ceil" | "floor" | "nearest"): number {
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(value)) * 8;
  const nearestInteger = Math.round(value);
  const normalized = Math.abs(value - nearestInteger) <= tolerance ? nearestInteger : value;
  if (rounding === "ceil") return Math.ceil(normalized);
  if (rounding === "floor") return Math.floor(normalized);
  const lower = Math.floor(normalized);
  const half = lower + 0.5;
  return Math.abs(normalized - half) <= tolerance ? lower + 1 : Math.floor(normalized + 0.5);
}

function zero(currency: string): MajikMoney {
  return MajikMoney.zero(currency);
}

function sum(currency: string, values: readonly MajikMoney[]): MajikMoney {
  return values.reduce((total, value) => total.add(value), zero(currency));
}

function quoteLine(
  component: ServiceCostComponent,
  amount: MajikMoney,
  quantity?: number,
  billableQuantity?: number
): ServiceCostEstimateLine {
  const line: ServiceCostEstimateLine = {
    id: component.id,
    name: component.name,
    kind: component.kind,
    classification: component.classification,
    amount,
    ...(component.category === undefined ? {} : { category: component.category }),
    ...(quantity === undefined ? {} : { quantity }),
    ...(billableQuantity === undefined ? {} : { billableQuantity })
  };
  if (component.kind === "variable" || component.kind === "resource") {
    return {
      ...line,
      driver: component.driver,
      unit: component.unit,
      unitCost: component.unitCost
    };
  }
  if (component.kind === "labor") {
    return { ...line, driver: "time", unit: component.unit, unitCost: component.unitCost };
  }
  return line;
}

/** Calculate an aggregate cost estimate from a normalized plan and explicit driver quantities. */
/** Calculate an aggregate cost estimate from a costing plan and explicit quantities for every non-fixed component. */
export function estimateServiceCosting(
  costingValue: ServiceCosting,
  inputValue: ServiceCostEstimateInput
): ServiceCostEstimate {
  const costing = normalizeServiceCosting(costingValue);
  const input = cloneServiceMoneyData(inputValue, "cost estimate input");
  const inputRecord = readRecord(input, "cost estimate input", ["quantities"], []);
  const quantitiesValue = inputRecord.quantities === undefined ? {} : inputRecord.quantities;
  const quantityKeys = Object.keys(quantitiesValue ?? {});
  const quantities = readRecord(quantitiesValue, "quantities", quantityKeys, []) as Readonly<Record<string, number>>;
  const variableIds = new Set(
    costing.components
      .filter((component) => component.kind !== "fixed")
      .map((component) => component.id)
  );
  for (const key of Object.keys(quantities)) {
    if (!variableIds.has(key)) {
      throw new RangeError("quantities contains an unknown or fixed cost component ID: " + key + ".");
    }
  }

  const lines: ServiceCostEstimateLine[] = [];
  const fixedAmounts: MajikMoney[] = [];
  const variableAmounts: MajikMoney[] = [];
  const directAmounts: MajikMoney[] = [];
  const indirectAmounts: MajikMoney[] = [];

  for (const component of costing.components) {
    let amount: MajikMoney;
    if (component.kind === "fixed") {
      amount = component.amount;
      fixedAmounts.push(amount);
    } else {
      if (!Object.prototype.hasOwnProperty.call(quantities, component.id)) {
        throw new TypeError("quantities." + component.id + " is required for this cost component.");
      }
      const quantity = assertQuantity(quantities[component.id], "quantities." + component.id);
      let billableQuantity = quantity;
      if (component.kind === "labor") {
        if (quantity === 0) {
          billableQuantity = 0;
        } else {
          billableQuantity = roundIncrements(quantity / component.increment, component.rounding) * component.increment;
          if (component.minimumBillableUnits !== undefined) {
            billableQuantity = Math.max(billableQuantity, component.minimumBillableUnits);
          }
        }
        if (
          !Number.isFinite(billableQuantity) ||
          billableQuantity > MAJIK_SERVICE_COSTING_LIMITS.maximumQuantity
        ) {
          throw new RangeError("cost component " + component.id + " exceeds the maximum billable quantity.");
        }
        if (
          component.maximumBillableUnits !== undefined &&
          billableQuantity > component.maximumBillableUnits
        ) {
          throw new RangeError("cost component " + component.id + " exceeds maximum billable units.");
        }
      }
      amount = component.unitCost.multiply(billableQuantity);
      variableAmounts.push(amount);
      lines.push(quoteLine(component, amount, quantity, billableQuantity));
      if (component.classification === "direct") directAmounts.push(amount);
      else indirectAmounts.push(amount);
      continue;
    }

    lines.push(quoteLine(component, amount));
    if (component.classification === "direct") directAmounts.push(amount);
    else indirectAmounts.push(amount);
  }

  const fixedCostTotal = sum(costing.currency, fixedAmounts);
  const variableCostTotal = sum(costing.currency, variableAmounts);
  const directCostTotal = sum(costing.currency, directAmounts);
  const indirectCostTotal = sum(costing.currency, indirectAmounts);
  return {
    currency: costing.currency,
    lines,
    fixedCostTotal,
    variableCostTotal,
    directCostTotal,
    indirectCostTotal,
    totalCost: fixedCostTotal.add(variableCostTotal)
  };
}
