import { CURRENCIES, MajikMoney } from "@thezelijah/majik-money";
import { isPlainRecord } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_FINANCIAL_LIMITS } from "../constants/service-financial.js";
import type {
  ServiceFinancialPeriodInput,
  ServiceFinancialPeriodProjection,
  ServiceFinancialProjection,
  ServiceFinancialProjectionInput,
  ServiceFinancialScenarioAdjustmentInput,
  ServiceFinancialScenarioPeriodProjection,
  ServiceFinancialScenarioProjection
} from "../contracts/service-financial.js";
import type { ServiceCosting } from "../contracts/service-costing.js";
import type { ServicePriceQuote, ServicePricing, ServicePricingExtensionRegistry } from "../contracts/service-pricing.js";
import type { ServiceUsagePolicy } from "../contracts/service-usage.js";
import { estimateServiceCosting } from "../costing/service-cost-estimate.js";
import { normalizeServiceCosting } from "../costing/service-costing.js";
import { quoteServicePricing } from "../pricing/service-pricing-quote.js";
import { normalizeServicePricing } from "../pricing/service-pricing.js";
import { evaluateServicePlanning } from "../planning/service-planning.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";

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
      fail(field + "." + String(key), "cannot be inspected safely.");
    }
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      fail(field + "." + String(key), "must be an enumerable own data property.");
    }
  }
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) {
      fail(field + "." + key, "is required.");
    }
  }
  return record;
}

function readArray(value: unknown, field: string, maximum: number, allowEmpty = false): readonly unknown[] {
  if (!Array.isArray(value)) fail(field, "must be an array.");
  if (!allowEmpty && value.length === 0) fail(field, "must contain at least one entry.");
  if (value.length > maximum) {
    throw new RangeError(field + " exceeds the maximum of " + maximum + " entries.");
  }
  return value;
}

function assertBoundedString(value: unknown, field: string, maximum: number): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value ||
    value.length > maximum
  ) {
    fail(field, "must be a non-empty trimmed string within the configured length limit.");
  }
  return value;
}

function assertMoney(
  value: unknown,
  field: string,
  currency: string,
  allowNegative = false
): MajikMoney {
  if (!(value instanceof MajikMoney)) fail(field, "must be a MajikMoney instance.");
  const definition = value.currency;
  const code = definition.code;
  if (
    !Object.prototype.hasOwnProperty.call(CURRENCIES, code) ||
    CURRENCIES[code] !== definition
  ) {
    fail(field, "must use a supported canonical currency.");
  }
  if (code !== currency) fail(field, "must use currency " + currency + ".");
  const minor = value.toMinorString();
  const digits = minor.startsWith("-") ? minor.length - 1 : minor.length;
  if (digits > MAJIK_SERVICE_FINANCIAL_LIMITS.maximumMinorDigits) {
    throw new RangeError(field + " exceeds the supported monetary magnitude.");
  }
  if (!allowNegative && value.isNegative()) fail(field, "must not be negative.");
  return value;
}

function zero(currency: string): MajikMoney {
  return MajikMoney.zero(currency);
}

function sumMoney(currency: string, values: readonly MajikMoney[]): MajikMoney {
  return values.reduce((total, value) => total.add(value), zero(currency));
}

function ratio(numerator: MajikMoney, denominator: MajikMoney): number | null {
  if (denominator.toMinorBigInt() === 0n) return null;
  const result = numerator.ratio(denominator);
  if (!Number.isFinite(result)) {
    throw new RangeError("A financial projection ratio exceeds the supported numeric range.");
  }
  return result;
}

function assertAggregateQuantity(value: number, field: string): number {
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAJIK_SERVICE_FINANCIAL_LIMITS.maximumAggregateQuantity
  ) {
    throw new RangeError(field + " exceeds the supported aggregate quantity.");
  }
  return value;
}

function calculateBreakEvenUnits(
  fixedCost: MajikMoney,
  contribution: MajikMoney,
  units: number
): number | null {
  if (contribution.toMinorBigInt() <= 0n) return null;
  if (fixedCost.toMinorBigInt() === 0n) return 0;

  const raw = fixedCost.multiply(units).ratio(contribution);
  if (!Number.isFinite(raw) || raw < 0) {
    throw new RangeError("Break-even units exceed the supported numeric range.");
  }
  const nearest = Math.round(raw);
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(raw)) * 8;
  const result = Math.abs(raw - nearest) <= tolerance ? nearest : Math.ceil(raw);
  if (
    !Number.isSafeInteger(result) ||
    result > MAJIK_SERVICE_FINANCIAL_LIMITS.maximumAggregateQuantity
  ) {
    throw new RangeError("Break-even units exceed the supported maximum.");
  }
  return result;
}

