import { MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import {
  MAJIK_SERVICE_RENTAL_LIMITS,
  ServiceRentalStatus,
  MAJIK_SERVICE_RENTAL_SCHEMA_VERSION
} from "../constants/service-rental.js";
import type {
  CreateServiceRentalAgreementInput,
  ServiceRentalAgreementInit,
  ServiceRentalAgreementJSON,
  ServiceRentalAdditionalCharge,
  ServiceRentalAsset,
  ServiceRentalDeposit,
  ServiceRentalExtension,
  ServiceRentalLateChargeResult,
  ServiceRentalMoneyDTO,
  ServiceRentalPeriod,
  ServiceRentalPolicySnapshot
} from "../contracts/service-rental.js";
import { assertServiceBookingId } from "../types/service-booking-id.js";
import { assertServiceRentalAgreementId } from "../types/service-rental-id.js";
import { assertServiceId } from "../types/service-id.js";
import { cloneServiceData } from "../utils/service-data.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";
import { parseServiceInstant } from "../utils/service-date-time.js";
import { normalizeServiceRentalDeposit, normalizeServiceRentalPolicy, normalizeServiceRentalPolicySnapshot } from "./rental-policy.js";
import type { ServiceMetadata } from "../contracts/service-domain.js";

type UnknownRecord = Record<string, unknown>;
type AgreementStatus = (typeof ServiceRentalStatus)[keyof typeof ServiceRentalStatus];

interface AgreementState {
  status: AgreementStatus;
  period: ServiceRentalPeriod;
  updatedAt: string;
  extensions: readonly ServiceRentalExtension[];
  checkedOutAt?: string;
  returnedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  lateCharge?: MajikMoney;
  additionalCharges: readonly ServiceRentalAdditionalCharge[];
}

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

function validateTimeZone(value: unknown, field: string): string {
  const timeZone = boundedText(value, field, MAJIK_SERVICE_RENTAL_LIMITS.timeZoneLength);
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(0);
  } catch {
    fail(field, "must be a supported IANA time-zone identifier.");
  }
  return timeZone;
}

function positiveInteger(value: unknown, field: string, maximum: number): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(field + " must be a positive safe integer no greater than " + maximum + ".");
  }
  return value;
}

function normalizePeriod(value: unknown): ServiceRentalPeriod {
  const period = readRecord(
    value,
    "rental.period",
    ["startAt", "expectedReturnAt", "timeZone"],
    ["startAt", "expectedReturnAt", "timeZone"]
  );
  const startAt = boundedText(period.startAt, "rental.period.startAt", 64);
  const expectedReturnAt = boundedText(period.expectedReturnAt, "rental.period.expectedReturnAt", 64);
  const start = parseServiceInstant(startAt, "rental.period.startAt");
  const expectedReturn = parseServiceInstant(expectedReturnAt, "rental.period.expectedReturnAt");
  if (expectedReturn <= start) {
    throw new RangeError("rental.period.expectedReturnAt must be later than startAt.");
  }
  return {
    startAt,
    expectedReturnAt,
    timeZone: validateTimeZone(period.timeZone, "rental.period.timeZone")
  };
}

function normalizeAssets(value: unknown): readonly ServiceRentalAsset[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail("rental.assets", "must be an array.");
  if (value.length > MAJIK_SERVICE_RENTAL_LIMITS.assetReferences) {
    throw new RangeError("rental.assets exceeds the configured reference limit.");
  }
  const seen = new Set<string>();
  const entries: readonly unknown[] = value;
  return entries.map((entry, index) => {
    const field = "rental.assets[" + index + "]";
    const asset = readRecord(entry, field, ["reference", "quantity"], ["reference", "quantity"]);
    const reference = boundedText(
      asset.reference,
      field + ".reference",
      MAJIK_SERVICE_RENTAL_LIMITS.assetReferenceLength
    );
    if (seen.has(reference)) throw new RangeError("rental.assets contains a duplicate asset reference.");
    seen.add(reference);
    return {
      reference,
      quantity: positiveInteger(asset.quantity, field + ".quantity", MAJIK_SERVICE_RENTAL_LIMITS.assetQuantity)
    };
  });
}

