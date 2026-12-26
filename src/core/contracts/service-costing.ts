import type { MajikMoney } from "@thezelijah/majik-money";

export type ServiceCostClassification = "direct" | "indirect";
export type ServiceCostDriver =
  | "quantity"
  | "time"
  | "booking"
  | "session"
  | "resource"
  | "usage"
  | "period";
export type ServiceCostTimeUnit = "minute" | "hour" | "day";
export type ServiceCostTimeRounding = "ceil" | "floor" | "nearest";

export interface ServiceCostComponentBase {
  readonly id: string;
  readonly name: string;
  readonly classification: ServiceCostClassification;
  readonly category?: string;
}

export interface ServiceFixedCostComponent extends ServiceCostComponentBase {
  readonly kind: "fixed";
  /** Fixed amount allocated once across the complete estimate scope. */
  readonly amount: MajikMoney;
}

export interface ServiceVariableCostComponent extends ServiceCostComponentBase {
  readonly kind: "variable";
  readonly driver: ServiceCostDriver;
  readonly unit: string;
  readonly unitCost: MajikMoney;
}

export interface ServiceLaborCostComponent extends ServiceCostComponentBase {
  readonly kind: "labor";
  readonly unit: ServiceCostTimeUnit;
  readonly unitCost: MajikMoney;
  readonly increment: number;
  readonly rounding: ServiceCostTimeRounding;
  readonly minimumBillableUnits?: number;
  readonly maximumBillableUnits?: number;
}

export interface ServiceResourceCostComponent extends ServiceCostComponentBase {
  readonly kind: "resource";
  readonly driver: Exclude<ServiceCostDriver, "quantity">;
  readonly unit: string;
  readonly unitCost: MajikMoney;
}

export type ServiceCostComponent =
  | ServiceFixedCostComponent
  | ServiceVariableCostComponent
  | ServiceLaborCostComponent
  | ServiceResourceCostComponent;

export interface ServiceCosting {
  /** Currency used by every amount in this plan. */
  readonly currency: string;
  readonly components: readonly ServiceCostComponent[];
}

export interface ServiceCostEstimateInput {
  /** Aggregate driver quantities for the complete estimate scope, keyed by component ID. */
  readonly quantities?: Readonly<Record<string, number>>;
}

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

export interface ServiceCostEstimate {
  readonly currency: string;
  readonly lines: readonly ServiceCostEstimateLine[];
  readonly fixedCostTotal: MajikMoney;
  readonly variableCostTotal: MajikMoney;
  readonly directCostTotal: MajikMoney;
  readonly indirectCostTotal: MajikMoney;
  readonly totalCost: MajikMoney;
}

export interface ServiceUnitEconomicsInput {
  /** Aggregate earned service revenue for the same scope as costInput. */
  readonly revenue: MajikMoney;
  /** Number of delivered service units represented by the aggregate values. */
  readonly units: number;
  readonly costInput: ServiceCostEstimateInput;
}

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
