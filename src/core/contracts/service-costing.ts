import type { MajikMoney } from "@thezelijah/majik-money";

/**
 * Whether a service cost is direct or indirect.
 */
export type ServiceCostClassification = "direct" | "indirect";
/**
 * Quantity driver used to calculate a variable, labour or resource cost.
 */
export type ServiceCostDriver =
  | "quantity"
  | "time"
  | "booking"
  | "session"
  | "resource"
  | "usage"
  | "period";
/**
 * Time units accepted by labour cost components.
 */
export type ServiceCostTimeUnit = "minute" | "hour" | "day";
/**
 * Rounding rules for converting labour time into billable increments.
 */
export type ServiceCostTimeRounding = "ceil" | "floor" | "nearest";

/**
 * Fields shared by all service cost components.
 */
export interface ServiceCostComponentBase {
  readonly id: string;
  readonly name: string;
  readonly classification: ServiceCostClassification;
  readonly category?: string;
}

/**
 * A fixed MajikMoney cost allocated once across the estimate scope.
 */
export interface ServiceFixedCostComponent extends ServiceCostComponentBase {
  readonly kind: "fixed";
  /** Fixed amount allocated once across the complete estimate scope. */
  readonly amount: MajikMoney;
}

/**
 * A unit cost multiplied by an explicit quantity from a configured driver.
 */
export interface ServiceVariableCostComponent extends ServiceCostComponentBase {
  readonly kind: "variable";
  readonly driver: ServiceCostDriver;
  readonly unit: string;
  readonly unitCost: MajikMoney;
}

/**
 * A time-based labour cost with an explicit unit, increment and rounding rule.
 */
export interface ServiceLaborCostComponent extends ServiceCostComponentBase {
  readonly kind: "labor";
  readonly unit: ServiceCostTimeUnit;
  readonly unitCost: MajikMoney;
  readonly increment: number;
  readonly rounding: ServiceCostTimeRounding;
  readonly minimumBillableUnits?: number;
  readonly maximumBillableUnits?: number;
}

/**
 * A resource cost multiplied by an explicit resource, time or usage quantity.
 */
export interface ServiceResourceCostComponent extends ServiceCostComponentBase {
  readonly kind: "resource";
  readonly driver: Exclude<ServiceCostDriver, "quantity">;
  readonly unit: string;
  readonly unitCost: MajikMoney;
}

/**
 * Discriminated union of the supported fixed, variable, labour and resource cost components.
 */
export type ServiceCostComponent =
  | ServiceFixedCostComponent
  | ServiceVariableCostComponent
  | ServiceLaborCostComponent
  | ServiceResourceCostComponent;

/**
 * Complete declarative service cost plan with one currency and a bounded component collection.
 */
export interface ServiceCosting {
  /** Currency used by every amount in this plan. */
  readonly currency: string;
  readonly components: readonly ServiceCostComponent[];
}

/**
 * Explicit quantities used to calculate an aggregate service cost estimate.
 */
export interface ServiceCostEstimateInput {
  /** Aggregate driver quantities for the complete estimate scope, keyed by component ID. */
  readonly quantities?: Readonly<Record<string, number>>;
}

/**
 * Calculated cost detail for one configured service cost component.
 */
export interface ServiceCostEstimateLine {
  readonly id: string;
  readonly name: string;
  readonly kind: ServiceCostComponent["kind"];
  readonly classification: ServiceCostClassification;
  readonly category?: string;
  readonly driver?: ServiceCostDriver;
  readonly quantity?: number;
  readonly billableQuantity?: number;
  readonly unit?: string;
  readonly unitCost?: MajikMoney;
  readonly amount: MajikMoney;
}

/**
 * Aggregate service cost estimate with reconciled fixed, variable, direct, indirect and total costs.
 */
export interface ServiceCostEstimate {
  readonly currency: string;
  readonly lines: readonly ServiceCostEstimateLine[];
  readonly fixedCostTotal: MajikMoney;
  readonly variableCostTotal: MajikMoney;
  readonly directCostTotal: MajikMoney;
  readonly indirectCostTotal: MajikMoney;
  readonly totalCost: MajikMoney;
}

/**
 * Revenue, unit count and cost inputs used to calculate service unit economics.
 */
export interface ServiceUnitEconomicsInput {
  /** Aggregate earned service revenue for the same scope as costInput. */
  readonly revenue: MajikMoney;
  /** Number of delivered service units represented by the aggregate values. */
  readonly units: number;
  readonly costInput: ServiceCostEstimateInput;
}

/**
 * Derived profitability, contribution, margin, markup, per-unit and break-even measures.
 */
export interface ServiceUnitEconomics {
  readonly currency: string;
  readonly units: number;
  readonly revenueTotal: MajikMoney;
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
  readonly revenuePerUnit: MajikMoney;
  readonly costPerUnit: MajikMoney;
  readonly profitPerUnit: MajikMoney;
  readonly contributionPerUnit: MajikMoney;
  /** Null when unit contribution is zero/negative; zero when fixed cost is zero and contribution is positive. */
  readonly breakEvenUnits: number | null;
  readonly breakEvenRevenue: MajikMoney | null;
}
