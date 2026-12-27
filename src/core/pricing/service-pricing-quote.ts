import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import {
  MAJIK_SERVICE_PRICING_LIMITS
} from "../constants/service.js";
import type {
  ServicePriceQuote,
  ServicePriceQuoteInput,
  ServicePriceQuoteLine,
  ServicePricing,
  ServicePricingExtension,
  ServicePricingExtensionRegistry,
  ServicePriceTaxInput
} from "../contracts/service-pricing.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";
import { normalizeServicePricing } from "./service-pricing.js";

function fail(field: string, reason: string): never {
  throw new TypeError(field + " " + reason);
}

function record(value: unknown, field: string, allowed: readonly string[], required: readonly string[]): Record<string, unknown> {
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
      fail(field + "." + key, "must be an enumerable own data property.");
    }
  }
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(output, key)) fail(field + "." + key, "is required.");
  }
  return output;
}

function positiveQuantity(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > MAJIK_SERVICE_PRICING_LIMITS.maximumQuantity
  ) {
    fail(field, "must be a positive finite quantity within the supported maximum.");
  }
  return value;
}

function positiveSafeInteger(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > MAJIK_SERVICE_PRICING_LIMITS.maximumQuantity
  ) {
    fail(field, "must be a positive safe integer within the supported maximum.");
  }
  return value;
}

function zero(currency: string): MajikMoney {
  return MajikMoney.zero(currency);
}

function sum(currency: string, values: readonly MajikMoney[]): MajikMoney {
  return values.reduce((total, value) => total.add(value), zero(currency));
}

function validateMoney(value: unknown, currency: string, field: string): MajikMoney {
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
  const definition = currencyDescriptor.value;
  if (typeof definition !== "object" || definition === null) {
    fail(field, "must use a supported currency.");
  }
  const code = Object.getOwnPropertyDescriptor(definition, "code")?.value;
  if (
    typeof code !== "string" ||
    !Object.prototype.hasOwnProperty.call(CURRENCIES, code) ||
    CURRENCIES[code] !== definition
  ) {
    fail(field, "must use a supported canonical currency.");
  }
  if (code !== currency) fail(field, "must use the price plan currency (" + currency + ").");

  let amount: string;
  let negative: boolean;
  try {
    amount = MajikMoney.prototype.toMinorString.call(value);
    negative = MajikMoney.prototype.isNegative.call(value);
  } catch {
    fail(field, "must contain a valid finite monetary amount.");
  }
  if (!/^(0|-?[1-9][0-9]*)$/.test(amount)) fail(field, "must contain a canonical finite amount.");
  if (negative) fail(field, "must not be negative.");
  return value;
}

function requiredQuantity(
  quantities: Readonly<Record<string, number>>,
  id: string,
  componentName: string
): number {
  if (!Object.prototype.hasOwnProperty.call(quantities, id)) {
    throw new RangeError("A quantity is required for pricing component " + componentName + " (" + id + ").");
  }
  return positiveQuantity(quantities[id], "quantities." + id);
}

function getExtension(
  registry: ServicePricingExtensionRegistry | undefined,
  key: string
): ServicePricingExtension | undefined {
  if (registry === undefined) return undefined;
  let plain = false;
  try {
    plain = isPlainRecord(registry);
  } catch {
    fail("pricing extensions", "cannot be inspected safely.");
  }
  if (plain) {
    const recordValue = registry as Readonly<Record<string, ServicePricingExtension>>;
    const descriptor = Object.getOwnPropertyDescriptor(recordValue, key);
    if (descriptor === undefined) return undefined;
    if (!descriptor.enumerable || !("value" in descriptor) || typeof descriptor.value !== "function") {
      fail("pricing extensions." + key, "must be an own enumerable data property containing a function.");
    }
    return descriptor.value as ServicePricingExtension;
  }

  const mapLike = registry as ReadonlyMap<string, ServicePricingExtension>;
  if (typeof mapLike.get !== "function") {
    fail("pricing extensions", "must be a plain record or ReadonlyMap.");
  }
  return mapLike.get.call(registry, key);
}

function roundTimeUnits(value: number, mode: "ceil" | "floor" | "nearest"): number {
  // Snap decimal division noise at integer and half-integer boundaries.
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(value)) * 4;
  const nearestInteger = Math.round(value);
  const normalized =
    nearestInteger > 0 && Math.abs(value - nearestInteger) <= tolerance
      ? nearestInteger
      : value;

  if (mode === "ceil") return Math.ceil(normalized);
  if (mode === "floor") return Math.floor(normalized);

  // Math.round ties positive values upward; normalize exact decimal half
  // increments such as 0.15 / 0.1, which can be represented just below 1.5.
  const lowerInteger = Math.floor(value);
  const halfBoundary = lowerInteger + 0.5;
  if (Math.abs(value - halfBoundary) <= tolerance) return lowerInteger + 1;
  return Math.round(value);
}

