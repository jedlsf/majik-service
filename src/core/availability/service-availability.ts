import { cloneServiceData } from "../utils/service-data.js";
import {
  addServiceLocalDays,
  createServiceTimeZoneFormatter,
  parseServiceInstant,
  parseServiceLocalDate,
  serviceLocalDate,
  serviceLocalDateTimeToInstant,
  serviceWeekday,
  serviceZonedParts
} from "../utils/service-date-time.js";
import { MAJIK_SERVICE_AVAILABILITY_LIMITS } from "../constants/service.js";
import { normalizeServiceCapacity, evaluateServiceCapacity } from "../capacity/service-capacity.js";
import type {
  ServiceAvailability,
  ServiceAvailabilityBlackout,
  ServiceAvailabilityEvaluation,
  ServiceAvailabilityEvaluationInput,
  ServiceAvailabilityIssue,
  ServiceDateOverride,
  ServiceDurationPolicy,
  ServiceLocalTimeWindow,
  ServiceWeeklyOperatingWindow
} from "../contracts/service-availability.js";
import type { ServiceCapacityPlan } from "../contracts/service-capacity.js";

type UnknownRecord = Record<string, unknown>;
type InstantInterval = { readonly start: number; readonly end: number };

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertFields(value: UnknownRecord, allowed: readonly string[], field: string): void {
  const supported = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!supported.has(key)) {
      throw new TypeError(field + " contains an unsupported field: " + key + ".");
    }
  }
}

function readBoundedInteger(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number
): number {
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

function readIdentifier(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAJIK_SERVICE_AVAILABILITY_LIMITS.idLength ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(value)
  ) {
    throw new TypeError(field + " must be a non-empty bounded identifier.");
  }
  return value;
}

function readClockTime(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  ) {
    throw new TypeError(field + " must use 24-hour HH:mm format.");
  }
  return value;
}

function minuteOfDay(time: string): number {
  const [hour, minute] = time.split(":").map(Number);
  return (hour ?? 0) * 60 + (minute ?? 0);
}

function readWindows(
  value: unknown,
  field: string,
  weekly: boolean
): readonly (ServiceLocalTimeWindow | ServiceWeeklyOperatingWindow)[] {
  if (!Array.isArray(value)) throw new TypeError(field + " must be an array.");
  if (value.length > MAJIK_SERVICE_AVAILABILITY_LIMITS.windows) {
    throw new RangeError(field + " exceeds the configured operating-window limit.");
  }

  const entries: readonly unknown[] = value;
  const seen = new Set<string>();
  const windows = entries.map((entry, index) => {
    const itemField = field + "[" + index + "]";
    if (!isRecord(entry)) throw new TypeError(itemField + " must be a plain object.");
    assertFields(
      entry,
      weekly ? ["id", "weekday", "startTime", "endTime"] : ["id", "startTime", "endTime"],
      itemField
    );
    const id = readIdentifier(entry.id, itemField + ".id");
    if (seen.has(id)) throw new TypeError(field + " contains a duplicate window ID.");
    seen.add(id);

    const startTime = readClockTime(entry.startTime, itemField + ".startTime");
    const endTime = readClockTime(entry.endTime, itemField + ".endTime");
    if (startTime === endTime) {
      throw new RangeError(itemField + " must have a non-zero interval shorter than 24 hours.");
    }

    if (weekly) {
      return {
        id,
        // The range check narrows this runtime value to the ISO weekday domain.
        weekday: readBoundedInteger(
          entry.weekday,
          itemField + ".weekday",
          1,
          7
        ) as ServiceWeeklyOperatingWindow["weekday"],
        startTime,
        endTime
      } satisfies ServiceWeeklyOperatingWindow;
    }
    return { id, startTime, endTime } satisfies ServiceLocalTimeWindow;
  });

  return windows;
}

