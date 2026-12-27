const ISO_INSTANT_PATTERN =
  /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1\d|2[0-3]):[0-5]\d)$/;

/** Local calendar and clock fields derived from an instant in a specified IANA time zone. */
export interface ServiceZonedDateTimeParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

/** Parse a strict ISO-8601 instant with an explicit UTC offset. */
/** Validate an offset-aware timestamp and return its epoch-millisecond instant. */
export function parseServiceInstant(value: unknown, field: string): number {
  if (typeof value !== "string" || !ISO_INSTANT_PATTERN.test(value)) {
    throw new TypeError(field + " must be an ISO-8601 timestamp with an explicit UTC offset.");
  }
  parseServiceLocalDate(value.slice(0, 10), field);
  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) {
    throw new TypeError(field + " must be a valid ISO-8601 instant.");
  }
  return milliseconds;
}

/** Parse a calendar date in YYYY-MM-DD form without local machine time-zone influence. */
/** Validate a canonical local calendar date in YYYY-MM-DD form. */
export function parseServiceLocalDate(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError(field + " must use YYYY-MM-DD format.");
  }
  const [yearText, monthText, dayText] = value.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (year < 1000 || year > 9999) {
    throw new RangeError(field + " year must be between 1000 and 9999.");
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    throw new TypeError(field + " must be a real calendar date.");
  }
  return value;
}

/** Add a whole number of calendar days without converting through a time zone. */
export function addServiceLocalDays(date: string, amount: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + amount));
  return [
    String(value.getUTCFullYear()).padStart(4, "0"),
    String(value.getUTCMonth() + 1).padStart(2, "0"),
    String(value.getUTCDate()).padStart(2, "0")
  ].join("-");
}

/** Return the ISO weekday for a canonical local calendar date. */
export function serviceWeekday(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/** Create a reusable formatter for the supplied IANA time zone. */
export function createServiceTimeZoneFormatter(timeZone: string): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      calendar: "iso8601",
      numberingSystem: "latn",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    });
  } catch {
    throw new RangeError("availability.timeZone must be a supported IANA time-zone identifier.");
  }
}

/** Read local date and clock fields for an instant in the supplied IANA time zone. */
export function serviceZonedParts(
  milliseconds: number,
  formatter: Intl.DateTimeFormat
): ServiceZonedDateTimeParts {
  const parts = formatter.formatToParts(new Date(milliseconds));
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const value = parts.find((part) => part.type === type)?.value;
    const parsed = value === undefined ? Number.NaN : Number(value);
    if (!Number.isInteger(parsed)) {
      throw new RangeError("The runtime could not resolve a local time-zone date component.");
    }
    return parsed;
  };
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second")
  };
}

/** Return the local YYYY-MM-DD calendar date for an instant in the supplied IANA time zone. */
export function serviceLocalDate(
  milliseconds: number,
  formatter: Intl.DateTimeFormat
): string {
  const parts = serviceZonedParts(milliseconds, formatter);
  return [
    String(parts.year).padStart(4, "0"),
    String(parts.month).padStart(2, "0"),
    String(parts.day).padStart(2, "0")
  ].join("-");
}

/**
 * Resolve a local wall-clock boundary to an instant.
 *
 * Repeated fall-back times resolve to the earlier instant for starts and the
 * later instant for ends. A nonexistent spring-forward boundary is shifted
 * forward by the size of the gap, preserving its minute position.
 */
export function serviceLocalDateTimeToInstant(
  date: string,
  time: string,
  timeZone: string,
  edge: "start" | "end"
): number {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const target = Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1, hour ?? 0, minute ?? 0);
  const formatter = createServiceTimeZoneFormatter(timeZone);
  const offsets = new Set<number>();

  for (const hours of [-36, -24, -12, 0, 12, 24, 36]) {
    const probe = target + hours * 60 * 60 * 1000;
    const local = serviceZonedParts(probe, formatter);
    const localAsUtc = Date.UTC(
      local.year, local.month - 1, local.day,
      local.hour, local.minute, local.second
    );
    offsets.add(localAsUtc - probe);
  }

  const exact: number[] = [];
  const afterGap: Array<{ readonly instant: number; readonly difference: number }> = [];
  for (const offset of offsets) {
    const candidate = target - offset;
    const local = serviceZonedParts(candidate, formatter);
    const localAsUtc = Date.UTC(
      local.year, local.month - 1, local.day,
      local.hour, local.minute, local.second
    );
    if (localAsUtc === target) {
      exact.push(candidate);
    } else if (localAsUtc > target) {
      afterGap.push({ instant: candidate, difference: localAsUtc - target });
    }
  }

  if (exact.length > 0) {
    exact.sort((left, right) => left - right);
    return edge === "start" ? exact[0]! : exact[exact.length - 1]!;
  }

  afterGap.sort((left, right) =>
    left.difference - right.difference || left.instant - right.instant
  );
  const shifted = afterGap[0]?.instant;
  if (shifted !== undefined) return shifted;

  throw new RangeError("The local operating-window boundary cannot be resolved in the configured time zone.");
}