function quoteTaxes(
  value: unknown,
  currency: string
): readonly ServicePriceTaxInput[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail("taxes", "must be an array.");
  if (value.length > MAJIK_SERVICE_PRICING_LIMITS.quoteTaxes) {
    throw new RangeError("taxes exceeds the maximum of " + MAJIK_SERVICE_PRICING_LIMITS.quoteTaxes + " entries.");
  }
  const ids = new Set<string>();
  return value.map((entry, index) => {
    const field = "taxes[" + index + "]";
    const input = record(entry, field, ["id", "name", "amount"], ["id", "name", "amount"]);
    if (
      typeof input.id !== "string" ||
      input.id.length === 0 ||
      input.id.trim() !== input.id ||
      input.id.length > MAJIK_SERVICE_PRICING_LIMITS.idLength
    ) fail(field + ".id", "must be a non-empty trimmed identifier.");
    if (ids.has(input.id)) fail(field + ".id", "must be unique.");
    ids.add(input.id);
    if (
      typeof input.name !== "string" ||
      input.name.trim().length === 0 ||
      input.name.length > MAJIK_SERVICE_PRICING_LIMITS.nameLength
    ) fail(field + ".name", "must be a non-empty name.");
    return {
      id: input.id,
      name: input.name.trim(),
      amount: validateMoney(input.amount, currency, field + ".amount")
    };
  });
}