function assertNoWeeklyWindowOverlap(
  windows: readonly ServiceWeeklyOperatingWindow[]
): void {
  const weekMinutes = 7 * 24 * 60;
  const intervals = windows.flatMap((window) => {
    const start = (window.weekday - 1) * 1440 + minuteOfDay(window.startTime);
    let end = (window.weekday - 1) * 1440 + minuteOfDay(window.endTime);
    if (end <= start) end += 1440;
    return [
      { start: start - weekMinutes, end: end - weekMinutes, id: window.id },
      { start, end, id: window.id },
      { start: start + weekMinutes, end: end + weekMinutes, id: window.id }
    ];
  });
  intervals.sort((left, right) => left.start - right.start || left.end - right.end);
  for (let index = 1; index < intervals.length; index += 1) {
    const previous = intervals[index - 1];
    const current = intervals[index];
    if (
      previous !== undefined &&
      current !== undefined &&
      previous.id !== current.id &&
      previous.end > current.start
    ) {
      throw new RangeError(
        "availability.weeklyWindows cannot contain overlapping recurring operating windows."
      );
    }
  }
}

function assertNoLocalWindowOverlap(
  windows: readonly ServiceLocalTimeWindow[],
  field: string
): void {
  const intervals = windows.map((window) => {
    const start = minuteOfDay(window.startTime);
    let end = minuteOfDay(window.endTime);
    if (end <= start) end += 1440;
    return { start, end, id: window.id };
  }).sort((left, right) => left.start - right.start);
  for (let index = 1; index < intervals.length; index += 1) {
    const previous = intervals[index - 1];
    const current = intervals[index];
    if (
      previous !== undefined &&
      current !== undefined &&
      previous.id !== current.id &&
      previous.end > current.start
    ) {
      throw new RangeError(field + " cannot contain overlapping operating windows.");
    }
  }
}

function readDateOverrides(value: unknown): readonly ServiceDateOverride[] {
  if (!Array.isArray(value)) throw new TypeError("availability.dateOverrides must be an array.");
  if (value.length > MAJIK_SERVICE_AVAILABILITY_LIMITS.dateOverrides) {
    throw new RangeError("availability.dateOverrides exceeds the configured limit.");
  }

  const entries: readonly unknown[] = value;
  const seen = new Set<string>();
  return entries.map((entry, index) => {
    const field = "availability.dateOverrides[" + index + "]";
    if (!isRecord(entry)) throw new TypeError(field + " must be a plain object.");
    assertFields(entry, ["date", "mode", "windows"], field);
    const date = parseServiceLocalDate(entry.date, field + ".date");
    if (seen.has(date)) throw new TypeError("availability.dateOverrides contains a duplicate date.");
    seen.add(date);

    if (entry.mode === "closed") {
      if (entry.windows !== undefined) {
        const windows = readWindows(entry.windows, field + ".windows", false);
        if (windows.length > 0) {
          throw new TypeError(field + ".windows must be omitted or empty when mode is closed.");
        }
      }
      return { date, mode: "closed" } satisfies ServiceDateOverride;
    }
    if (entry.mode !== "replace") {
      throw new TypeError(field + ".mode must be closed or replace.");
    }
    const windows = readWindows(entry.windows, field + ".windows", false) as readonly ServiceLocalTimeWindow[];
    if (windows.length === 0) {
      throw new RangeError(field + ".windows must contain at least one window for replace mode.");
    }
    assertNoLocalWindowOverlap(windows, field + ".windows");
    return { date, mode: "replace", windows };
  });
}

