import { MajikMoney } from "@thezelijah/majik-money";
import {
  MAJIK_SERVICE_RENTAL_LIMITS,
  MAJIK_SERVICE_RENTAL_SCHEMA_VERSION
} from "../constants/service-rental.js";
import type {
  ServiceRentalAgreementInit,
  ServiceRentalAgreementJSON,
  ServiceRentalAdditionalCharge,
  ServiceRentalDeposit,
  ServiceRentalLateFee,
  ServiceRentalPolicySnapshot
} from "../contracts/service-rental.js";
import { cloneServiceData } from "../utils/service-data.js";
import { parseStrictJson } from "../serialization/strict-json.js";
import { ServiceRentalAgreement } from "./service-rental-agreement.js";

type UnknownRecord = Record<string, unknown>;

function fail(field: string, message: string): never {
  throw new TypeError(field + " " + message);
}

function readRecord(
  value: unknown,
  field: string,
  allowed: readonly string[],
  required: readonly string[]
): UnknownRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(field, "must be a plain object.");
  }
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

function moneyFromDTO(value: unknown, field: string): MajikMoney {
  const dto = readRecord(value, field, ["__type", "amount", "currency"], ["__type", "amount", "currency"]);
  if (dto.__type !== "MajikMoney") fail(field + ".__type", "must be MajikMoney.");
  if (
    typeof dto.amount !== "string" ||
    !/^(0|-?[1-9][0-9]*)$/.test(dto.amount) ||
    dto.amount.length > MAJIK_SERVICE_RENTAL_LIMITS.moneyAmountDigits
  ) {
    fail(field + ".amount", "must be a bounded canonical integer string in minor currency units.");
  }
  if (typeof dto.currency !== "string") fail(field + ".currency", "must be a currency code.");
  try {
    return MajikMoney.fromMinor(dto.amount, dto.currency);
  } catch {
    fail(field, "contains an unsupported currency or invalid monetary amount.");
  }
}

function policyFromDTO(value: unknown): ServiceRentalPolicySnapshot {
  const policy = readRecord(
    value,
    "rental.policySnapshot",
    [
      "minimumDurationMinutes", "maximumDurationMinutes", "allowExtensions",
      "maximumExtensions", "allowCancellation", "lateFee"
    ],
    [
      "minimumDurationMinutes", "maximumDurationMinutes", "allowExtensions",
      "maximumExtensions", "allowCancellation", "lateFee"
    ]
  );
  let lateFee: ServiceRentalLateFee | undefined;
  if (policy.lateFee !== null) {
    const fee = readRecord(
      policy.lateFee,
      "rental.policySnapshot.lateFee",
      ["intervalMinutes", "unitPrice", "maximumIntervals"],
      ["intervalMinutes", "unitPrice"]
    );
    if (
      typeof fee.intervalMinutes !== "number" ||
      typeof fee.unitPrice !== "object" ||
      fee.unitPrice === null
    ) fail("rental.policySnapshot.lateFee", "contains invalid interval or Money fields.");
    lateFee = {
      intervalMinutes: fee.intervalMinutes,
      unitPrice: moneyFromDTO(fee.unitPrice, "rental.policySnapshot.lateFee.unitPrice"),
      ...(fee.maximumIntervals === undefined
        ? {}
        : { maximumIntervals: fee.maximumIntervals as number })
    };
  }
  return {
    minimumDurationMinutes: policy.minimumDurationMinutes as number,
    maximumDurationMinutes: policy.maximumDurationMinutes as number,
    allowExtensions: policy.allowExtensions as boolean,
    maximumExtensions: policy.maximumExtensions as number,
    allowCancellation: policy.allowCancellation as boolean,
    ...(lateFee === undefined ? {} : { lateFee })
  };
}

function depositFromDTO(value: unknown): ServiceRentalDeposit | undefined {
  if (value === null) return undefined;
  const deposit = readRecord(value, "rental.depositSnapshot", ["amount", "refundable"], ["amount", "refundable"]);
  if (typeof deposit.refundable !== "boolean") fail("rental.depositSnapshot.refundable", "must be a boolean.");
  return {
    amount: moneyFromDTO(deposit.amount, "rental.depositSnapshot.amount"),
    refundable: deposit.refundable
  };
}

/** Serialize a standalone rental agreement to its canonical V1 envelope. */
/** Validate and serialize a standalone rental agreement to its versioned JSON envelope. */
export function serializeServiceRentalAgreement(
  agreement: ServiceRentalAgreement
): ServiceRentalAgreementJSON {
  if (
    !(agreement instanceof ServiceRentalAgreement) ||
    Object.getPrototypeOf(agreement) !== ServiceRentalAgreement.prototype
  ) {
    throw new TypeError("agreement must be a direct ServiceRentalAgreement instance.");
  }
  return ServiceRentalAgreement.prototype.toJSON.call(agreement);
}