/** Calculate a deterministic quote from a declarative plan and explicit caller inputs. */
/** Calculate a detached quote from a normalized price plan, explicit quantities and selections, optional taxes and runtime extensions. */
export function quoteServicePricing(
  pricingValue: ServicePricing,
  inputValue: ServicePriceQuoteInput,
  extensions?: ServicePricingExtensionRegistry
): ServicePriceQuote {
  const pricing = normalizeServicePricing(pricingValue);
  const input = cloneServiceMoneyData(inputValue, "quote input");
  const quoteInput = record(
    input,
    "quote input",
    ["quantities", "selectedModules", "addOns", "taxes"],
    []
  );

  const quantitiesValue = quoteInput.quantities === undefined ? {} : quoteInput.quantities;
  const quantitiesRecord = record(
    quantitiesValue,
    "quantities",
    Object.keys(quantitiesValue ?? {}),
    []
  ) as Readonly<Record<string, number>>;
  const expectedQuantityIds = new Set(
    pricing.components
      .filter((component) =>
        component.kind === "time" ||
        component.kind === "quantity" ||
        component.kind === "session" ||
        component.kind === "booking" ||
        component.kind === "project" ||
        component.kind === "usage" ||
        component.kind === "rental" ||
        component.kind === "recurring" ||
        component.kind === "tiered" ||
        component.kind === "extension"
      )
      .map((component) => component.id)
  );
  for (const key of Object.keys(quantitiesRecord)) {
    if (!expectedQuantityIds.has(key)) {
      throw new RangeError("quantities contains an unknown or non-variable component ID: " + key + ".");
    }
  }

  const lines: ServicePriceQuoteLine[] = [];
  const deposits: ServicePriceQuoteLine[] = [];
  const serviceAmounts: MajikMoney[] = [];

  for (const component of pricing.components) {
    if (component.kind === "deposit") {
      deposits.push({
        id: component.id,
        name: component.name,
        source: "deposit",
        kind: component.kind,
        quantity: 1,
        amount: component.amount,
        refundable: component.refundable
      });
      continue;
    }

    if (component.kind === "fixed") {
      lines.push({
        id: component.id,
        name: component.name,
        source: "component",
        kind: component.kind,
        quantity: 1,
        amount: component.amount
      });
      serviceAmounts.push(component.amount);
      continue;
    }

    const quantity = requiredQuantity(quantitiesRecord, component.id, component.name);
    if (component.kind === "time") {
      const roundedIncrements = roundTimeUnits(quantity / component.increment, component.rounding);
      let billableQuantity = roundedIncrements * component.increment;
      if (component.minimumBillableUnits !== undefined) {
        billableQuantity = Math.max(billableQuantity, component.minimumBillableUnits);
      }
      if (
        !Number.isFinite(billableQuantity) ||
        billableQuantity > MAJIK_SERVICE_PRICING_LIMITS.maximumQuantity
      ) {
        throw new RangeError("pricing component " + component.id + " exceeds the maximum supported billable quantity.");
      }
      if (
        component.maximumBillableUnits !== undefined &&
        billableQuantity > component.maximumBillableUnits
      ) {
        throw new RangeError(
          "pricing component " + component.id + " exceeds maximum billable units."
        );
      }
      const amount = component.unitPrice.multiply(billableQuantity);
      lines.push({
        id: component.id,
        name: component.name,
        source: "component",
        kind: component.kind,
        quantity,
        billableQuantity,
        unit: component.unit,
        unitPrice: component.unitPrice,
        amount
      });
      serviceAmounts.push(amount);
      continue;
    }

    if (
      component.kind === "quantity" ||
      component.kind === "session" ||
      component.kind === "booking" ||
      component.kind === "project" ||
      component.kind === "usage" ||
      component.kind === "rental"
    ) {
      const amount = component.unitPrice.multiply(quantity);
      lines.push({
        id: component.id,
        name: component.name,
        source: "component",
        kind: component.kind,
        quantity,
        billableQuantity: quantity,
        unit: component.unit,
        unitPrice: component.unitPrice,
        amount
      });
      serviceAmounts.push(amount);
      continue;
    }

    if (component.kind === "recurring") {
      const periods = positiveSafeInteger(quantity, "quantities." + component.id);
      const amount = component.unitPrice.multiply(periods);
      lines.push({
        id: component.id,
        name: component.name,
        source: "component",
        kind: component.kind,
        quantity: periods,
        billableQuantity: periods,
        unit: component.interval,
        unitPrice: component.unitPrice,
        amount
      });
      serviceAmounts.push(amount);
      continue;
    }

    if (component.kind === "tiered" && component.mode === "volume") {
      const tier = [...component.tiers]
        .reverse()
        .find((candidate) => candidate.minimumQuantity <= quantity);
      const unitPrice = tier?.unitPrice ?? component.baseUnitPrice;
      const amount = unitPrice.multiply(quantity);
      lines.push({
        id: component.id,
        name: component.name,
        source: "component",
        kind: "tiered-volume",
        quantity,
        billableQuantity: quantity,
        unit: component.unit,
        unitPrice,
        amount
      });
      serviceAmounts.push(amount);
      continue;
    }

    if (component.kind === "tiered" && component.mode === "graduated") {
      let previousBound = 0;
      for (let index = 0; index < component.tiers.length; index += 1) {
        const tier = component.tiers[index];
        if (tier === undefined) continue;
        const upperBound = tier.upToQuantity ?? quantity;
        const bandQuantity = Math.max(0, Math.min(quantity, upperBound) - previousBound);
        if (bandQuantity > 0) {
          const amount = tier.unitPrice.multiply(bandQuantity);
          lines.push({
            id: component.id + ":" + (index + 1),
            name: component.name + " (tier " + (index + 1) + ")",
            source: "component",
            kind: "tiered-graduated",
            quantity: bandQuantity,
            billableQuantity: bandQuantity,
            unit: component.unit,
            unitPrice: tier.unitPrice,
            amount
          });
          serviceAmounts.push(amount);
        }
        if (tier.upToQuantity === null || quantity <= upperBound) break;
        previousBound = upperBound;
      }
      continue;
    }

    if (component.kind === "extension") {
      const extension = getExtension(extensions, component.extensionKey);
      if (extension === undefined) {
        throw new RangeError("No pricing extension is registered for key " + component.extensionKey + ".");
      }
      let result: MajikMoney;
      try {
        result = extension({
          componentId: component.id,
          quantity,
          currency: pricing.currency,
          configuration: component.configuration
        });
      } catch (error) {
        throw new Error(
          "Pricing extension " + component.extensionKey + " failed.",
          { cause: error }
        );
      }
      const amount = validateMoney(result, pricing.currency, "extension " + component.extensionKey);
      lines.push({
        id: component.id,
        name: component.name,
        source: "component",
        kind: component.kind,
        quantity,
        billableQuantity: quantity,
        amount
      });
      serviceAmounts.push(amount);
    }
  }

  const modulesById = new Map((pricing.modules ?? []).map((option) => [option.id, option]));
  const selectedModulesValue = quoteInput.selectedModules === undefined ? [] : quoteInput.selectedModules;
  if (!Array.isArray(selectedModulesValue)) fail("selectedModules", "must be an array.");
  const seenModules = new Set<string>();
  for (let index = 0; index < selectedModulesValue.length; index += 1) {
    const id = selectedModulesValue[index];
    if (typeof id !== "string" || !modulesById.has(id)) {
      throw new RangeError("selectedModules contains an unknown module ID.");
    }
    if (seenModules.has(id)) throw new RangeError("selectedModules contains duplicate module IDs.");
    seenModules.add(id);
    const module = modulesById.get(id);
    if (module === undefined) continue;
    lines.push({
      id: module.id,
      name: module.name,
      source: "module",
      kind: "module",
      quantity: 1,
      unitPrice: module.unitPrice,
      amount: module.unitPrice
    });
    serviceAmounts.push(module.unitPrice);
  }

  const addOnsById = new Map((pricing.addOns ?? []).map((option) => [option.id, option]));
  const addOnSelections = quoteInput.addOns === undefined ? [] : quoteInput.addOns;
  if (!Array.isArray(addOnSelections)) fail("addOns", "must be an array.");
  const seenAddOns = new Set<string>();
  for (let index = 0; index < addOnSelections.length; index += 1) {
    const selection = record(
      addOnSelections[index],
      "addOns[" + index + "]",
      ["id", "quantity"],
      ["id", "quantity"]
    );
    if (typeof selection.id !== "string" || !addOnsById.has(selection.id)) {
      throw new RangeError("addOns contains an unknown add-on ID.");
    }
    if (seenAddOns.has(selection.id)) throw new RangeError("addOns contains duplicate selections.");
    seenAddOns.add(selection.id);
    const option = addOnsById.get(selection.id);
    if (option === undefined) continue;
    const quantity = positiveSafeInteger(selection.quantity, "addOns[" + index + "].quantity");
    if (option.maxQuantity !== undefined && quantity > option.maxQuantity) {
      throw new RangeError("add-on " + option.id + " exceeds its maximum quantity.");
    }
    const amount = option.unitPrice.multiply(quantity);
    lines.push({
      id: option.id,
      name: option.name,
      source: "add-on",
      kind: "add-on",
      quantity,
      unitPrice: option.unitPrice,
      amount
    });
    serviceAmounts.push(amount);
  }

  const serviceSubtotal = sum(pricing.currency, serviceAmounts);
  const adjustments = pricing.adjustments ?? [];
  const adjustmentLines: ServicePriceQuoteLine[] = [];
  const discountAmounts: MajikMoney[] = [];
  const surchargeAmounts: MajikMoney[] = [];
  for (const adjustment of adjustments) {
    const amount = adjustment.kind === "fixed"
      ? adjustment.amount
      : serviceSubtotal.multiply(adjustment.rate);
    const line: ServicePriceQuoteLine = {
      id: adjustment.id,
      name: adjustment.name,
      source: "adjustment",
      kind: adjustment.kind,
      amount,
      direction: adjustment.direction
    };
    adjustmentLines.push(line);
    if (adjustment.direction === "discount") discountAmounts.push(amount);
    else surchargeAmounts.push(amount);
  }
  lines.push(...adjustmentLines);

  const discountTotal = sum(pricing.currency, discountAmounts);
  const surchargeTotal = sum(pricing.currency, surchargeAmounts);
  if (discountTotal.greaterThan(serviceSubtotal)) {
    throw new RangeError("Total discounts cannot exceed the service subtotal.");
  }
  const serviceTotal = serviceSubtotal.subtract(discountTotal).add(surchargeTotal);

  const taxes = quoteTaxes(quoteInput.taxes, pricing.currency);
  const taxLines: ServicePriceQuoteLine[] = taxes.map((tax) => ({
    id: tax.id,
    name: tax.name,
    source: "tax",
    kind: "tax",
    amount: tax.amount
  }));
  lines.push(...taxLines);
  const taxTotal = sum(pricing.currency, taxes.map((tax) => tax.amount));

  lines.push(...deposits);
  const depositTotal = sum(pricing.currency, deposits.map((line) => line.amount));
  const refundableDepositTotal = sum(
    pricing.currency,
    deposits.filter((line) => line.refundable).map((line) => line.amount)
  );
  const nonRefundableDepositTotal = sum(
    pricing.currency,
    deposits.filter((line) => line.refundable === false).map((line) => line.amount)
  );
  const total = serviceTotal.add(taxTotal).add(depositTotal);

  return {
    currency: pricing.currency,
    lines,
    serviceSubtotal,
    discountTotal,
    surchargeTotal,
    serviceTotal,
    taxTotal,
    depositTotal,
    refundableDepositTotal,
    nonRefundableDepositTotal,
    total
  };
}
