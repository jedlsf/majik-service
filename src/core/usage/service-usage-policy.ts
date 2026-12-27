import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_USAGE_LIMITS } from "../constants/service-usage.js";
import type {
  ServiceUsageMeter,
  ServiceUsageOveragePricing,
  ServiceUsagePeriodUnit,
  ServiceUsagePolicy,
  ServiceUsageQuota,
  ServiceUsageQuotaPeriod,
  ServiceUsageRounding,
  ServiceUsageRolloverPolicy
} from "../contracts/service-usage.js";
import { assertServiceUsageMeterId } from "../types/service-usage-id.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";
import { createServiceTimeZoneFormatter } from "../utils/service-date-time.js";

type PlainRecord = Record<string, unknown>;

function fail(field: string, reason: string): never {
  throw new TypeError(field + " " + reason);
}

function readRecord(value: unknown, field: string, allowed: readonly string[], required: readonly string[]): PlainRecord {
  let plain = false;
  try { plain = isPlainRecord(value); } catch { fail(field, "cannot be inspected safely."); }
  if (!plain) fail(field, "must be a plain object.");
  const record = value as PlainRecord;
  let keys: PropertyKey[];
  try { keys = Reflect.ownKeys(record); } catch { fail(field, "contains unreadable properties."); }
  const supported = new Set(allowed);
  for (const key of keys) {
    if (typeof key !== "string" || !supported.has(key)) fail(field, "contains an unsupported field: " + String(key) + ".");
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

function readArray(value: unknown, field: string, maximum: number, minimum = 0): readonly unknown[] {
  if (!Array.isArray(value)) fail(field, "must be an array.");
  if (value.length < minimum || value.length > maximum) {
    throw new RangeError(field + " must contain between " + minimum + " and " + maximum + " entries.");
  }
  return value;
}

function assertText(value: unknown, field: string, maximum: number): string {
  if (typeof value !== "string" || value.length === 0 || value.trim() !== value || value.length > maximum) {
    fail(field, "must be a non-empty trimmed string within the configured length limit.");
  }
  return value;
}

function assertUnits(value: unknown, field: string, allowZero: boolean): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < (allowZero ? 0 : 1) ||
    value > MAJIK_SERVICE_USAGE_LIMITS.maximumTotalQuantity
  ) {
    fail(field, "must be a " + (allowZero ? "non-negative" : "positive") + " bounded safe integer.");
  }
  return value;
}

function readMoney(value: unknown, field: string): MajikMoney {
  if (!(value instanceof MajikMoney)) fail(field, "must be a MajikMoney instance.");
  let keys: PropertyKey[];
  try { keys = Reflect.ownKeys(value); } catch { fail(field, "cannot be inspected safely."); }
  const amountDescriptor = Object.getOwnPropertyDescriptor(value, "amount");
  const currencyDescriptor = Object.getOwnPropertyDescriptor(value, "currency");
  if (
    keys.length !== 2 || !keys.includes("amount") || !keys.includes("currency") ||
    amountDescriptor === undefined || !("value" in amountDescriptor) ||
    currencyDescriptor === undefined || !("value" in currencyDescriptor) ||
    Object.getOwnPropertyDescriptor(value, "toMinorString") !== undefined ||
    Object.getOwnPropertyDescriptor(value, "isNegative") !== undefined
  ) fail(field, "must be an unmodified MajikMoney instance.");
  const currency = currencyDescriptor.value;
  if (typeof currency !== "object" || currency === null) fail(field, "must use a supported currency.");
  const codeDescriptor = Object.getOwnPropertyDescriptor(currency, "code");
  if (
    codeDescriptor === undefined || !("value" in codeDescriptor) ||
    typeof codeDescriptor.value !== "string" ||
    !Object.prototype.hasOwnProperty.call(CURRENCIES, codeDescriptor.value) ||
    CURRENCIES[codeDescriptor.value] !== currency
  ) fail(field, "must use a supported canonical currency.");
  let amount: string;
  let negative: boolean;
  try {
    amount = MajikMoney.prototype.toMinorString.call(value);
    negative = MajikMoney.prototype.isNegative.call(value);
  } catch {
    fail(field, "must contain a finite valid amount.");
  }
  if (!/^(0|-?[1-9][0-9]*)$/.test(amount) || negative) fail(field, "must contain a canonical non-negative amount.");
  return value;
}