function normalizeExtensions(
  value: unknown,
  maximum: number,
  createdAt: string,
  period: ServiceRentalPeriod,
  updatedAt: string
): readonly ServiceRentalExtension[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail("rental.extensions", "must be an array.");
  if (value.length > maximum) {
    throw new RangeError("rental.extensions exceeds the captured maximum extension count.");
  }
  const created = parseServiceInstant(createdAt, "rental.createdAt");
  const updated = parseServiceInstant(updatedAt, "rental.updatedAt");
  let previousExpected = parseServiceInstant(period.expectedReturnAt, "rental.period.expectedReturnAt");
  let previousExtendedAt = created;
  const start = parseServiceInstant(period.startAt, "rental.period.startAt");
  const extensions: ServiceRentalExtension[] = value.map((entry, index) => {
    const field = "rental.extensions[" + index + "]";
    const extension = readRecord(
      entry,
      field,
      ["previousExpectedReturnAt", "newExpectedReturnAt", "extendedAt"],
      ["previousExpectedReturnAt", "newExpectedReturnAt", "extendedAt"]
    );
    const previousExpectedReturnAt = boundedText(extension.previousExpectedReturnAt, field + ".previousExpectedReturnAt", 64);
    const newExpectedReturnAt = boundedText(extension.newExpectedReturnAt, field + ".newExpectedReturnAt", 64);
    const extendedAt = boundedText(extension.extendedAt, field + ".extendedAt", 64);
    const previous = parseServiceInstant(previousExpectedReturnAt, field + ".previousExpectedReturnAt");
    const next = parseServiceInstant(newExpectedReturnAt, field + ".newExpectedReturnAt");
    const at = parseServiceInstant(extendedAt, field + ".extendedAt");
    if (previous !== previousExpected) {
      throw new RangeError(field + ".previousExpectedReturnAt does not match the previous agreement boundary.");
    }
    if (next <= previous || at >= previous) {
      throw new RangeError(field + " must extend the return boundary before the prior deadline.");
    }
    if (
      at < previousExtendedAt ||
      at > updated ||
      !Number.isSafeInteger((next - start) / 60_000) ||
      next - start > MAJIK_SERVICE_RENTAL_LIMITS.maximumDurationMinutes * 60_000
    ) {
      throw new RangeError(field + " contains an out-of-range extension timestamp or duration.");
    }
    previousExpected = next;
    previousExtendedAt = at;
    return { previousExpectedReturnAt, newExpectedReturnAt, extendedAt };
  });
  return extensions;
}

function moneyDTO(value: MajikMoney): ServiceRentalMoneyDTO {
  return {
    __type: "MajikMoney",
    amount: MajikMoney.prototype.toMinorString.call(value),
    currency: value.currency.code
  };
}

function policySnapshotToDTO(policy: ServiceRentalPolicySnapshot): ServiceRentalAgreementJSON["policySnapshot"] {
  return {
    minimumDurationMinutes: policy.minimumDurationMinutes,
    maximumDurationMinutes: policy.maximumDurationMinutes,
    allowExtensions: policy.allowExtensions,
    maximumExtensions: policy.maximumExtensions,
    allowCancellation: policy.allowCancellation,
    lateFee: policy.lateFee === undefined
      ? null
      : {
          intervalMinutes: policy.lateFee.intervalMinutes,
          unitPrice: moneyDTO(policy.lateFee.unitPrice),
          ...(policy.lateFee.maximumIntervals === undefined
            ? {}
            : { maximumIntervals: policy.lateFee.maximumIntervals })
        }
  };
}

function depositToDTO(deposit: ServiceRentalDeposit): ServiceRentalAgreementJSON["depositSnapshot"] {
  return { amount: moneyDTO(deposit.amount), refundable: deposit.refundable };
}



function normalizeAdditionalCharges(
  value: unknown,
  status: AgreementStatus,
  returnedAt: string | undefined,
  updatedAt: string
): readonly ServiceRentalAdditionalCharge[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail("rental.additionalCharges", "must be an array.");
  if (value.length > MAJIK_SERVICE_RENTAL_LIMITS.additionalCharges) {
    throw new RangeError("rental.additionalCharges exceeds the configured limit.");
  }
  if (value.length > 0 && (status !== ServiceRentalStatus.RETURNED || returnedAt === undefined)) {
    fail("rental.additionalCharges", "are accepted only for a returned agreement.");
  }
  const seen = new Set<string>();
  const returned = returnedAt === undefined ? undefined : parseServiceInstant(returnedAt, "rental.returnedAt");
  const updated = parseServiceInstant(updatedAt, "rental.updatedAt");
  const charges: ServiceRentalAdditionalCharge[] = value.map((entry, index) => {
    const field = "rental.additionalCharges[" + index + "]";
    const charge = readRecord(
      entry,
      field,
      ["id", "description", "amount", "recordedAt"],
      ["id", "description", "amount", "recordedAt"]
    );
    const id = boundedText(charge.id, field + ".id", MAJIK_SERVICE_RENTAL_LIMITS.additionalChargeIdLength);
    if (seen.has(id)) throw new RangeError("rental.additionalCharges contains a duplicate charge ID.");
    seen.add(id);
    const description = boundedText(
      charge.description,
      field + ".description",
      MAJIK_SERVICE_RENTAL_LIMITS.additionalChargeDescriptionLength
    );
    const recordedAt = boundedText(charge.recordedAt, field + ".recordedAt", 64);
    const recorded = parseServiceInstant(recordedAt, field + ".recordedAt");
    if (returned === undefined || recorded < returned || recorded > updated) {
      throw new RangeError(field + ".recordedAt must be between returnedAt and updatedAt.");
    }
    const amount = normalizeServiceRentalDeposit({
      amount: charge.amount,
      refundable: false
    }).amount;
    if (amount.toMinorString() === "0") {
      throw new RangeError(field + ".amount must be greater than zero.");
    }
    return { id, description, amount, recordedAt };
  });
  return charges;
}