function readBlackouts(value: unknown): readonly ServiceAvailabilityBlackout[] {
  if (!Array.isArray(value)) throw new TypeError("availability.blackouts must be an array.");
  if (value.length > MAJIK_SERVICE_AVAILABILITY_LIMITS.blackouts) {
    throw new RangeError("availability.blackouts exceeds the configured limit.");
  }

  const entries: readonly unknown[] = value;
  const seen = new Set<string>();
  return entries.map((entry, index) => {
    const field = "availability.blackouts[" + index + "]";
    if (!isRecord(entry)) throw new TypeError(field + " must be a plain object.");
    assertFields(entry, ["id", "startAt", "endAt", "reason"], field);
    const id = readIdentifier(entry.id, field + ".id");
    if (seen.has(id)) throw new TypeError("availability.blackouts contains a duplicate ID.");
    seen.add(id);
    const startAt = entry.startAt;
    const endAt = entry.endAt;
    const start = parseServiceInstant(startAt, field + ".startAt");
    const end = parseServiceInstant(endAt, field + ".endAt");
    if (end <= start) throw new RangeError(field + ".endAt must be later than startAt.");

    let reason: string | undefined;
    if (entry.reason !== undefined) {
      if (
        typeof entry.reason !== "string" ||
        entry.reason.length > MAJIK_SERVICE_AVAILABILITY_LIMITS.reasonLength
      ) {
        throw new TypeError(field + ".reason must be a bounded string.");
      }
      reason = entry.reason.trim();
    }
    return {
      id,
      startAt: startAt as string,
      endAt: endAt as string,
      ...(reason === undefined ? {} : { reason })
    };
  });
}

function readDurationPolicy(value: unknown): ServiceDurationPolicy {
  if (!isRecord(value)) throw new TypeError("availability.duration must be a plain object.");
  assertFields(
    value,
    [
      "minimumDurationMinutes",
      "maximumDurationMinutes",
      "defaultDurationMinutes",
      "durationIncrementMinutes",
      "startTimeIncrementMinutes",
      "minimumNoticeMinutes",
      "maximumAdvanceDays",
      "bufferBeforeMinutes",
      "bufferAfterMinutes"
    ],
    "availability.duration"
  );

  const result: {
    minimumDurationMinutes?: number;
    maximumDurationMinutes?: number;
    defaultDurationMinutes?: number;
    durationIncrementMinutes?: number;
    startTimeIncrementMinutes?: number;
    minimumNoticeMinutes?: number;
    maximumAdvanceDays?: number;
    bufferBeforeMinutes?: number;
    bufferAfterMinutes?: number;
  } = {};

  const definitions = [
    ["minimumDurationMinutes", 1, MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumDurationMinutes],
    ["maximumDurationMinutes", 1, MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumDurationMinutes],
    ["defaultDurationMinutes", 1, MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumDurationMinutes],
    ["durationIncrementMinutes", 1, MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumDurationMinutes],
    ["startTimeIncrementMinutes", 1, 1440],
    ["minimumNoticeMinutes", 0, MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumNoticeMinutes],
    ["maximumAdvanceDays", 1, MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumAdvanceDays],
    ["bufferBeforeMinutes", 0, MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumBufferMinutes],
    ["bufferAfterMinutes", 0, MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumBufferMinutes]
  ] as const;

  for (const [key, minimum, maximum] of definitions) {
    const item = value[key];
    if (item !== undefined) {
      result[key] = readBoundedInteger(item, "availability.duration." + key, minimum, maximum);
    }
  }

  if (
    result.minimumDurationMinutes !== undefined &&
    result.maximumDurationMinutes !== undefined &&
    result.minimumDurationMinutes > result.maximumDurationMinutes
  ) {
    throw new RangeError("availability.duration.minimumDurationMinutes cannot exceed maximumDurationMinutes.");
  }
  if (
    result.defaultDurationMinutes !== undefined &&
    (
      (result.minimumDurationMinutes !== undefined &&
        result.defaultDurationMinutes < result.minimumDurationMinutes) ||
      (result.maximumDurationMinutes !== undefined &&
        result.defaultDurationMinutes > result.maximumDurationMinutes)
    )
  ) {
    throw new RangeError("availability.duration.defaultDurationMinutes must fit within the configured duration bounds.");
  }
  if (
    result.startTimeIncrementMinutes !== undefined &&
    1440 % result.startTimeIncrementMinutes !== 0
  ) {
    throw new RangeError("availability.duration.startTimeIncrementMinutes must divide evenly into one local day.");
  }
  return result;
}

