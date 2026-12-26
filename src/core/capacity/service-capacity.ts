import { cloneServiceData } from "../utils/service-data.js";
import { parseServiceInstant } from "../utils/service-date-time.js";
import type {
  ServiceCapacityEvaluation,
  ServiceCapacityEvaluationInput,
  ServiceCapacityIssue,
  ServiceCapacityOccupancy,
  ServiceCapacityPlan,
  ServiceResourceCapacityResult,
  ServiceResourceRequirement,
  ServiceResourceUsage
} from "../contracts/service-capacity.js";
import { MAJIK_SERVICE_CAPACITY_LIMITS } from "../constants/service.js";

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertFields(
  value: UnknownRecord,
  allowed: readonly string[],
  field: string
): void {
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

function readResourceKey(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > MAJIK_SERVICE_CAPACITY_LIMITS.resourceKeyLength ||
    !/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(value)
  ) {
    throw new TypeError(field + " must be a non-empty resource key using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value;
}

function readResourceRequirements(value: unknown): readonly ServiceResourceRequirement[] {
  if (!Array.isArray(value)) {
    throw new TypeError("capacity.resourceRequirements must be an array.");
  }
  if (value.length > MAJIK_SERVICE_CAPACITY_LIMITS.resourceRequirements) {
    throw new RangeError("capacity.resourceRequirements exceeds the configured limit.");
  }

  const entries: readonly unknown[] = value;
  const seen = new Set<string>();
  return entries.map((entry, index) => {
    const field = "capacity.resourceRequirements[" + index + "]";
    if (!isRecord(entry)) throw new TypeError(field + " must be a plain object.");
    assertFields(entry, ["key", "unitsPerBooking"], field);
    const key = readResourceKey(entry.key, field + ".key");
    if (seen.has(key)) throw new TypeError("capacity.resourceRequirements contains a duplicate resource key.");
    seen.add(key);
    return {
      key,
      unitsPerBooking: readBoundedInteger(
        entry.unitsPerBooking,
        field + ".unitsPerBooking",
        1,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
      )
    };
  });
}

/**
 * Validate and detach an optional service capacity plan.
 * Resource keys are caller-defined classes, not resource directory entries.
 */
export function normalizeServiceCapacity(value: unknown): ServiceCapacityPlan {
  const snapshot = cloneServiceData(value, "capacity");
  if (!isRecord(snapshot)) throw new TypeError("capacity must be a plain object.");
  assertFields(
    snapshot,
    [
      "minimumUnitsPerBooking",
      "maximumUnitsPerBooking",
      "maximumConcurrentBookings",
      "maximumConcurrentUnits",
      "resourceRequirements"
    ],
    "capacity"
  );

  const minimum = snapshot.minimumUnitsPerBooking === undefined
    ? undefined
    : readBoundedInteger(
        snapshot.minimumUnitsPerBooking,
        "capacity.minimumUnitsPerBooking",
        1,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
      );
  const maximum = snapshot.maximumUnitsPerBooking === undefined
    ? undefined
    : readBoundedInteger(
        snapshot.maximumUnitsPerBooking,
        "capacity.maximumUnitsPerBooking",
        1,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
      );
  if (minimum !== undefined && maximum !== undefined && minimum > maximum) {
    throw new RangeError("capacity.minimumUnitsPerBooking cannot exceed maximumUnitsPerBooking.");
  }

  const maximumBookings = snapshot.maximumConcurrentBookings === undefined
    ? undefined
    : readBoundedInteger(
        snapshot.maximumConcurrentBookings,
        "capacity.maximumConcurrentBookings",
        0,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
      );
  const maximumUnits = snapshot.maximumConcurrentUnits === undefined
    ? undefined
    : readBoundedInteger(
        snapshot.maximumConcurrentUnits,
        "capacity.maximumConcurrentUnits",
        0,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
      );

  const resourceRequirements = snapshot.resourceRequirements === undefined
    ? []
    : readResourceRequirements(snapshot.resourceRequirements);

  return {
    ...(minimum === undefined ? {} : { minimumUnitsPerBooking: minimum }),
    ...(maximum === undefined ? {} : { maximumUnitsPerBooking: maximum }),
    ...(maximumBookings === undefined ? {} : { maximumConcurrentBookings: maximumBookings }),
    ...(maximumUnits === undefined ? {} : { maximumConcurrentUnits: maximumUnits }),
    resourceRequirements
  };
}

function readResourceUsage(value: unknown, field: string): readonly ServiceResourceUsage[] {
  if (!Array.isArray(value)) throw new TypeError(field + " must be an array.");
  if (value.length > MAJIK_SERVICE_CAPACITY_LIMITS.resourceRequirements) {
    throw new RangeError(field + " exceeds the configured resource usage limit.");
  }
  const entries: readonly unknown[] = value;
  const seen = new Set<string>();
  return entries.map((entry, index) => {
    const itemField = field + "[" + index + "]";
    if (!isRecord(entry)) throw new TypeError(itemField + " must be a plain object.");
    assertFields(entry, ["key", "units"], itemField);
    const key = readResourceKey(entry.key, itemField + ".key");
    if (seen.has(key)) throw new TypeError(field + " contains a duplicate resource key.");
    seen.add(key);
    return {
      key,
      units: readBoundedInteger(
        entry.units,
        itemField + ".units",
        0,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
      )
    };
  });
}

function readOccupancies(value: unknown): readonly ServiceCapacityOccupancy[] {
  if (!Array.isArray(value)) throw new TypeError("input.occupancies must be an array.");
  if (value.length > MAJIK_SERVICE_CAPACITY_LIMITS.occupancies) {
    throw new RangeError("input.occupancies exceeds the configured limit.");
  }
  const references = new Set<string>();
  const entries: readonly unknown[] = value;
  return entries.map((entry, index) => {
    const field = "input.occupancies[" + index + "]";
    if (!isRecord(entry)) throw new TypeError(field + " must be a plain object.");
    assertFields(entry, ["reference", "startAt", "endAt", "units", "resources"], field);
    const startAt = entry.startAt;
    const endAt = entry.endAt;
    const start = parseServiceInstant(startAt, field + ".startAt");
    const end = parseServiceInstant(endAt, field + ".endAt");
    if (end <= start) throw new RangeError(field + ".endAt must be later than startAt.");

    let reference: string | undefined;
    if (entry.reference !== undefined) {
      if (
        typeof entry.reference !== "string" ||
        entry.reference.length === 0 ||
        entry.reference.length > MAJIK_SERVICE_CAPACITY_LIMITS.referenceLength
      ) {
        throw new TypeError(field + ".reference must be a non-empty bounded string.");
      }
      reference = entry.reference;
      if (references.has(reference)) {
        throw new TypeError("input.occupancies contains a duplicate reference.");
      }
      references.add(reference);
    }

    const resources = entry.resources === undefined
      ? undefined
      : readResourceUsage(entry.resources, field + ".resources");

    return {
      ...(reference === undefined ? {} : { reference }),
      startAt: startAt as string,
      endAt: endAt as string,
      units: readBoundedInteger(
        entry.units,
        field + ".units",
        1,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
      ),
      ...(resources === undefined ? {} : { resources })
    };
  });
}

function readResourceCapacities(value: unknown): ReadonlyMap<string, number> {
  if (!Array.isArray(value)) {
    throw new TypeError("input.resourceCapacities must be an array when resource requirements are configured.");
  }
  if (value.length > MAJIK_SERVICE_CAPACITY_LIMITS.resourceRequirements) {
    throw new RangeError("input.resourceCapacities exceeds the configured limit.");
  }
  const capacities = new Map<string, number>();
  for (let index = 0; index < value.length; index += 1) {
    const entry: unknown = value[index];
    const field = "input.resourceCapacities[" + index + "]";
    if (!isRecord(entry)) throw new TypeError(field + " must be a plain object.");
    assertFields(entry, ["key", "capacity"], field);
    const key = readResourceKey(entry.key, field + ".key");
    if (capacities.has(key)) throw new TypeError("input.resourceCapacities contains a duplicate resource key.");
    capacities.set(key, readBoundedInteger(
      entry.capacity,
      field + ".capacity",
      0,
      MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
    ));
  }
  return capacities;
}

function overlaps(
  leftStart: number,
  leftEnd: number,
  rightStart: number,
  rightEnd: number
): boolean {
  return leftStart < rightEnd && rightStart < leftEnd;
}

/**
 * Evaluate service and resource capacity for a candidate interval.
 * Occupancies and resource capacities are application-supplied snapshots.
 */
export function evaluateServiceCapacity(
  capacityValue: ServiceCapacityPlan | undefined,
  inputValue: ServiceCapacityEvaluationInput
): ServiceCapacityEvaluation {
  const input = cloneServiceData(inputValue, "capacity evaluation input") as unknown;
  if (!isRecord(input)) throw new TypeError("capacity evaluation input must be a plain object.");
  assertFields(
    input,
    [
      "startAt",
      "endAt",
      "units",
      "occupancies",
      "resourceCapacities",
      "bufferBeforeMinutes",
      "bufferAfterMinutes"
    ],
    "capacity evaluation input"
  );

  const start = parseServiceInstant(input.startAt, "input.startAt");
  const end = parseServiceInstant(input.endAt, "input.endAt");
  if (end <= start) throw new RangeError("input.endAt must be later than input.startAt.");
  const units = readBoundedInteger(
    input.units,
    "input.units",
    1,
    MAJIK_SERVICE_CAPACITY_LIMITS.maximumCapacity
  );
  const bufferBefore = input.bufferBeforeMinutes === undefined
    ? 0
    : readBoundedInteger(
        input.bufferBeforeMinutes,
        "input.bufferBeforeMinutes",
        0,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumBufferMinutes
      );
  const bufferAfter = input.bufferAfterMinutes === undefined
    ? 0
    : readBoundedInteger(
        input.bufferAfterMinutes,
        "input.bufferAfterMinutes",
        0,
        MAJIK_SERVICE_CAPACITY_LIMITS.maximumBufferMinutes
      );

  const occupancies = readOccupancies(input.occupancies);
  const plan = capacityValue === undefined
    ? undefined
    : normalizeServiceCapacity(capacityValue);
  const requirements = plan?.resourceRequirements ?? [];
  const resourceCapacities = requirements.length === 0
    ? new Map<string, number>()
    : readResourceCapacities(input.resourceCapacities);

  for (const requirement of requirements) {
    if (!resourceCapacities.has(requirement.key)) {
      throw new TypeError(
        "input.resourceCapacities is missing the required resource key: " +
          requirement.key +
          "."
      );
    }
  }

  const candidateStart = start - bufferBefore * 60_000;
  const candidateEnd = end + bufferAfter * 60_000;
  const active: ServiceCapacityOccupancy[] = [];

  for (const occupancy of occupancies) {
    const occupancyStart =
      parseServiceInstant(occupancy.startAt, "occupancy.startAt") - bufferBefore * 60_000;
    const occupancyEnd =
      parseServiceInstant(occupancy.endAt, "occupancy.endAt") + bufferAfter * 60_000;
    if (overlaps(candidateStart, candidateEnd, occupancyStart, occupancyEnd)) {
      active.push(occupancy);
    }
  }

  const concurrentBookings = active.length;
  const concurrentUnits = active.reduce((total, occupancy) => total + occupancy.units, 0);
  const issues: ServiceCapacityIssue[] = [];

  if (plan?.minimumUnitsPerBooking !== undefined && units < plan.minimumUnitsPerBooking) {
    issues.push({
      code: "minimum-units-per-booking",
      message: "The requested unit count is below the configured minimum per booking."
    });
  }
  if (plan?.maximumUnitsPerBooking !== undefined && units > plan.maximumUnitsPerBooking) {
    issues.push({
      code: "maximum-units-per-booking",
      message: "The requested unit count exceeds the configured maximum per booking."
    });
  }

  let remainingBookings: number | null = null;
  if (plan?.maximumConcurrentBookings !== undefined) {
    remainingBookings = plan.maximumConcurrentBookings - concurrentBookings;
    if (remainingBookings < 1) {
      issues.push({
        code: "maximum-concurrent-bookings",
        message: "The requested interval exceeds the maximum concurrent booking capacity."
      });
    }
  }

  let remainingUnits: number | null = null;
  if (plan?.maximumConcurrentUnits !== undefined) {
    remainingUnits = plan.maximumConcurrentUnits - concurrentUnits;
    if (remainingUnits < units) {
      issues.push({
        code: "maximum-concurrent-units",
        message: "The requested interval exceeds the maximum concurrent service-unit capacity."
      });
    }
  }

  const resourceResults: ServiceResourceCapacityResult[] = [];
  for (const requirement of requirements) {
    const configuredCapacity = resourceCapacities.get(requirement.key);
    if (configuredCapacity === undefined) {
      throw new TypeError("No capacity snapshot was supplied for resource key " + requirement.key + ".");
    }

    let occupied = 0;
    for (const occupancy of active) {
      const usages = occupancy.resources;
      if (usages === undefined) {
        throw new TypeError(
          "Every overlapping occupancy must include resource usage for configured capacity requirements."
        );
      }
      const usageMap = new Map(usages.map((usage) => [usage.key, usage.units]));
      for (const key of usageMap.keys()) {
        if (!requirements.some((entry) => entry.key === key)) {
          throw new TypeError("An occupancy contains an unknown configured resource key: " + key + ".");
        }
      }
      for (const required of requirements) {
        if (!usageMap.has(required.key)) {
          throw new TypeError(
            "An overlapping occupancy is missing resource usage for key " + required.key + "."
          );
        }
      }
      occupied += usageMap.get(requirement.key) ?? 0;
    }

    const requested = requirement.unitsPerBooking * units;
    const remaining = configuredCapacity - occupied;
    resourceResults.push({
      key: requirement.key,
      capacity: configuredCapacity,
      occupied,
      requested,
      remaining
    });
    if (remaining < requested) {
      issues.push({
        code: "resource-capacity-exceeded",
        message: "The requested interval exceeds the available capacity for resource key " + requirement.key + ".",
        resourceKey: requirement.key
      });
    }
  }

  return {
    available: issues.length === 0,
    requestedUnits: units,
    concurrentBookings,
    concurrentUnits,
    remainingBookings,
    remainingUnits,
    resources: resourceResults,
    issues
  };
}
