import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { MAJIK_SERVICE_PROTOCOL_LIMITS } from "../constants/service-protocol.js";
import { accountServiceDataKey, accountServiceDataNode, createServiceDataBudget, type ServiceDataBudget } from "./service-data.js";
import {
  assertSafeDataGraph,
  isPlainRecord,
  MAJIK_SKU_SECURITY_LIMITS
} from "@thezelijah/majik-sku";

type CloneMode = "preserve-money" | "project-money";

function fail(field: string, reason: string): never {
  throw new TypeError(field + " " + reason);
}

function moneyDTO(value: MajikMoney, field: string, budget: ServiceDataBudget): {
  readonly __type: "MajikMoney";
  readonly amount: string;
  readonly currency: string;
} {
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(value);
  } catch {
    fail(field, "cannot be inspected safely.");
  }
  if (
    keys.length !== 2 ||
    !keys.includes("amount") ||
    !keys.includes("currency")
  ) {
    fail(field, "must contain only the MajikMoney amount and currency fields.");
  }

  const amountDescriptor = Object.getOwnPropertyDescriptor(value, "amount");
  const currencyDescriptor = Object.getOwnPropertyDescriptor(value, "currency");
  if (
    amountDescriptor === undefined ||
    !("value" in amountDescriptor) ||
    currencyDescriptor === undefined ||
    !("value" in currencyDescriptor)
  ) {
    fail(field, "must contain readable MajikMoney amount and currency data.");
  }
  if (
    Object.getOwnPropertyDescriptor(value, "toMinorString") !== undefined ||
    Object.getOwnPropertyDescriptor(value, "isNegative") !== undefined
  ) {
    fail(field, "must not shadow MajikMoney methods.");
  }

  const currency = currencyDescriptor.value;
  if (typeof currency !== "object" || currency === null) {
    fail(field, "must contain a valid MajikMoney currency.");
  }
  const codeDescriptor = Object.getOwnPropertyDescriptor(currency, "code");
  if (codeDescriptor === undefined || !("value" in codeDescriptor)) {
    fail(field, "must contain a readable currency code.");
  }
  const code: unknown = codeDescriptor.value;
  let amount: string;
  try {
    amount = MajikMoney.prototype.toMinorString.call(value);
  } catch {
    fail(field, "must contain a valid finite MajikMoney amount.");
  }
  if (
    typeof code !== "string" ||
    !Object.prototype.hasOwnProperty.call(CURRENCIES, code) ||
    CURRENCIES[code] !== currency ||
    typeof amount !== "string" ||
    amount.length > MAJIK_SERVICE_PROTOCOL_LIMITS.moneyAmountDigits ||
    !/^(0|-?[1-9][0-9]*)$/.test(amount)
  ) {
    fail(field, "must contain a valid finite MajikMoney amount and supported currency.");
  }

  accountServiceDataKey(budget, "__type", field);
  accountServiceDataKey(budget, "amount", field);
  accountServiceDataKey(budget, "currency", field);
  accountServiceDataNode(budget, "MajikMoney", field + ".__type");
  accountServiceDataNode(budget, amount, field + ".amount");
  accountServiceDataNode(budget, code, field + ".currency");
  return { __type: "MajikMoney", amount, currency: code };
}

