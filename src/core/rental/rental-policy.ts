import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_RENTAL_LIMITS } from "../constants/service-rental.js";
import type {
  NormalizedServiceRentalPolicy,
  ServiceRentalDeposit,
  ServiceRentalLateFee,
  ServiceRentalPolicy,
  ServiceRentalPolicySnapshot
} from "../contracts/service-rental.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";

type UnknownRecord = Record<string, unknown>;

function fail(field: string, message: string): never {
  throw new TypeError(field + " " + message);
}

function readRecord(
  value: unknown,
  field: string,
  allowed: readonly string[],
  required: readonly string[] = []
): UnknownRecord {
  let plain = false;
  try {
    plain = isPlainRecord(value);
  } catch {
    fail(field, "cannot be inspected safely.");
  }
  if (!plain) fail(field, "must be a plain object.");
  const record = value as UnknownRecord;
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
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      fail(field + "." + String(key), "must be an enumerable own data property.");
    }
  }
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) fail(field + "." + key, "is required.");
  }
  return record;
}

function integer(
  value: unknown,
  field: string,
  fallback: number,
  minimum: number,
  maximum: number
): number {
  if (value === undefined) return fallback;
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < minimum ||
    value > maximum
  ) {
    throw new RangeError(field + " must be a safe integer between " + minimum + " and " + maximum + ".");
  }
  return value;
}

function boolean(
  value: unknown,
  field: string,
  fallback: boolean
): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") fail(field, "must be a boolean.");
  return value;
}

interface ValidatedMoney {
  readonly amount: MajikMoney;
  readonly currency: string;
}

/** Validate the actual immutable MajikMoney representation without trusting overridden methods. */
function readMoney(value: unknown, field: string): ValidatedMoney {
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
    Object.getPrototypeOf(value) !== MajikMoney.prototype ||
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
  const currency = currencyDescriptor.value;
  if (typeof currency !== "object" || currency === null) fail(field, "must use a supported currency.");
  const codeDescriptor = Object.getOwnPropertyDescriptor(currency, "code");
  if (
    codeDescriptor === undefined ||
    !("value" in codeDescriptor) ||
    typeof codeDescriptor.value !== "string" ||
    !Object.prototype.hasOwnProperty.call(CURRENCIES, codeDescriptor.value) ||
    CURRENCIES[codeDescriptor.value] !== currency
  ) {
    fail(field, "must use a supported canonical currency.");
  }
  let minor: string;
  let negative: boolean;
  try {
    minor = MajikMoney.prototype.toMinorString.call(value);
    negative = MajikMoney.prototype.isNegative.call(value);
  } catch {
    fail(field, "must contain a valid finite amount.");
  }
  if (
    !/^(0|-?[1-9][0-9]*)$/.test(minor) ||
    minor.length > MAJIK_SERVICE_RENTAL_LIMITS.moneyAmountDigits ||
    negative
  ) {
    fail(field, "must contain a canonical non-negative amount within the configured limit.");
  }
  return { amount: value, currency: codeDescriptor.value };
}

/** Validate and detach a security-deposit snapshot. */
/** Validate and detach one refundable or non-refundable rental deposit definition. */
export function normalizeServiceRentalDeposit(value: unknown): ServiceRentalDeposit {
  const snapshot = cloneServiceMoneyData(value, "rentalPolicy.deposit");
  const record = readRecord(
    snapshot,
    "rentalPolicy.deposit",
    ["amount", "refundable"],
    ["amount", "refundable"]
  );
  const amount = readMoney(record.amount, "rentalPolicy.deposit.amount").amount;
  if (typeof record.refundable !== "boolean") fail("rentalPolicy.deposit.refundable", "must be a boolean.");
  return { amount, refundable: record.refundable };
}

function normalizeLateFee(value: unknown): {
  readonly fee: ServiceRentalLateFee;
  readonly currency: string;
} {
  const snapshot = cloneServiceMoneyData(value, "rentalPolicy.lateFee");
  const record = readRecord(
    snapshot,
    "rentalPolicy.lateFee",
    ["intervalMinutes", "unitPrice", "maximumIntervals"],
    ["intervalMinutes", "unitPrice"]
  );
  const intervalMinutes = integer(
    record.intervalMinutes,
    "rentalPolicy.lateFee.intervalMinutes",
    0,
    1,
    MAJIK_SERVICE_RENTAL_LIMITS.lateFeeIntervalMinutes
  );
  const money = readMoney(record.unitPrice, "rentalPolicy.lateFee.unitPrice");
  const maximumIntervals = record.maximumIntervals === undefined
    ? undefined
    : integer(
        record.maximumIntervals,
        "rentalPolicy.lateFee.maximumIntervals",
        0,
        1,
        MAJIK_SERVICE_RENTAL_LIMITS.maximumLateFeeIntervals
      );
  return {
    fee: {
      intervalMinutes,
      unitPrice: money.amount,
      ...(maximumIntervals === undefined ? {} : { maximumIntervals })
    },
    currency: money.currency
  };
}