/** Calculate a capped charge for every started late interval without using floating-point money arithmetic. */
/** Calculate a deterministic late charge from a captured late-fee policy and explicit return instant. */
export function calculateServiceRentalLateCharge(
  policyValue: ServiceRentalPolicySnapshot,
  expectedReturnAt: string,
  returnedAt: string
): ServiceRentalLateChargeResult | undefined {
  const policy = normalizeServiceRentalPolicySnapshot(policyValue);
  const expected = parseServiceInstant(expectedReturnAt, "expectedReturnAt");
  const returned = parseServiceInstant(returnedAt, "returnedAt");
  if (returned < expected) {
    return policy.lateFee === undefined
      ? undefined
      : {
          overdueMinutes: 0,
          billableIntervals: 0,
          amount: policy.lateFee.unitPrice.multiply(0)
        };
  }
  if (policy.lateFee === undefined) return undefined;
  const overdueMilliseconds = BigInt(returned) - BigInt(expected);
  const intervalMilliseconds = BigInt(policy.lateFee.intervalMinutes) * 60_000n;
  const roundedIntervals =
    (overdueMilliseconds + intervalMilliseconds - 1n) / intervalMilliseconds;
  const maximumIntervals = BigInt(
    policy.lateFee.maximumIntervals ?? MAJIK_SERVICE_RENTAL_LIMITS.maximumLateFeeIntervals
  );
  const billableIntervals = Number(
    roundedIntervals > maximumIntervals ? maximumIntervals : roundedIntervals
  );
  const amount = policy.lateFee.unitPrice.multiply(billableIntervals);
  const amountMinor = MajikMoney.prototype.toMinorString.call(amount);
  if (amountMinor.length > MAJIK_SERVICE_RENTAL_LIMITS.moneyAmountDigits) {
    throw new RangeError("calculated rental late charge exceeds the configured Money amount limit.");
  }
  return {
    overdueMinutes: Number((overdueMilliseconds + 59_999n) / 60_000n),
    billableIntervals,
    amount
  };
}

/** Standalone rental agreement with explicit, deterministic lifecycle transitions. */
/**
 * Standalone rental agreement with captured service terms, asset references,
 * deposit details and validated checkout, extension, return and cancellation transitions.
 */
export class ServiceRentalAgreement {
  readonly id: ReturnType<typeof assertServiceRentalAgreementId>;
  readonly serviceId: ReturnType<typeof assertServiceId>;
  readonly bookingId: ReturnType<typeof assertServiceBookingId> | undefined;
  readonly createdAt: string;
  readonly #assetRecords: readonly ServiceRentalAsset[];
  readonly #capturedPolicySnapshot: ServiceRentalPolicySnapshot;
  readonly #capturedDepositSnapshot: ServiceRentalDeposit | undefined;
  #state: AgreementState;
  /**
   * Create a rental agreement from caller-supplied identity, period and captured policy data.
   *
   * @param init - Complete agreement data, including service identity and explicit timestamps.
   * @throws {TypeError} If required fields or captured values have an unsupported shape.
   * @throws {RangeError} If the rental period or lifecycle history is inconsistent.
   */
  constructor(init: ServiceRentalAgreementInit) {
    const snapshot = cloneServiceMoneyData(init, "rental agreement init");
    const record = readRecord(
      snapshot,
      "rental agreement init",
      [
        "id", "serviceId", "bookingId", "period", "assets", "policySnapshot",
        "depositSnapshot", "status", "createdAt", "updatedAt", "checkedOutAt",
        "returnedAt", "cancelledAt", "cancellationReason", "extensions", "lateCharge", "additionalCharges"
      ],
      ["id", "serviceId", "period", "createdAt"]
    );
    this.id = assertServiceRentalAgreementId(record.id);
    this.serviceId = assertServiceId(record.serviceId);
    this.bookingId = record.bookingId === undefined
      ? undefined
      : assertServiceBookingId(record.bookingId);
    this.#assetRecords = normalizeAssets(record.assets);
    this.#capturedPolicySnapshot = normalizeServiceRentalPolicySnapshot(
      record.policySnapshot === undefined ? {} : record.policySnapshot
    );
    this.#capturedDepositSnapshot = record.depositSnapshot === undefined
      ? undefined
      : normalizeServiceRentalDeposit(record.depositSnapshot);

    const period = normalizePeriod(record.period);
    const duration = parseServiceInstant(period.expectedReturnAt, "rental.period.expectedReturnAt") -
      parseServiceInstant(period.startAt, "rental.period.startAt");
    const durationMinutes = duration / 60_000;
    if (
      !Number.isSafeInteger(durationMinutes) ||
      durationMinutes < this.#capturedPolicySnapshot.minimumDurationMinutes ||
      durationMinutes > this.#capturedPolicySnapshot.maximumDurationMinutes
    ) {
      throw new RangeError("rental.period duration is outside the captured rental policy limits.");
    }