function readPeriodInputs(value: unknown): ReadonlyMap<string, ServiceFinancialPeriodInput> {
  const entries = readArray(
    value,
    "financial projection.periods",
    MAJIK_SERVICE_FINANCIAL_LIMITS.periods
  );
  const result = new Map<string, ServiceFinancialPeriodInput>();
  for (let index = 0; index < entries.length; index += 1) {
    const field = "financial projection.periods[" + index + "]";
    const record = readRecord(
      entries[index],
      field,
      ["periodId", "pricing", "costing"],
      ["periodId", "costing"]
    );
    const periodId = assertBoundedString(
      record.periodId,
      field + ".periodId",
      MAJIK_SERVICE_FINANCIAL_LIMITS.idLength
    );
    if (result.has(periodId)) {
      throw new RangeError(field + ".periodId must be unique.");
    }
    result.set(periodId, record as unknown as ServiceFinancialPeriodInput);
  }
  return result;
}

function normalizeAdjustment(
  value: unknown,
  field: string,
  currency: string,
  periodIds: ReadonlySet<string>,
  ids: Set<string>
): ServiceFinancialScenarioAdjustmentInput {
  const record = readRecord(
    value,
    field,
    ["id", "name", "periodId", "kind", "amount"],
    ["id", "name", "periodId", "kind", "amount"]
  );
  const id = assertBoundedString(record.id, field + ".id", MAJIK_SERVICE_FINANCIAL_LIMITS.idLength);
  if (ids.has(id)) throw new RangeError(field + ".id must be unique within its scenario.");
  ids.add(id);

  const name = assertBoundedString(record.name, field + ".name", MAJIK_SERVICE_FINANCIAL_LIMITS.nameLength);
  const periodId = assertBoundedString(
    record.periodId,
    field + ".periodId",
    MAJIK_SERVICE_FINANCIAL_LIMITS.idLength
  );
  if (!periodIds.has(periodId)) {
    throw new RangeError(field + ".periodId must reference a projection period.");
  }
  if (record.kind !== "other-income" && record.kind !== "other-expense") {
    fail(field + ".kind", "must be other-income or other-expense.");
  }

  const amount = assertMoney(record.amount, field + ".amount", currency);
  if (amount.toMinorBigInt() === 0n) {
    fail(field + ".amount", "must be greater than zero.");
  }
  return {
    id,
    name,
    periodId,
    kind: record.kind,
    amount
  };
}

