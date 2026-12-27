/** A resource class required by one booking unit, not a resource directory record. */
/**
 * Abstract resource class and number of units required by one booking.
 */
export interface ServiceResourceRequirement {
  /** Caller-defined stable resource-class key, such as "room" or "technician". */
  readonly key: string;
  /** Number of resource units consumed by one requested service unit. */
  readonly unitsPerBooking: number;
}

/** Optional service-wide and resource-class concurrency limits. */
/**
 * Limits for concurrent bookings, service units and abstract resource usage.
 */
export interface ServiceCapacityPlan {
  readonly minimumUnitsPerBooking?: number;
  readonly maximumUnitsPerBooking?: number;
  readonly maximumConcurrentBookings?: number;
  readonly maximumConcurrentUnits?: number;
  readonly resourceRequirements?: readonly ServiceResourceRequirement[];
}

/** Resource usage attached to one externally supplied occupancy record. */
/**
 * Resource-class quantity consumed by one existing occupancy record.
 */
export interface ServiceResourceUsage {
  readonly key: string;
  readonly units: number;
}

/**
 * An existing booking or hold projected by the consuming application.
 * Only overlapping records consume capacity. This is a read-only snapshot,
 * not a persisted booking model or a concurrency guarantee.
 */
export interface ServiceCapacityOccupancy {
  readonly reference?: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly units: number;
  readonly resources?: readonly ServiceResourceUsage[];
}

/** Available capacity for a resource class during the evaluated interval. */
/**
 * Available capacity snapshot for one abstract resource class.
 */
export interface ServiceResourceCapacity {
  readonly key: string;
  readonly capacity: number;
}

/**
 * Stable code identifying a service capacity evaluation issue.
 */
export type ServiceCapacityIssueCode =
  | "minimum-units-per-booking"
  | "maximum-units-per-booking"
  | "maximum-concurrent-bookings"
  | "maximum-concurrent-units"
  | "resource-capacity-exceeded";

/**
 * One reason a proposed booking exceeds or cannot be checked against capacity.
 */
export interface ServiceCapacityIssue {
  readonly code: ServiceCapacityIssueCode;
  readonly message: string;
  readonly resourceKey?: string;
}

/** Per-resource demand and residual capacity for the requested interval. */
/**
 * Calculated demand, occupancy and remaining capacity for one resource class.
 */
export interface ServiceResourceCapacityResult {
  readonly key: string;
  readonly capacity: number;
  readonly occupied: number;
  readonly requested: number;
  readonly remaining: number;
}

/** Deterministic capacity evaluation for one candidate service interval. */
/**
 * Capacity decision, issues and remaining limits for a proposed service interval.
 */
export interface ServiceCapacityEvaluation {
  readonly available: boolean;
  readonly requestedUnits: number;
  readonly concurrentBookings: number;
  readonly concurrentUnits: number;
  readonly remainingBookings: number | null;
  readonly remainingUnits: number | null;
  readonly resources: readonly ServiceResourceCapacityResult[];
  readonly issues: readonly ServiceCapacityIssue[];
}

/** Explicit caller-supplied snapshot used by the pure capacity evaluator. */
/**
 * Proposed interval and caller-supplied occupancy/resource capacity snapshots.
 */
export interface ServiceCapacityEvaluationInput {
  readonly startAt: string;
  readonly endAt: string;
  readonly units: number;
  /** Pass an empty array when the caller has no existing bookings or holds. */
  readonly occupancies: readonly ServiceCapacityOccupancy[];
  /** Required for every configured resource requirement. */
  readonly resourceCapacities?: readonly ServiceResourceCapacity[];
  readonly bufferBeforeMinutes?: number;
  readonly bufferAfterMinutes?: number;
}