function cloneNode(
  value: unknown,
  field: string,
  ancestors: WeakSet<object>,
  depth: number,
  budget: ServiceDataBudget,
  mode: CloneMode
): unknown {
  accountServiceDataNode(budget, value, field);
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) fail(field, "must contain only finite numbers.");
    return value;
  }
  if (typeof value !== "object") {
    fail(field, "contains an unsupported value.");
  }

  if (value instanceof MajikMoney) {
    const dto = moneyDTO(value, field, budget);
    return mode === "preserve-money"
      ? value
      : { __type: dto.__type, amount: dto.amount, currency: dto.currency };
  }

  if (depth > MAJIK_SKU_SECURITY_LIMITS.objectNesting) {
    fail(
      field,
      "exceeds the maximum object nesting depth of " +
        MAJIK_SKU_SECURITY_LIMITS.objectNesting +
        "."
    );
  }
  if (ancestors.has(value)) fail(field, "contains a circular reference.");

  ancestors.add(value);
  try {
    let keys: PropertyKey[];
    try {
      keys = Reflect.ownKeys(value);
    } catch {
      fail(field, "contains unreadable properties.");
    }

    if (Array.isArray(value)) {
      const lengthDescriptor = Object.getOwnPropertyDescriptor(value, "length");
      const length: unknown = lengthDescriptor?.value;
      if (
        typeof length !== "number" ||
        !Number.isSafeInteger(length) ||
        length < 0 ||
        length > MAJIK_SKU_SECURITY_LIMITS.objectProperties
      ) {
        fail(field, "exceeds the maximum supported array length.");
      }
      if (keys.length !== length + 1) {
        fail(field, "must be a dense array without additional properties.");
      }

      const output: unknown[] = [];
      for (let index = 0; index < length; index += 1) {
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        if (
          descriptor === undefined ||
          !descriptor.enumerable ||
          !("value" in descriptor)
        ) {
          fail(field + "[" + index + "]", "must be an enumerable own data property.");
        }
        output.push(
          cloneNode(
            descriptor.value,
            field + "[" + index + "]",
            ancestors,
            depth + 1,
            budget,
            mode
          )
        );
      }
      return output;
    }

    let plain = false;
    try {
      plain = isPlainRecord(value);
    } catch {
      fail(field, "cannot be inspected safely.");
    }
    if (!plain) fail(field, "must contain only plain objects, arrays, primitives and MajikMoney values.");
    if (keys.length > MAJIK_SKU_SECURITY_LIMITS.objectProperties) {
      fail(
        field,
        "exceeds the maximum object property count of " +
          MAJIK_SKU_SECURITY_LIMITS.objectProperties +
          "."
      );
    }

    const output: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of keys) {
      if (typeof key !== "string" || key === "toJSON") {
        fail(field, "cannot contain symbol keys or custom toJSON properties.");
      }
      accountServiceDataKey(budget, key, field);
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (
        descriptor === undefined ||
        !descriptor.enumerable ||
        !("value" in descriptor)
      ) {
        fail(field + "." + key, "must be an enumerable own data property.");
      }
      Object.defineProperty(output, key, {
        value: cloneNode(
          descriptor.value,
          field + "." + key,
          ancestors,
          depth + 1,
          budget,
          mode
        ),
        enumerable: true,
        configurable: true,
        writable: true
      });
    }
    return output;
  } finally {
    ancestors.delete(value);
  }
}

/** Clone bounded service data while preserving validated immutable MajikMoney instances. */
/** Clone bounded service data while preserving and validating schema-owned MajikMoney instances. */
export function cloneServiceMoneyData<TValue>(
  value: TValue,
  fieldName = "service data"
): TValue {
  const projection = cloneNode(
    value,
    fieldName,
    new WeakSet<object>(),
    1,
    createServiceDataBudget(),
    "project-money"
  );
  assertSafeDataGraph(projection, fieldName);
  return cloneNode(
    value,
    fieldName,
    new WeakSet<object>(),
    1,
    createServiceDataBudget(),
    "preserve-money"
  ) as TValue;
}

/** Create a bounded plain-data view for MajikSKU validation, projecting MajikMoney to DTO records. */
/** Build a detached plain-data projection of service metadata with known MajikMoney fields converted to canonical DTOs. */
export function createServiceMoneyProjection(
  value: unknown,
  fieldName = "service data"
): unknown {
  const projection = cloneNode(
    value,
    fieldName,
    new WeakSet<object>(),
    1,
    createServiceDataBudget(),
    "project-money"
  );
  assertSafeDataGraph(projection, fieldName);
  return projection;
}