function normalizeScenarios(
  value: unknown,
  currency: string,
  periods: readonly ServiceFinancialPeriodProjection[]
): readonly ServiceFinancialScenarioProjection[] {
  if (value === undefined) return [];
  const entries = readArray(
    value,
    "financial projection.scenarios",
    MAJIK_SERVICE_FINANCIAL_LIMITS.scenarios,
    true
  );
  const periodById = new Map(periods.map((period) => [period.period.id, period]));
  const periodIds = new Set(periodById.keys());
  const scenarioIds = new Set<string>();

  return entries.map((entry, index) => {
    const field = "financial projection.scenarios[" + index + "]";
    const record = readRecord(
      entry,
      field,
      ["id", "name", "adjustments"],
      ["id", "name", "adjustments"]
    );
    const id = assertBoundedString(record.id, field + ".id", MAJIK_SERVICE_FINANCIAL_LIMITS.idLength);
    if (scenarioIds.has(id)) throw new RangeError(field + ".id must be unique.");
    scenarioIds.add(id);
    const name = assertBoundedString(record.name, field + ".name", MAJIK_SERVICE_FINANCIAL_LIMITS.nameLength);
    const adjustmentEntries = readArray(
      record.adjustments,
      field + ".adjustments",
      MAJIK_SERVICE_FINANCIAL_LIMITS.adjustmentsPerScenario,
      true
    );
    const adjustmentIds = new Set<string>();
    const otherIncomeByPeriod = new Map<string, MajikMoney>();
    const otherExpenseByPeriod = new Map<string, MajikMoney>();

    for (let adjustmentIndex = 0; adjustmentIndex < adjustmentEntries.length; adjustmentIndex += 1) {
      const adjustment = normalizeAdjustment(
        adjustmentEntries[adjustmentIndex],
        field + ".adjustments[" + adjustmentIndex + "]",
        currency,
        periodIds,
        adjustmentIds
      );
      const target = adjustment.kind === "other-income" ? otherIncomeByPeriod : otherExpenseByPeriod;
      const previous = target.get(adjustment.periodId) ?? zero(currency);
      target.set(adjustment.periodId, previous.add(adjustment.amount));
    }

    const scenarioPeriods: ServiceFinancialScenarioPeriodProjection[] = periods.map((period) => {
      const otherIncome = otherIncomeByPeriod.get(period.period.id) ?? zero(currency);
      const otherExpense = otherExpenseByPeriod.get(period.period.id) ?? zero(currency);
      const adjustedEstimatedProfit = period.estimatedProfit.add(otherIncome).subtract(otherExpense);
      assertMoney(adjustedEstimatedProfit, field + ".periods.adjustedEstimatedProfit", currency, true);
      return {
        period: period.period,
        otherIncome,
        otherExpense,
        adjustedEstimatedProfit
      };
    });

    const otherIncomeTotal = sumMoney(currency, scenarioPeriods.map((period) => period.otherIncome));
    const otherExpenseTotal = sumMoney(currency, scenarioPeriods.map((period) => period.otherExpense));
    const adjustedEstimatedProfit = sumMoney(
      currency,
      scenarioPeriods.map((period) => period.adjustedEstimatedProfit)
    );
    assertMoney(otherIncomeTotal, field + ".otherIncomeTotal", currency);
    assertMoney(otherExpenseTotal, field + ".otherExpenseTotal", currency);
    assertMoney(adjustedEstimatedProfit, field + ".adjustedEstimatedProfit", currency, true);

    return {
      id,
      name,
      periods: scenarioPeriods,
      otherIncomeTotal,
      otherExpenseTotal,
      adjustedEstimatedProfit,
      adjustedProfitMargin: ratio(
        adjustedEstimatedProfit,
        sumMoney(currency, periods.map((period) => period.serviceRevenue))
      )
    };
  });
}

/**
 * Produce a deterministic financial projection from a matched demand forecast,
 * supply plan, service price plan and service cost plan.
 *
 * Each interval is an independent quote/cost-estimate scope. Deliverable service
 * units are projected demand capped by capacity. Taxes and deposits are excluded
 * from service revenue; they remain separate informational totals.
 */
