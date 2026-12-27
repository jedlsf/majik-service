import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_BOOKING_LIMITS, MAJIK_SERVICE_BOOKING_SCHEMA_VERSION, ServiceBookingStatus } from "../constants/service-booking.js";
import type { ServiceBookingStatus as BookingStatus } from "../constants/service-booking.js";
import type {
  NormalizedServiceBookingPolicy,
  ServiceBookingInit,
  ServiceBookingJSON,
  ServiceBookingParticipant,
  ServiceBookingPolicy,
  ServiceBookingPriceSnapshot,
  ServiceBookingResource,
  ServiceBookingSchedule,
  ServiceMoneyDTO,
  ServicePriceQuoteDTO
} from "../contracts/service-booking.js";
import type { ServicePriceQuote, ServicePriceQuoteLine } from "../contracts/service-pricing.js";
import { assertServiceBookingId } from "../types/service-booking-id.js";
import { assertServiceId } from "../types/service-id.js";
import { cloneServiceData } from "../utils/service-data.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";
import { parseServiceInstant } from "../utils/service-date-time.js";
import { normalizeServiceBookingPolicy, evaluateServiceBookingPolicy } from "./booking-policy.js";

type UnknownRecord = Record<string, unknown>;

interface BookingState {
  status: BookingStatus;
  schedule: ServiceBookingSchedule;
  updatedAt: string;
  holdExpiresAt?: string;
  confirmedAt?: string;
  cancelledAt?: string;
  completedAt?: string;
  expiredAt?: string;
  cancellationReason?: string;
}

function fail(field: string, message: string): never {
  throw new TypeError(field + " " + message);
}

function readRecord(
  value: unknown,
  field: string,
  allowed: readonly string[],
  required: readonly string[]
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

function boundedText(value: unknown, field: string, maximum: number): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value ||
    value.length > maximum
  ) {
    fail(field, "must be a non-empty trimmed string within the configured length limit.");
  }
  return value;
}

function positiveInteger(value: unknown, field: string, maximum: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(field + " must be a positive safe integer no greater than " + maximum + ".");
  }
  return value;
}

function supportedTimeZone(value: unknown, field: string): string {
  const timeZone = boundedText(value, field, MAJIK_SERVICE_BOOKING_LIMITS.scheduleTimeZoneLength);
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(0);
  } catch {
    fail(field, "must be a supported IANA time-zone identifier.");
  }
  return timeZone;
}

function normalizeSchedule(value: unknown): ServiceBookingSchedule {
  const schedule = readRecord(
    value,
    "booking.schedule",
    ["startAt", "endAt", "timeZone"],
    ["startAt", "endAt", "timeZone"]
  );
  const startAt = boundedText(schedule.startAt, "booking.schedule.startAt", 64);
  const endAt = boundedText(schedule.endAt, "booking.schedule.endAt", 64);
  const start = parseServiceInstant(startAt, "booking.schedule.startAt");
  const end = parseServiceInstant(endAt, "booking.schedule.endAt");
  if (end <= start) throw new RangeError("booking.schedule.endAt must be later than startAt.");
  return {
    startAt,
    endAt,
    timeZone: supportedTimeZone(schedule.timeZone, "booking.schedule.timeZone")
  };
}

function normalizeParticipants(value: unknown): readonly ServiceBookingParticipant[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail("booking.participants", "must be an array.");
  if (value.length > MAJIK_SERVICE_BOOKING_LIMITS.participants) {
    throw new RangeError("booking.participants exceeds the configured limit.");
  }
  const seen = new Set<string>();
  const entries: readonly unknown[] = value;
  return entries.map((entry, index) => {
    const field = "booking.participants[" + index + "]";
    const participant = readRecord(
      entry,
      field,
      ["reference", "role", "attributes"],
      ["reference"]
    );
    const reference = boundedText(
      participant.reference,
      field + ".reference",
      MAJIK_SERVICE_BOOKING_LIMITS.referenceLength
    );
    if (seen.has(reference)) throw new RangeError("booking.participants contains a duplicate reference.");
    seen.add(reference);
    const role = participant.role === undefined
      ? undefined
      : boundedText(participant.role, field + ".role", MAJIK_SERVICE_BOOKING_LIMITS.roleLength);
    let attributes: ServiceBookingParticipant["attributes"];
    if (participant.attributes !== undefined) {
      const snapshot = cloneServiceData(participant.attributes, field + ".attributes");
      if (!isPlainRecord(snapshot)) fail(field + ".attributes", "must be a plain object.");
      attributes = snapshot as ServiceBookingParticipant["attributes"];
    }
    return {
      reference,
      ...(role === undefined ? {} : { role }),
      ...(attributes === undefined ? {} : { attributes })
    };
  });
}

