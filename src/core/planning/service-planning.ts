import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_PLANNING_LIMITS } from "../constants/service-planning.js";
import type {
  ServiceDemandForecast,
  ServiceDemandForecastInput,
  ServiceDemandForecastPeriod,
  ServicePlanningBasis,
  ServicePlanningEvaluation,
  ServicePlanningPeriod,
  ServicePlanningPeriodEvaluation,
  ServiceSupplyPlan,
  ServiceSupplyPlanInput,
  ServiceSupplyPlanPeriod
} from "../contracts/service-planning.js";
import type { ServiceUsagePolicy } from "../contracts/service-usage.js";
import { assertServiceId } from "../types/service-id.js";
import {
  assertServiceDemandForecastId,
  assertServiceSupplyPlanId
} from "../types/service-planning-id.js";
import { assertServiceUsageMeterId } from "../types/service-usage-id.js";
import { cloneServiceData } from "../utils/service-data.js";
import { parseServiceInstant } from "../utils/service-date-time.js";
import { normalizeServiceUsagePolicy } from "../usage/service-usage-policy.js";

type PlainRecord = Record<string, unknown>;

function fail(field: string, reason: string): never {
  throw new TypeError(field + " " + reason);
}

function readRecord(
  value: unknown,
  field: string,
  allowed: readonly string[],
  required: readonly string[]
): PlainRecord {
  let plain = false;
  try {
    plain = isPlainRecord(value);
  } catch {
    fail(field, "cannot be inspected safely.");
  }
  if (!plain) fail(field, "must be a plain object.");
  const record = value as PlainRecord;
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(record);
  } catch {
    fail(field, "contains unreadable properties.");
  }
  const supported = new Set(allowed);
  for (const key of keys) {
    if (typeof key !== "string" || !supported.has(key)) {
      fail(field, "contains an unsupported field: " + String(key) + ".");
    }
    let descriptor: PropertyDescriptor | undefined;
    try {
      descriptor = Object.getOwnPropertyDescriptor(record, key);
    } catch {
      fail(field + "." + key, "cannot be inspected safely.");
    }
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      fail(field + "." + key, "must be an enumerable own data property.");
    }
  }
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) {
      fail(field + "." + key, "is required.");
    }
  }
  return record;
}

function readArray(value: unknown, field: string, maximum: number): readonly unknown[] {
  if (!Array.isArray(value)) fail(field, "must be an array.");
  if (value.length === 0) fail(field, "must contain at least one period.");
  if (value.length > maximum) {
    throw new RangeError(field + " exceeds the maximum of " + maximum + " periods.");
  }
  return value;
}

function assertUnit(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value ||
    value.length > MAJIK_SERVICE_PLANNING_LIMITS.unitLength
  ) {
    fail(field, "must be a non-empty trimmed unit within the configured length limit.");
  }
  return value;
}

function assertQuantity(value: unknown, field: string, integerOnly: boolean): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAJIK_SERVICE_PLANNING_LIMITS.maximumQuantity
  ) {
    fail(field, "must be a non-negative finite quantity within the configured maximum.");
  }
  if (integerOnly && !Number.isSafeInteger(value)) {
    fail(field, "must be a safe integer for this planning measure.");
  }
  if (
    !integerOnly &&
    !Number.isSafeInteger(value * (10 ** MAJIK_SERVICE_PLANNING_LIMITS.decimalPlaces))
  ) {
    fail(field, "must not exceed " + MAJIK_SERVICE_PLANNING_LIMITS.decimalPlaces + " decimal places.");
  }
  return Object.is(value, -0) ? 0 : value;
}

function basisRequiresInteger(basis: ServicePlanningBasis): boolean {
  return basis.kind !== "billable-time";
}

function normalizeBasis(value: unknown, field: string): ServicePlanningBasis {
  let kind: unknown;
  try {
    kind = Object.getOwnPropertyDescriptor(value as object, "kind")?.value;
  } catch {
    fail(field, "cannot be inspected safely.");
  }

  switch (kind) {
    case "bookings": {
      const record = readRecord(value, field, ["kind", "unit"], ["kind", "unit"]);
      if (record.unit !== "booking") fail(field + ".unit", "must be booking for the bookings measure.");
      return { kind: "bookings", unit: "booking" };
    }
    case "sessions": {
      const record = readRecord(value, field, ["kind", "unit"], ["kind", "unit"]);
      if (record.unit !== "session") fail(field + ".unit", "must be session for the sessions measure.");
      return { kind: "sessions", unit: "session" };
    }
    case "participants": {
      const record = readRecord(value, field, ["kind", "unit"], ["kind", "unit"]);
      if (record.unit !== "participant") fail(field + ".unit", "must be participant for the participants measure.");
      return { kind: "participants", unit: "participant" };
    }
    case "billable-time": {
      const record = readRecord(value, field, ["kind", "unit"], ["kind", "unit"]);
      if (record.unit !== "minute" && record.unit !== "hour" && record.unit !== "day") {
        fail(field + ".unit", "must be minute, hour or day for billable-time.");
      }
      return { kind: "billable-time", unit: record.unit };
    }
    case "usage": {
      const record = readRecord(value, field, ["kind", "meterId", "unit"], ["kind", "meterId", "unit"]);
      const meterId = assertServiceUsageMeterId(record.meterId);
      return {
        kind: "usage",
        meterId,
        unit: assertUnit(record.unit, field + ".unit")
      };
    }
    case "rental-periods": {
      const record = readRecord(value, field, ["kind", "unit"], ["kind", "unit"]);
      if (record.unit !== "rental-period") {
        fail(field + ".unit", "must be rental-period for the rental-periods measure.");
      }
      return { kind: "rental-periods", unit: "rental-period" };
    }
    default:
      fail(field + ".kind", "must be bookings, sessions, participants, billable-time, usage or rental-periods.");
  }
}

