import { MajikMoney } from "@thezelijah/majik-money";
import { MAJIK_SERVICE_BOOKING_LIMITS, MAJIK_SERVICE_BOOKING_SCHEMA_VERSION } from "../constants/service-booking.js";
import type {
  ServiceBookingInit,
  ServiceBookingJSON
} from "../contracts/service-booking.js";
import type { ServicePriceQuote, ServicePriceQuoteLine } from "../contracts/service-pricing.js";
import { cloneServiceData } from "../utils/service-data.js";
import { ServiceBooking } from "./service-booking.js";

type UnknownRecord = Record<string, unknown>;

function fail(field: string, message: string): never {
  throw new TypeError(field + " " + message);
}

/**
 * Count UTF-8 bytes without relying on DOM or Node globals.
 * Lone UTF-16 surrogates count as the three-byte replacement character,
 * matching the behavior of TextEncoder.
 */
function utf8ByteLength(value: string, maximumBytes: number): number {
  let bytes = 0;
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);
    if (codeUnit <= 0x7f) {
      bytes += 1;
    } else if (codeUnit <= 0x7ff) {
      bytes += 2;
    } else if (
      codeUnit >= 0xd800 &&
      codeUnit <= 0xdbff &&
      index + 1 < value.length
    ) {
      const nextCodeUnit = value.charCodeAt(index + 1);
      if (nextCodeUnit >= 0xdc00 && nextCodeUnit <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }

    if (bytes > maximumBytes) return bytes;
  }
  return bytes;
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
      fail(field + "." + key, "must be an enumerable own data property.");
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
    !/^(0|-?[1-9][0-9]*)$/.test(dto.amount)
  ) fail(field + ".amount", "must be a canonical integer string in minor currency units.");
  if (typeof dto.currency !== "string") fail(field + ".currency", "must be a currency code.");
  try {
    return MajikMoney.fromMinor(dto.amount, dto.currency);
  } catch {
    fail(field, "contains an unsupported currency or invalid monetary amount.");
  }
}

function quoteFromDTO(value: unknown): ServicePriceQuote {
  const quote = readRecord(
    value,
    "booking.pricingSnapshot",
    [
      "currency", "lines", "serviceSubtotal", "discountTotal", "surchargeTotal",
      "serviceTotal", "taxTotal", "depositTotal", "refundableDepositTotal",
      "nonRefundableDepositTotal", "total"
    ],
    [
      "currency", "lines", "serviceSubtotal", "discountTotal", "surchargeTotal",
      "serviceTotal", "taxTotal", "depositTotal", "refundableDepositTotal",
      "nonRefundableDepositTotal", "total"
    ]
  );
  if (typeof quote.currency !== "string") fail("booking.pricingSnapshot.currency", "must be a string.");
  if (!Array.isArray(quote.lines) || quote.lines.length > MAJIK_SERVICE_BOOKING_LIMITS.quoteLines) {
    throw new RangeError("booking.pricingSnapshot.lines must be a bounded array.");
  }
  const lineEntries: readonly unknown[] = quote.lines;
  const lines: ServicePriceQuoteLine[] = lineEntries.map((entry, index) => {
    const field = "booking.pricingSnapshot.lines[" + index + "]";
    const line = readRecord(
      entry,
      field,
      ["id", "name", "source", "kind", "quantity", "billableQuantity", "unit", "unitPrice", "amount", "direction", "refundable"],
      ["id", "name", "source", "kind", "amount"]
    );
    return {
      id: line.id as string,
      name: line.name as string,
      source: line.source as ServicePriceQuoteLine["source"],
      kind: line.kind as string,
      amount: moneyFromDTO(line.amount, field + ".amount"),
      ...(line.quantity === undefined ? {} : { quantity: line.quantity as number }),
      ...(line.billableQuantity === undefined ? {} : { billableQuantity: line.billableQuantity as number }),
      ...(line.unit === undefined ? {} : { unit: line.unit as string }),
      ...(line.unitPrice === undefined ? {} : { unitPrice: moneyFromDTO(line.unitPrice, field + ".unitPrice") }),
      ...(line.direction === undefined ? {} : { direction: line.direction as "discount" | "surcharge" }),
      ...(line.refundable === undefined ? {} : { refundable: line.refundable as boolean })
    };
  });
  return {
    currency: quote.currency,
    lines,
    serviceSubtotal: moneyFromDTO(quote.serviceSubtotal, "booking.pricingSnapshot.serviceSubtotal"),
    discountTotal: moneyFromDTO(quote.discountTotal, "booking.pricingSnapshot.discountTotal"),
    surchargeTotal: moneyFromDTO(quote.surchargeTotal, "booking.pricingSnapshot.surchargeTotal"),
    serviceTotal: moneyFromDTO(quote.serviceTotal, "booking.pricingSnapshot.serviceTotal"),
    taxTotal: moneyFromDTO(quote.taxTotal, "booking.pricingSnapshot.taxTotal"),
    depositTotal: moneyFromDTO(quote.depositTotal, "booking.pricingSnapshot.depositTotal"),
    refundableDepositTotal: moneyFromDTO(quote.refundableDepositTotal, "booking.pricingSnapshot.refundableDepositTotal"),
    nonRefundableDepositTotal: moneyFromDTO(quote.nonRefundableDepositTotal, "booking.pricingSnapshot.nonRefundableDepositTotal"),
    total: moneyFromDTO(quote.total, "booking.pricingSnapshot.total")
  };
}

