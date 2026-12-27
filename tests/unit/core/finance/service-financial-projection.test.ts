import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceDemandForecastId,
  assertServiceSupplyPlanId,
  createService,
  projectServiceFinancials
} from "../../../../src/index.js";
import type { ServiceFinancialProjectionInput } from "../../../../src/index.js";

const money = (amount: number, currency = "PHP"): MajikMoney =>
  MajikMoney.fromMajor(amount, currency);

const january = {
  startAt: "2027-01-01T00:00:00Z",
  endAt: "2027-02-01T00:00:00Z"
};
const february = {
  startAt: "2027-02-01T00:00:00Z",
  endAt: "2027-03-01T00:00:00Z"
};
const participants = { kind: "participants" as const, unit: "participant" as const };

function financialService() {
  return createService({
    id: "financial-service" as never,
    name: "Financial Projection Service",
    category: "Financial Tests",
    type: "event",
    pricing: {
      currency: "PHP",
      components: [
        {
          id: "participant-fee",
          name: "Participant fee",
          kind: "quantity",
          unit: "participant",
          unitPrice: money(100)
        },
        {
          id: "deposit",
          name: "Booking deposit",
          kind: "deposit",
          amount: money(200),
          refundable: true
        }
      ]
    },
    costing: {
      currency: "PHP",
      components: [
        {
          id: "facility",
          name: "Facility allocation",
          kind: "fixed",
          classification: "indirect",
          amount: money(100)
        },
        {
          id: "materials",
          name: "Participant materials",
          kind: "variable",
          classification: "direct",
          driver: "quantity",
          unit: "participant",
          unitCost: money(30)
        },
        {
          id: "operations",
          name: "Participant operations",
          kind: "resource",
          classification: "indirect",
          driver: "resource",
          unit: "participant",
          unitCost: money(5)
        }
      ]
    }
  });
}

function planning(service: ReturnType<typeof financialService>) {
  const forecast = service.createDemandForecast({
    id: assertServiceDemandForecastId("financial-demand"),
    basis: participants,
    periods: [
      { period: january, expectedQuantity: 10, minimumQuantity: 8, maximumQuantity: 12 },
      { period: february, expectedQuantity: 5, minimumQuantity: 4, maximumQuantity: 7 }
    ]
  });
  const supply = service.createSupplyPlan({
    id: assertServiceSupplyPlanId("financial-supply"),
    basis: participants,
    periods: [
      { period: january, capacityQuantity: 8, committedQuantity: 2 },
      { period: february, capacityQuantity: 10, committedQuantity: 3 }
    ]
  });
  return { forecast, supply };
}