    if (
      this.#capturedDepositSnapshot !== undefined &&
      this.#capturedPolicySnapshot.lateFee !== undefined &&
      this.#capturedDepositSnapshot.amount.currency.code !== this.#capturedPolicySnapshot.lateFee.unitPrice.currency.code
    ) {
      throw new RangeError("rental.depositSnapshot and rental late fee must use the same currency.");
    }

    const createdAt = boundedText(record.createdAt, "rental.createdAt", 64);
    parseServiceInstant(createdAt, "rental.createdAt");
    this.createdAt = createdAt;
    const updatedAt = boundedText(record.updatedAt === undefined ? createdAt : record.updatedAt, "rental.updatedAt", 64);
    parseServiceInstant(updatedAt, "rental.updatedAt");
    const status = record.status === undefined ? ServiceRentalStatus.RESERVED : record.status;
    if (!Object.values(ServiceRentalStatus).some((candidate) => candidate === status)) {
      fail("rental.status", "must be a supported ServiceRentalStatus.");
    }

    const optionalTimestamp = (key: string): string | undefined => {
      const value = record[key];
      if (value === undefined) return undefined;
      const timestamp = boundedText(value, "rental." + key, 64);
      parseServiceInstant(timestamp, "rental." + key);
      return timestamp;
    };
    const checkedOutAt = optionalTimestamp("checkedOutAt");
    const returnedAt = optionalTimestamp("returnedAt");
    const cancelledAt = optionalTimestamp("cancelledAt");
    const cancellationReason = record.cancellationReason === undefined
      ? undefined
      : boundedText(
          record.cancellationReason,
          "rental.cancellationReason",
          MAJIK_SERVICE_RENTAL_LIMITS.cancellationReasonLength
        );
    let initialPeriod = period;
    if (Array.isArray(record.extensions) && record.extensions.length > 0) {
      const firstExtension = readRecord(
        record.extensions[0],
        "rental.extensions[0]",
        ["previousExpectedReturnAt", "newExpectedReturnAt", "extendedAt"],
        ["previousExpectedReturnAt", "newExpectedReturnAt", "extendedAt"]
      );
      initialPeriod = {
        ...period,
        expectedReturnAt: boundedText(
          firstExtension.previousExpectedReturnAt,
          "rental.extensions[0].previousExpectedReturnAt",
          64
        )
      };
    }
    const extensions = normalizeExtensions(
      record.extensions,
      this.#capturedPolicySnapshot.maximumExtensions,
      createdAt,
      initialPeriod,
      updatedAt
    );
    if (
      extensions.length > 0 &&
      extensions[extensions.length - 1]!.newExpectedReturnAt !== period.expectedReturnAt
    ) {
      throw new RangeError("rental.period.expectedReturnAt must match the final extension boundary.");
    }
    const expectedReturnAt = extensions.length === 0
      ? period.expectedReturnAt
      : extensions[extensions.length - 1]!.newExpectedReturnAt;
    const currentPeriod = { ...period, expectedReturnAt };
    let lateCharge: MajikMoney | undefined;
    if (record.lateCharge !== undefined) {
      lateCharge = normalizeServiceRentalDeposit({
        amount: record.lateCharge,
        refundable: false
      }).amount;
      if (this.#capturedPolicySnapshot.lateFee === undefined) {
        fail("rental.lateCharge", "is not valid without a captured late-fee policy.");
      }
      if (lateCharge.currency.code !== this.#capturedPolicySnapshot.lateFee.unitPrice.currency.code) {
        fail("rental.lateCharge", "must use the captured late-fee currency.");
      }
    }

    const additionalCharges = normalizeAdditionalCharges(
      record.additionalCharges,
      status as AgreementStatus,
      returnedAt,
      updatedAt
    );
    const agreementCurrency =
      this.#capturedDepositSnapshot?.amount.currency.code ??
      this.#capturedPolicySnapshot.lateFee?.unitPrice.currency.code ??
      additionalCharges[0]?.amount.currency.code;
    if (
      agreementCurrency !== undefined &&
      additionalCharges.some((charge) => charge.amount.currency.code !== agreementCurrency)
    ) {
      throw new RangeError("rental.additionalCharges must use the agreement currency.");
    }