/**
 * Validate and detach a service availability policy. Weekly and override
 * windows use local wall-clock times in the declared IANA time zone.
 */
export function normalizeServiceAvailability(value: unknown): ServiceAvailability {
  const snapshot = cloneServiceData(value, "availability");
  if (!isRecord(snapshot)) throw new TypeError("availability must be a plain object.");
  assertFields(
    snapshot,
    ["timeZone", "weeklyWindows", "dateOverrides", "blackouts", "duration"],
    "availability"
  );

  if (
    typeof snapshot.timeZone !== "string" ||
    snapshot.timeZone.length === 0 ||
    snapshot.timeZone.length > MAJIK_SERVICE_AVAILABILITY_LIMITS.timeZoneLength
  ) {
    throw new TypeError("availability.timeZone must be a non-empty bounded IANA time-zone identifier.");
  }
  createServiceTimeZoneFormatter(snapshot.timeZone);

  const weeklyWindows = readWindows(
    snapshot.weeklyWindows,
    "availability.weeklyWindows",
    true
  ) as readonly ServiceWeeklyOperatingWindow[];
  assertNoWeeklyWindowOverlap(weeklyWindows);

  const dateOverrides = snapshot.dateOverrides === undefined
    ? undefined
    : readDateOverrides(snapshot.dateOverrides);
  const blackouts = snapshot.blackouts === undefined
    ? undefined
    : readBlackouts(snapshot.blackouts);
  const duration = snapshot.duration === undefined
    ? undefined
    : readDurationPolicy(snapshot.duration);

  return {
    timeZone: snapshot.timeZone,
    weeklyWindows,
    ...(dateOverrides === undefined ? {} : { dateOverrides }),
    ...(blackouts === undefined ? {} : { blackouts }),
    ...(duration === undefined ? {} : { duration })
  };
}

function localInterval(
  date: string,
  window: ServiceLocalTimeWindow,
  timeZone: string
): InstantInterval {
  const endDate = minuteOfDay(window.endTime) <= minuteOfDay(window.startTime)
    ? addServiceLocalDays(date, 1)
    : date;
  const start = serviceLocalDateTimeToInstant(date, window.startTime, timeZone, "start");
  const end = serviceLocalDateTimeToInstant(endDate, window.endTime, timeZone, "end");
  if (end <= start) {
    throw new RangeError("An operating window resolves to an invalid instant interval.");
  }
  return { start, end };
}

function operatingIntervals(
  availability: ServiceAvailability,
  candidateStart: number,
  candidateEnd: number
): readonly InstantInterval[] {
  const formatter = createServiceTimeZoneFormatter(availability.timeZone);
  const firstDate = addServiceLocalDays(serviceLocalDate(candidateStart, formatter), -1);
  const lastDate = addServiceLocalDays(serviceLocalDate(candidateEnd, formatter), 1);
  const overrides = new Map(
    (availability.dateOverrides ?? []).map((override) => [override.date, override])
  );
  const intervals: InstantInterval[] = [];

  let date = firstDate;
  for (let count = 0; count < MAJIK_SERVICE_AVAILABILITY_LIMITS.evaluationLocalDays; count += 1) {
    const override = overrides.get(date);
    let windows: readonly ServiceLocalTimeWindow[];
    if (override?.mode === "closed") {
      windows = [];
    } else if (override?.mode === "replace") {
      windows = override.windows ?? [];
    } else {
      const weekday = serviceWeekday(date);
      windows = availability.weeklyWindows.filter((window) => window.weekday === weekday);
    }

    for (const window of windows) {
      const interval = localInterval(date, window, availability.timeZone);
      if (interval.start < candidateEnd && candidateStart < interval.end) {
        intervals.push(interval);
      }
    }
    if (date === lastDate) break;
    date = addServiceLocalDays(date, 1);
  }

  intervals.sort((left, right) => left.start - right.start || left.end - right.end);
  const merged: InstantInterval[] = [];
  for (const interval of intervals) {
    const previous = merged[merged.length - 1];
    if (previous !== undefined && interval.start <= previous.end) {
      merged[merged.length - 1] = {
        start: previous.start,
        end: Math.max(previous.end, interval.end)
      };
    } else {
      merged.push(interval);
    }
  }
  return merged;
}

