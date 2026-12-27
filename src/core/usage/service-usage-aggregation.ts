import { isPlainRecord } from "@thezelijah/majik-sku";
import type {
  ServiceUsageAggregate, ServiceUsageAggregationOptions, ServiceUsageDuplicatePolicy,
  ServiceUsageEvent, ServiceUsageMeter, ServiceUsageWindow
} from "../contracts/service-usage.js";
import { MAJIK_SERVICE_USAGE_LIMITS } from "../constants/service-usage.js";
import { parseServiceInstant } from "../utils/service-date-time.js";
import { cloneServiceData } from "../utils/service-data.js";
import { createServiceUsageEvent } from "./service-usage-event.js";
import { normalizeServiceUsageMeter } from "./service-usage-policy.js";
import { normalizeServiceUsageWindow } from "./service-usage-period.js";

function readOptions(value: unknown): ServiceUsageDuplicatePolicy {
  if (value === undefined) return "reject";
  const snapshot = cloneServiceData(value, "usage aggregation options");
  let plain = false;
  try { plain = isPlainRecord(snapshot); } catch { throw new TypeError("usage aggregation options cannot be inspected safely."); }
  if (!plain) throw new TypeError("usage aggregation options must be a plain object.");
  const record = snapshot as Record<string, unknown>;
  for (const key of Reflect.ownKeys(record)) {
    if (key !== "duplicatePolicy") throw new TypeError("usage aggregation options contains an unsupported field: " + String(key) + ".");
  }
  const policy = record.duplicatePolicy === undefined ? "reject" : record.duplicatePolicy;
  if (policy !== "reject" && policy !== "ignore-identical") {
    throw new TypeError("usage aggregation options.duplicatePolicy must be reject or ignore-identical.");
  }
  return policy;
}

/** Aggregate a caller-supplied event batch for one meter and one half-open window. */
/** Aggregate bounded usage events for one meter and half-open window using the configured duplicate-ID policy. */
export function aggregateServiceUsageEvents(
  meterValue: ServiceUsageMeter,
  windowValue: ServiceUsageWindow,
  eventsValue: readonly ServiceUsageEvent[],
  optionsValue?: ServiceUsageAggregationOptions
): ServiceUsageAggregate {
  const meter = normalizeServiceUsageMeter(meterValue);
  const window = normalizeServiceUsageWindow(windowValue);
  const duplicatePolicy = readOptions(optionsValue);
  let isEventArray = false;
  try {
    isEventArray = Array.isArray(eventsValue);
  } catch {
    throw new TypeError("usage events cannot be inspected safely.");
  }
  if (!isEventArray) throw new TypeError("usage events must be an array.");
  let lengthDescriptor: PropertyDescriptor | undefined;
  try {
    lengthDescriptor = Object.getOwnPropertyDescriptor(eventsValue, "length");
  } catch {
    throw new TypeError("usage events cannot be inspected safely.");
  }
  const eventLength: unknown = lengthDescriptor?.value;
  if (typeof eventLength !== "number" || !Number.isSafeInteger(eventLength) || eventLength < 0) {
    throw new TypeError("usage events must have a valid array length.");
  }
  if (eventLength > MAJIK_SERVICE_USAGE_LIMITS.eventsPerBatch) {
    throw new RangeError("usage events exceeds the maximum event batch size.");
  }
  const eventSnapshot = cloneServiceData(eventsValue, "usage events");
  if (!Array.isArray(eventSnapshot)) throw new TypeError("usage events must be an array.");
  const start = parseServiceInstant(window.startAt, "usage window.startAt");
  const end = parseServiceInstant(window.endAt, "usage window.endAt");
  const identities = new Map<string, ServiceUsageEvent>();
  let totalUnits = 0;
  let eventCount = 0;
  let duplicateEventsIgnored = 0;
  for (let index = 0; index < eventSnapshot.length; index += 1) {
    const event = createServiceUsageEvent(eventSnapshot[index] as ServiceUsageEvent);
    if (event.meterId !== meter.id) throw new RangeError("usage events[" + index + "].meterId does not match meter " + meter.id + ".");
    const quantityLimit = meter.maximumEventQuantity ?? MAJIK_SERVICE_USAGE_LIMITS.maximumEventQuantity;
    if (event.quantity > quantityLimit) throw new RangeError("usage events[" + index + "].quantity exceeds the meter maximum.");
    const occurredAt = parseServiceInstant(event.occurredAt, "usage events[" + index + "].occurredAt");
    if (occurredAt < start || occurredAt >= end) {
      throw new RangeError("usage events[" + index + "] must occur inside the supplied half-open quota window.");
    }
    const previous = identities.get(event.id);
    if (previous !== undefined) {
      const identical = previous.meterId === event.meterId &&
        previous.quantity === event.quantity && previous.occurredAt === event.occurredAt;
      if (!identical) throw new RangeError("usage events contains conflicting payloads for duplicate event ID " + event.id + ".");
      if (duplicatePolicy === "reject") throw new RangeError("usage events contains duplicate event ID " + event.id + ".");
      duplicateEventsIgnored += 1;
      continue;
    }
    identities.set(event.id, event);
    totalUnits += event.quantity;
    if (!Number.isSafeInteger(totalUnits) || totalUnits > MAJIK_SERVICE_USAGE_LIMITS.maximumTotalQuantity) {
      throw new RangeError("usage event total exceeds the configured aggregate quantity maximum.");
    }
    eventCount += 1;
  }
  return { meterId: meter.id, unit: meter.unit, window, totalUnits, eventCount, duplicateEventsIgnored };
}
