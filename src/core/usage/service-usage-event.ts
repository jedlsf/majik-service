import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_USAGE_LIMITS } from "../constants/service-usage.js";
import type { ServiceUsageEvent, ServiceUsageEventInput } from "../contracts/service-usage.js";
import { assertServiceUsageEventId, assertServiceUsageMeterId } from "../types/service-usage-id.js";
import { parseServiceInstant } from "../utils/service-date-time.js";
import { cloneServiceData } from "../utils/service-data.js";

function readRecord(value: unknown): Record<string, unknown> {
  let plain = false;
  try { plain = isPlainRecord(value); } catch { throw new TypeError("usage event cannot be inspected safely."); }
  if (!plain) throw new TypeError("usage event must be a plain object.");
  const record = value as Record<string, unknown>;
  let keys: PropertyKey[];
  try { keys = Reflect.ownKeys(record); } catch { throw new TypeError("usage event contains unreadable properties."); }
  const supported = new Set(["id", "meterId", "quantity", "occurredAt"]);
  for (const key of keys) {
    if (typeof key !== "string" || !supported.has(key)) throw new TypeError("usage event contains an unsupported field: " + String(key) + ".");
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      throw new TypeError("usage event." + String(key) + " must be an enumerable own data property.");
    }
  }
  for (const key of supported) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) throw new TypeError("usage event." + key + " is required.");
  }
  return record;
}

/** Validate and create an immutable usage event from caller-supplied identity, meter, quantity and occurrence time. */
export function createServiceUsageEvent(value: ServiceUsageEventInput): ServiceUsageEvent {
  const snapshot = cloneServiceData(value, "usage event");
  const record = readRecord(snapshot);
  const id = assertServiceUsageEventId(record.id);
  const meterId = assertServiceUsageMeterId(record.meterId);
  if (
    typeof record.quantity !== "number" ||
    !Number.isSafeInteger(record.quantity) ||
    record.quantity <= 0 ||
    record.quantity > MAJIK_SERVICE_USAGE_LIMITS.maximumEventQuantity
  ) throw new RangeError("usage event.quantity must be a positive bounded safe integer.");
  const occurredAt = parseServiceInstant(record.occurredAt, "usage event.occurredAt");
  return Object.freeze({ id, meterId, quantity: record.quantity, occurredAt: new Date(occurredAt).toISOString() });
}