/** Validate and return a detached usage meter definition. */
export function normalizeServiceUsageMeter(value: unknown): ServiceUsageMeter {
  const record = readRecord(value, "usage meter", ["id", "name", "unit", "maximumEventQuantity"], ["id", "name", "unit"]);
  const output: {
    id: ServiceUsageMeter["id"]; name: string; unit: string; maximumEventQuantity?: number;
  } = {
    id: assertServiceUsageMeterId(record.id),
    name: assertText(record.name, "usage meter.name", MAJIK_SERVICE_USAGE_LIMITS.nameLength),
    unit: assertText(record.unit, "usage meter.unit", MAJIK_SERVICE_USAGE_LIMITS.unitLength)
  };
  if (record.maximumEventQuantity !== undefined) {
    const maximum = assertUnits(record.maximumEventQuantity, "usage meter.maximumEventQuantity", false);
    if (maximum > MAJIK_SERVICE_USAGE_LIMITS.maximumEventQuantity) fail("usage meter.maximumEventQuantity", "exceeds the maximum event quantity.");
    output.maximumEventQuantity = maximum;
  }
  return output;
}

/** Validate and return a detached IANA calendar quota-period definition. */
export function normalizeServiceUsagePeriod(value: unknown): ServiceUsageQuotaPeriod {
  const record = readRecord(value, "usage quota period", ["unit", "timeZone", "weekStartsOn"], ["unit", "timeZone"]);
  const unit = record.unit;
  if (unit !== "day" && unit !== "week" && unit !== "month" && unit !== "year") {
    fail("usage quota period.unit", "must be day, week, month or year.");
  }
  const timeZone = assertText(record.timeZone, "usage quota period.timeZone", MAJIK_SERVICE_USAGE_LIMITS.timeZoneLength);
  createServiceTimeZoneFormatter(timeZone);
  const output: { unit: ServiceUsagePeriodUnit; timeZone: string; weekStartsOn?: number } = {
    unit: unit as ServiceUsagePeriodUnit, timeZone
  };
  if (unit === "week") {
    const weekStartsOn = record.weekStartsOn === undefined ? 1 : record.weekStartsOn;
    if (typeof weekStartsOn !== "number" || !Number.isSafeInteger(weekStartsOn) || weekStartsOn < 1 || weekStartsOn > 7) {
      fail("usage quota period.weekStartsOn", "must be an ISO weekday between 1 (Monday) and 7 (Sunday).");
    }
    output.weekStartsOn = weekStartsOn;
  } else if (record.weekStartsOn !== undefined) {
    fail("usage quota period.weekStartsOn", "is supported only for weekly quota periods.");
  }
  return output;
}

function normalizeRollover(value: unknown): ServiceUsageRolloverPolicy {
  const record = readRecord(value, "usage quota rollover", ["maximumCarryoverUnits"], ["maximumCarryoverUnits"]);
  const maximumCarryoverUnits = assertUnits(record.maximumCarryoverUnits, "usage quota rollover.maximumCarryoverUnits", true);
  if (maximumCarryoverUnits > MAJIK_SERVICE_USAGE_LIMITS.maximumCarryoverUnits) {
    fail("usage quota rollover.maximumCarryoverUnits", "exceeds the configured carryover maximum.");
  }
  return { maximumCarryoverUnits };
}

