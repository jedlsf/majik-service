import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_COSTING_LIMITS } from "../constants/service.js";
import type {
  ServiceCostClassification,
  ServiceCostComponent,
  ServiceCostDriver,
  ServiceCosting,
  ServiceCostTimeRounding,
  ServiceCostTimeUnit
} from "../contracts/service-costing.js";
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
  const output = value as PlainRecord;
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

function readArray(value: unknown, field: string, maximum: number): readonly unknown[] {
  if (!Array.isArray(value)) fail(field, "must be an array.");
  if (value.length > maximum) {
    throw new RangeError(field + " exceeds the maximum of " + maximum + " entries.");
  }
  return value;
}

function hasOwn(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function assertText(value: unknown, field: string, maximum: number): string {
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.trim() !== value ||
    value.length > maximum
  ) {
    fail(field, "must be a non-empty trimmed string within the configured length limit.");
  }
  return value;
}

function assertCurrency(value: unknown): string {
  if (typeof value !== "string" || !Object.prototype.hasOwnProperty.call(CURRENCIES, value)) {
    fail("costing.currency", "must be a supported MajikMoney currency code.");
  }
  return value;
}

function readMoney(value: unknown, field: string, currency: string): MajikMoney {
  if (!(value instanceof MajikMoney)) fail(field, "must be a MajikMoney instance.");
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(value);
  } catch {
    fail(field, "cannot be inspected safely.");
  }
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
    fail(field, "must use the costing plan currency (" + currency + ").");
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

function normalizeClassification(value: unknown, field: string): ServiceCostClassification {
  if (value !== "direct" && value !== "indirect") {
    fail(field, "must be direct or indirect.");
  }
  return value;
}

function normalizeDriver(value: unknown, field: string): ServiceCostDriver {
  if (!["quantity", "time", "booking", "session", "resource", "usage", "period"].includes(String(value))) {
    fail(field, "must be a supported cost driver.");
  }
  return value as ServiceCostDriver;
}

function normalizeCommon(
  record: PlainRecord,
  field: string
): {
  id: string;
  name: string;
  classification: ServiceCostClassification;
  category?: string;
} {
  const output: {
    id: string;
    name: string;
    classification: ServiceCostClassification;
    category?: string;
  } = {
    id: assertText(record.id, field + ".id", MAJIK_SERVICE_COSTING_LIMITS.idLength),
    name: assertText(record.name, field + ".name", MAJIK_SERVICE_COSTING_LIMITS.nameLength),
    classification: normalizeClassification(record.classification, field + ".classification")
  };
  if (hasOwn(record, "category")) {
    output.category = assertText(
      record.category,
      field + ".category",
      MAJIK_SERVICE_COSTING_LIMITS.categoryLength
    );
  }
  return output;
}

