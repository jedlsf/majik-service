import type { MajikMoney } from "@thezelijah/majik-money";
import type { ServiceUsageEventId, ServiceUsageMeterId } from "../types/service-usage-id.js";

export type ServiceUsagePeriodUnit = "day" | "week" | "month" | "year";
export type ServiceUsageRounding = "ceil" | "floor" | "nearest";

export interface ServiceUsageMeter {
  readonly id: ServiceUsageMeterId;
  readonly name: string;
  readonly unit: string;
  readonly maximumEventQuantity?: number;
}

export interface ServiceUsageQuotaPeriod {
  readonly unit: ServiceUsagePeriodUnit;
  readonly timeZone: string;
  /** ISO weekday (Monday = 1, Sunday = 7); weekly periods default to Monday. */
  readonly weekStartsOn?: number;
}

export interface ServiceUsageRolloverPolicy {
  readonly maximumCarryoverUnits: number;
}

export interface ServiceUsageOveragePricing {
  readonly unitPrice: MajikMoney;
  readonly billingIncrement: number;
  readonly rounding: ServiceUsageRounding;
}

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

export interface ServiceUsagePolicy {
  readonly meters: readonly ServiceUsageMeter[];
  readonly quotas: readonly ServiceUsageQuota[];
}

export interface ServiceUsageEventInput {
  readonly id: ServiceUsageEventId;
  readonly meterId: ServiceUsageMeterId;
  readonly quantity: number;
  readonly occurredAt: string;
}

export interface ServiceUsageEvent extends ServiceUsageEventInput {}

export interface ServiceUsageWindow {
  readonly id: string;
  readonly unit: ServiceUsagePeriodUnit;
  readonly timeZone: string;
  readonly startAt: string;
  readonly endAt: string;
  readonly weekStartsOn?: number;
}

export type ServiceUsageDuplicatePolicy = "reject" | "ignore-identical";

export interface ServiceUsageAggregationOptions {
  readonly duplicatePolicy?: ServiceUsageDuplicatePolicy;
}

export interface ServiceUsageAggregate {
  readonly meterId: ServiceUsageMeterId;
  readonly unit: string;
  readonly window: ServiceUsageWindow;
  readonly totalUnits: number;
  readonly eventCount: number;
  readonly duplicateEventsIgnored: number;
}

export interface ServiceUsageQuotaEvaluationInput extends ServiceUsageAggregationOptions {
  readonly window: ServiceUsageWindow;
  readonly events: readonly ServiceUsageEvent[];
  readonly previousCarryoverUnits?: number;
}

export type ServiceUsageQuotaLimitStatus =
  | "within-limits"
  | "soft-limit-exceeded"
  | "hard-limit-exceeded";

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