/** Normalize a complete rental policy and resolve conservative defaults. */
/** Validate and return the complete service rental policy with supported defaults resolved. */
export function normalizeServiceRentalPolicy(
  value: unknown = {}
): NormalizedServiceRentalPolicy {
  const snapshot = cloneServiceMoneyData(value, "rentalPolicy");
  const record = readRecord(
    snapshot,
    "rentalPolicy",
    [
      "minimumDurationMinutes",
      "maximumDurationMinutes",
      "allowExtensions",
      "maximumExtensions",
      "allowCancellation",
      "deposit",
      "lateFee"
    ]
  );

  const minimumDurationMinutes = integer(
    record.minimumDurationMinutes,
    "rentalPolicy.minimumDurationMinutes",
    1,
    1,
    MAJIK_SERVICE_RENTAL_LIMITS.maximumDurationMinutes
  );
  const maximumDurationMinutes = integer(
    record.maximumDurationMinutes,
    "rentalPolicy.maximumDurationMinutes",
    MAJIK_SERVICE_RENTAL_LIMITS.maximumDurationMinutes,
    1,
    MAJIK_SERVICE_RENTAL_LIMITS.maximumDurationMinutes
  );
  if (minimumDurationMinutes > maximumDurationMinutes) {
    throw new RangeError("rentalPolicy.minimumDurationMinutes cannot exceed maximumDurationMinutes.");
  }

  const allowExtensions = boolean(record.allowExtensions, "rentalPolicy.allowExtensions", false);
  const maximumExtensions = integer(
    record.maximumExtensions,
    "rentalPolicy.maximumExtensions",
    allowExtensions ? 1 : 0,
    0,
    MAJIK_SERVICE_RENTAL_LIMITS.maximumExtensions
  );
  if (allowExtensions && maximumExtensions === 0) {
    throw new RangeError("rentalPolicy.maximumExtensions must be at least 1 when extensions are enabled.");
  }
  if (!allowExtensions && maximumExtensions !== 0) {
    throw new RangeError("rentalPolicy.maximumExtensions must be 0 when extensions are disabled.");
  }

  const allowCancellation = boolean(record.allowCancellation, "rentalPolicy.allowCancellation", true);
  const deposit = record.deposit === undefined
    ? undefined
    : normalizeServiceRentalDeposit(record.deposit);
  const lateFeeResult = record.lateFee === undefined
    ? undefined
    : normalizeLateFee(record.lateFee);
  if (
    deposit !== undefined &&
    lateFeeResult !== undefined &&
    deposit.amount.currency.code !== lateFeeResult.currency
  ) {
    throw new RangeError("rentalPolicy.deposit and rentalPolicy.lateFee must use the same currency.");
  }

  return {
    minimumDurationMinutes,
    maximumDurationMinutes,
    allowExtensions,
    maximumExtensions,
    allowCancellation,
    ...(deposit === undefined ? {} : { deposit }),
    ...(lateFeeResult === undefined ? {} : { lateFee: lateFeeResult.fee })
  };
}

/** Normalize the policy rules captured by an agreement (excluding its separate deposit snapshot). */
/** Validate a captured rental policy snapshot without changing the terms of an existing agreement. */
export function normalizeServiceRentalPolicySnapshot(
  value: unknown = {}
): ServiceRentalPolicySnapshot {
  const snapshot = cloneServiceMoneyData(value, "rental policy snapshot");
  const policy = normalizeServiceRentalPolicy(snapshot as ServiceRentalPolicy);
  if (policy.deposit !== undefined) {
    fail("rental policy snapshot", "must not include a deposit; use depositSnapshot.");
  }
  return {
    minimumDurationMinutes: policy.minimumDurationMinutes,
    maximumDurationMinutes: policy.maximumDurationMinutes,
    allowExtensions: policy.allowExtensions,
    maximumExtensions: policy.maximumExtensions,
    allowCancellation: policy.allowCancellation,
    ...(policy.lateFee === undefined ? {} : { lateFee: policy.lateFee })
  };
}