function assertUsageBasisMatchesPolicy(
  basis: ServicePlanningBasis,
  usagePolicy: ServiceUsagePolicy | undefined,
  field: string
): void {
  if (basis.kind !== "usage") return;
  if (usagePolicy === undefined) {
    fail(field + ".meterId", "requires the matching service usage policy.");
  }
  const policy = normalizeServiceUsagePolicy(usagePolicy);
  const meter = policy.meters.find((candidate) => candidate.id === basis.meterId);
  if (meter === undefined) {
    fail(field + ".meterId", "must identify a meter configured by the service usage policy.");
  }
  if (meter.unit !== basis.unit) {
    fail(field + ".unit", "must match the configured usage meter unit.");
  }
}

function normalizePeriod(value: unknown, field: string): {
  readonly period: ServicePlanningPeriod;
  readonly startMilliseconds: number;
  readonly endMilliseconds: number;
} {
  const record = readRecord(value, field, ["id", "startAt", "endAt"], ["startAt", "endAt"]);
  const startMilliseconds = parseServiceInstant(record.startAt, field + ".startAt");
  const endMilliseconds = parseServiceInstant(record.endAt, field + ".endAt");
  if (endMilliseconds <= startMilliseconds) {
    throw new RangeError(field + ".endAt must be later than startAt.");
  }
  const startAt = new Date(startMilliseconds).toISOString();
  const endAt = new Date(endMilliseconds).toISOString();
  const id = startAt + "/" + endAt;
  if (id.length > MAJIK_SERVICE_PLANNING_LIMITS.idLength) {
    throw new RangeError(field + ".id exceeds the configured length limit.");
  }
  if (Object.prototype.hasOwnProperty.call(record, "id") && record.id !== id) {
    throw new RangeError(field + ".id must match its canonical UTC interval.");
  }
  return { period: { id, startAt, endAt }, startMilliseconds, endMilliseconds };
}

function normalizePlanPeriods<T extends { readonly period: ServicePlanningPeriod }>(
  values: readonly unknown[],
  field: string,
  normalizeEntry: (value: unknown, field: string) => T
): readonly T[] {
  const normalized = values.map((value, index) =>
    normalizeEntry(value, field + "[" + index + "]")
  );
  normalized.sort((left, right) =>
    parseServiceInstant(left.period.startAt, field) -
    parseServiceInstant(right.period.startAt, field)
  );

  let previousEnd = -Infinity;
  const identifiers = new Set<string>();
  for (const entry of normalized) {
    if (identifiers.has(entry.period.id)) {
      throw new RangeError(field + " contains a duplicate canonical period.");
    }
    identifiers.add(entry.period.id);
    const start = parseServiceInstant(entry.period.startAt, field);
    const end = parseServiceInstant(entry.period.endAt, field);
    if (start < previousEnd) {
      throw new RangeError(field + " must not contain overlapping periods.");
    }
    previousEnd = end;
  }
  return normalized;
}

function normalizeForecastPeriod(value: unknown, field: string, integerOnly: boolean): ServiceDemandForecastPeriod {
  const record = readRecord(
    value,
    field,
    ["period", "expectedQuantity", "minimumQuantity", "maximumQuantity"],
    ["period", "expectedQuantity"]
  );
  const period = normalizePeriod(record.period, field + ".period").period;
  const expectedQuantity = assertQuantity(record.expectedQuantity, field + ".expectedQuantity", integerOnly);
  const minimumQuantity = Object.prototype.hasOwnProperty.call(record, "minimumQuantity")
    ? assertQuantity(record.minimumQuantity, field + ".minimumQuantity", integerOnly)
    : expectedQuantity;
  const maximumQuantity = Object.prototype.hasOwnProperty.call(record, "maximumQuantity")
    ? assertQuantity(record.maximumQuantity, field + ".maximumQuantity", integerOnly)
    : expectedQuantity;
  if (minimumQuantity > expectedQuantity || expectedQuantity > maximumQuantity) {
    throw new RangeError(field + " must satisfy minimumQuantity <= expectedQuantity <= maximumQuantity.");
  }
  return { period, minimumQuantity, expectedQuantity, maximumQuantity };
}

