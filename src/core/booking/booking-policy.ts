import { cloneServiceData } from "../utils/service-data.js";
import { parseServiceInstant } from "../utils/service-date-time.js";
import { MAJIK_SERVICE_BOOKING_LIMITS } from "../constants/service-booking.js";
import type {
  NormalizedServiceBookingPolicy,
  ServiceBookingPolicy,
  ServiceBookingPolicyEvaluation,
  ServiceBookingPolicyEvaluationInput,
  ServiceBookingPolicyIssue
} from "../contracts/service-booking.js";

type UnknownRecord = Record<string, unknown>;

const POLICY_FIELDS = [
  "allowHolds",
  "holdDurationMinutes",
  "minimumParticipants",
  "maximumParticipants",
  "allowCancellation",
  "cancellationNoticeMinutes",
  "allowRescheduling",
  "rescheduleNoticeMinutes"
] as const;

/** Default policy: cancellation and rescheduling are allowed, holds are opt-in. */
/** Frozen default booking policy used when a service does not supply its own booking rules. */
export const DEFAULT_SERVICE_BOOKING_POLICY: NormalizedServiceBookingPolicy =
  Object.freeze({
    allowHolds: false,
    holdDurationMinutes: 15,
    minimumParticipants: 1,
    maximumParticipants: MAJIK_SERVICE_BOOKING_LIMITS.participantCount,
    allowCancellation: true,
    cancellationNoticeMinutes: 0,
    allowRescheduling: true,
    rescheduleNoticeMinutes: 0
  });

function fail(field: string, message: string): never {
  throw new TypeError(field + " " + message);
}

function readRecord(value: unknown, field: string, allowedFields: readonly string[] = POLICY_FIELDS): UnknownRecord {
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
  for (const key of keys) {
    if (typeof key !== "string" || !allowedFields.includes(key)) {
      fail(field, "contains an unsupported field: " + String(key) + ".");
    }
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      fail(field + "." + key, "must be an enumerable own data property.");
    }
  }
  return record;
}

function booleanValue(value: unknown, field: string, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") fail(field, "must be a boolean.");
  return value;
}

function integerValue(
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
    throw new RangeError(
      field + " must be a safe integer between " + minimum + " and " + maximum + "."
    );
  }
  return value;
}

/** Validate and detach a booking policy, resolving all documented defaults. */
/** Validate a booking policy and return a detached normalized snapshot with defaults resolved. */
export function normalizeServiceBookingPolicy(
  value: unknown = {}
): NormalizedServiceBookingPolicy {
  const snapshot = cloneServiceData(value, "bookingPolicy");
  const record = readRecord(snapshot, "bookingPolicy");
  const policy: NormalizedServiceBookingPolicy = {
    allowHolds: booleanValue(record.allowHolds, "bookingPolicy.allowHolds", DEFAULT_SERVICE_BOOKING_POLICY.allowHolds),
    holdDurationMinutes: integerValue(
      record.holdDurationMinutes,
      "bookingPolicy.holdDurationMinutes",
      DEFAULT_SERVICE_BOOKING_POLICY.holdDurationMinutes,
      1,
      MAJIK_SERVICE_BOOKING_LIMITS.holdDurationMinutes
    ),
    minimumParticipants: integerValue(
      record.minimumParticipants,
      "bookingPolicy.minimumParticipants",
      DEFAULT_SERVICE_BOOKING_POLICY.minimumParticipants,
      1,
      MAJIK_SERVICE_BOOKING_LIMITS.participantCount
    ),
    maximumParticipants: integerValue(
      record.maximumParticipants,
      "bookingPolicy.maximumParticipants",
      DEFAULT_SERVICE_BOOKING_POLICY.maximumParticipants,
      1,
      MAJIK_SERVICE_BOOKING_LIMITS.participantCount
    ),
    allowCancellation: booleanValue(record.allowCancellation, "bookingPolicy.allowCancellation", DEFAULT_SERVICE_BOOKING_POLICY.allowCancellation),
    cancellationNoticeMinutes: integerValue(
      record.cancellationNoticeMinutes,
      "bookingPolicy.cancellationNoticeMinutes",
      DEFAULT_SERVICE_BOOKING_POLICY.cancellationNoticeMinutes,
      0,
      MAJIK_SERVICE_BOOKING_LIMITS.noticeMinutes
    ),
    allowRescheduling: booleanValue(record.allowRescheduling, "bookingPolicy.allowRescheduling", DEFAULT_SERVICE_BOOKING_POLICY.allowRescheduling),
    rescheduleNoticeMinutes: integerValue(
      record.rescheduleNoticeMinutes,
      "bookingPolicy.rescheduleNoticeMinutes",
      DEFAULT_SERVICE_BOOKING_POLICY.rescheduleNoticeMinutes,
      0,
      MAJIK_SERVICE_BOOKING_LIMITS.noticeMinutes
    )
  };
  if (policy.minimumParticipants > policy.maximumParticipants) {
    throw new RangeError("bookingPolicy.minimumParticipants cannot exceed maximumParticipants.");
  }
  return policy;
}