function normalizeResources(value: unknown): readonly ServiceBookingResource[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail("booking.resources", "must be an array.");
  if (value.length > MAJIK_SERVICE_BOOKING_LIMITS.resources) {
    throw new RangeError("booking.resources exceeds the configured limit.");
  }
  const seen = new Set<string>();
  const entries: readonly unknown[] = value;
  return entries.map((entry, index) => {
    const field = "booking.resources[" + index + "]";
    const resource = readRecord(
      entry,
      field,
      ["reference", "classKey", "units"],
      ["reference", "classKey", "units"]
    );
    const reference = boundedText(
      resource.reference,
      field + ".reference",
      MAJIK_SERVICE_BOOKING_LIMITS.referenceLength
    );
    if (seen.has(reference)) throw new RangeError("booking.resources contains a duplicate resource reference.");
    seen.add(reference);
    const classKey = boundedText(
      resource.classKey,
      field + ".classKey",
      MAJIK_SERVICE_BOOKING_LIMITS.classKeyLength
    );
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(classKey)) {
      fail(field + ".classKey", "must use letters, digits, dot, underscore, colon or hyphen.");
    }
    return {
      reference,
      classKey,
      units: positiveInteger(resource.units, field + ".units", MAJIK_SERVICE_BOOKING_LIMITS.participantCount)
    };
  });
}

function readMoney(value: unknown, currency: string, field: string): MajikMoney {
  if (!(value instanceof MajikMoney)) fail(field, "must be a MajikMoney instance.");
  const amountDescriptor = Object.getOwnPropertyDescriptor(value, "amount");
  const currencyDescriptor = Object.getOwnPropertyDescriptor(value, "currency");
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(value);
  } catch {
    fail(field, "cannot be inspected safely.");
  }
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
  const moneyCurrency = currencyDescriptor.value;
  if (typeof moneyCurrency !== "object" || moneyCurrency === null) fail(field, "must have a supported currency.");
  const codeDescriptor = Object.getOwnPropertyDescriptor(moneyCurrency, "code");
  if (
    codeDescriptor === undefined ||
    !("value" in codeDescriptor) ||
    typeof codeDescriptor.value !== "string" ||
    !Object.prototype.hasOwnProperty.call(CURRENCIES, codeDescriptor.value) ||
    CURRENCIES[codeDescriptor.value] !== moneyCurrency ||
    codeDescriptor.value !== currency
  ) fail(field, "must use the quote currency and a canonical supported currency.");
  let minor: string;
  let negative: boolean;
  try {
    minor = MajikMoney.prototype.toMinorString.call(value);
    negative = MajikMoney.prototype.isNegative.call(value);
  } catch {
    fail(field, "must contain a valid finite monetary value.");
  }
  if (!/^(0|-?[1-9][0-9]*)$/.test(minor) || negative || minor.length > MAJIK_SERVICE_BOOKING_LIMITS.moneyAmountDigits) {
    fail(field, "must contain a canonical non-negative monetary value.");
  }
  return value;
}