function assertNonNegativeNumber(value: unknown, field: string): number {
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

function assertPositiveNumber(value: unknown, field: string): number {
  const result = assertNonNegativeNumber(value, field);
  if (result === 0 || result > MAJIK_SERVICE_COSTING_LIMITS.maximumIncrement) {
    fail(field, "must be positive and within the supported increment maximum.");
  }
  return result;
}

function assertPositiveQuantity(value: unknown, field: string): number {
  const result = assertNonNegativeNumber(value, field);
  if (result === 0) fail(field, "must be greater than zero.");
  return result;
}

function normalizeComponent(value: unknown, field: string, currency: string): ServiceCostComponent {
  const commonFields = ["id", "name", "kind", "classification", "category"];
  let kind: unknown;
  try {
    kind = Object.getOwnPropertyDescriptor(value as object, "kind")?.value;
  } catch {
    fail(field, "cannot be inspected safely.");
  }

  switch (kind) {
    case "fixed": {
      const record = readRecord(
        value,
        field,
        [...commonFields, "amount"],
        [...commonFields.slice(0, 4), "amount"]
      );
      return {
        ...normalizeCommon(record, field),
        kind: "fixed",
        amount: readMoney(record.amount, field + ".amount", currency)
      };
    }
    case "variable": {
      const record = readRecord(
        value,
        field,
        [...commonFields, "driver", "unit", "unitCost"],
        [...commonFields.slice(0, 4), "driver", "unit", "unitCost"]
      );
      return {
        ...normalizeCommon(record, field),
        kind: "variable",
        driver: normalizeDriver(record.driver, field + ".driver"),
        unit: assertText(record.unit, field + ".unit", MAJIK_SERVICE_COSTING_LIMITS.unitLength),
        unitCost: readMoney(record.unitCost, field + ".unitCost", currency)
      };
    }
    case "labor": {
      const record = readRecord(
        value,
        field,
        [...commonFields, "unit", "unitCost", "increment", "rounding", "minimumBillableUnits", "maximumBillableUnits"],
        [...commonFields.slice(0, 4), "unit", "unitCost", "increment", "rounding"]
      );
      if (!["minute", "hour", "day"].includes(String(record.unit))) {
        fail(field + ".unit", "must be minute, hour or day.");
      }
      if (record.rounding !== "ceil" && record.rounding !== "floor" && record.rounding !== "nearest") {
        fail(field + ".rounding", "must be ceil, floor or nearest.");
      }
      const increment = assertPositiveNumber(record.increment, field + ".increment");
      const output: {
        id: string;
        name: string;
        classification: ServiceCostClassification;
        category?: string;
        kind: "labor";
        unit: ServiceCostTimeUnit;
        unitCost: MajikMoney;
        increment: number;
        rounding: ServiceCostTimeRounding;
        minimumBillableUnits?: number;
        maximumBillableUnits?: number;
      } = {
        ...normalizeCommon(record, field),
        kind: "labor",
        unit: record.unit as ServiceCostTimeUnit,
        unitCost: readMoney(record.unitCost, field + ".unitCost", currency),
        increment,
        rounding: record.rounding as ServiceCostTimeRounding
      };
      if (hasOwn(record, "minimumBillableUnits")) {
        output.minimumBillableUnits = assertPositiveQuantity(
          record.minimumBillableUnits,
          field + ".minimumBillableUnits"
        );
      }
      if (hasOwn(record, "maximumBillableUnits")) {
        output.maximumBillableUnits = assertPositiveQuantity(
          record.maximumBillableUnits,
          field + ".maximumBillableUnits"
        );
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
    case "resource": {
      const record = readRecord(
        value,
        field,
        [...commonFields, "driver", "unit", "unitCost"],
        [...commonFields.slice(0, 4), "driver", "unit", "unitCost"]
      );
      const driver = normalizeDriver(record.driver, field + ".driver");
      if (driver === "quantity") {
        fail(field + ".driver", "must identify a resource, time, booking, session, usage or period input.");
      }
      return {
        ...normalizeCommon(record, field),
        kind: "resource",
        driver,
        unit: assertText(record.unit, field + ".unit", MAJIK_SERVICE_COSTING_LIMITS.unitLength),
        unitCost: readMoney(record.unitCost, field + ".unitCost", currency)
      };
    }
    default:
      fail(field + ".kind", "must be fixed, variable, labor or resource.");
  }
}

/** Validate and return detached bounded cost configuration with live MajikMoney values. */
/** Validate and return a detached canonical service costing plan. */
export function normalizeServiceCosting(value: unknown): ServiceCosting {
  const snapshot = cloneServiceMoneyData(value, "costing");
  const record = readRecord(
    snapshot,
    "costing",
    ["currency", "components"],
    ["currency", "components"]
  );
  const currency = assertCurrency(record.currency);
  const entries = readArray(record.components, "costing.components", MAJIK_SERVICE_COSTING_LIMITS.components);
  const components = entries.map((component, index) =>
    normalizeComponent(component, "costing.components[" + index + "]", currency)
  );
  const identifiers = new Set<string>();
  for (const component of components) {
    if (identifiers.has(component.id)) {
      throw new RangeError("costing.components contains duplicate identifier " + component.id + ".");
    }
    identifiers.add(component.id);
  }
  return { currency, components };
}