/** Evaluate a cancellation or reschedule request against an explicit policy and time. */
/** Evaluate a cancellation or rescheduling request against a captured booking policy and explicit timestamps. */
export function evaluateServiceBookingPolicy(
  policyValue: ServiceBookingPolicy | NormalizedServiceBookingPolicy,
  inputValue: ServiceBookingPolicyEvaluationInput
): ServiceBookingPolicyEvaluation {
  const policy = normalizeServiceBookingPolicy(policyValue);
  const snapshot = cloneServiceData(inputValue, "booking policy evaluation input");
  const input = readRecord(snapshot, "booking policy evaluation input", ["action", "schedule", "asOf"]);
  for (const key of Object.keys(input)) {
    if (!["action", "schedule", "asOf"].includes(key)) {
      fail("booking policy evaluation input", "contains an unsupported field: " + key + ".");
    }
  }
  if (!Object.prototype.hasOwnProperty.call(input, "action") ||
      !Object.prototype.hasOwnProperty.call(input, "schedule") ||
      !Object.prototype.hasOwnProperty.call(input, "asOf")) {
    fail("booking policy evaluation input", "requires action, schedule and asOf.");
  }

  const schedule = readRecord(input.schedule, "input.schedule", ["startAt", "endAt", "timeZone"]);
  for (const key of Object.keys(schedule)) {
    if (!["startAt", "endAt", "timeZone"].includes(key)) {
      fail("input.schedule", "contains an unsupported field: " + key + ".");
    }
  }
  const startAt = schedule.startAt;
  const endAt = schedule.endAt;
  const timeZone = schedule.timeZone;
  if (
    typeof startAt !== "string" ||
    typeof endAt !== "string" ||
    typeof timeZone !== "string"
  ) fail("input.schedule", "requires string startAt, endAt and timeZone values.");
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(0);
  } catch {
    fail("input.schedule.timeZone", "must be a supported IANA time-zone identifier.");
  }
  const asOfValue = input.asOf;
  if (typeof asOfValue !== "string") fail("input.asOf", "must be an ISO-8601 instant string.");
  const start = parseServiceInstant(startAt, "input.schedule.startAt");
  const end = parseServiceInstant(endAt, "input.schedule.endAt");
  const asOf = parseServiceInstant(asOfValue, "input.asOf");
  if (end <= start) throw new RangeError("input.schedule.endAt must be later than startAt.");

  const action = input.action;
  if (action !== "cancel" && action !== "reschedule") {
    throw new TypeError("input.action must be cancel or reschedule.");
  }
  const issues: ServiceBookingPolicyIssue[] = [];
  if (action === "cancel") {
    if (!policy.allowCancellation) {
      issues.push({
        code: "cancellation-disabled",
        message: "Cancellation is disabled by the booking's policy snapshot."
      });
    } else if (asOf > start - policy.cancellationNoticeMinutes * 60_000) {
      issues.push({
        code: "cancellation-window-closed",
        message: "The cancellation notice window has closed."
      });
    }
  } else {
    if (!policy.allowRescheduling) {
      issues.push({
        code: "rescheduling-disabled",
        message: "Rescheduling is disabled by the booking's policy snapshot."
      });
    } else if (asOf > start - policy.rescheduleNoticeMinutes * 60_000) {
      issues.push({
        code: "rescheduling-window-closed",
        message: "The rescheduling notice window has closed."
      });
    }
  }

  return {
    allowed: issues.length === 0,
    action,
    issues
  };
}