function normalizePriceSnapshot(value: unknown): ServiceBookingPriceSnapshot | undefined {
  if (value === undefined) return undefined;
  const snapshot = cloneServiceMoneyData(value, "booking.pricingSnapshot");
  const quote = readRecord(
    snapshot,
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
  const currency = quote.currency;
  if (typeof currency !== "string" || !Object.prototype.hasOwnProperty.call(CURRENCIES, currency)) {
    fail("booking.pricingSnapshot.currency", "must be a supported MajikMoney currency.");
  }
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
    const id = boundedText(line.id, field + ".id", 128);
    const name = boundedText(line.name, field + ".name", 200);
    if (!["component", "module", "add-on", "adjustment", "tax", "deposit"].includes(String(line.source))) {
      fail(field + ".source", "is not a supported quote line source.");
    }
    const kind = boundedText(line.kind, field + ".kind", 64);
    const optionalQuantity = (candidate: unknown, property: string): number | undefined => {
      if (candidate === undefined) return undefined;
      if (typeof candidate !== "number" || !Number.isFinite(candidate) || candidate < 0 || candidate > 1_000_000_000) {
        fail(field + "." + property, "must be a finite non-negative bounded number.");
      }
      return candidate;
    };
    const quantity = optionalQuantity(line.quantity, "quantity");
    const billableQuantity = optionalQuantity(line.billableQuantity, "billableQuantity");
    const unit = line.unit === undefined ? undefined : boundedText(line.unit, field + ".unit", 64);
    const unitPrice = line.unitPrice === undefined ? undefined : readMoney(line.unitPrice, currency, field + ".unitPrice");
    const direction = line.direction === undefined ? undefined : line.direction;
    if (direction !== undefined && direction !== "discount" && direction !== "surcharge") {
      fail(field + ".direction", "must be discount or surcharge.");
    }
    const refundable = line.refundable;
    if (refundable !== undefined && typeof refundable !== "boolean") {
      fail(field + ".refundable", "must be a boolean.");
    }
    return {
      id, name, source: line.source as ServicePriceQuoteLine["source"], kind,
      amount: readMoney(line.amount, currency, field + ".amount"),
      ...(quantity === undefined ? {} : { quantity }),
      ...(billableQuantity === undefined ? {} : { billableQuantity }),
      ...(unit === undefined ? {} : { unit }),
      ...(unitPrice === undefined ? {} : { unitPrice }),
      ...(direction === undefined ? {} : { direction }),
      ...(refundable === undefined ? {} : { refundable })
    };
  });
  const totals = [
    "serviceSubtotal", "discountTotal", "surchargeTotal", "serviceTotal", "taxTotal",
    "depositTotal", "refundableDepositTotal", "nonRefundableDepositTotal", "total"
  ] as const;
  const normalizedTotals = Object.fromEntries(
    totals.map((key) => [key, readMoney(quote[key], currency, "booking.pricingSnapshot." + key)])
  ) as Pick<ServicePriceQuote, typeof totals[number]>;

  const minor = (money: MajikMoney): bigint =>
    BigInt(MajikMoney.prototype.toMinorString.call(money));
  const sumMinor = (values: readonly MajikMoney[]): bigint =>
    values.reduce((total, money) => total + minor(money), 0n);
  const bySource = (source: ServicePriceQuoteLine["source"]): readonly MajikMoney[] =>
    lines.filter((line) => line.source === source).map((line) => line.amount);
  const serviceLineAmounts = [
    ...bySource("component"),
    ...bySource("module"),
    ...bySource("add-on")
  ];
  const adjustmentLines = lines.filter((line) => line.source === "adjustment");
  if (adjustmentLines.some((line) => line.direction === undefined)) {
    fail("booking.pricingSnapshot.lines", "adjustment lines require a direction.");
  }
  const discounts = adjustmentLines
    .filter((line) => line.direction === "discount")
    .map((line) => line.amount);
  const surcharges = adjustmentLines
    .filter((line) => line.direction === "surcharge")
    .map((line) => line.amount);

  if (sumMinor(serviceLineAmounts) !== minor(normalizedTotals.serviceSubtotal)) {
    fail("booking.pricingSnapshot.serviceSubtotal", "does not match the service line amounts.");
  }
  if (sumMinor(discounts) !== minor(normalizedTotals.discountTotal)) {
    fail("booking.pricingSnapshot.discountTotal", "does not match the discount adjustment lines.");
  }
  if (sumMinor(surcharges) !== minor(normalizedTotals.surchargeTotal)) {
    fail("booking.pricingSnapshot.surchargeTotal", "does not match the surcharge adjustment lines.");
  }
  if (
    minor(normalizedTotals.serviceSubtotal) -
      minor(normalizedTotals.discountTotal) +
      minor(normalizedTotals.surchargeTotal) !==
    minor(normalizedTotals.serviceTotal)
  ) {
    fail("booking.pricingSnapshot.serviceTotal", "does not reconcile with subtotal, discounts and surcharges.");
  }
  if (sumMinor(bySource("tax")) !== minor(normalizedTotals.taxTotal)) {
    fail("booking.pricingSnapshot.taxTotal", "does not match the tax lines.");
  }
  if (sumMinor(bySource("deposit")) !== minor(normalizedTotals.depositTotal)) {
    fail("booking.pricingSnapshot.depositTotal", "does not match the deposit lines.");
  }
  const depositLines = lines.filter((line) => line.source === "deposit");
  if (depositLines.some((line) => line.refundable === undefined)) {
    fail("booking.pricingSnapshot.lines", "deposit lines must declare whether they are refundable.");
  }
  const refundableDepositLines = depositLines
    .filter((line) => line.refundable === true)
    .map((line) => line.amount);
  const nonRefundableDepositLines = depositLines
    .filter((line) => line.refundable === false)
    .map((line) => line.amount);
  if (
    sumMinor(refundableDepositLines) !== minor(normalizedTotals.refundableDepositTotal) ||
    sumMinor(nonRefundableDepositLines) !== minor(normalizedTotals.nonRefundableDepositTotal) ||
    minor(normalizedTotals.refundableDepositTotal) +
      minor(normalizedTotals.nonRefundableDepositTotal) !==
    minor(normalizedTotals.depositTotal)
  ) {
    fail("booking.pricingSnapshot.depositTotal", "does not reconcile with refundable and non-refundable deposit lines.");
  }
  if (
    minor(normalizedTotals.serviceTotal) +
      minor(normalizedTotals.taxTotal) +
      minor(normalizedTotals.depositTotal) !==
    minor(normalizedTotals.total)
  ) {
    fail("booking.pricingSnapshot.total", "does not reconcile with service, tax and deposit totals.");
  }

  return {
    currency,
    lines,
    ...normalizedTotals
  };
}