function normalizeOveragePricing(value: unknown): ServiceUsageOveragePricing {
  const record = readRecord(value, "usage quota overagePricing", ["unitPrice", "billingIncrement", "rounding"], ["unitPrice", "billingIncrement", "rounding"]);
  const billingIncrement = assertUnits(record.billingIncrement, "usage quota overagePricing.billingIncrement", false);
  if (billingIncrement > MAJIK_SERVICE_USAGE_LIMITS.maximumBillingIncrement) {
    fail("usage quota overagePricing.billingIncrement", "exceeds the configured billing increment maximum.");
  }
  if (record.rounding !== "ceil" && record.rounding !== "floor" && record.rounding !== "nearest") {
    fail("usage quota overagePricing.rounding", "must be ceil, floor or nearest.");
  }
  return {
    unitPrice: readMoney(record.unitPrice, "usage quota overagePricing.unitPrice"),
    billingIncrement,
    rounding: record.rounding as ServiceUsageRounding
  };
}

function normalizeQuota(value: unknown): ServiceUsageQuota {
  const record = readRecord(value, "usage quota", [
    "id", "meterId", "period", "includedUnits", "softLimitUnits", "hardLimitUnits", "rollover", "overagePricing"
  ], ["id", "meterId", "period", "includedUnits"]);
  const id = assertText(record.id, "usage quota.id", MAJIK_SERVICE_USAGE_LIMITS.idLength);
  const meterId = assertServiceUsageMeterId(record.meterId);
  const period = normalizeServiceUsagePeriod(record.period);
  const includedUnits = assertUnits(record.includedUnits, "usage quota.includedUnits", true);
  const output: {
    id: string; meterId: ServiceUsageQuota["meterId"]; period: ServiceUsageQuotaPeriod;
    includedUnits: number; softLimitUnits?: number; hardLimitUnits?: number;
    rollover?: ServiceUsageRolloverPolicy; overagePricing?: ServiceUsageOveragePricing;
  } = { id, meterId, period, includedUnits };
  if (record.softLimitUnits !== undefined) {
    output.softLimitUnits = assertUnits(record.softLimitUnits, "usage quota.softLimitUnits", true);
  }
  if (record.hardLimitUnits !== undefined) {
    output.hardLimitUnits = assertUnits(record.hardLimitUnits, "usage quota.hardLimitUnits", true);
    if (output.softLimitUnits !== undefined && output.hardLimitUnits < output.softLimitUnits) {
      fail("usage quota.hardLimitUnits", "cannot be lower than softLimitUnits.");
    }
  }
  if (record.rollover !== undefined) output.rollover = normalizeRollover(record.rollover);
  if (record.overagePricing !== undefined) output.overagePricing = normalizeOveragePricing(record.overagePricing);
  return output;
}

/** Validate and return the complete service usage policy with bounded meters and quotas. */
export function normalizeServiceUsagePolicy(value: unknown): ServiceUsagePolicy {
  const snapshot = cloneServiceMoneyData(value, "usagePolicy");
  const record = readRecord(snapshot, "usagePolicy", ["meters", "quotas"], ["meters"]);
  const meterEntries = readArray(record.meters, "usagePolicy.meters", MAJIK_SERVICE_USAGE_LIMITS.meters, 1);
  const meters = meterEntries.map(normalizeServiceUsageMeter);
  const meterIds = new Set<string>();
  for (const meter of meters) {
    if (meterIds.has(meter.id)) throw new RangeError("usagePolicy.meters contains duplicate meter ID " + meter.id + ".");
    meterIds.add(meter.id);
  }
  const quotaEntries = record.quotas === undefined
    ? []
    : readArray(record.quotas, "usagePolicy.quotas", MAJIK_SERVICE_USAGE_LIMITS.quotas);
  const quotas = quotaEntries.map(normalizeQuota);
  const quotaIds = new Set<string>();
  const quotaMeters = new Set<string>();
  for (const quota of quotas) {
    if (quotaIds.has(quota.id)) throw new RangeError("usagePolicy.quotas contains duplicate quota ID " + quota.id + ".");
    if (quotaMeters.has(quota.meterId)) throw new RangeError("usagePolicy.quotas may define only one quota per meter.");
    if (!meterIds.has(quota.meterId)) throw new RangeError("usagePolicy.quotas references an unknown meter ID: " + quota.meterId + ".");
    quotaIds.add(quota.id);
    quotaMeters.add(quota.meterId);
  }
  return { meters, quotas };
}
