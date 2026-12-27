import type { MajikMoney } from "@thezelijah/majik-money";
import type {
  ServiceCostEstimateInput,
  ServiceCostEstimate
} from "./service-costing.js";
import type {
  ServicePriceQuoteInput,
  ServicePricingExtensionRegistry
} from "./service-pricing.js";
import type {
  ServiceDemandForecast,
  ServicePlanningBasis,
  ServicePlanningPeriod,
  ServiceSupplyPlan
} from "./service-planning.js";
import type { ServiceId } from "../types/service-id.js";
import type {
  ServiceDemandForecastId,
  ServiceSupplyPlanId
} from "../types/service-planning-id.js";

/** Explicit non-operating adjustment applied after the base service estimate. */
/**
 * Whether a named financial scenario adjustment adds other income or other expense.
 */
export type ServiceFinancialAdjustmentKind = "other-income" | "other-expense";

/**
 * Pricing and costing inputs for one forecast interval. Every period is a
 * separate estimate scope, so fixed cost components are applied once per
 * period. Pricing may be omitted only when the plan delivers zero service units.
 */
export interface ServiceFinancialPeriodInput {
  /** Canonical period ID from the paired demand forecast and supply plan. */
  readonly periodId: string;
  /** Required when the period has deliverable service units. */
  readonly pricing?: ServicePriceQuoteInput;
  /** Driver quantities for this interval's cost estimate. */
  readonly costing: ServiceCostEstimateInput;
}

/** A bounded caller-supplied income or expense adjustment for one period. */
/**
 * One explicit amount and category applied to a financial scenario.
 */
export interface ServiceFinancialScenarioAdjustmentInput {
  readonly id: string;
  readonly name: string;
  readonly periodId: string;
  readonly kind: ServiceFinancialAdjustmentKind;
  /** Positive amount in the projection currency. */
  readonly amount: MajikMoney;
}

/** A named, non-persistent alternative estimate layered over the base projection. */
/**
 * Named collection of caller-supplied adjustments for a financial projection.
 */
export interface ServiceFinancialScenarioInput {
  readonly id: string;
  readonly name: string;
  readonly adjustments: readonly ServiceFinancialScenarioAdjustmentInput[];
}

/** Inputs required to build a projection for matching demand and supply periods. */
/**
 * Matched forecast, supply plan and explicit period pricing/costing inputs for projection.
 */
export interface ServiceFinancialProjectionInput {
  readonly demandForecast: ServiceDemandForecast;
  readonly supplyPlan: ServiceSupplyPlan;
  readonly periods: readonly ServiceFinancialPeriodInput[];
  readonly scenarios?: readonly ServiceFinancialScenarioInput[];
}

/** Derived financial and capacity result for one planning interval. */
/**
 * Calculated revenue, tax, deposit, cost and profitability figures for one period.
 */
export interface ServiceFinancialPeriodProjection {
  readonly period: ServicePlanningPeriod;
  readonly minimumDemand: number;
  readonly expectedDemand: number;
  readonly maximumDemand: number;
  readonly capacity: number;
  readonly committed: number;
  readonly projectedDemand: number;
  /** Demand that can be fulfilled after applying the interval's capacity ceiling. */
  readonly serviceUnits: number;
  readonly uncoveredDemand: number;
  /** Fulfilled service units divided by capacity; null when capacity is zero. */
  readonly utilization: number | null;
  /** Service subtotal only; quoted tax and deposits are reported separately. */
  readonly serviceRevenue: MajikMoney;
  readonly taxTotal: MajikMoney;
  readonly depositTotal: MajikMoney;
  readonly fixedCostTotal: MajikMoney;
  readonly variableCostTotal: MajikMoney;
  readonly directCostTotal: MajikMoney;
  readonly indirectCostTotal: MajikMoney;
  readonly totalCost: MajikMoney;
  readonly grossProfit: MajikMoney;
  readonly grossMargin: number | null;
  readonly contribution: MajikMoney;
  readonly contributionMargin: number | null;
  readonly estimatedProfit: MajikMoney;
  readonly estimatedProfitMargin: number | null;
}

/** One scenario's interval-level adjustment result. */
/**
 * Period-level result after applying one named scenario's adjustments.
 */
export interface ServiceFinancialScenarioPeriodProjection {
  readonly period: ServicePlanningPeriod;
  readonly otherIncome: MajikMoney;
  readonly otherExpense: MajikMoney;
  readonly adjustedEstimatedProfit: MajikMoney;
}

/** Consolidated result for one named alternative scenario. */
/**
 * Aggregate period results and totals for one named financial scenario.
 */
export interface ServiceFinancialScenarioProjection {
  readonly id: string;
  readonly name: string;
  readonly periods: readonly ServiceFinancialScenarioPeriodProjection[];
  readonly otherIncomeTotal: MajikMoney;
  readonly otherExpenseTotal: MajikMoney;
  readonly adjustedEstimatedProfit: MajikMoney;
  readonly adjustedProfitMargin: number | null;
}

/**
 * On-demand, non-persistent service financial estimate. It is not a ledger,
 * cash-flow statement, tax calculation or recognized accounting result.
 */
export interface ServiceFinancialProjection {
  readonly serviceId: ServiceId;
  readonly forecastId: ServiceDemandForecastId;
  readonly supplyPlanId: ServiceSupplyPlanId;
  readonly basis: ServicePlanningBasis;
  readonly currency: string;
  readonly periods: readonly ServiceFinancialPeriodProjection[];
  readonly minimumDemand: number;
  readonly expectedDemand: number;
  readonly maximumDemand: number;
  readonly capacity: number;
  readonly committed: number;
  readonly projectedDemand: number;
  readonly serviceUnits: number;
  readonly uncoveredDemand: number;
  readonly utilization: number | null;
  readonly serviceRevenueTotal: MajikMoney;
  /** Explicitly quoted taxes and deposits; neither is included in service revenue. */
  readonly taxTotal: MajikMoney;
  readonly depositTotal: MajikMoney;
  readonly fixedCostTotal: MajikMoney;
  readonly variableCostTotal: MajikMoney;
  readonly directCostTotal: MajikMoney;
  readonly indirectCostTotal: MajikMoney;
  readonly totalCost: MajikMoney;
  readonly grossProfit: MajikMoney;
  readonly grossMargin: number | null;
  readonly contribution: MajikMoney;
  readonly contributionMargin: number | null;
  readonly estimatedProfit: MajikMoney;
  readonly estimatedProfitMargin: number | null;
  readonly markup: number | null;
  readonly revenuePerUnit: MajikMoney | null;
  readonly costPerUnit: MajikMoney | null;
  readonly profitPerUnit: MajikMoney | null;
  readonly contributionPerUnit: MajikMoney | null;
  /** Total projection-scope break-even units at the blended contribution rate. */
  readonly breakEvenUnits: number | null;
  readonly breakEvenRevenue: MajikMoney | null;
  readonly scenarios: readonly ServiceFinancialScenarioProjection[];
}

/** Optional pricing extension registry used by configured extension components. */
/**
 * Runtime extension callbacks supplied to financial projection quote calculations.
 */
export type ServiceFinancialPricingExtensions = ServicePricingExtensionRegistry;

/** Cost estimate type retained for consumers composing their own financial summaries. */
/**
 * Cost estimate value used as an input to a service financial projection.
 */
export type ServiceFinancialCostEstimate = ServiceCostEstimate;