function quoteToDTO(quote: ServicePriceQuote): ServicePriceQuoteDTO {
  const projectMoney = (value: MajikMoney): ServiceMoneyDTO => ({
    __type: "MajikMoney",
    amount: MajikMoney.prototype.toMinorString.call(value),
    currency: value.currency.code
  });
  return {
    currency: quote.currency,
    lines: quote.lines.map(({ amount, unitPrice, ...line }) => ({
      ...line,
      amount: projectMoney(amount),
      ...(unitPrice === undefined ? {} : { unitPrice: projectMoney(unitPrice) })
    })),
    serviceSubtotal: projectMoney(quote.serviceSubtotal),
    discountTotal: projectMoney(quote.discountTotal),
    surchargeTotal: projectMoney(quote.surchargeTotal),
    serviceTotal: projectMoney(quote.serviceTotal),
    taxTotal: projectMoney(quote.taxTotal),
    depositTotal: projectMoney(quote.depositTotal),
    refundableDepositTotal: projectMoney(quote.refundableDepositTotal),
    nonRefundableDepositTotal: projectMoney(quote.nonRefundableDepositTotal),
    total: projectMoney(quote.total)
  };
}

function validateHistory(
  state: BookingState,
  createdAt: string,
  schedule: ServiceBookingSchedule
): void {
  const created = parseServiceInstant(createdAt, "booking.createdAt");
  const updated = parseServiceInstant(state.updatedAt, "booking.updatedAt");
  if (updated < created) throw new RangeError("booking.updatedAt cannot precede createdAt.");

  const readHistory = (value: string | undefined, field: string): number | undefined => {
    if (value === undefined) return undefined;
    const instant = parseServiceInstant(value, field);
    if (instant < created) throw new RangeError(field + " cannot precede createdAt.");
    if (instant > updated) throw new RangeError(field + " cannot follow booking.updatedAt.");
    return instant;
  };

  const confirmed = readHistory(state.confirmedAt, "booking.confirmedAt");
  const cancelled = readHistory(state.cancelledAt, "booking.cancelledAt");
  const completed = readHistory(state.completedAt, "booking.completedAt");
  const expired = readHistory(state.expiredAt, "booking.expiredAt");
  const holdExpiry = state.holdExpiresAt === undefined
    ? undefined
    : parseServiceInstant(state.holdExpiresAt, "booking.holdExpiresAt");

  if (state.status === ServiceBookingStatus.HELD) {
    if (state.holdExpiresAt === undefined) fail("booking.holdExpiresAt", "is required for a held booking.");
  } else if (state.status === ServiceBookingStatus.EXPIRED) {
    if (state.holdExpiresAt === undefined || expired === undefined) {
      fail("booking", "an expired booking requires holdExpiresAt and expiredAt.");
    }
  } else if (
    state.holdExpiresAt !== undefined &&
    state.status !== ServiceBookingStatus.CONFIRMED &&
    state.status !== ServiceBookingStatus.CANCELLED &&
    state.status !== ServiceBookingStatus.COMPLETED
  ) {
    fail("booking.holdExpiresAt", "is only valid for a held, confirmed, cancelled or completed hold.");
  }

  if (state.status === ServiceBookingStatus.PENDING || state.status === ServiceBookingStatus.HELD) {
    if (confirmed !== undefined || cancelled !== undefined || completed !== undefined || expired !== undefined) {
      fail("booking", "an active unconfirmed booking cannot contain lifecycle transition timestamps.");
    }
  }

  if (state.status === ServiceBookingStatus.CONFIRMED) {
    if (confirmed === undefined) fail("booking.confirmedAt", "is required for a confirmed booking.");
    if (cancelled !== undefined || completed !== undefined || expired !== undefined) {
      fail("booking", "a confirmed booking cannot contain cancelled, completed or expired timestamps.");
    }
  }

  if (state.status === ServiceBookingStatus.COMPLETED) {
    if (confirmed === undefined || completed === undefined) {
      fail("booking", "a completed booking requires confirmedAt and completedAt.");
    }
    if (cancelled !== undefined || expired !== undefined) {
      fail("booking", "a completed booking cannot contain cancelledAt or expiredAt.");
    }
    if (confirmed !== undefined && completed < confirmed) {
      throw new RangeError("booking.completedAt cannot precede confirmedAt.");
    }
    if (completed < parseServiceInstant(schedule.endAt, "booking.schedule.endAt")) {
      throw new RangeError("booking.completedAt cannot precede the scheduled end.");
    }
  }

  if (state.status === ServiceBookingStatus.CANCELLED) {
    if (cancelled === undefined) fail("booking.cancelledAt", "is required for a cancelled booking.");
    if (completed !== undefined || expired !== undefined) {
      fail("booking", "a cancelled booking cannot contain completedAt or expiredAt.");
    }
    if (confirmed !== undefined && cancelled < confirmed) {
      throw new RangeError("booking.cancelledAt cannot precede confirmedAt.");
    }
  }

  if (state.status === ServiceBookingStatus.EXPIRED) {
    if (confirmed !== undefined || cancelled !== undefined || completed !== undefined) {
      fail("booking", "an expired booking cannot contain confirmedAt, cancelledAt or completedAt.");
    }
    if (holdExpiry !== undefined && expired !== undefined && expired < holdExpiry) {
      throw new RangeError("booking.expiredAt cannot precede holdExpiresAt.");
    }
  }

  if (holdExpiry !== undefined) {
    if (state.status === ServiceBookingStatus.CONFIRMED && confirmed !== undefined && confirmed >= holdExpiry) {
      throw new RangeError("booking.confirmedAt must precede holdExpiresAt.");
    }
    if (state.status === ServiceBookingStatus.CANCELLED && cancelled !== undefined && cancelled >= holdExpiry) {
      throw new RangeError("booking.cancelledAt must precede holdExpiresAt for a held booking.");
    }
  }
}

