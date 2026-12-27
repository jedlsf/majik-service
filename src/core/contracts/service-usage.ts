import type { MajikMoney } from "@thezelijah/majik-money";
import type { ServiceUsageEventId, ServiceUsageMeterId } from "../types/service-usage-id.js";

/**
 * Calendar units supported by service usage quota windows.
 */
export type ServiceUsagePeriodUnit = "day" | "week" | "month" | "year";
/**
 * Rounding rules for billing usage overage increments.
 */
export type ServiceUsageRounding = "ceil" | "floor" | "nearest";

/**
 * Stable definition of one measurable service usage quantity.
 */
export interface ServiceUsageMeter {
  readonly id: ServiceUsageMeterId;
  readonly name: string;
  readonly unit: string;
  readonly maximumEventQuantity?: number;
}

/**
 * IANA calendar window used to reset or evaluate one usage quota.
 */
export interface ServiceUsageQuotaPeriod {
  readonly unit: ServiceUsagePeriodUnit;
  readonly timeZone: string;
  /** ISO weekday (Monday = 1, Sunday = 7); weekly periods default to Monday. */
  readonly weekStartsOn?: number;
}

/**
 * Rule limiting unused included units carried into a later quota window.
 */
export interface ServiceUsageRolloverPolicy {
  readonly maximumCarryoverUnits: number;
}

/**
 * MajikMoney rate and billing increment used for usage above included or allowed units.
 */
export interface ServiceUsageOveragePricing {
  readonly unitPrice: MajikMoney;
  readonly billingIncrement: number;
  readonly rounding: ServiceUsageRounding;
}

/**
 * Included allowance, optional thresholds, rollover and overage rules for one meter.
 */
export interface ServiceUsageQuota {
  readonly id: string;
  readonly meterId: ServiceUsageMeterId;
  readonly period: ServiceUsageQuotaPeriod;
  readonly includedUnits: number;
  readonly softLimitUnits?: number;
  readonly hardLimitUnits?: number;
  readonly rollover?: ServiceUsageRolloverPolicy;
  readonly overagePricing?: ServiceUsageOveragePricing;
}

/**
 * Service-owned collection of usage meters and their quota rules.
 */
export interface ServiceUsagePolicy {
  readonly meters: readonly ServiceUsageMeter[];
  readonly quotas: readonly ServiceUsageQuota[];
}

/**
 * Caller-supplied usage event with stable identity, meter, quantity and occurrence time.
 */
export interface ServiceUsageEventInput {
  readonly id: ServiceUsageEventId;
  readonly meterId: ServiceUsageMeterId;
  readonly quantity: number;
  readonly occurredAt: string;
}

/**
 * Validated immutable usage event value created from ServiceUsageEventInput.
 */
export interface ServiceUsageEvent extends ServiceUsageEventInput {}

/**
 * Half-open calendar interval used to aggregate usage events.
 */
export interface ServiceUsageWindow {
  readonly id: string;
  readonly unit: ServiceUsagePeriodUnit;
  readonly timeZone: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly weekStartsOn?: number;
}

/**
 * Policy for duplicate usage event IDs within one aggregation batch.
 */
export type ServiceUsageDuplicatePolicy = "reject" | "ignore-identical";

/**
 * Options controlling how an aggregation handles identical duplicate events.
 */
export interface ServiceUsageAggregationOptions {
  readonly duplicatePolicy?: ServiceUsageDuplicatePolicy;
}

/**
 * Totals and accepted event information for one meter and calendar window.
 */
export interface ServiceUsageAggregate {
  readonly meterId: ServiceUsageMeterId;
  readonly unit: string;
  readonly window: ServiceUsageWindow;
  readonly totalUnits: number;
  readonly eventCount: number;
  readonly duplicateEventsIgnored: number;
}

/**
 * Usage window, event batch and optional previous-period carryover for quota evaluation.
 */
export interface ServiceUsageQuotaEvaluationInput extends ServiceUsageAggregationOptions {
  readonly window: ServiceUsageWindow;
  readonly events: readonly ServiceUsageEvent[];
  readonly previousCarryoverUnits?: number;
}

/**
 * Resulting state relative to the configured usage soft and hard limits.
 */
export type ServiceUsageQuotaLimitStatus =
  | "within-limits"
  | "soft-limit-exceeded"
  | "hard-limit-exceeded";

/**
 * Calculated included usage, overage, carryover and charge for one quota window.
 */
export interface ServiceUsageQuotaEvaluation {
  readonly quotaId: string;
  readonly meterId: ServiceUsageMeterId;
  readonly window: ServiceUsageWindow;
  readonly aggregate: ServiceUsageAggregate;
  readonly includedUnits: number;
  readonly previousCarryoverUnits: number;
  readonly effectiveIncludedUnits: number;
  readonly usedUnits: number;
  readonly remainingIncludedUnits: number;
  readonly overageUnits: number;
  readonly billableOverageUnits?: number;
  readonly overageAmount?: MajikMoney;
  readonly softLimitExceeded: boolean;
  readonly hardLimitExceeded: boolean;
  readonly limitStatus: ServiceUsageQuotaLimitStatus;
  readonly allowed: boolean;
  readonly rolloverToNextPeriod: number;
}
