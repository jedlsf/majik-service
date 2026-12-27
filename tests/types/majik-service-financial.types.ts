import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceDemandForecastId,
  assertServiceId,
  assertServiceSupplyPlanId,
  createService,
  projectServiceFinancials
} from "../../src/index.js";
import type {
  ServiceFinancialAdjustmentKind,
  ServiceFinancialProjection,
  ServiceFinancialProjectionInput,
  ServiceFinancialScenarioInput
} from "../../src/index.js";

const serviceId = assertServiceId("typed-financial-service");
const service = createService({
  id: serviceId,
  name: "Typed Financial Service",
  category: "Tests",
  type: "project",
  pricing: {
    currency: "PHP",
    components: [{
      id: "hours",
      name: "Hours",
      kind: "time",
      unit: "hour",
      unitPrice: MajikMoney.fromMajor(500, "PHP"),
      increment: 0.25,
      rounding: "ceil"
    }]
  },
  costing: {
    currency: "PHP",
    components: [{
      id: "labor",
      name: "Labor",
      kind: "labor",
      classification: "direct",
      unit: "hour",
      unitCost: MajikMoney.fromMajor(200, "PHP"),
      increment: 0.25,
      rounding: "ceil"
    }]
  }
});

const period = { startAt: "2027-01-01T00:00:00Z", endAt: "2027-02-01T00:00:00Z" };
const basis = { kind: "billable-time" as const, unit: "hour" as const };
const forecast = service.createDemandForecast({
  id: assertServiceDemandForecastId("typed-demand"),
  basis,
  periods: [{ period, expectedQuantity: 10 }]
});
const supply = service.createSupplyPlan({
  id: assertServiceSupplyPlanId("typed-supply"),
  basis,
  periods: [{ period, capacityQuantity: 12, committedQuantity: 8 }]
});
const projectionInput: ServiceFinancialProjectionInput = {
  demandForecast: forecast,
  supplyPlan: supply,
  periods: [{
    periodId: forecast.periods[0]!.period.id,
    pricing: { quantities: { hours: 10 } },
    costing: { quantities: { labor: 10 } }
  }]
};
const projection: ServiceFinancialProjection = service.projectFinancials(projectionInput);
const independentProjection: ServiceFinancialProjection = projectServiceFinancials(
  service.metadata.pricing!,
  service.metadata.costing!,
  projectionInput
);
const adjustmentKind: ServiceFinancialAdjustmentKind = "other-expense";
const scenario: ServiceFinancialScenarioInput = {
  id: "typed-downside",
  name: "Typed downside",
  adjustments: [{
    id: "repair",
    name: "Unexpected repair",
    periodId: forecast.periods[0]!.period.id,
    kind: adjustmentKind,
    amount: MajikMoney.fromMajor(100, "PHP")
  }]
};
const scenarioProjection = service.projectFinancials({
  ...projectionInput,
  scenarios: [scenario]
});

void projection;
void independentProjection;
void scenarioProjection;

// @ts-expect-error Financial adjustments must be explicitly classified.
const invalidAdjustment: ServiceFinancialAdjustmentKind = "discount";

// @ts-expect-error Money amounts cannot be expressed as native numbers.
const invalidMoney: MajikMoney = 100;
const invalidScenario: ServiceFinancialScenarioInput = {
  id: "invalid",
  name: "Invalid",
  adjustments: [{
    id: "adjustment",
    name: "Invalid amount",
    periodId: forecast.periods[0]!.period.id,
    kind: "other-income",
    amount: invalidMoney
  }]
};

void invalidAdjustment;
void invalidScenario;
void invalidMoney;