    this.#state = {
      status: status as AgreementStatus,
      period: currentPeriod,
      updatedAt,
      extensions,
      additionalCharges,
      ...(checkedOutAt === undefined ? {} : { checkedOutAt }),
      ...(returnedAt === undefined ? {} : { returnedAt }),
      ...(cancelledAt === undefined ? {} : { cancelledAt }),
      ...(cancellationReason === undefined ? {} : { cancellationReason }),
      ...(lateCharge === undefined ? {} : { lateCharge })
    };
    this.validateHistory();
    for (const key of ["id", "serviceId", "bookingId", "createdAt"] as const) {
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

  /** Current rental agreement lifecycle status. */
  get status(): AgreementStatus { return this.#state.status; }
  /** Detached planned rental period, including start and expected-return instants. */
  get period(): ServiceRentalPeriod { return cloneServiceData(this.#state.period); }
  /** Detached opaque asset references and quantities assigned to the agreement. */
  get assets(): readonly ServiceRentalAsset[] { return cloneServiceData(this.#assetRecords); }
  /** Detached rental terms captured when the agreement was created. */
  get policySnapshot(): ServiceRentalPolicySnapshot {
    return cloneServiceMoneyData(this.#capturedPolicySnapshot, "rental.policySnapshot");
  }
  /** Detached deposit terms captured when the agreement was created, when a deposit applies. */
  get depositSnapshot(): ServiceRentalDeposit | undefined {
    return this.#capturedDepositSnapshot === undefined
      ? undefined
      : cloneServiceMoneyData(this.#capturedDepositSnapshot, "rental.depositSnapshot");
  }
  /** Detached history of accepted expected-return extensions. */
  get extensions(): readonly ServiceRentalExtension[] { return cloneServiceData(this.#state.extensions); }
  /** Last explicit lifecycle or schedule update time. */
  get updatedAt(): string { return this.#state.updatedAt; }
  /** Time at which the rental was checked out, if checkout has occurred. */
  get checkedOutAt(): string | undefined { return this.#state.checkedOutAt; }
  /** Time at which the rental was returned, if return has occurred. */
  get returnedAt(): string | undefined { return this.#state.returnedAt; }
  /** Time at which the rental was cancelled, if cancellation has occurred. */
  get cancelledAt(): string | undefined { return this.#state.cancelledAt; }
  /** Optional reason captured when the rental was cancelled. */
  get cancellationReason(): string | undefined { return this.#state.cancellationReason; }
  /** Calculated MajikMoney late charge captured on return, if applicable. */
  get lateCharge(): MajikMoney | undefined { return this.#state.lateCharge; }
  /** Detached explicit post-return charges supplied by the application. */
  get additionalCharges(): readonly ServiceRentalAdditionalCharge[] {
    return this.#state.additionalCharges.map((charge) => ({
      ...charge,
      amount: MajikMoney.fromMinor(charge.amount.toMinorString(), charge.amount.currency.code)
    }));
  }

  /** True only for a checked-out agreement past its current expected return instant. */
  isOverdue(asOf: string): boolean {
    const now = parseServiceInstant(asOf, "asOf");
    return this.#state.status === ServiceRentalStatus.CHECKED_OUT &&
      now > parseServiceInstant(this.#state.period.expectedReturnAt, "rental.period.expectedReturnAt");
  }

  /** Check out a reserved rental at or after its planned start and before its return deadline. */
  checkout(asOf: string): this {
    const now = parseServiceInstant(asOf, "asOf");
    this.assertTransitionTime(asOf, now);
    if (this.#state.status !== ServiceRentalStatus.RESERVED) {
      throw new RangeError("Only reserved rental agreements can be checked out.");
    }
    if (now < parseServiceInstant(this.#state.period.startAt, "rental.period.startAt")) {
      throw new RangeError("A rental cannot be checked out before its planned start.");
    }
    if (now >= parseServiceInstant(this.#state.period.expectedReturnAt, "rental.period.expectedReturnAt")) {
      throw new RangeError("A rental cannot be checked out at or after its expected return.");
    }
    this.#state = {
      ...this.#state,
      status: ServiceRentalStatus.CHECKED_OUT,
      checkedOutAt: asOf,
      updatedAt: asOf
    };
    return this;
  }

  /** Extend a reserved or checked-out rental before its current return deadline. */
  extend(input: { readonly expectedReturnAt: string; readonly asOf: string }): this {
    const command = cloneServiceData(input, "rental extension input");
    const record = readRecord(
      command,
      "rental extension input",
      ["expectedReturnAt", "asOf"],
      ["expectedReturnAt", "asOf"]
    );
    const asOf = boundedText(record.asOf, "rental extension input.asOf", 64);
    const now = parseServiceInstant(asOf, "rental extension input.asOf");
    this.assertTransitionTime(asOf, now);
    if (
      this.#state.status !== ServiceRentalStatus.RESERVED &&
      this.#state.status !== ServiceRentalStatus.CHECKED_OUT
    ) {
      throw new RangeError("Only reserved or checked-out rental agreements can be extended.");
    }
    if (!this.#capturedPolicySnapshot.allowExtensions) {
      throw new RangeError("Extensions are disabled by the captured rental policy.");
    }
    if (this.#state.extensions.length >= this.#capturedPolicySnapshot.maximumExtensions) {
      throw new RangeError("The captured maximum extension count has been reached.");
    }
    const previousExpectedReturnAt = this.#state.period.expectedReturnAt;
    const previousExpected = parseServiceInstant(previousExpectedReturnAt, "rental.period.expectedReturnAt");
    if (now >= previousExpected) {
      throw new RangeError("A rental extension must be requested before the current return deadline.");
    }
    const newExpectedReturnAt = boundedText(record.expectedReturnAt, "rental extension input.expectedReturnAt", 64);
    const next = parseServiceInstant(newExpectedReturnAt, "rental extension input.expectedReturnAt");
    if (next <= previousExpected || next <= now) {
      throw new RangeError("The extended return deadline must be later than the current deadline and asOf.");
    }
    const totalMinutes = (next - parseServiceInstant(this.#state.period.startAt, "rental.period.startAt")) / 60_000;
    if (!Number.isSafeInteger(totalMinutes) || totalMinutes > this.#capturedPolicySnapshot.maximumDurationMinutes) {
      throw new RangeError("The extended rental duration exceeds the captured maximum duration.");
    }
    const extension: ServiceRentalExtension = {
      previousExpectedReturnAt,
      newExpectedReturnAt,
      extendedAt: asOf
    };
    this.#state = {
      ...this.#state,
      period: { ...this.#state.period, expectedReturnAt: newExpectedReturnAt },
      extensions: [...this.#state.extensions, extension],
      updatedAt: asOf
    };
    return this;
  }

  /** Record a return and snapshot the deterministic late charge, if configured. */
  returnRental(asOf: string): this {
    const now = parseServiceInstant(asOf, "asOf");
    this.assertTransitionTime(asOf, now);
    if (this.#state.status !== ServiceRentalStatus.CHECKED_OUT) {
      throw new RangeError("Only checked-out rental agreements can be returned.");
    }
    if (this.#state.checkedOutAt === undefined || now < parseServiceInstant(this.#state.checkedOutAt, "rental.checkedOutAt")) {
      throw new RangeError("A rental cannot be returned before it was checked out.");
    }
    const result = calculateServiceRentalLateCharge(
      this.#capturedPolicySnapshot,
      this.#state.period.expectedReturnAt,
      asOf
    );
    this.#state = {
      ...this.#state,
      status: ServiceRentalStatus.RETURNED,
      returnedAt: asOf,
      updatedAt: asOf,
      ...(result === undefined ? {} : { lateCharge: result.amount })
    };
    return this;
  }

  /** Cancel a reserved agreement before its planned start when the captured policy permits it. */
  cancel(input: { readonly asOf: string; readonly reason?: string }): this {
    const command = cloneServiceData(input, "rental cancellation input");
    const record = readRecord(
      command,
      "rental cancellation input",
      ["asOf", "reason"],
      ["asOf"]
    );
    const asOf = boundedText(record.asOf, "rental cancellation input.asOf", 64);
    const now = parseServiceInstant(asOf, "rental cancellation input.asOf");
    this.assertTransitionTime(asOf, now);
    if (this.#state.status !== ServiceRentalStatus.RESERVED) {
      throw new RangeError("Only reserved rental agreements can be cancelled.");
    }
    if (!this.#capturedPolicySnapshot.allowCancellation) {
      throw new RangeError("Cancellation is disabled by the captured rental policy.");
    }
    if (now >= parseServiceInstant(this.#state.period.startAt, "rental.period.startAt")) {
      throw new RangeError("A rental cannot be cancelled at or after its planned start.");
    }
    const reason = record.reason === undefined
      ? undefined
      : boundedText(
          record.reason,
          "rental cancellation input.reason",
          MAJIK_SERVICE_RENTAL_LIMITS.cancellationReasonLength
        );
    this.#state = {
      ...this.#state,
      status: ServiceRentalStatus.CANCELLED,
      cancelledAt: asOf,
      updatedAt: asOf,
      ...(reason === undefined ? {} : { cancellationReason: reason })
    };
    return this;
  }


  /** Record an explicit post-return charge supplied by the consuming application. */
  addAdditionalCharge(input: {
    readonly id: string;
    readonly description: string;
    readonly amount: MajikMoney;
    readonly asOf: string;
  }): this {
    const command = cloneServiceMoneyData(input, "rental additional charge input");
    const record = readRecord(
      command,
      "rental additional charge input",
      ["id", "description", "amount", "asOf"],
      ["id", "description", "amount", "asOf"]
    );
    const asOf = boundedText(record.asOf, "rental additional charge input.asOf", 64);
    const now = parseServiceInstant(asOf, "rental additional charge input.asOf");
    this.assertTransitionTime(asOf, now);
    if (this.#state.status !== ServiceRentalStatus.RETURNED || this.#state.returnedAt === undefined) {
      throw new RangeError("Additional charges can be recorded only after a rental is returned.");
    }
    if (now < parseServiceInstant(this.#state.returnedAt, "rental.returnedAt")) {
      throw new RangeError("An additional charge cannot precede the rental return.");
    }
    if (this.#state.additionalCharges.length >= MAJIK_SERVICE_RENTAL_LIMITS.additionalCharges) {
      throw new RangeError("The maximum additional charge count has been reached.");
    }
    const candidate = normalizeAdditionalCharges(
      [
        ...this.#state.additionalCharges,
        {
          id: record.id,
          description: record.description,
          amount: record.amount,
          recordedAt: asOf
        }
      ],
      this.#state.status,
      this.#state.returnedAt,
      asOf
    );
    const agreementCurrency =
      this.#capturedDepositSnapshot?.amount.currency.code ??
      this.#capturedPolicySnapshot.lateFee?.unitPrice.currency.code ??
      candidate[0]?.amount.currency.code;
    if (
      agreementCurrency !== undefined &&
      candidate.some((charge) => charge.amount.currency.code !== agreementCurrency)
    ) {
      throw new RangeError("rental.additionalCharges must use the agreement currency.");
    }
    this.#state = { ...this.#state, additionalCharges: candidate, updatedAt: asOf };
    return this;
  }

  /** Return the versioned detached envelope with canonical Money DTOs. */
  toJSON(): ServiceRentalAgreementJSON {
    const policy = policySnapshotToDTO(this.#capturedPolicySnapshot);
    return {
      schemaVersion: MAJIK_SERVICE_RENTAL_SCHEMA_VERSION,
      __type: "ServiceRentalAgreement",
      __object: "json",
      id: this.id,
      serviceId: this.serviceId,
      bookingId: this.bookingId ?? null,
      status: this.#state.status,
      period: cloneServiceData(this.#state.period),
      assets: cloneServiceData(this.#assetRecords),
      policySnapshot: policy,
      depositSnapshot: this.#capturedDepositSnapshot === undefined
        ? null
        : depositToDTO(this.#capturedDepositSnapshot),
      extensions: cloneServiceData(this.#state.extensions),
      createdAt: this.createdAt,
      updatedAt: this.#state.updatedAt,
      checkedOutAt: this.#state.checkedOutAt ?? null,
      returnedAt: this.#state.returnedAt ?? null,
      cancelledAt: this.#state.cancelledAt ?? null,
      cancellationReason: this.#state.cancellationReason ?? null,
      lateCharge: this.#state.lateCharge === undefined ? null : moneyDTO(this.#state.lateCharge),
      additionalCharges: this.#state.additionalCharges.map((charge) => ({
        id: charge.id,
        description: charge.description,
        amount: moneyDTO(charge.amount),
        recordedAt: charge.recordedAt
      }))
    };
  }

  /** Validate a lifecycle timestamp against creation time and the previous update. */
  private assertTransitionTime(asOf: string, instant: number): void {
    if (typeof asOf !== "string" || asOf.trim() !== asOf) {
      throw new TypeError("asOf must be a trimmed ISO-8601 instant with an explicit offset.");
    }
    if (instant < parseServiceInstant(this.createdAt, "rental.createdAt")) {
      throw new RangeError("A rental transition cannot precede its creation.");
    }
    if (instant < parseServiceInstant(this.#state.updatedAt, "rental.updatedAt")) {
      throw new RangeError("A rental transition cannot move time backwards.");
    }
  }

  /** Check that lifecycle timestamps, status and captured policy history form a valid agreement state. */
  private validateHistory(): void {
    const created = parseServiceInstant(this.createdAt, "rental.createdAt");
    const updated = parseServiceInstant(this.#state.updatedAt, "rental.updatedAt");
    if (updated < created) throw new RangeError("rental.updatedAt cannot precede createdAt.");
    const readHistory = (value: string | undefined, field: string): number | undefined => {
      if (value === undefined) return undefined;
      const instant = parseServiceInstant(value, field);
      if (instant < created || instant > updated) throw new RangeError(field + " must be between createdAt and updatedAt.");
      return instant;
    };
    const checkedOut = readHistory(this.#state.checkedOutAt, "rental.checkedOutAt");
    const returned = readHistory(this.#state.returnedAt, "rental.returnedAt");
    const cancelled = readHistory(this.#state.cancelledAt, "rental.cancelledAt");
    const start = parseServiceInstant(this.#state.period.startAt, "rental.period.startAt");
    const expectedReturn = parseServiceInstant(this.#state.period.expectedReturnAt, "rental.period.expectedReturnAt");
    const createdExtensions = this.#state.extensions;
    if (
      this.#state.status !== ServiceRentalStatus.CANCELLED &&
      this.#state.cancellationReason !== undefined
    ) {
      fail("rental.cancellationReason", "is only valid for a cancelled agreement.");
    }
    if (this.#state.status === ServiceRentalStatus.RESERVED) {
      if (checkedOut !== undefined || returned !== undefined || cancelled !== undefined || this.#state.lateCharge !== undefined) {
        fail("rental", "a reserved agreement cannot contain checkout, return, cancellation or late-charge state.");
      }
    } else if (this.#state.status === ServiceRentalStatus.CHECKED_OUT) {
      if (checkedOut === undefined || returned !== undefined || cancelled !== undefined || this.#state.lateCharge !== undefined) {
        fail("rental", "a checked-out agreement requires checkedOutAt and cannot contain return or cancellation state.");
      }
      if (checkedOut < start || checkedOut >= expectedReturn) {
        throw new RangeError("rental.checkedOutAt must fall on or after startAt and before expectedReturnAt.");
      }
    } else if (this.#state.status === ServiceRentalStatus.RETURNED) {
      if (checkedOut === undefined || returned === undefined || cancelled !== undefined) {
        fail("rental", "a returned agreement requires checkout and return timestamps and cannot be cancelled.");
      }
      if (checkedOut < start || checkedOut >= expectedReturn) {
        throw new RangeError("rental.checkedOutAt must fall on or after startAt and before expectedReturnAt.");
      }
      if (returned < checkedOut) throw new RangeError("rental.returnedAt cannot precede checkedOutAt.");
      const expectedCharge = calculateServiceRentalLateCharge(
        this.#capturedPolicySnapshot,
        this.#state.period.expectedReturnAt,
        this.#state.returnedAt!
      );
      if (
        expectedCharge === undefined
          ? this.#state.lateCharge !== undefined
          : this.#state.lateCharge === undefined ||
            this.#state.lateCharge.toMinorString() !== expectedCharge.amount.toMinorString()
      ) {
        fail("rental.lateCharge", "does not match the captured late-fee policy and returnedAt.");
      }
    } else if (this.#state.status === ServiceRentalStatus.CANCELLED) {
      if (cancelled === undefined || checkedOut !== undefined || returned !== undefined || this.#state.lateCharge !== undefined) {
        fail("rental", "a cancelled agreement requires cancelledAt and cannot contain checkout or return state.");
      }
      if (cancelled >= start) throw new RangeError("rental.cancelledAt must precede the planned start.");
    }
    if (this.#state.status !== ServiceRentalStatus.RETURNED && this.#state.additionalCharges.length > 0) {
      fail("rental.additionalCharges", "are only valid for a returned agreement.");
    }
    if (this.#state.status !== ServiceRentalStatus.RETURNED && this.#state.lateCharge !== undefined) {
      fail("rental.lateCharge", "is only valid for a returned agreement.");
    }
    if (this.#state.status === ServiceRentalStatus.CANCELLED && this.#capturedPolicySnapshot.allowCancellation === false) {
      fail("rental.status", "cannot be cancelled under the captured policy.");
    }
    if (createdExtensions.length > this.#capturedPolicySnapshot.maximumExtensions) {
      throw new RangeError("rental.extensions exceeds the captured maximum extension count.");
    }
    const totalDuration = (expectedReturn - start) / 60_000;
    if (totalDuration > this.#capturedPolicySnapshot.maximumDurationMinutes) {
      throw new RangeError("rental.period exceeds the captured maximum duration.");
    }
  }
}

/** Create a standalone agreement from an active service rental policy. */
/** Minimal service contract accepted by the rental agreement factory. */
/** Minimal service reference required to create a rental agreement without coupling the agreement to the full service class. */
export interface ServiceRentalOwner {
  readonly id: ReturnType<typeof assertServiceId>;
  readonly metadata: Pick<ServiceMetadata, "rentalPolicy">;
  /** Validate the referenced service before capturing its rental policy. */
  assertValid(): unknown;
}

/** Create a standalone agreement from any generic MajikService instance. */
/** Create a validated standalone rental agreement bound to a service and its current rental policy. */
export function createServiceRentalAgreement(
  service: ServiceRentalOwner,
  input: CreateServiceRentalAgreementInput
): ServiceRentalAgreement {
  service.assertValid();
  const rentalPolicy = service.metadata.rentalPolicy;
  if (rentalPolicy === undefined) {
    throw new RangeError("This service does not have a configured rental policy.");
  }
  const command = cloneServiceData(input, "rental agreement input");
  const record = readRecord(
    command,
    "rental agreement input",
    ["id", "bookingId", "period", "assets", "createdAt"],
    ["id", "period", "createdAt"]
  );
  const policy = normalizeServiceRentalPolicy(rentalPolicy);
  const { deposit, ...policySnapshot } = policy;
  return new ServiceRentalAgreement({
    id: record.id as ServiceRentalAgreementInit["id"],
    serviceId: service.id,
    ...(record.bookingId === undefined ? {} : { bookingId: record.bookingId as NonNullable<ServiceRentalAgreementInit["bookingId"]> }),
    period: record.period as ServiceRentalAgreementInit["period"],
    ...(record.assets === undefined ? {} : { assets: record.assets as NonNullable<ServiceRentalAgreementInit["assets"]> }),
    policySnapshot,
    ...(deposit === undefined ? {} : { depositSnapshot: deposit }),
    createdAt: record.createdAt as string
  });
}

/** Create a standalone rental agreement without a service policy for import or explicit domain construction. */
/** Create a validated standalone rental agreement from an explicit service owner and caller-supplied input. */
export function createStandaloneServiceRentalAgreement(
  init: ServiceRentalAgreementInit
): ServiceRentalAgreement {
  return new ServiceRentalAgreement(init);
}

Object.freeze(ServiceRentalAgreement.prototype);
Object.freeze(ServiceRentalAgreement);