/**
 * Standalone booking record with caller-owned identity and deterministic
 * lifecycle transitions. It intentionally contains no persistence or locking.
 */
/**
 * Standalone, caller-identified booking record with a validated schedule,
 * participant and resource references, captured policy and guarded lifecycle.
 */
export class ServiceBooking {
  readonly id: ReturnType<typeof assertServiceBookingId>;
  readonly serviceId: ReturnType<typeof assertServiceId>;
  readonly participantCount: number;
  #participantRecords: readonly ServiceBookingParticipant[];
  #resourceRecords: readonly ServiceBookingResource[];
  #capturedPolicySnapshot: NormalizedServiceBookingPolicy;
  #capturedPricingSnapshot: ServiceBookingPriceSnapshot | undefined;
  readonly createdAt: string;
  #state: BookingState;
  /**
   * Create a booking from caller-supplied identity, schedule and initial state.
   *
   * @param init - Complete booking data, including the owning service ID and explicit timestamps.
   * @throws {TypeError} If required fields or supplied records have an unsupported shape.
   * @throws {RangeError} If the schedule, policy snapshot or lifecycle state is inconsistent.
   */
  constructor(init: ServiceBookingInit) {
    const snapshot = cloneServiceMoneyData(init, "booking init");
    const record = readRecord(
      snapshot,
      "booking init",
      [
        "id", "serviceId", "schedule", "participantCount", "participants", "resources",
        "pricingSnapshot", "policySnapshot", "status", "createdAt", "updatedAt",
        "holdExpiresAt", "confirmedAt", "cancelledAt", "completedAt", "expiredAt",
        "cancellationReason"
      ],
      ["id", "serviceId", "schedule", "createdAt"]
    );
    this.id = assertServiceBookingId(record.id);
    this.serviceId = assertServiceId(record.serviceId);
    const schedule = normalizeSchedule(record.schedule);
    this.#capturedPolicySnapshot = normalizeServiceBookingPolicy(
      (record.policySnapshot === undefined ? {} : record.policySnapshot) as ServiceBookingPolicy
    );
    const participantCount = record.participantCount === undefined ? 1 : positiveInteger(
      record.participantCount,
      "booking.participantCount",
      MAJIK_SERVICE_BOOKING_LIMITS.participantCount
    );
    if (
      participantCount < this.#capturedPolicySnapshot.minimumParticipants ||
      participantCount > this.#capturedPolicySnapshot.maximumParticipants
    ) {
      throw new RangeError("booking.participantCount is outside the captured booking policy limits.");
    }
    this.participantCount = participantCount;
    this.#participantRecords = normalizeParticipants(record.participants);
    if (this.#participantRecords.length > participantCount) {
      throw new RangeError("booking.participants cannot exceed participantCount.");
    }
    this.#resourceRecords = normalizeResources(record.resources);
    this.#capturedPricingSnapshot = normalizePriceSnapshot(record.pricingSnapshot);
    const createdAt = boundedText(record.createdAt, "booking.createdAt", 64);
    parseServiceInstant(createdAt, "booking.createdAt");
    this.createdAt = createdAt;
    const status = record.status ?? ServiceBookingStatus.PENDING;
    if (!Object.values(ServiceBookingStatus).some((candidate) => candidate === status)) {
      fail("booking.status", "must be a supported ServiceBookingStatus.");
    }
    const updatedAt = record.updatedAt === undefined ? createdAt : boundedText(record.updatedAt, "booking.updatedAt", 64);
    parseServiceInstant(updatedAt, "booking.updatedAt");
    const optionalTimestamp = (key: string): string | undefined => {
      const value = record[key];
      if (value === undefined) return undefined;
      const timestamp = boundedText(value, "booking." + key, 64);
      parseServiceInstant(timestamp, "booking." + key);
      return timestamp;
    };
    const holdExpiresAt = optionalTimestamp("holdExpiresAt");
    const confirmedAt = optionalTimestamp("confirmedAt");
    const cancelledAt = optionalTimestamp("cancelledAt");
    const completedAt = optionalTimestamp("completedAt");
    const expiredAt = optionalTimestamp("expiredAt");
    const cancellationReason = record.cancellationReason === undefined
      ? undefined
      : boundedText(record.cancellationReason, "booking.cancellationReason", MAJIK_SERVICE_BOOKING_LIMITS.cancellationReasonLength);
    this.#state = {
      status: status as BookingStatus,
      schedule,
      updatedAt,
      ...(holdExpiresAt === undefined ? {} : { holdExpiresAt }),
      ...(confirmedAt === undefined ? {} : { confirmedAt }),
      ...(cancelledAt === undefined ? {} : { cancelledAt }),
      ...(completedAt === undefined ? {} : { completedAt }),
      ...(expiredAt === undefined ? {} : { expiredAt }),
      ...(cancellationReason === undefined ? {} : { cancellationReason })
    };
    validateHistory(this.#state, createdAt, schedule);
    if (holdExpiresAt !== undefined) {
      if (!this.#capturedPolicySnapshot.allowHolds) fail("booking.holdExpiresAt", "is not allowed by the captured booking policy.");
      const expires = parseServiceInstant(holdExpiresAt, "booking.holdExpiresAt");
      const created = parseServiceInstant(createdAt, "booking.createdAt");
      if (expires <= created || expires > created + this.#capturedPolicySnapshot.holdDurationMinutes * 60_000) {
        throw new RangeError("booking.holdExpiresAt must be after creation and within the captured hold duration.");
      }
    }
    for (const key of ["id", "serviceId", "participantCount", "createdAt"] as const) {
      const descriptor = Object.getOwnPropertyDescriptor(this, key);
      if (descriptor !== undefined) {
        Object.defineProperty(this, key, {
          value: descriptor.value,
          enumerable: descriptor.enumerable === true,
          configurable: false,
          writable: false
        });
      }
    }
    Object.preventExtensions(this);
  }

  /** Current lifecycle status. */
  /** Current lifecycle status of this booking. */
  get status(): BookingStatus { return this.#state.status; }

  /** Detached participant references and bounded optional details. */
  /** Detached participant references and bounded optional details. */
  get participants(): readonly ServiceBookingParticipant[] { return cloneServiceData(this.#participantRecords); }

  /** Detached opaque resource allocations. */
  /** Detached opaque resource allocations. */
  get resources(): readonly ServiceBookingResource[] { return cloneServiceData(this.#resourceRecords); }

  /** Detached policy snapshot captured at creation. */
  /** Detached policy snapshot captured when the booking was created. */
  get policySnapshot(): NormalizedServiceBookingPolicy { return cloneServiceData(this.#capturedPolicySnapshot); }

  /** Detached quote snapshot; MajikMoney instances remain intact. */
  /** Detached quote snapshot captured when the booking was created. */
  get pricingSnapshot(): ServiceBookingPriceSnapshot | undefined {
    return this.#capturedPricingSnapshot === undefined
      ? undefined
      : cloneServiceMoneyData(this.#capturedPricingSnapshot, "booking.pricingSnapshot");
  }

  /** Detached current schedule. */
  /** Detached current booking schedule. */
  get schedule(): ServiceBookingSchedule { return cloneServiceData(this.#state.schedule); }

  /** Last explicit lifecycle or schedule update time. */
  /** Last explicit lifecycle or schedule update time. */
  get updatedAt(): string { return this.#state.updatedAt; }

  /** Hold deadline, when this booking was created as a temporary hold. */
  /** Hold deadline, when this booking was created as a temporary hold. */
  get holdExpiresAt(): string | undefined { return this.#state.holdExpiresAt; }

  /** Lifecycle timestamps are absent until their transition occurs. */
  /** Time at which this booking was confirmed, if confirmation has occurred. */
  get confirmedAt(): string | undefined { return this.#state.confirmedAt; }
  /** Time at which the booking was cancelled, if cancellation has occurred. */
  get cancelledAt(): string | undefined { return this.#state.cancelledAt; }
  /** Time at which the booking was completed, if completion has occurred. */
  get completedAt(): string | undefined { return this.#state.completedAt; }
  /** Time at which a temporary booking hold expired, if expiry has occurred. */
  get expiredAt(): string | undefined { return this.#state.expiredAt; }
  /** Optional reason captured when the booking was cancelled. */
  get cancellationReason(): string | undefined { return this.#state.cancellationReason; }

  /** Transition a pending booking or unexpired hold to confirmed. */
  confirm(asOf: string): this {
    const now = parseServiceInstant(asOf, "asOf");
    this.assertTransitionTime(asOf, now);
    if (this.#state.status !== ServiceBookingStatus.PENDING && this.#state.status !== ServiceBookingStatus.HELD) {
      throw new RangeError("Only pending bookings and active holds can be confirmed.");
    }
    if (
      this.#state.status === ServiceBookingStatus.HELD &&
      this.#state.holdExpiresAt !== undefined &&
      now >= parseServiceInstant(this.#state.holdExpiresAt, "booking.holdExpiresAt")
    ) {
      throw new RangeError("The booking hold has expired and cannot be confirmed.");
    }
    this.#state = { ...this.#state, status: ServiceBookingStatus.CONFIRMED, confirmedAt: asOf, updatedAt: asOf };
    return this;
  }

  /** Cancel an active booking when its captured cancellation policy permits it. */
  cancel(input: { readonly asOf: string; readonly reason?: string }): this {
    const command = cloneServiceData(input, "cancel input");
    const record = readRecord(command, "cancel input", ["asOf", "reason"], ["asOf"]);
    const asOf = boundedText(record.asOf, "cancel input.asOf", 64);
    const now = parseServiceInstant(asOf, "cancel input.asOf");
    this.assertTransitionTime(asOf, now);
    if (
      this.#state.status !== ServiceBookingStatus.PENDING &&
      this.#state.status !== ServiceBookingStatus.HELD &&
      this.#state.status !== ServiceBookingStatus.CONFIRMED
    ) throw new RangeError("Only held, pending or confirmed bookings can be cancelled.");
    const decision = evaluateServiceBookingPolicy(this.#capturedPolicySnapshot, {
      action: "cancel",
      schedule: this.#state.schedule,
      asOf
    });
    if (!decision.allowed) throw new RangeError(decision.issues.map((issue) => issue.message).join(" "));
    if (
      this.#state.status === ServiceBookingStatus.HELD &&
      this.#state.holdExpiresAt !== undefined &&
      now >= parseServiceInstant(this.#state.holdExpiresAt, "booking.holdExpiresAt")
    ) throw new RangeError("The booking hold has expired; expire it before attempting cancellation.");
    const reason = record.reason === undefined
      ? undefined
      : boundedText(record.reason, "cancel input.reason", MAJIK_SERVICE_BOOKING_LIMITS.cancellationReasonLength);
    this.#state = {
      ...this.#state,
      status: ServiceBookingStatus.CANCELLED,
      cancelledAt: asOf,
      updatedAt: asOf,
      ...(reason === undefined ? {} : { cancellationReason: reason })
    };
    return this;
  }

  /** Reschedule an active booking while preserving its original quote and policy snapshots. */
  reschedule(input: { readonly schedule: ServiceBookingSchedule; readonly asOf: string }): this {
    const command = cloneServiceData(input, "reschedule input");
    const record = readRecord(command, "reschedule input", ["schedule", "asOf"], ["schedule", "asOf"]);
    const asOf = boundedText(record.asOf, "reschedule input.asOf", 64);
    const now = parseServiceInstant(asOf, "reschedule input.asOf");
    this.assertTransitionTime(asOf, now);
    if (
      this.#state.status !== ServiceBookingStatus.PENDING &&
      this.#state.status !== ServiceBookingStatus.HELD &&
      this.#state.status !== ServiceBookingStatus.CONFIRMED
    ) throw new RangeError("Only held, pending or confirmed bookings can be rescheduled.");
    const decision = evaluateServiceBookingPolicy(this.policySnapshot, {
      action: "reschedule",
      schedule: this.#state.schedule,
      asOf
    });
    if (!decision.allowed) throw new RangeError(decision.issues.map((issue) => issue.message).join(" "));
    if (
      this.#state.status === ServiceBookingStatus.HELD &&
      this.#state.holdExpiresAt !== undefined &&
      now >= parseServiceInstant(this.#state.holdExpiresAt, "booking.holdExpiresAt")
    ) throw new RangeError("The booking hold has expired; expire it before attempting rescheduling.");
    const schedule = normalizeSchedule(record.schedule);
    if (parseServiceInstant(schedule.startAt, "schedule.startAt") <= now) {
      throw new RangeError("A rescheduled booking must start after asOf.");
    }
    this.#state = { ...this.#state, schedule, updatedAt: asOf };
    return this;
  }

  /** Expire a held booking at or after its explicit deadline. */
  expire(asOf: string): this {
    const now = parseServiceInstant(asOf, "asOf");
    this.assertTransitionTime(asOf, now);
    if (this.#state.status !== ServiceBookingStatus.HELD || this.#state.holdExpiresAt === undefined) {
      throw new RangeError("Only a booking with an active hold can expire.");
    }
    if (now < parseServiceInstant(this.#state.holdExpiresAt, "booking.holdExpiresAt")) {
      throw new RangeError("A booking hold cannot expire before its deadline.");
    }
    this.#state = { ...this.#state, status: ServiceBookingStatus.EXPIRED, expiredAt: asOf, updatedAt: asOf };
    return this;
  }

  /** Mark a confirmed booking complete only after its scheduled end. */
  complete(asOf: string): this {
    const now = parseServiceInstant(asOf, "asOf");
    this.assertTransitionTime(asOf, now);
    if (this.#state.status !== ServiceBookingStatus.CONFIRMED) {
      throw new RangeError("Only confirmed bookings can be completed.");
    }
    if (now < parseServiceInstant(this.#state.schedule.endAt, "booking.schedule.endAt")) {
      throw new RangeError("A booking cannot be completed before its scheduled end.");
    }
    this.#state = { ...this.#state, status: ServiceBookingStatus.COMPLETED, completedAt: asOf, updatedAt: asOf };
    return this;
  }

  /** Return the versioned, detached wire representation with canonical Money DTOs. */
  toJSON(): ServiceBookingJSON {
    return {
      schemaVersion: MAJIK_SERVICE_BOOKING_SCHEMA_VERSION,
      __type: "ServiceBooking",
      __object: "json",
      id: this.id,
      serviceId: this.serviceId,
      status: this.#state.status,
      schedule: cloneServiceData(this.#state.schedule),
      participantCount: this.participantCount,
      participants: cloneServiceData(this.#participantRecords),
      resources: cloneServiceData(this.#resourceRecords),
      policySnapshot: cloneServiceData(this.#capturedPolicySnapshot),
      pricingSnapshot: this.#capturedPricingSnapshot === undefined ? null : quoteToDTO(this.#capturedPricingSnapshot),
      createdAt: this.createdAt,
      updatedAt: this.#state.updatedAt,
      holdExpiresAt: this.#state.holdExpiresAt ?? null,
      confirmedAt: this.#state.confirmedAt ?? null,
      cancelledAt: this.#state.cancelledAt ?? null,
      completedAt: this.#state.completedAt ?? null,
      expiredAt: this.#state.expiredAt ?? null,
      cancellationReason: this.#state.cancellationReason ?? null
    };
  }

  /** Validate a lifecycle timestamp against creation time and the previous update. */
  private assertTransitionTime(asOf: string, instant: number): void {
    if (instant < parseServiceInstant(this.#state.updatedAt, "booking.updatedAt")) {
      throw new RangeError("A booking transition cannot move time backwards.");
    }
    if (instant < parseServiceInstant(this.createdAt, "booking.createdAt")) {
      throw new RangeError("A booking transition cannot precede its creation.");
    }
    if (typeof asOf !== "string" || asOf.trim() !== asOf) {
      throw new TypeError("asOf must be a trimmed ISO-8601 instant with an explicit offset.");
    }
  }
}

Object.freeze(ServiceBooking.prototype);
Object.freeze(ServiceBooking);

/** Create a standalone booking. The identifier and all timestamps are caller-supplied. */
/** Create a validated standalone booking from complete caller-supplied data. */
export function createServiceBooking(init: ServiceBookingInit): ServiceBooking {
  return new ServiceBooking(init);
}

/** Validate and detach a complete live MajikMoney quote snapshot for booking use. */
/** Validate and detach a booking quote snapshot while preserving live MajikMoney values. */
export function normalizeServiceBookingPriceSnapshot(value: unknown): ServiceBookingPriceSnapshot {
  const normalized = normalizePriceSnapshot(value);
  if (normalized === undefined) throw new TypeError("pricingSnapshot is required.");
  return normalized;
}