describe("Phase 9 financial projections", () => {
  it("projects service revenue, costs, margins, capacity and break-even across matched periods", () => {
    const service = financialService();
    const { forecast, supply } = planning(service);
    const input: ServiceFinancialProjectionInput = {
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        {
          periodId: forecast.periods[0]!.period.id,
          pricing: {
            quantities: { "participant-fee": 8 },
            taxes: [{ id: "vat-estimate", name: "Explicit tax estimate", amount: money(30) }]
          },
          costing: { quantities: { materials: 8, operations: 8 } }
        },
        {
          periodId: forecast.periods[1]!.period.id,
          pricing: {
            quantities: { "participant-fee": 5 },
            taxes: [{ id: "local-tax", name: "Explicit tax estimate", amount: money(10) }]
          },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ],
      scenarios: [{
        id: "downside",
        name: "Downside adjustments",
        adjustments: [
          {
            id: "sponsorship",
            name: "Additional sponsorship",
            periodId: forecast.periods[0]!.period.id,
            kind: "other-income",
            amount: money(50)
          },
          {
            id: "unexpected-repair",
            name: "Unexpected repair",
            periodId: forecast.periods[1]!.period.id,
            kind: "other-expense",
            amount: money(100)
          }
        ]
      }]
    };

    const result = service.projectFinancials(input);
    expect(result.serviceUnits).toBe(13);
    expect(result.expectedDemand).toBe(15);
    expect(result.capacity).toBe(18);
    expect(result.uncoveredDemand).toBe(2);
    expect(result.utilization).toBeCloseTo(13 / 18);

    expect(result.serviceRevenueTotal.toMinorString()).toBe("130000");
    expect(result.taxTotal.toMinorString()).toBe("4000");
    expect(result.depositTotal.toMinorString()).toBe("40000");
    expect(result.fixedCostTotal.toMinorString()).toBe("20000");
    expect(result.variableCostTotal.toMinorString()).toBe("45500");
    expect(result.directCostTotal.toMinorString()).toBe("39000");
    expect(result.indirectCostTotal.toMinorString()).toBe("26500");
    expect(result.totalCost.toMinorString()).toBe("65500");
    expect(result.grossProfit.toMinorString()).toBe("91000");
    expect(result.contribution.toMinorString()).toBe("84500");
    expect(result.estimatedProfit.toMinorString()).toBe("64500");
    expect(result.breakEvenUnits).toBe(4);
    expect(result.breakEvenRevenue?.toMinorString()).toBe("40000");
    expect(result.revenuePerUnit?.toMinorString()).toBe("10000");
    expect(result.costPerUnit?.toMinorString()).toBe("5038");

    expect(result.periods[0]?.serviceUnits).toBe(8);
    expect(result.periods[0]?.uncoveredDemand).toBe(2);
    expect(result.periods[0]?.serviceRevenue.toMinorString()).toBe("80000");
    expect(result.periods[0]?.taxTotal.toMinorString()).toBe("3000");
    expect(result.periods[0]?.depositTotal.toMinorString()).toBe("20000");
    expect(result.periods[0]?.estimatedProfit.toMinorString()).toBe("42000");

    const scenario = result.scenarios[0]!;
    expect(scenario.otherIncomeTotal.toMinorString()).toBe("5000");
    expect(scenario.otherExpenseTotal.toMinorString()).toBe("10000");
    expect(scenario.adjustedEstimatedProfit.toMinorString()).toBe("59500");
    expect(scenario.adjustedProfitMargin).toBeCloseTo(595 / 1300);
    expect(scenario.periods[0]?.adjustedEstimatedProfit.toMinorString()).toBe("47000");
    expect(scenario.periods[1]?.adjustedEstimatedProfit.toMinorString()).toBe("12500");
  });

  it("keeps taxes and deposits out of revenue and applies period-scoped fixed costs", () => {
    const service = financialService();
    const { forecast, supply } = planning(service);
    const result = service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        {
          periodId: forecast.periods[0]!.period.id,
          pricing: {
            quantities: { "participant-fee": 8 },
            taxes: [{ id: "tax", name: "Tax", amount: money(30) }]
          },
          costing: { quantities: { materials: 8, operations: 8 } }
        },
        {
          periodId: forecast.periods[1]!.period.id,
          pricing: {
            quantities: { "participant-fee": 5 },
            taxes: [{ id: "tax", name: "Tax", amount: money(10) }]
          },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ]
    });

    expect(result.serviceRevenueTotal.toMinorString()).toBe("130000");
    expect(result.taxTotal.toMinorString()).toBe("4000");
    expect(result.depositTotal.toMinorString()).toBe("40000");
    expect(result.estimatedProfit.toMinorString()).toBe("64500");
    expect(result.periods[0]?.fixedCostTotal.toMinorString()).toBe("10000");
    expect(result.periods[1]?.fixedCostTotal.toMinorString()).toBe("10000");
  });

  it("supports zero-delivery intervals without inventing service revenue", () => {
    const service = financialService();
    const forecast = service.createDemandForecast({
      id: assertServiceDemandForecastId("zero-delivery-demand"),
      basis: participants,
      periods: [{ period: january, expectedQuantity: 5 }]
    });
    const supply = service.createSupplyPlan({
      id: assertServiceSupplyPlanId("zero-delivery-supply"),
      basis: participants,
      periods: [{ period: january, capacityQuantity: 0, committedQuantity: 0 }]
    });

    const result = service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [{
        periodId: forecast.periods[0]!.period.id,
        costing: { quantities: { materials: 0, operations: 0 } }
      }]
    });

    expect(result.serviceUnits).toBe(0);
    expect(result.serviceRevenueTotal.toMinorString()).toBe("0");
    expect(result.depositTotal.toMinorString()).toBe("0");
    expect(result.taxTotal.toMinorString()).toBe("0");
    expect(result.totalCost.toMinorString()).toBe("10000");
    expect(result.estimatedProfit.toMinorString()).toBe("-10000");
    expect(result.utilization).toBeNull();
    expect(result.breakEvenUnits).toBeNull();
    expect(result.revenuePerUnit).toBeNull();
    expect(result.periods[0]?.utilization).toBeNull();
  });

  it("supports decimal billable-time planning quantities", () => {
    const service = createService({
      id: "hourly-financial-service" as never,
      name: "Hourly Service",
      category: "Financial Tests",
      type: "project",
      pricing: {
        currency: "PHP",
        components: [{
          id: "hours",
          name: "Billable hours",
          kind: "time",
          unit: "hour",
          unitPrice: money(500),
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
          unitCost: money(200),
          increment: 0.25,
          rounding: "ceil"
        }]
      }
    });
    const forecast = service.createDemandForecast({
      id: assertServiceDemandForecastId("hourly-demand"),
      basis: { kind: "billable-time", unit: "hour" },
      periods: [{ period: january, expectedQuantity: 3.5 }]
    });
    const supply = service.createSupplyPlan({
      id: assertServiceSupplyPlanId("hourly-supply"),
      basis: { kind: "billable-time", unit: "hour" },
      periods: [{ period: january, capacityQuantity: 4, committedQuantity: 2 }]
    });
    const result = service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [{
        periodId: forecast.periods[0]!.period.id,
        pricing: { quantities: { hours: 3.5 } },
        costing: { quantities: { labor: 3.5 } }
      }]
    });

    expect(result.serviceUnits).toBe(3.5);
    expect(result.utilization).toBeCloseTo(0.875);
    expect(result.serviceRevenueTotal.toMinorString()).toBe("175000");
    expect(result.totalCost.toMinorString()).toBe("70000");
    expect(result.estimatedProfit.toMinorString()).toBe("105000");
  });

  it("rejects missing, duplicate and extraneous interval inputs", () => {
    const service = financialService();
    const { forecast, supply } = planning(service);
    const first: ServiceFinancialProjectionInput["periods"][number] = {
      periodId: forecast.periods[0]!.period.id,
      pricing: { quantities: { "participant-fee": 8 } },
      costing: { quantities: { materials: 8, operations: 8 } }
    };

    expect(() => service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [first]
    })).toThrow(/match every/i);

    expect(() => service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [first, first]
    })).toThrow(/unique/i);

    expect(() => service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        first,
        {
          periodId: "not-a-planning-period",
          pricing: { quantities: { "participant-fee": 5 } },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ]
    })).toThrow(/matching period input/i);
  });

  it("rejects missing price inputs for delivered demand and price inputs for zero delivery", () => {
    const service = financialService();
    const { forecast, supply } = planning(service);
    expect(() => service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        {
          periodId: forecast.periods[0]!.period.id,
          costing: { quantities: { materials: 8, operations: 8 } }
        },
        {
          periodId: forecast.periods[1]!.period.id,
          pricing: { quantities: { "participant-fee": 5 } },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ]
    })).toThrow(/pricing input is required/i);

    const noCapacityService = financialService();
    const noCapacityForecast = noCapacityService.createDemandForecast({
      id: assertServiceDemandForecastId("empty-service-demand"),
      basis: participants,
      periods: [{ period: january, expectedQuantity: 1 }]
    });
    const noCapacitySupply = noCapacityService.createSupplyPlan({
      id: assertServiceSupplyPlanId("empty-service-supply"),
      basis: participants,
      periods: [{ period: january, capacityQuantity: 0, committedQuantity: 0 }]
    });
    expect(() => noCapacityService.projectFinancials({
      demandForecast: noCapacityForecast,
      supplyPlan: noCapacitySupply,
      periods: [{
        periodId: noCapacityForecast.periods[0]!.period.id,
        pricing: { quantities: { "participant-fee": 1 } },
        costing: { quantities: { materials: 0, operations: 0 } }
      }]
    })).toThrow(/omitted when the period has zero/i);
  });

  it("rejects currencies that disagree across plans and scenario adjustments", () => {
    const service = financialService();
    const { forecast, supply } = planning(service);
    const usdCosting = {
      currency: "USD",
      components: [{
        id: "usd-cost",
        name: "USD cost",
        kind: "fixed" as const,
        classification: "direct" as const,
        amount: money(1, "USD")
      }]
    };
    expect(() => projectServiceFinancials(
      service.metadata.pricing!,
      usdCosting,
      {
        demandForecast: forecast,
        supplyPlan: supply,
        periods: forecast.periods.map((period, index) => ({
          periodId: period.period.id,
          pricing: { quantities: { "participant-fee": index === 0 ? 8 : 5 } },
          costing: { quantities: { materials: index === 0 ? 8 : 5, operations: index === 0 ? 8 : 5 } }
        }))
      }
    )).toThrow(/same currency/i);

    expect(() => service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        {
          periodId: forecast.periods[0]!.period.id,
          pricing: { quantities: { "participant-fee": 8 } },
          costing: { quantities: { materials: 8, operations: 8 } }
        },
        {
          periodId: forecast.periods[1]!.period.id,
          pricing: { quantities: { "participant-fee": 5 } },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ],
      scenarios: [{
        id: "bad-currency",
        name: "Bad currency",
        adjustments: [{
          id: "usd-expense",
          name: "USD expense",
          periodId: forecast.periods[0]!.period.id,
          kind: "other-expense",
          amount: money(5, "USD")
        }]
      }]
    })).toThrow(/currency/i);
  });

  it("rejects invalid scenario periods, duplicate IDs, non-positive adjustments and unknown fields", () => {
    const service = financialService();
    const { forecast, supply } = planning(service);
    const base: ServiceFinancialProjectionInput = {
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        {
          periodId: forecast.periods[0]!.period.id,
          pricing: { quantities: { "participant-fee": 8 } },
          costing: { quantities: { materials: 8, operations: 8 } }
        },
        {
          periodId: forecast.periods[1]!.period.id,
          pricing: { quantities: { "participant-fee": 5 } },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ]
    };

    expect(() => service.projectFinancials({
      ...base,
      scenarios: [{
        id: "unknown-period",
        name: "Unknown period",
        adjustments: [{
          id: "out-of-scope",
          name: "Out of scope",
          periodId: "unknown-period",
          kind: "other-expense",
          amount: money(1)
        }]
      }]
    })).toThrow(/projection period/i);

    expect(() => service.projectFinancials({
      ...base,
      scenarios: [{
        id: "duplicate",
        name: "Duplicate IDs",
        adjustments: [
          {
            id: "same",
            name: "One",
            periodId: forecast.periods[0]!.period.id,
            kind: "other-income",
            amount: money(1)
          },
          {
            id: "same",
            name: "Two",
            periodId: forecast.periods[1]!.period.id,
            kind: "other-income",
            amount: money(1)
          }
        ]
      }]
    })).toThrow(/unique/i);

    expect(() => service.projectFinancials({
      ...base,
      scenarios: [{
        id: "negative",
        name: "Negative",
        adjustments: [{
          id: "negative-expense",
          name: "Negative expense",
          periodId: forecast.periods[0]!.period.id,
          kind: "other-expense",
          amount: money(-1)
        }]
      }]
    })).toThrow(/must not be negative/i);

    expect(() => service.projectFinancials({
      ...base,
      scenarios: [{
        id: "zero",
        name: "Zero",
        adjustments: [{
          id: "zero-expense",
          name: "Zero expense",
          periodId: forecast.periods[0]!.period.id,
          kind: "other-expense",
          amount: money(0)
        }]
      }]
    })).toThrow(/greater than zero/i);

    expect(() => service.projectFinancials({
      ...base,
      scenarios: Array.from({ length: 51 }, (_, index) => ({
        id: "scenario-" + String(index),
        name: "Scenario " + String(index),
        adjustments: []
      }))
    })).toThrow(/maximum of 50/i);

    expect(() => service.projectFinancials({
      ...base,
      scenarios: [{
        id: "too-many",
        name: "Too many adjustments",
        adjustments: Array.from({ length: 1_001 }, (_, index) => ({
          id: "adjustment-" + String(index),
          name: "Adjustment " + String(index),
          periodId: forecast.periods[0]!.period.id,
          kind: "other-income" as const,
          amount: money(1)
        }))
      }]
    })).toThrow(/maximum of 1000/i);

    expect(() => service.projectFinancials({
      ...base,
      unsupported: true
    } as ServiceFinancialProjectionInput & { unsupported: boolean })).toThrow(/unsupported field/i);
  });

  it("does not invoke caller getters and rejects plans owned by another service", () => {
    const service = financialService();
    const { forecast, supply } = planning(service);
    let getterCalls = 0;
    const hostile = Object.defineProperty(
      {
        periodId: forecast.periods[0]!.period.id,
        pricing: { quantities: { "participant-fee": 8 } },
        costing: { quantities: { materials: 8, operations: 8 } }
      },
      "periodId",
      {
        enumerable: true,
        get() {
          getterCalls += 1;
          return forecast.periods[0]!.period.id;
        }
      }
    );
    expect(() => service.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        hostile as never,
        {
          periodId: forecast.periods[1]!.period.id,
          pricing: { quantities: { "participant-fee": 5 } },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ]
    })).toThrow();
    expect(getterCalls).toBe(0);

    const otherService = createService({
      id: "other-financial-service" as never,
      name: "Other Service",
      category: "Financial Tests",
      type: "event",
      pricing: service.metadata.pricing,
      costing: service.metadata.costing
    });
    expect(() => otherService.projectFinancials({
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        {
          periodId: forecast.periods[0]!.period.id,
          pricing: { quantities: { "participant-fee": 8 } },
          costing: { quantities: { materials: 8, operations: 8 } }
        },
        {
          periodId: forecast.periods[1]!.period.id,
          pricing: { quantities: { "participant-fee": 5 } },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ]
    })).toThrow(/same service|reference this service/i);
  });

  it("returns fresh values without mutating pricing, costing or planning inputs", () => {
    const service = financialService();
    const { forecast, supply } = planning(service);
    const input: ServiceFinancialProjectionInput = {
      demandForecast: forecast,
      supplyPlan: supply,
      periods: [
        {
          periodId: forecast.periods[0]!.period.id,
          pricing: { quantities: { "participant-fee": 8 } },
          costing: { quantities: { materials: 8, operations: 8 } }
        },
        {
          periodId: forecast.periods[1]!.period.id,
          pricing: { quantities: { "participant-fee": 5 } },
          costing: { quantities: { materials: 5, operations: 5 } }
        }
      ]
    };
    const beforeDemand = forecast.periods.map((period) => period.expectedQuantity);
    const beforeCosts = service.metadata.costing!.components.map((component) => component.id);
    const first = service.projectFinancials(input);
    const second = service.projectFinancials(input);

    expect(second).not.toBe(first);
    expect(second.periods).not.toBe(first.periods);
    expect(forecast.periods.map((period) => period.expectedQuantity)).toEqual(beforeDemand);
    expect(service.metadata.costing!.components.map((component) => component.id)).toEqual(beforeCosts);
  });
});