/** Return a validated, detached booking JSON envelope. */
export function serializeServiceBooking(booking: ServiceBooking): ServiceBookingJSON {
  if (!(booking instanceof ServiceBooking)) {
    throw new TypeError("booking must be a ServiceBooking instance.");
  }
  return booking.toJSON();
}

/**
 * Parse a V1 standalone booking envelope. Unknown fields and future schema
 * versions are rejected; Money DTOs are reconstructed using MajikMoney.
 */
export function parseServiceBooking(value: unknown): ServiceBooking {
  let parsed: unknown = value;
  if (typeof value === "string") {
    if (utf8ByteLength(value, MAJIK_SERVICE_BOOKING_LIMITS.protocolBytes) > MAJIK_SERVICE_BOOKING_LIMITS.protocolBytes) {
      throw new RangeError("booking JSON exceeds the configured protocol byte limit.");
    }
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      throw new SyntaxError("booking JSON is malformed.");
    }
  }
  const snapshot = cloneServiceData(parsed, "booking protocol input");
  const envelope = readRecord(
    snapshot,
    "booking",
    [
      "schemaVersion", "__type", "__object", "id", "serviceId", "status",
      "schedule", "participantCount", "participants", "resources", "policySnapshot",
      "pricingSnapshot", "createdAt", "updatedAt", "holdExpiresAt", "confirmedAt",
      "cancelledAt", "completedAt", "expiredAt", "cancellationReason"
    ],
    [
      "schemaVersion", "__type", "__object", "id", "serviceId", "status",
      "schedule", "participantCount", "participants", "resources", "policySnapshot",
      "pricingSnapshot", "createdAt", "updatedAt", "holdExpiresAt", "confirmedAt",
      "cancelledAt", "completedAt", "expiredAt", "cancellationReason"
    ]
  );
  if (envelope.schemaVersion !== MAJIK_SERVICE_BOOKING_SCHEMA_VERSION) {
    throw new RangeError("Unsupported ServiceBooking schema version.");
  }
  if (envelope.__type !== "ServiceBooking" || envelope.__object !== "json") {
    fail("booking", "has an unsupported type or object marker.");
  }
  if (typeof envelope.id !== "string" || typeof envelope.serviceId !== "string") {
    fail("booking", "id and serviceId must be strings.");
  }
  if (
    typeof envelope.participantCount !== "number" ||
    !Number.isSafeInteger(envelope.participantCount) ||
    envelope.participantCount < 1 ||
    envelope.participantCount > MAJIK_SERVICE_BOOKING_LIMITS.participantCount
  ) fail("booking.participantCount", "must be a positive bounded safe integer.");
  if (!Array.isArray(envelope.participants)) fail("booking.participants", "must be an array.");
  if (!Array.isArray(envelope.resources)) fail("booking.resources", "must be an array.");
  if (
    typeof envelope.createdAt !== "string" ||
    typeof envelope.updatedAt !== "string"
  ) fail("booking", "createdAt and updatedAt must be strings.");
  if (
    typeof envelope.policySnapshot !== "object" ||
    envelope.policySnapshot === null ||
    Array.isArray(envelope.policySnapshot)
  ) fail("booking.policySnapshot", "must be a plain object.");
  if (
    envelope.pricingSnapshot !== null &&
    (typeof envelope.pricingSnapshot !== "object" || Array.isArray(envelope.pricingSnapshot))
  ) fail("booking.pricingSnapshot", "must be null or a quote object.");
  for (const key of [
    "holdExpiresAt", "confirmedAt", "cancelledAt", "completedAt", "expiredAt"
  ] as const) {
    if (envelope[key] !== null && typeof envelope[key] !== "string") {
      fail("booking." + key, "must be an ISO-8601 string or null.");
    }
  }
  if (envelope.cancellationReason !== null && typeof envelope.cancellationReason !== "string") {
    fail("booking.cancellationReason", "must be a string or null.");
  }

  const moneyQuote = envelope.pricingSnapshot === null
    ? undefined
    : quoteFromDTO(envelope.pricingSnapshot);
  const init: ServiceBookingInit = {
    id: envelope.id as ServiceBookingInit["id"],
    serviceId: envelope.serviceId as ServiceBookingInit["serviceId"],
    status: envelope.status as NonNullable<ServiceBookingInit["status"]>,
    schedule: envelope.schedule as ServiceBookingInit["schedule"],
    participantCount: envelope.participantCount as number,
    participants: envelope.participants as NonNullable<ServiceBookingInit["participants"]>,
    resources: envelope.resources as NonNullable<ServiceBookingInit["resources"]>,
    policySnapshot: envelope.policySnapshot as NonNullable<ServiceBookingInit["policySnapshot"]>,
    ...(moneyQuote === undefined ? {} : { pricingSnapshot: moneyQuote }),
    createdAt: envelope.createdAt as string,
    updatedAt: envelope.updatedAt as string,
    ...(envelope.holdExpiresAt === null ? {} : { holdExpiresAt: envelope.holdExpiresAt as string }),
    ...(envelope.confirmedAt === null ? {} : { confirmedAt: envelope.confirmedAt as string }),
    ...(envelope.cancelledAt === null ? {} : { cancelledAt: envelope.cancelledAt as string }),
    ...(envelope.completedAt === null ? {} : { completedAt: envelope.completedAt as string }),
    ...(envelope.expiredAt === null ? {} : { expiredAt: envelope.expiredAt as string }),
    ...(envelope.cancellationReason === null ? {} : { cancellationReason: envelope.cancellationReason as string })
  };
  return new ServiceBooking(init);
}
