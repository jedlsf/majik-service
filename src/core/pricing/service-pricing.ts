import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import {
  MAJIK_SERVICE_PRICING_LIMITS
} from "../constants/service.js";
import type { ServiceAttributeValue } from "../types/service-attributes.js";
import type {
  ServicePriceAdjustment,
  ServicePriceComponent,
  ServicePricing,
  ServicePricingOption,
  ServiceVolumePriceTier,
  ServiceGraduatedPriceTier
} from "../contracts/service-pricing.js";
import { cloneServiceData } from "../utils/service-data.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";

type PlainRecord = Record<string, unknown>;

function fail(field: string, reason: string): never {
  throw new TypeError(field + " " + reason);
}

function readRecord(
  value: unknown,
  field: string,
  allowed: readonly string[],
  required: readonly string[]
): PlainRecord {
  let plain = false;
  try {
    plain = isPlainRecord(value);
  } catch {
    fail(field, "cannot be inspected safely.");
  }
  if (!plain) fail(field, "must be a plain object.");

  const record = value as PlainRecord;
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(record);
  } catch {
    fail(field, "contains unreadable properties.");
  }
  const supported = new Set(allowed);
  for (const key of keys) {
    if (typeof key !== "string" || !supported.has(key)) {
      fail(field, "contains an unsupported field: " + String(key) + ".");
    }
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (
      descriptor === undefined ||
      !descriptor.enumerable ||
      !("value" in descriptor)
    ) {
      fail(field + "." + key, "must be an enumerable own data property.");
    }
  }
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) {
      fail(field + "." + key, "is required.");
    }
  }
  return record;
}

function readArray(value: unknown, field: string, maximum: number): readonly unknown[] {
  if (!Array.isArray(value)) fail(field, "must be an array.");
  if (value.length > maximum) {
    throw new RangeError(field + " exceeds the maximum of " + maximum + " entries.");
  }
  return value;
}

function readMoney(value: unknown, field: string, currency: string): MajikMoney {
  if (!(value instanceof MajikMoney)) fail(field, "must be a MajikMoney instance.");
  const amountDescriptor = Object.getOwnPropertyDescriptor(value, "amount");
  const currencyDescriptor = Object.getOwnPropertyDescriptor(value, "currency");
  const keys = Reflect.ownKeys(value);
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

  const moneyCurrency = currencyDescriptor.value;
  if (typeof moneyCurrency !== "object" || moneyCurrency === null) {
    fail(field, "must have a supported currency.");
  }
  const codeDescriptor = Object.getOwnPropertyDescriptor(moneyCurrency, "code");
  if (
    codeDescriptor === undefined ||
    !("value" in codeDescriptor) ||
    typeof codeDescriptor.value !== "string" ||
    !Object.prototype.hasOwnProperty.call(CURRENCIES, codeDescriptor.value) ||
    CURRENCIES[codeDescriptor.value] !== moneyCurrency
  ) {
    fail(field, "must have a supported canonical currency.");
  }
  if (codeDescriptor.value !== currency) {
    fail(field, "must use the price plan currency (" + currency + ").");
  }

  let amount: string;
  let negative: boolean;
  try {
    amount = MajikMoney.prototype.toMinorString.call(value);
    negative = MajikMoney.prototype.isNegative.call(value);
  } catch {
    fail(field, "must contain a valid finite monetary amount.");
  }
  if (!/^(0|-?[1-9][0-9]*)$/.test(amount)) {
    fail(field, "must contain a canonical finite amount.");
  }
  if (negative) fail(field, "must not be negative.");
  return value;
}

function assertIdentifier(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value ||
    value.length > MAJIK_SERVICE_PRICING_LIMITS.idLength
  ) {
    fail(field, "must be a non-empty trimmed identifier within the configured length limit.");
  }
  return value;
}

function assertName(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.length > MAJIK_SERVICE_PRICING_LIMITS.nameLength
  ) {
    fail(field, "must be a non-empty name within the configured length limit.");
  }
  return value.trim();
}

function assertUnit(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.trim() !== value ||
    value.length > MAJIK_SERVICE_PRICING_LIMITS.unitLength
  ) {
    fail(field, "must be a non-empty trimmed unit within the configured length limit.");
  }
  return value;
}

function assertPositiveNumber(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0 ||
    value > MAJIK_SERVICE_PRICING_LIMITS.maximumQuantity
  ) {
    fail(field, "must be a positive finite number within the supported maximum.");
  }
  return value;
}