function intervalContaining(
  intervals: readonly InstantInterval[],
  start: number,
  end: number
): InstantInterval | undefined {
  return intervals.find((interval) => interval.start <= start && interval.end >= end);
}

function readEvaluationInput(value: ServiceAvailabilityEvaluationInput): {
  readonly start: number;
  readonly end: number;
  readonly startAt: string;
  readonly endAt: string;
  readonly asOf: number;
  readonly units: number;
  readonly occupancies: ServiceAvailabilityEvaluationInput["occupancies"];
  readonly resourceCapacities?: ServiceAvailabilityEvaluationInput["resourceCapacities"];
} {
  const snapshot = cloneServiceData(value, "availability evaluation input");
  if (!isRecord(snapshot)) throw new TypeError("availability evaluation input must be a plain object.");
  assertFields(
    snapshot,
    ["startAt", "endAt", "asOf", "units", "occupancies", "resourceCapacities"],
    "availability evaluation input"
  );

  const start = parseServiceInstant(snapshot.startAt, "input.startAt");
  const end = parseServiceInstant(snapshot.endAt, "input.endAt");
  const asOf = parseServiceInstant(snapshot.asOf, "input.asOf");
  if (end <= start) throw new RangeError("input.endAt must be later than input.startAt.");
  if (start % 60_000 !== 0 || end % 60_000 !== 0) {
    throw new RangeError("input.startAt and input.endAt must align to whole minutes.");
  }
  const durationMinutes = (end - start) / 60_000;
  if (durationMinutes > MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumDurationMinutes) {
    throw new RangeError("The requested interval exceeds the maximum supported duration.");
  }
  if (
    typeof snapshot.units !== "number" ||
    !Number.isSafeInteger(snapshot.units) ||
    snapshot.units < 1 ||
    snapshot.units > MAJIK_SERVICE_AVAILABILITY_LIMITS.maximumCapacity
  ) {
    throw new RangeError("input.units must be a positive safe integer within the configured limit.");
  }
  if (!Array.isArray(snapshot.occupancies)) {
    throw new TypeError("input.occupancies must be an explicit array, including [] when no records exist.");
  }
  return {
    start,
    end,
    startAt: snapshot.startAt as string,
    endAt: snapshot.endAt as string,
    asOf,
    units: snapshot.units,
    occupancies: snapshot.occupancies as ServiceAvailabilityEvaluationInput["occupancies"],
    ...(snapshot.resourceCapacities === undefined
      ? {}
      : { resourceCapacities: snapshot.resourceCapacities as ServiceAvailabilityEvaluationInput["resourceCapacities"] })
  };
}

/**
 * Evaluate a candidate service interval against local operating windows,
 * absolute blackouts, duration/notice rules and caller-supplied capacity data.
 * The result is a snapshot decision, not a reservation or concurrency lock.
 */