function normalizeSupplyPeriod(value: unknown, field: string, integerOnly: boolean): ServiceSupplyPlanPeriod {
  const record = readRecord(
    value,
    field,
    ["period", "capacityQuantity", "committedQuantity"],
    ["period", "capacityQuantity", "committedQuantity"]
  );
  return {
    period: normalizePeriod(record.period, field + ".period").period,
    capacityQuantity: assertQuantity(record.capacityQuantity, field + ".capacityQuantity", integerOnly),
    committedQuantity: assertQuantity(record.committedQuantity, field + ".committedQuantity", integerOnly)
  };
}

function assertPlanAggregateBound<T>(
  periods: readonly T[],
  select: (period: T) => number,
  field: string
): void {
  let total = 0;
  for (const period of periods) {
    total += select(period);
    if (
      !Number.isFinite(total) ||
      total > MAJIK_SERVICE_PLANNING_LIMITS.maximumAggregateQuantity
    ) {
      throw new RangeError(field + " exceeds the supported aggregate quantity.");
    }
  }
}

function normalizeForecast(value: unknown, usagePolicy?: ServiceUsagePolicy): ServiceDemandForecast {
  const snapshot = cloneServiceData(value, "demand forecast");
  const record = readRecord(
    snapshot,
    "demand forecast",
    ["id", "serviceId", "basis", "periods"],
    ["id", "serviceId", "basis", "periods"]
  );
  const basis = normalizeBasis(record.basis, "demand forecast.basis");
  assertUsageBasisMatchesPolicy(basis, usagePolicy, "demand forecast.basis");
  const entries = readArray(record.periods, "demand forecast.periods", MAJIK_SERVICE_PLANNING_LIMITS.planPeriods);
  const periods = normalizePlanPeriods(
    entries,
    "demand forecast.periods",
    (entry, field) => normalizeForecastPeriod(entry, field, basisRequiresInteger(basis))
  );
  assertPlanAggregateBound(periods, (period) => period.expectedQuantity, "demand forecast expected total");
  assertPlanAggregateBound(periods, (period) => period.minimumQuantity, "demand forecast minimum total");
  assertPlanAggregateBound(periods, (period) => period.maximumQuantity, "demand forecast maximum total");
  return {
    id: assertServiceDemandForecastId(record.id),
    serviceId: assertServiceId(record.serviceId),
    basis,
    periods
  };
}

/** Normalize a bounded demand forecast. Usage measures are checked against usagePolicy when provided. */
/** Validate and return a detached canonical demand forecast with normalized planning periods. */
export function normalizeServiceDemandForecast(
  value: unknown,
  usagePolicy?: ServiceUsagePolicy
): ServiceDemandForecast {
  return normalizeForecast(value, usagePolicy);
}

/** Create a detached caller-owned demand forecast; the SDK does not persist it. */
/** Create a standalone demand forecast after binding and validating its owning service ID. */
export function createStandaloneServiceDemandForecast(
  input: ServiceDemandForecastInput,
  usagePolicy?: ServiceUsagePolicy
): ServiceDemandForecast {
  return normalizeForecast(input, usagePolicy);
}

function normalizeSupplyPlan(value: unknown, usagePolicy?: ServiceUsagePolicy): ServiceSupplyPlan {
  const snapshot = cloneServiceData(value, "supply plan");
  const record = readRecord(
    snapshot,
    "supply plan",
    ["id", "serviceId", "basis", "periods"],
    ["id", "serviceId", "basis", "periods"]
  );
  const basis = normalizeBasis(record.basis, "supply plan.basis");
  assertUsageBasisMatchesPolicy(basis, usagePolicy, "supply plan.basis");
  const entries = readArray(record.periods, "supply plan.periods", MAJIK_SERVICE_PLANNING_LIMITS.planPeriods);
  const periods = normalizePlanPeriods(
    entries,
    "supply plan.periods",
    (entry, field) => normalizeSupplyPeriod(entry, field, basisRequiresInteger(basis))
  );
  assertPlanAggregateBound(periods, (period) => period.capacityQuantity, "supply plan capacity total");
  assertPlanAggregateBound(periods, (period) => period.committedQuantity, "supply plan committed total");
  return {
    id: assertServiceSupplyPlanId(record.id),
    serviceId: assertServiceId(record.serviceId),
    basis,
    periods
  };
}

