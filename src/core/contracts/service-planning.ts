import type { ServiceId } from "../types/service-id.js";
import type { ServiceUsageMeterId } from "../types/service-usage-id.js";
import type {
  ServiceDemandForecastId,
  ServiceSupplyPlanId
} from "../types/service-planning-id.js";

/**
 * One planning measure per plan. Every measure has a distinct unit so unlike
 * quantities cannot be added or compared accidentally.
 */
export type ServicePlanningBasis =
  | { readonly kind: "bookings"; readonly unit: "booking" }
  | { readonly kind: "sessions"; readonly unit: "session" }
  | { readonly kind: "participants"; readonly unit: "participant" }
  | { readonly kind: "billable-time"; readonly unit: "minute" | "hour" | "day" }
  | { readonly kind: "usage"; readonly meterId: ServiceUsageMeterId; readonly unit: string }
  | { readonly kind: "rental-periods"; readonly unit: "rental-period" };

/** Explicit half-open interval. Its canonical ID is generated from its UTC boundaries. */
/**
 * Caller-supplied offset-aware start and end instants for one planning interval.
 */
export interface ServicePlanningPeriodInput {
  readonly startAt: string;
  readonly endAt: string;
}

/** Normalized period with canonical UTC boundaries and stable interval identity. */
/**
 * Canonical UTC half-open interval with a stable period identifier.
 */
export interface ServicePlanningPeriod extends ServicePlanningPeriodInput {
  readonly id: string;
}

/**
 * Expected demand and optional bounds for one planning interval.
 */
export interface ServiceDemandForecastPeriodInput {
  readonly period: ServicePlanningPeriodInput;
  readonly expectedQuantity: number;
  readonly minimumQuantity?: number;
  readonly maximumQuantity?: number;
}

/**
 * Normalized expected demand and optional bounds for one planning interval.
 */
export interface ServiceDemandForecastPeriod {
  readonly period: ServicePlanningPeriod;
  readonly minimumQuantity: number;
  readonly expectedQuantity: number;
  readonly maximumQuantity: number;
}

/**
 * Input for a standalone demand forecast owned by one service.
 */
export interface ServiceDemandForecastInput {
  readonly id: ServiceDemandForecastId;
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly periods: readonly ServiceDemandForecastPeriodInput[];
}

/**
 * Standalone, caller-owned demand forecast with a service ID and measure basis.
 */
export interface ServiceDemandForecast {
  readonly id: ServiceDemandForecastId;
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly periods: readonly ServiceDemandForecastPeriod[];
}

/**
 * Planned capacity and committed quantity for one planning interval.
 */
export interface ServiceSupplyPlanPeriodInput {
  readonly period: ServicePlanningPeriodInput;
  /** Total planned supply/capacity available in this interval. */
  readonly capacityQuantity: number;
  /** Already committed quantity supplied as an explicit caller snapshot. */
  readonly committedQuantity: number;
}

/**
 * Normalized capacity and committed quantity for one planning interval.
 */
export interface ServiceSupplyPlanPeriod {
  readonly period: ServicePlanningPeriod;
  readonly capacityQuantity: number;
  readonly committedQuantity: number;
}

/**
 * Input for a standalone supply/capacity plan owned by one service.
 */
export interface ServiceSupplyPlanInput {
  readonly id: ServiceSupplyPlanId;
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly periods: readonly ServiceSupplyPlanPeriodInput[];
}

/**
 * Standalone, caller-owned capacity plan with a service ID and measure basis.
 */
export interface ServiceSupplyPlan {
  readonly id: ServiceSupplyPlanId;
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly periods: readonly ServiceSupplyPlanPeriod[];
}

/**
 * Demand, capacity, headroom, uncovered demand and utilization for one matching period.
 */
export interface ServicePlanningPeriodEvaluation {
  readonly period: ServicePlanningPeriod;
  readonly minimumDemand: number;
  readonly expectedDemand: number;
  readonly maximumDemand: number;
  readonly capacity: number;
  readonly committed: number;
  /** The larger of expected demand and already committed quantity. */
  readonly projectedDemand: number;
  /** Signed capacity less projected demand; negative means a forecast shortfall. */
  readonly headroom: number;
  readonly uncoveredDemand: number;
  /** Null when capacity is zero. Values may exceed 1 when demand exceeds capacity. */
  readonly utilization: number | null;
}

/**
 * Aggregate comparison of matching demand and supply plans across their periods.
 */
export interface ServicePlanningEvaluation {
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly forecastId: ServiceDemandForecastId;
  readonly supplyPlanId: ServiceSupplyPlanId;
  readonly periods: readonly ServicePlanningPeriodEvaluation[];
  readonly minimumDemand: number;
  readonly expectedDemand: number;
  readonly maximumDemand: number;
  readonly capacity: number;
  readonly committed: number;
  readonly projectedDemand: number;
  readonly headroom: number;
  readonly uncoveredDemand: number;
  /** Ratio of aggregate projected demand to aggregate capacity; null at zero capacity. */
  readonly utilization: number | null;
}