export function evaluateServiceAvailability(
  availabilityValue: ServiceAvailability,
  capacityValue: ServiceCapacityPlan | undefined,
  inputValue: ServiceAvailabilityEvaluationInput
): ServiceAvailabilityEvaluation {
  const availability = normalizeServiceAvailability(availabilityValue);
  const input = readEvaluationInput(inputValue);
  const duration = availability.duration;
  const durationMinutes = (input.end - input.start) / 60_000;
  const issues: ServiceAvailabilityIssue[] = [];
  if (input.start < input.asOf) {
    issues.push({
      code: "start-in-past",
      message: "The requested start time is earlier than the supplied evaluation time."
    });
  }

  if (
    duration?.minimumDurationMinutes !== undefined &&
    durationMinutes < duration.minimumDurationMinutes
  ) {
    issues.push({
      code: "minimum-duration",
      message: "The requested interval is shorter than the configured minimum duration."
    });
  }
  if (
    duration?.maximumDurationMinutes !== undefined &&
    durationMinutes > duration.maximumDurationMinutes
  ) {
    issues.push({
      code: "maximum-duration",
      message: "The requested interval exceeds the configured maximum duration."
    });
  }
  if (
    duration?.durationIncrementMinutes !== undefined &&
    durationMinutes % duration.durationIncrementMinutes !== 0
  ) {
    issues.push({
      code: "duration-increment",
      message: "The requested duration does not align with the configured duration increment."
    });
  }

  const formatter = createServiceTimeZoneFormatter(availability.timeZone);
  const localStart = serviceZonedParts(input.start, formatter);
  const localStartMinute = localStart.hour * 60 + localStart.minute;
  if (
    input.start % 60_000 !== 0 ||
    localStart.second !== 0 ||
    (
      duration?.startTimeIncrementMinutes !== undefined &&
      localStartMinute % duration.startTimeIncrementMinutes !== 0
    )
  ) {
    if (duration?.startTimeIncrementMinutes !== undefined) {
      issues.push({
        code: "start-time-increment",
        message: "The requested start time does not align with the configured local start-time increment."
      });
    }
  }

  if (
    duration?.minimumNoticeMinutes !== undefined &&
    input.start - input.asOf < duration.minimumNoticeMinutes * 60_000
  ) {
    issues.push({
      code: "minimum-notice",
      message: "The requested start time is inside the configured minimum notice period."
    });
  }
  if (
    duration?.maximumAdvanceDays !== undefined &&
    input.start - input.asOf > duration.maximumAdvanceDays * 86_400_000
  ) {
    issues.push({
      code: "maximum-advance",
      message: "The requested start time is beyond the configured booking horizon."
    });
  }

  const bufferBefore = duration?.bufferBeforeMinutes ?? 0;
  const bufferAfter = duration?.bufferAfterMinutes ?? 0;
  const effectiveStart = input.start - bufferBefore * 60_000;
  const effectiveEnd = input.end + bufferAfter * 60_000;

  const matchingWindow = intervalContaining(
    operatingIntervals(availability, input.start, input.end),
    input.start,
    input.end
  );
  if (matchingWindow === undefined) {
    issues.push({
      code: "outside-operating-hours",
      message: "The requested interval is not fully contained in an operating window."
    });
  }

  for (const blackout of availability.blackouts ?? []) {
    const blackoutStart = parseServiceInstant(blackout.startAt, "availability.blackouts.startAt");
    const blackoutEnd = parseServiceInstant(blackout.endAt, "availability.blackouts.endAt");
    if (effectiveStart < blackoutEnd && blackoutStart < effectiveEnd) {
      issues.push({
        code: "blackout",
        message: blackout.reason === undefined || blackout.reason.length === 0
          ? "The requested interval overlaps a configured blackout."
          : "The requested interval overlaps a blackout: " + blackout.reason,
        blackoutId: blackout.id
      });
    }
  }

  const capacity = evaluateServiceCapacity(
    capacityValue === undefined ? undefined : normalizeServiceCapacity(capacityValue),
    {
      startAt: input.startAt,
      endAt: input.endAt,
      units: input.units,
      occupancies: input.occupancies,
      ...(input.resourceCapacities === undefined
        ? {}
        : { resourceCapacities: input.resourceCapacities }),
      bufferBeforeMinutes: bufferBefore,
      bufferAfterMinutes: bufferAfter
    }
  );

  return {
    available: issues.length === 0 && capacity.available,
    startAt: input.startAt,
    endAt: input.endAt,
    timeZone: availability.timeZone,
    issues,
    capacity,
    operatingWindow: matchingWindow === undefined
      ? null
      : {
          startAt: new Date(matchingWindow.start).toISOString(),
          endAt: new Date(matchingWindow.end).toISOString()
        }
  };
}
