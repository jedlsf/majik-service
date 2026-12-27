import { MajikMoney } from "@thezelijah/majik-money";
import { MAJIK_SERVICE_PROTOCOL_LIMITS } from "../constants/service-protocol.js";

type UnknownRecord = Record<string, unknown>;

function fail(field: string, message: string): never {
  throw new TypeError(field + " " + message);
}

/**
 * Reconstruct one known monetary leaf from the canonical protocol DTO.
 * The caller is responsible for selecting schema-defined Money fields; this
 * deliberately does not recursively interpret arbitrary user JSON objects.
 */
export function restoreServiceMoneyDTO(value: unknown, field: string): MajikMoney {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(field, "must be a MajikMoney DTO object.");
  }

  const record = value as UnknownRecord;
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(record);
  } catch {
    fail(field, "contains unreadable properties.");
  }
  if (
    keys.length !== 3 ||
    !keys.includes("__type") ||
    !keys.includes("amount") ||
    !keys.includes("currency")
  ) {
    fail(field, "must contain exactly __type, amount and currency.");
  }

  const read = (key: string): unknown => {
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (
      descriptor === undefined ||
      !descriptor.enumerable ||
      !("value" in descriptor)
    ) {
      fail(field + "." + key, "must be an enumerable own data property.");
    }
    return descriptor.value;
  };

  if (read("__type") !== "MajikMoney") {
    fail(field + ".__type", "must be MajikMoney.");
  }
  const amount = read("amount");
  const currency = read("currency");
  if (
    typeof amount !== "string" ||
    amount.length > MAJIK_SERVICE_PROTOCOL_LIMITS.moneyAmountDigits ||
    !/^(0|-?[1-9][0-9]*)$/.test(amount)
  ) {
    fail(
      field + ".amount",
      "must be a bounded canonical integer string in minor currency units."
    );
  }
  if (typeof currency !== "string") {
    fail(field + ".currency", "must be a currency code.");
  }

  try {
    return MajikMoney.fromMinor(amount, currency);
  } catch {
    fail(field, "contains an unsupported currency or invalid monetary amount.");
  }
}
