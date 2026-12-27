import type {
  ServiceCapacityEvaluation,
  ServiceCapacityOccupancy,
  ServiceResourceCapacity
} from "./service-capacity.js";

/** ISO weekday: Monday = 1 through Sunday = 7. */
/**
 * ISO weekday number, where Monday is 1 and Sunday is 7.
 */
export type ServiceWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** A local wall-clock operating interval. Earlier end times cross midnight. */
/**
 * Local start and end times for a service operating window.
 */
export interface ServiceLocalTimeWindow {
  readonly id: string;
  readonly startTime: string;
  readonly endTime: string;
}

/** A recurring weekly operating interval in the service's IANA time zone. */
/**
 * A recurring local operating window assigned to one ISO weekday.
 */
export interface ServiceWeeklyOperatingWindow extends ServiceLocalTimeWindow {
  readonly weekday: ServiceWeekday;
}

/** A date-specific replacement or closure for the weekly schedule. */
/**
 * A local calendar-date override that closes the date or replaces its weekly windows.
 */
export interface ServiceDateOverride {
  readonly date: string;
  readonly mode: "closed" | "replace";
  readonly windows?: readonly ServiceLocalTimeWindow[];
}

/** An absolute blackout interval expressed with an explicit UTC offset. */
/**
 * An absolute time interval during which the service cannot be booked.
 */
export interface ServiceAvailabilityBlackout {
  readonly id: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly reason?: string;
}

/** Duration, booking-start, lead-time and reservation-buffer constraints. */
/**
 * Rules limiting service duration, start-time increments, notice and booking buffers.
 */
export interface ServiceDurationPolicy {
  readonly minimumDurationMinutes?: number;
  readonly maximumDurationMinutes?: number;
  readonly defaultDurationMinutes?: number;
  readonly durationIncrementMinutes?: number;
  readonly startTimeIncrementMinutes?: number;
  readonly minimumNoticeMinutes?: number;
  readonly maximumAdvanceDays?: number;
  readonly bufferBeforeMinutes?: number;
  readonly bufferAfterMinutes?: number;
}

/** Time-zone-aware availability policy attached to a service definition. */
/**
 * Service operating schedule expressed in an IANA time zone with weekly windows and optional exceptions.
 */
export interface ServiceAvailability {
  /** IANA time-zone identifier used for weekly windows and local date overrides. */
  readonly timeZone: string;
  readonly weeklyWindows: readonly ServiceWeeklyOperatingWindow[];
  readonly dateOverrides?: readonly ServiceDateOverride[];
  readonly blackouts?: readonly ServiceAvailabilityBlackout[];
  readonly duration?: ServiceDurationPolicy;
}

/**
 * Stable code identifying an availability evaluation issue.
 */
export type ServiceAvailabilityIssueCode =
  | "outside-operating-hours"
  | "blackout"
  | "minimum-duration"
  | "maximum-duration"
  | "duration-increment"
  | "start-time-increment"
  | "minimum-notice"
  | "maximum-advance"
  | "start-in-past";

/**
 * One reason a proposed service interval does not satisfy its availability policy.
 */
export interface ServiceAvailabilityIssue {
  readonly code: ServiceAvailabilityIssueCode;
  readonly message: string;
  readonly blackoutId?: string;
}

/** Explicit inputs keep evaluations reproducible and independent of storage. */
/**
 * Candidate interval, explicit evaluation time and occupancy snapshot for availability evaluation.
 */
export interface ServiceAvailabilityEvaluationInput {
  readonly startAt: string;
  readonly endAt: string;
  readonly asOf: string;
  readonly units: number;
  /** Supply the current booking/hold snapshot, including [] when empty. */
  readonly occupancies: readonly ServiceCapacityOccupancy[];
  /** Required for all resource classes configured by the capacity plan. */
  readonly resourceCapacities?: readonly ServiceResourceCapacity[];
}

/** Combined schedule and capacity decision for one candidate interval. */
/**
 * Availability decision and any schedule or policy issues for a candidate interval.
 */
export interface ServiceAvailabilityEvaluation {
  readonly available: boolean;
  readonly startAt: string;
  readonly endAt: string;
  readonly timeZone: string;
  readonly issues: readonly ServiceAvailabilityIssue[];
  readonly capacity: ServiceCapacityEvaluation;
  /** The specific local operating interval containing the candidate, if one exists. */
  readonly operatingWindow: {
    readonly startAt: string;
    readonly endAt: string;
  } | null;
}