/** Normalize a bounded supply/capacity plan. Usage measures are checked against usagePolicy when provided. */
/** Validate and return a detached canonical supply plan with normalized planning periods. */
export function normalizeServiceSupplyPlan(
  value: unknown,
  usagePolicy?: ServiceUsagePolicy
): ServiceSupplyPlan {
  return normalizeSupplyPlan(value, usagePolicy);
}

/** Create a detached caller-owned supply plan; the SDK does not persist it. */
/** Create a standalone supply plan after binding and validating its owning service ID. */
export function createStandaloneServiceSupplyPlan(
  input: ServiceSupplyPlanInput,
  usagePolicy?: ServiceUsagePolicy
): ServiceSupplyPlan {
  return normalizeSupplyPlan(input, usagePolicy);
}

function assertMatchingBasis(forecast: ServicePlanningBasis, supply: ServicePlanningBasis): void {
  if (
    forecast.kind !== supply.kind ||
    forecast.unit !== supply.unit ||
    (forecast.kind === "usage" &&
      (supply.kind !== "usage" || forecast.meterId !== supply.meterId))
  ) {
    throw new RangeError("demand forecast and supply plan must use the same planning basis and unit.");
  }
}

/**
 * Compare matching demand and supply snapshots.
 * Expected demand is the total forecast, including committed bookings. Committed
 * quantity therefore acts as a floor, not an additional amount to add to demand.
 */
export function evaluateServicePlanning(
  forecastValue: ServiceDemandForecast,
  supplyValue: ServiceSupplyPlan,
  usagePolicy?: ServiceUsagePolicy
): ServicePlanningEvaluation {
  const forecast = normalizeForecast(forecastValue, usagePolicy);
  const supply = normalizeSupplyPlan(supplyValue, usagePolicy);
  if (forecast.serviceId !== supply.serviceId) {
    throw new RangeError("demand forecast and supply plan must reference the same service.");
  }
  assertMatchingBasis(forecast.basis, supply.basis);

  if (forecast.periods.length !== supply.periods.length) {
    throw new RangeError("demand forecast and supply plan must cover the same periods.");
  }

  const supplyByPeriod = new Map(supply.periods.map((entry) => [entry.period.id, entry]));
  const periods: ServicePlanningPeriodEvaluation[] = [];
  for (const demand of forecast.periods) {
    const provision = supplyByPeriod.get(demand.period.id);
    if (provision === undefined) {
      throw new RangeError("supply plan is missing a matching demand forecast period.");
    }
    const projectedDemand = Math.max(demand.expectedQuantity, provision.committedQuantity);
    const headroom = provision.capacityQuantity - projectedDemand;
    periods.push({
      period: demand.period,
      minimumDemand: demand.minimumQuantity,
      expectedDemand: demand.expectedQuantity,
      maximumDemand: demand.maximumQuantity,
      capacity: provision.capacityQuantity,
      committed: provision.committedQuantity,
      projectedDemand,
      headroom,
      uncoveredDemand: Math.max(0, -headroom),
      utilization: provision.capacityQuantity === 0
        ? null
        : projectedDemand / provision.capacityQuantity
    });
  }

  const sum = (select: (period: ServicePlanningPeriodEvaluation) => number): number => {
    let total = 0;
    for (const period of periods) {
      total += select(period);
      if (
        !Number.isFinite(total) ||
        Math.abs(total) > MAJIK_SERVICE_PLANNING_LIMITS.maximumAggregateQuantity
      ) {
        throw new RangeError("planning evaluation aggregate exceeds the supported quantity.");
      }
    }
    return total;
  };
  const minimumDemand = sum((period) => period.minimumDemand);
  const expectedDemand = sum((period) => period.expectedDemand);
  const maximumDemand = sum((period) => period.maximumDemand);
  const capacity = sum((period) => period.capacity);
  const committed = sum((period) => period.committed);
  const projectedDemand = sum((period) => period.projectedDemand);
  const uncoveredDemand = sum((period) => period.uncoveredDemand);
  const headroom = capacity - projectedDemand;
  return {
    serviceId: forecast.serviceId,
    basis: forecast.basis,
    forecastId: forecast.id,
    supplyPlanId: supply.id,
    periods,
    minimumDemand,
    expectedDemand,
    maximumDemand,
    capacity,
    committed,
    projectedDemand,
    headroom,
    uncoveredDemand,
    utilization: capacity === 0 ? null : projectedDemand / capacity
  };
}

/** Read-only type guard for a canonical planning period value. */
/** Check whether an unknown value is a canonical service planning period. */
export function isServicePlanningPeriod(value: unknown): value is ServicePlanningPeriod {
  try {
    const record = readRecord(
      value,
      "planning period",
      ["id", "startAt", "endAt"],
      ["id", "startAt", "endAt"]
    );
    const normalized = normalizePeriod(record, "planning period").period;
    return normalized.id === record.id;
  } catch {
    return false;
  }
}
