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
export interface ServicePlanningPeriodInput {
  readonly startAt: string;
  readonly endAt: string;
}

/** Normalized period with canonical UTC boundaries and stable interval identity. */
export interface ServicePlanningPeriod extends ServicePlanningPeriodInput {
  readonly id: string;
}

export interface ServiceDemandForecastPeriodInput {
  readonly period: ServicePlanningPeriodInput;
  readonly expectedQuantity: number;
  readonly minimumQuantity?: number;
  readonly maximumQuantity?: number;
}

export interface ServiceDemandForecastPeriod {
  readonly period: ServicePlanningPeriod;
  readonly minimumQuantity: number;
  readonly expectedQuantity: number;
  readonly maximumQuantity: number;
}

export interface ServiceDemandForecastInput {
  readonly id: ServiceDemandForecastId;
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly periods: readonly ServiceDemandForecastPeriodInput[];
}

export interface ServiceDemandForecast {
  readonly id: ServiceDemandForecastId;
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly periods: readonly ServiceDemandForecastPeriod[];
}

export interface ServiceSupplyPlanPeriodInput {
  readonly period: ServicePlanningPeriodInput;
  /** Total planned supply/capacity available in this interval. */
  readonly capacityQuantity: number;
  /** Already committed quantity supplied as an explicit caller snapshot. */
  readonly committedQuantity: number;
}

export interface ServiceSupplyPlanPeriod {
  readonly period: ServicePlanningPeriod;
  readonly capacityQuantity: number;
  readonly committedQuantity: number;
}

export interface ServiceSupplyPlanInput {
  readonly id: ServiceSupplyPlanId;
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly periods: readonly ServiceSupplyPlanPeriodInput[];
}

export interface ServiceSupplyPlan {
  readonly id: ServiceSupplyPlanId;
  readonly serviceId: ServiceId;
  readonly basis: ServicePlanningBasis;
  readonly periods: readonly ServiceSupplyPlanPeriod[];
}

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