function assertPositiveSafeInteger(value: unknown, field: string): number {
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

function normalizeOption(
  value: unknown,
  field: string,
  currency: string
): ServicePricingOption {
  const record = readRecord(
    value,
    field,
    ["id", "name", "unitPrice", "maxQuantity"],
    ["id", "name", "unitPrice"]
  );
  const output: {
    id: string;
    name: string;
    unitPrice: MajikMoney;
    maxQuantity?: number;
  } = {
    id: assertIdentifier(record.id, field + ".id"),
    name: assertName(record.name, field + ".name"),
    unitPrice: readMoney(record.unitPrice, field + ".unitPrice", currency)
  };
  if (record.maxQuantity !== undefined) {
    output.maxQuantity = assertPositiveSafeInteger(record.maxQuantity, field + ".maxQuantity");
  }
  return output;
}

function normalizeVolumeTiers(
  value: unknown,
  field: string,
  currency: string
): readonly ServiceVolumePriceTier[] {
  const tiers = readArray(value, field, MAJIK_SERVICE_PRICING_LIMITS.tiersPerComponent);
  const output: ServiceVolumePriceTier[] = [];
  const seen = new Set<number>();
  for (let index = 0; index < tiers.length; index += 1) {
    const tierField = field + "[" + index + "]";
    const record = readRecord(tiers[index], tierField, ["minimumQuantity", "unitPrice"], ["minimumQuantity", "unitPrice"]);
    const minimumQuantity = assertPositiveSafeInteger(record.minimumQuantity, tierField + ".minimumQuantity");
    if (seen.has(minimumQuantity)) {
      throw new RangeError(tierField + ".minimumQuantity duplicates an existing threshold.");
    }
    seen.add(minimumQuantity);
    output.push({
      minimumQuantity,
      unitPrice: readMoney(record.unitPrice, tierField + ".unitPrice", currency)
    });
  }
  output.sort((left, right) => left.minimumQuantity - right.minimumQuantity);
  return output;
}

function normalizeGraduatedTiers(
  value: unknown,
  field: string,
  currency: string
): readonly ServiceGraduatedPriceTier[] {
  const tiers = readArray(value, field, MAJIK_SERVICE_PRICING_LIMITS.tiersPerComponent);
  if (tiers.length === 0) fail(field, "must contain at least one graduated tier.");
  const output: ServiceGraduatedPriceTier[] = [];
  let previous = 0;
  for (let index = 0; index < tiers.length; index += 1) {
    const tierField = field + "[" + index + "]";
    const record = readRecord(tiers[index], tierField, ["upToQuantity", "unitPrice"], ["upToQuantity", "unitPrice"]);
    const bound = record.upToQuantity;
    if (bound !== null) {
      const upToQuantity = assertPositiveSafeInteger(bound, tierField + ".upToQuantity");
      if (upToQuantity <= previous) {
        fail(tierField + ".upToQuantity", "must be greater than the previous graduated tier bound.");
      }
      previous = upToQuantity;
    } else if (index !== tiers.length - 1) {
      fail(tierField + ".upToQuantity", "may be null only on the final unbounded tier.");
    }
    output.push({
      upToQuantity: bound === null ? null : previous,
      unitPrice: readMoney(record.unitPrice, tierField + ".unitPrice", currency)
    });
  }
  if (output[output.length - 1]?.upToQuantity !== null) {
    fail(field, "must end with a final unbounded tier.");
  }
  return output;
}

function normalizeComponent(
  value: unknown,
  field: string,
  currency: string
): ServicePriceComponent {
  const common = ["id", "name", "kind"];
  const base = (record: PlainRecord) => ({
    id: assertIdentifier(record.id, field + ".id"),
    name: assertName(record.name, field + ".name")
  });
  let kindValue: unknown;
  try {
    kindValue = Object.getOwnPropertyDescriptor(value as object, "kind")?.value;
  } catch {
    fail(field, "cannot be inspected safely.");
  }
  switch (kindValue) {
    case "fixed": {
      const record = readRecord(value, field, [...common, "amount"], [...common, "amount"]);
      return { ...base(record), kind: "fixed", amount: readMoney(record.amount, field + ".amount", currency) };
    }
    case "time": {
      const record = readRecord(
        value, field,
        [...common, "unitPrice", "unit", "increment", "rounding", "minimumBillableUnits", "maximumBillableUnits"],
        [...common, "unitPrice", "unit", "increment", "rounding"]
      );
      const increment = assertPositiveNumber(record.increment, field + ".increment");
      if (increment > MAJIK_SERVICE_PRICING_LIMITS.maximumIncrement) {
        fail(field + ".increment", "exceeds the supported increment maximum.");
      }
      if (!["ceil", "floor", "nearest"].includes(String(record.rounding))) {
        fail(field + ".rounding", "must be ceil, floor or nearest.");
      }
      if (!["minute", "hour", "day", "week", "month"].includes(String(record.unit))) {
        fail(field + ".unit", "must be a supported time unit.");
      }
      const output: {
        id: string;
        name: string;
        kind: "time";
        unitPrice: MajikMoney;
        unit: "minute" | "hour" | "day" | "week" | "month";
        increment: number;
        rounding: "ceil" | "floor" | "nearest";
        minimumBillableUnits?: number;
        maximumBillableUnits?: number;
      } = {
        ...base(record),
        kind: "time",
        unitPrice: readMoney(record.unitPrice, field + ".unitPrice", currency),
        unit: record.unit as "minute" | "hour" | "day" | "week" | "month",
        increment,
        rounding: record.rounding as "ceil" | "floor" | "nearest"
      };
      if (record.minimumBillableUnits !== undefined) {
        output.minimumBillableUnits = assertPositiveNumber(record.minimumBillableUnits, field + ".minimumBillableUnits");
      }
      if (record.maximumBillableUnits !== undefined) {
        output.maximumBillableUnits = assertPositiveNumber(record.maximumBillableUnits, field + ".maximumBillableUnits");
      }
      if (
        output.minimumBillableUnits !== undefined &&
        output.maximumBillableUnits !== undefined &&
        output.maximumBillableUnits < output.minimumBillableUnits
      ) {
        fail(field, "maximumBillableUnits must be greater than or equal to minimumBillableUnits.");
      }
      return output;
    }
    case "quantity":
    case "session":
    case "booking":
    case "project":
    case "usage":
    case "rental": {
      const record = readRecord(value, field, [...common, "unitPrice", "unit"], [...common, "unitPrice", "unit"]);
      return {
        ...base(record),
        kind: kindValue,
        unitPrice: readMoney(record.unitPrice, field + ".unitPrice", currency),
        unit: assertUnit(record.unit, field + ".unit")
      };
    }
    case "recurring": {
      const record = readRecord(value, field, [...common, "unitPrice", "interval"], [...common, "unitPrice", "interval"]);
      if (!["day", "week", "month", "year"].includes(String(record.interval))) {
        fail(field + ".interval", "must be day, week, month or year.");
      }
      return {
        ...base(record),
        kind: "recurring",
        unitPrice: readMoney(record.unitPrice, field + ".unitPrice", currency),
        interval: record.interval as "day" | "week" | "month" | "year"
      };
    }
    case "tiered": {
      const mode = Object.getOwnPropertyDescriptor(value as object, "mode")?.value;
      if (mode === "volume") {
        const record = readRecord(value, field, [...common, "mode", "unit", "baseUnitPrice", "tiers"], [...common, "mode", "unit", "baseUnitPrice", "tiers"]);
        return {
          ...base(record),
          kind: "tiered",
          mode: "volume",
          unit: assertUnit(record.unit, field + ".unit"),
          baseUnitPrice: readMoney(record.baseUnitPrice, field + ".baseUnitPrice", currency),
          tiers: normalizeVolumeTiers(record.tiers, field + ".tiers", currency)
        };
      }
      if (mode === "graduated") {
        const record = readRecord(value, field, [...common, "mode", "unit", "tiers"], [...common, "mode", "unit", "tiers"]);
        return {
          ...base(record),
          kind: "tiered",
          mode: "graduated",
          unit: assertUnit(record.unit, field + ".unit"),
          tiers: normalizeGraduatedTiers(record.tiers, field + ".tiers", currency)
        };
      }
      fail(field + ".mode", "must be volume or graduated.");
    }
    case "deposit": {
      const record = readRecord(value, field, [...common, "amount", "refundable"], [...common, "amount", "refundable"]);
      if (typeof record.refundable !== "boolean") fail(field + ".refundable", "must be a boolean.");
      return {
        ...base(record),
        kind: "deposit",
        amount: readMoney(record.amount, field + ".amount", currency),
        refundable: record.refundable
      };
    }
    case "extension": {
      const record = readRecord(value, field, [...common, "extensionKey", "configuration"], [...common, "extensionKey", "configuration"]);
      const extensionKey = record.extensionKey;
      if (
        typeof extensionKey !== "string" ||
        extensionKey.trim().length === 0 ||
        extensionKey.trim() !== extensionKey ||
        extensionKey.length > MAJIK_SERVICE_PRICING_LIMITS.extensionKeyLength
      ) {
        fail(field + ".extensionKey", "must be a non-empty trimmed key within the configured length limit.");
      }
      let configuration: unknown;
      try {
        configuration = cloneServiceData(record.configuration, field + ".configuration");
      } catch {
        fail(field + ".configuration", "must contain only bounded JSON-compatible data.");
      }
      if (!isPlainRecord(configuration)) {
        fail(field + ".configuration", "must be a plain JSON-compatible object.");
      }
      return {
        ...base(record),
        kind: "extension",
        extensionKey,
        configuration: configuration as Readonly<Record<string, ServiceAttributeValue>>
      };
    }
    default:
      fail(field + ".kind", "is not a supported service price component kind.");
  }
}

function normalizeAdjustments(
  value: unknown,
  currency: string
): readonly ServicePriceAdjustment[] {
  const entries = readArray(value, "pricing.adjustments", MAJIK_SERVICE_PRICING_LIMITS.adjustments);
  return entries.map((entry, index) => {
    const field = "pricing.adjustments[" + index + "]";
    const kind = Object.getOwnPropertyDescriptor(entry as object, "kind")?.value;
    const common = ["id", "name", "kind", "direction"];
    if (kind === "fixed") {
      const record = readRecord(entry, field, [...common, "amount"], [...common, "id", "name", "kind", "direction", "amount"]);
      if (!["discount", "surcharge"].includes(String(record.direction))) fail(field + ".direction", "must be discount or surcharge.");
      return {
        id: assertIdentifier(record.id, field + ".id"),
        name: assertName(record.name, field + ".name"),
        kind: "fixed",
        direction: record.direction as "discount" | "surcharge",
        amount: readMoney(record.amount, field + ".amount", currency)
      };
    }
    if (kind === "percentage") {
      const record = readRecord(entry, field, [...common, "rate"], [...common, "id", "name", "kind", "direction", "rate"]);
      if (!["discount", "surcharge"].includes(String(record.direction))) fail(field + ".direction", "must be discount or surcharge.");
      if (typeof record.rate !== "number" || !Number.isFinite(record.rate) || record.rate < 0 || record.rate > 1) {
        fail(field + ".rate", "must be a finite decimal fraction between 0 and 1.");
      }
      return {
        id: assertIdentifier(record.id, field + ".id"),
        name: assertName(record.name, field + ".name"),
        kind: "percentage",
        direction: record.direction as "discount" | "surcharge",
        rate: record.rate
      };
    }
    fail(field + ".kind", "must be fixed or percentage.");
  });
}

/** Validate and return a detached, canonical price plan with sorted tier collections. */
/** Validate and return a detached canonical service pricing plan with normalized component and tier ordering. */
export function normalizeServicePricing(value: unknown): ServicePricing {
  const snapshot = cloneServiceMoneyData(value, "pricing");
  const record = readRecord(
    snapshot,
    "pricing",
    ["currency", "components", "modules", "addOns", "adjustments"],
    ["currency", "components"]
  );
  const currency = record.currency;
  if (
    typeof currency !== "string" ||
    !Object.prototype.hasOwnProperty.call(CURRENCIES, currency)
  ) {
    fail("pricing.currency", "must be a supported MajikMoney currency code.");
  }

  const componentEntries = readArray(
    record.components,
    "pricing.components",
    MAJIK_SERVICE_PRICING_LIMITS.components
  );
  const components = componentEntries.map((component, index) =>
    normalizeComponent(component, "pricing.components[" + index + "]", currency)
  );
  const modules = record.modules === undefined
    ? undefined
    : readArray(record.modules, "pricing.modules", MAJIK_SERVICE_PRICING_LIMITS.options)
      .map((option, index) => normalizeOption(option, "pricing.modules[" + index + "]", currency));
  const addOns = record.addOns === undefined
    ? undefined
    : readArray(record.addOns, "pricing.addOns", MAJIK_SERVICE_PRICING_LIMITS.options)
      .map((option, index) => normalizeOption(option, "pricing.addOns[" + index + "]", currency));
  const adjustments = record.adjustments === undefined
    ? undefined
    : normalizeAdjustments(record.adjustments, currency);

  const identifiers = new Set<string>();
  const registerId = (id: string, field: string): void => {
    if (identifiers.has(id)) throw new RangeError(field + " duplicates the identifier " + id + ".");
    identifiers.add(id);
  };
  components.forEach((component, index) => registerId(component.id, "pricing.components[" + index + "].id"));
  modules?.forEach((option, index) => registerId(option.id, "pricing.modules[" + index + "].id"));
  addOns?.forEach((option, index) => registerId(option.id, "pricing.addOns[" + index + "].id"));
  adjustments?.forEach((adjustment, index) => registerId(adjustment.id, "pricing.adjustments[" + index + "].id"));

  return {
    currency,
    components,
    ...(modules === undefined ? {} : { modules }),
    ...(addOns === undefined ? {} : { addOns }),
    ...(adjustments === undefined ? {} : { adjustments })
  };
}