/** Parse a bounded V1 rental envelope; unknown fields and versions are rejected. */
/** Parse and validate a standalone rental agreement from bounded JSON text or a plain data object. */
export function parseServiceRentalAgreement(value: unknown): ServiceRentalAgreement {
  const parsed = typeof value === "string"
    ? parseStrictJson(value, MAJIK_SERVICE_RENTAL_LIMITS.protocolBytes, "rental agreement")
    : value;
  const snapshot = cloneServiceData(parsed, "rental agreement protocol input");
  const envelope = readRecord(
    snapshot,
    "rental agreement",
    [
      "schemaVersion", "__type", "__object", "id", "serviceId", "bookingId",
      "status", "period", "assets", "policySnapshot", "depositSnapshot",
      "extensions", "createdAt", "updatedAt", "checkedOutAt", "returnedAt",
      "cancelledAt", "cancellationReason", "lateCharge", "additionalCharges"
    ],
    [
      "schemaVersion", "__type", "__object", "id", "serviceId", "bookingId",
      "status", "period", "assets", "policySnapshot", "depositSnapshot",
      "extensions", "createdAt", "updatedAt", "checkedOutAt", "returnedAt",
      "cancelledAt", "cancellationReason", "lateCharge", "additionalCharges"
    ]
  );
  if (envelope.schemaVersion !== MAJIK_SERVICE_RENTAL_SCHEMA_VERSION) {
    throw new RangeError("Unsupported ServiceRentalAgreement schema version.");
  }
  if (envelope.__type !== "ServiceRentalAgreement" || envelope.__object !== "json") {
    fail("rental agreement", "has an unsupported type or object marker.");
  }
  if (
    typeof envelope.id !== "string" ||
    typeof envelope.serviceId !== "string" ||
    typeof envelope.createdAt !== "string" ||
    typeof envelope.updatedAt !== "string"
  ) fail("rental agreement", "id, serviceId, createdAt and updatedAt must be strings.");
  if (envelope.bookingId !== null && typeof envelope.bookingId !== "string") {
    fail("rental agreement.bookingId", "must be a string or null.");
  }
  if (!Array.isArray(envelope.assets) || !Array.isArray(envelope.extensions) || !Array.isArray(envelope.additionalCharges)) {
    fail("rental agreement", "assets and extensions must be arrays.");
  }
  for (const key of ["checkedOutAt", "returnedAt", "cancelledAt"] as const) {
    if (envelope[key] !== null && typeof envelope[key] !== "string") {
      fail("rental agreement." + key, "must be a timestamp string or null.");
    }
  }
  if (envelope.cancellationReason !== null && typeof envelope.cancellationReason !== "string") {
    fail("rental agreement.cancellationReason", "must be a string or null.");
  }
  const depositSnapshot = depositFromDTO(envelope.depositSnapshot);
  const lateCharge = envelope.lateCharge === null
    ? undefined
    : moneyFromDTO(envelope.lateCharge, "rental agreement.lateCharge");
  if (envelope.additionalCharges.length > MAJIK_SERVICE_RENTAL_LIMITS.additionalCharges) {
    throw new RangeError("rental agreement.additionalCharges exceeds the configured limit.");
  }
  const additionalCharges: ServiceRentalAdditionalCharge[] = envelope.additionalCharges.map((entry, index) => {
    const field = "rental agreement.additionalCharges[" + index + "]";
    const charge = readRecord(
      entry,
      field,
      ["id", "description", "amount", "recordedAt"],
      ["id", "description", "amount", "recordedAt"]
    );
    if (typeof charge.id !== "string" || typeof charge.description !== "string" || typeof charge.recordedAt !== "string") {
      fail(field, "id, description and recordedAt must be strings.");
    }
    return {
      id: charge.id,
      description: charge.description,
      amount: moneyFromDTO(charge.amount, field + ".amount"),
      recordedAt: charge.recordedAt
    };
  });
  const init: ServiceRentalAgreementInit = {
    id: envelope.id as ServiceRentalAgreementInit["id"],
    serviceId: envelope.serviceId as ServiceRentalAgreementInit["serviceId"],
    ...(envelope.bookingId === null ? {} : { bookingId: envelope.bookingId as NonNullable<ServiceRentalAgreementInit["bookingId"]> }),
    status: envelope.status as NonNullable<ServiceRentalAgreementInit["status"]>,
    period: envelope.period as ServiceRentalAgreementInit["period"],
    assets: envelope.assets as NonNullable<ServiceRentalAgreementInit["assets"]>,
    policySnapshot: policyFromDTO(envelope.policySnapshot),
    ...(depositSnapshot === undefined ? {} : { depositSnapshot }),
    extensions: envelope.extensions as NonNullable<ServiceRentalAgreementInit["extensions"]>,
    createdAt: envelope.createdAt,
    updatedAt: envelope.updatedAt,
    ...(envelope.checkedOutAt === null ? {} : { checkedOutAt: envelope.checkedOutAt as string }),
    ...(envelope.returnedAt === null ? {} : { returnedAt: envelope.returnedAt as string }),
    ...(envelope.cancelledAt === null ? {} : { cancelledAt: envelope.cancelledAt as string }),
    ...(envelope.cancellationReason === null ? {} : { cancellationReason: envelope.cancellationReason as string }),
    ...(lateCharge === undefined ? {} : { lateCharge }),
    additionalCharges
  };
  return new ServiceRentalAgreement(init);
}