export function projectServiceFinancials(
  pricingValue: ServicePricing,
  costingValue: ServiceCosting,
  inputValue: ServiceFinancialProjectionInput,
  usagePolicy?: ServiceUsagePolicy,
  extensions?: ServicePricingExtensionRegistry
): ServiceFinancialProjection {
  const input = cloneServiceMoneyData(inputValue, "financial projection input");
  const inputRecord = readRecord(
    input,
    "financial projection",
    ["demandForecast", "supplyPlan", "periods", "scenarios"],
    ["demandForecast", "supplyPlan", "periods"]
  );

  const planning = evaluateServicePlanning(
    inputRecord.demandForecast as ServiceFinancialProjectionInput["demandForecast"],
    inputRecord.supplyPlan as ServiceFinancialProjectionInput["supplyPlan"],
    usagePolicy
  );
  const pricing = normalizeServicePricing(pricingValue);
  const costing = normalizeServiceCosting(costingValue);
  if (pricing.currency !== costing.currency) {
    throw new RangeError("price and cost plans must use the same currency for financial projection.");
  }
  const currency = pricing.currency;
  if (!Object.prototype.hasOwnProperty.call(CURRENCIES, currency)) {
    throw new RangeError("financial projection requires a supported MajikMoney currency.");
  }

  const periodInputs = readPeriodInputs(inputRecord.periods);
  if (periodInputs.size !== planning.periods.length) {
    throw new RangeError("financial projection inputs must match every demand and supply period exactly.");
  }

  const periodResults: ServiceFinancialPeriodProjection[] = [];
  for (const planningPeriod of planning.periods) {
    const periodInput = periodInputs.get(planningPeriod.period.id);
    if (periodInput === undefined) {
      throw new RangeError("financial projection is missing a matching period input.");
    }

    const serviceUnits = Math.min(planningPeriod.projectedDemand, planningPeriod.capacity);
    assertAggregateQuantity(serviceUnits, "financial projection service units");
    let quote: ServicePriceQuote | undefined;
    if (serviceUnits === 0) {
      if (periodInput.pricing !== undefined) {
        throw new RangeError(
          "financial projection pricing input must be omitted when the period has zero deliverable service units."
        );
      }
    } else {
      if (periodInput.pricing === undefined) {
        throw new TypeError(
          "financial projection pricing input is required when a period has deliverable service units."
        );
      }
      quote = quoteServicePricing(pricing, periodInput.pricing, extensions);
    }

    const costEstimate = estimateServiceCosting(costing, periodInput.costing);
    const serviceRevenue = quote?.serviceTotal ?? zero(currency);
    const taxTotal = quote?.taxTotal ?? zero(currency);
    const depositTotal = quote?.depositTotal ?? zero(currency);
    const grossProfit = serviceRevenue.subtract(costEstimate.directCostTotal);
    const contribution = serviceRevenue.subtract(costEstimate.variableCostTotal);
    const estimatedProfit = serviceRevenue.subtract(costEstimate.totalCost);
    const utilization = planningPeriod.capacity === 0
      ? null
      : serviceUnits / planningPeriod.capacity;

    assertMoney(serviceRevenue, "financial projection service revenue", currency);
    assertMoney(taxTotal, "financial projection tax total", currency);
    assertMoney(depositTotal, "financial projection deposit total", currency);
    assertMoney(costEstimate.fixedCostTotal, "financial projection fixed costs", currency);
    assertMoney(costEstimate.variableCostTotal, "financial projection variable costs", currency);
    assertMoney(costEstimate.directCostTotal, "financial projection direct costs", currency);
    assertMoney(costEstimate.indirectCostTotal, "financial projection indirect costs", currency);
    assertMoney(costEstimate.totalCost, "financial projection total costs", currency);
    assertMoney(grossProfit, "financial projection gross profit", currency, true);
    assertMoney(contribution, "financial projection contribution", currency, true);
    assertMoney(estimatedProfit, "financial projection estimated profit", currency, true);

    periodResults.push({
      period: planningPeriod.period,
      minimumDemand: planningPeriod.minimumDemand,
      expectedDemand: planningPeriod.expectedDemand,
      maximumDemand: planningPeriod.maximumDemand,
      capacity: planningPeriod.capacity,
      committed: planningPeriod.committed,
      projectedDemand: planningPeriod.projectedDemand,
      serviceUnits,
      uncoveredDemand: planningPeriod.uncoveredDemand,
      utilization,
      serviceRevenue,
      taxTotal,
      depositTotal,
      fixedCostTotal: costEstimate.fixedCostTotal,
      variableCostTotal: costEstimate.variableCostTotal,
      directCostTotal: costEstimate.directCostTotal,
      indirectCostTotal: costEstimate.indirectCostTotal,
      totalCost: costEstimate.totalCost,
      grossProfit,
      grossMargin: ratio(grossProfit, serviceRevenue),
      contribution,
      contributionMargin: ratio(contribution, serviceRevenue),
      estimatedProfit,
      estimatedProfitMargin: ratio(estimatedProfit, serviceRevenue)
    });
  }

  const aggregateQuantity = (field: keyof Pick<
    ServiceFinancialPeriodProjection,
    "minimumDemand" | "expectedDemand" | "maximumDemand" | "capacity" |
    "committed" | "projectedDemand" | "serviceUnits" | "uncoveredDemand"
  >): number => {
    let total = 0;
    for (const period of periodResults) {
      total += period[field];
      assertAggregateQuantity(total, "financial projection " + field);
    }
    return total;
  };
  const minimumDemand = aggregateQuantity("minimumDemand");
  const expectedDemand = aggregateQuantity("expectedDemand");
  const maximumDemand = aggregateQuantity("maximumDemand");
  const capacity = aggregateQuantity("capacity");
  const committed = aggregateQuantity("committed");
  const projectedDemand = aggregateQuantity("projectedDemand");
  const serviceUnits = aggregateQuantity("serviceUnits");
  const uncoveredDemand = aggregateQuantity("uncoveredDemand");

  const sumPeriodMoney = (
    field: keyof Pick<
      ServiceFinancialPeriodProjection,
      "serviceRevenue" | "taxTotal" | "depositTotal" | "fixedCostTotal" |
      "variableCostTotal" | "directCostTotal" | "indirectCostTotal" | "totalCost" |
      "grossProfit" | "contribution" | "estimatedProfit"
    >
  ): MajikMoney => {
    const total = sumMoney(currency, periodResults.map((period) => period[field] as MajikMoney));
    assertMoney(total, "financial projection " + field, currency, true);
    return total;
  };

  const serviceRevenueTotal = sumPeriodMoney("serviceRevenue");
  const taxTotal = sumPeriodMoney("taxTotal");
  const depositTotal = sumPeriodMoney("depositTotal");
  const fixedCostTotal = sumPeriodMoney("fixedCostTotal");
  const variableCostTotal = sumPeriodMoney("variableCostTotal");
  const directCostTotal = sumPeriodMoney("directCostTotal");
  const indirectCostTotal = sumPeriodMoney("indirectCostTotal");
  const totalCost = sumPeriodMoney("totalCost");
  const grossProfit = serviceRevenueTotal.subtract(directCostTotal);
  const contribution = serviceRevenueTotal.subtract(variableCostTotal);
  const estimatedProfit = serviceRevenueTotal.subtract(totalCost);
  assertMoney(grossProfit, "financial projection gross profit total", currency, true);
  assertMoney(contribution, "financial projection contribution total", currency, true);
  assertMoney(estimatedProfit, "financial projection estimated profit total", currency, true);

  const breakEvenUnits = serviceUnits === 0
    ? null
    : calculateBreakEvenUnits(fixedCostTotal, contribution, serviceUnits);
  const breakEvenRevenue = breakEvenUnits === null
    ? null
    : serviceRevenueTotal.multiply(breakEvenUnits).divide(serviceUnits);
  if (breakEvenRevenue !== null) {
    assertMoney(breakEvenRevenue, "financial projection break-even revenue", currency);
  }

  const scenarios = normalizeScenarios(inputRecord.scenarios, currency, periodResults);
  const revenuePerUnit = serviceUnits === 0 ? null : serviceRevenueTotal.divide(serviceUnits);
  const costPerUnit = serviceUnits === 0 ? null : totalCost.divide(serviceUnits);
  const profitPerUnit = serviceUnits === 0 ? null : estimatedProfit.divide(serviceUnits);
  const contributionPerUnit = serviceUnits === 0 ? null : contribution.divide(serviceUnits);
  if (revenuePerUnit !== null) assertMoney(revenuePerUnit, "financial projection revenue per unit", currency);
  if (costPerUnit !== null) assertMoney(costPerUnit, "financial projection cost per unit", currency);
  if (profitPerUnit !== null) assertMoney(profitPerUnit, "financial projection profit per unit", currency, true);
  if (contributionPerUnit !== null) {
    assertMoney(contributionPerUnit, "financial projection contribution per unit", currency, true);
  }

  return {
    serviceId: planning.serviceId,
    forecastId: planning.forecastId,
    supplyPlanId: planning.supplyPlanId,
    basis: planning.basis,
    currency,
    periods: periodResults,
    minimumDemand,
    expectedDemand,
    maximumDemand,
    capacity,
    committed,
    projectedDemand,
    serviceUnits,
    uncoveredDemand,
    utilization: capacity === 0 ? null : serviceUnits / capacity,
    serviceRevenueTotal,
    taxTotal,
    depositTotal,
    fixedCostTotal,
    variableCostTotal,
    directCostTotal,
    indirectCostTotal,
    totalCost,
    grossProfit,
    grossMargin: ratio(grossProfit, serviceRevenueTotal),
    contribution,
    contributionMargin: ratio(contribution, serviceRevenueTotal),
    estimatedProfit,
    estimatedProfitMargin: ratio(estimatedProfit, serviceRevenueTotal),
    markup: ratio(estimatedProfit, totalCost),
    revenuePerUnit,
    costPerUnit,
    profitPerUnit,
    contributionPerUnit,
    breakEvenUnits,
    breakEvenRevenue,
    scenarios
  };
}
