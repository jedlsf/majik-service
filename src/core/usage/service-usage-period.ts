import { isPlainRecord } from "@thezelijah/majik-sku";
import type { ServiceUsagePeriodUnit, ServiceUsageQuotaPeriod, ServiceUsageWindow } from "../contracts/service-usage.js";
import { MAJIK_SERVICE_USAGE_LIMITS } from "../constants/service-usage.js";
import {
  addServiceLocalDays, createServiceTimeZoneFormatter, parseServiceInstant,
  serviceLocalDate, serviceLocalDateTimeToInstant, serviceWeekday
} from "../utils/service-date-time.js";
import { cloneServiceData } from "../utils/service-data.js";
import { normalizeServiceUsagePeriod } from "./service-usage-policy.js";

function nextPeriodStart(date: string, unit: ServiceUsagePeriodUnit): string {
  if (unit === "day") return addServiceLocalDays(date, 1);
  if (unit === "week") return addServiceLocalDays(date, 7);
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  if (unit === "year" || month === 12) {
    if (year >= 9999) throw new RangeError("usage quota period exceeds the supported calendar year range.");
    return String(year + 1).padStart(4, "0") + "-01-01";
  }
  return date.slice(0, 4) + "-" + String(month + 1).padStart(2, "0") + "-01";
}

/** Resolve the calendar quota window containing an explicit instant in the policy's IANA time zone. */
export function resolveServiceUsageWindow(periodValue: ServiceUsageQuotaPeriod, at: string): ServiceUsageWindow {
  const period = normalizeServiceUsagePeriod(periodValue);
  const atMilliseconds = parseServiceInstant(at, "usage window at");
  const formatter = createServiceTimeZoneFormatter(period.timeZone);
  const localDate = serviceLocalDate(atMilliseconds, formatter);
  let startDate = localDate;
  if (period.unit === "week") {
    const weekday = serviceWeekday(localDate);
    const weekStartsOn = period.weekStartsOn ?? 1;
    startDate = addServiceLocalDays(localDate, -((weekday - weekStartsOn + 7) % 7));
  } else if (period.unit === "month") {
    startDate = localDate.slice(0, 7) + "-01";
  } else if (period.unit === "year") {
    startDate = localDate.slice(0, 4) + "-01-01";
  }
  const endDate = nextPeriodStart(startDate, period.unit);
  if (Number(endDate.slice(0, endDate.indexOf("-"))) > 9999) {
    throw new RangeError("usage quota period exceeds the supported calendar year range.");
  }
  const startMilliseconds = serviceLocalDateTimeToInstant(startDate, "00:00", period.timeZone, "start");
  const endMilliseconds = serviceLocalDateTimeToInstant(endDate, "00:00", period.timeZone, "end");
  if (endMilliseconds <= startMilliseconds) throw new RangeError("usage quota window end must be later than its start.");
  const id = period.unit + ":" + startDate + "@" + period.timeZone;
  if (id.length > MAJIK_SERVICE_USAGE_LIMITS.windowIdLength) throw new RangeError("usage quota window ID exceeds the configured length limit.");
  return {
    id,
    unit: period.unit,
    timeZone: period.timeZone,
    startAt: new Date(startMilliseconds).toISOString(),
    endAt: new Date(endMilliseconds).toISOString(),
    ...(period.unit === "week" ? { weekStartsOn: period.weekStartsOn ?? 1 } : {})
  };
}

/** Validate and return a detached canonical usage aggregation window. */
export function normalizeServiceUsageWindow(value: unknown): ServiceUsageWindow {
  const snapshot = cloneServiceData(value, "usage window");
  let plain = false;
  try { plain = isPlainRecord(snapshot); } catch { throw new TypeError("usage window cannot be inspected safely."); }
  if (!plain) throw new TypeError("usage window must be a plain object.");
  const record = snapshot as Record<string, unknown>;
  let keys: PropertyKey[];
  try { keys = Reflect.ownKeys(record); } catch { throw new TypeError("usage window contains unreadable properties."); }
  const allowed = new Set(["id", "unit", "timeZone", "startAt", "endAt", "weekStartsOn"]);
  for (const key of keys) {
    if (typeof key !== "string" || !allowed.has(key)) throw new TypeError("usage window contains an unsupported field: " + String(key) + ".");
  }
  if (typeof record.id !== "string" || record.id.length === 0 || record.id.length > MAJIK_SERVICE_USAGE_LIMITS.windowIdLength) {
    throw new TypeError("usage window.id must be a non-empty bounded string.");
  }
  if (record.unit !== "day" && record.unit !== "week" && record.unit !== "month" && record.unit !== "year") {
    throw new TypeError("usage window.unit must be day, week, month or year.");
  }
  if (typeof record.timeZone !== "string" || record.timeZone.length > MAJIK_SERVICE_USAGE_LIMITS.timeZoneLength) {
    throw new TypeError("usage window.timeZone must be a bounded IANA time-zone identifier.");
  }
  createServiceTimeZoneFormatter(record.timeZone);
  const start = parseServiceInstant(record.startAt, "usage window.startAt");
  const end = parseServiceInstant(record.endAt, "usage window.endAt");
  if (end <= start) throw new RangeError("usage window.endAt must be later than startAt.");
  let weekStartsOn: number | undefined;
  if (record.unit === "week") {
    const candidate = record.weekStartsOn;
    if (
      typeof candidate !== "number" ||
      !Number.isSafeInteger(candidate) ||
      candidate < 1 ||
      candidate > 7
    ) {
      throw new TypeError("usage window.weekStartsOn must be an ISO weekday between 1 and 7.");
    }
    weekStartsOn = candidate;
  } else if (record.weekStartsOn !== undefined) {
    throw new TypeError("usage window.weekStartsOn is supported only for weekly windows.");
  }
  const normalizedStartAt = new Date(start).toISOString();
  const normalizedEndAt = new Date(end).toISOString();
  const expected = resolveServiceUsageWindow({
    unit: record.unit,
    timeZone: record.timeZone,
    ...(weekStartsOn === undefined ? {} : { weekStartsOn })
  }, normalizedStartAt);
  if (
    expected.id !== record.id ||
    expected.startAt !== normalizedStartAt ||
    expected.endAt !== normalizedEndAt
  ) {
    throw new RangeError("usage window does not match its canonical calendar boundaries.");
  }
  return expected;
}
