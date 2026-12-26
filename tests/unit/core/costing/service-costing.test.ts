import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceId,
  calculateServiceUnitEconomics,
  createService,
  estimateServiceCosting,
  normalizeServiceCosting
} from "../../../../src/index.js";
import type { ServiceCosting } from "../../../../src/index.js";

const money = (amount: number, currency = "PHP"): MajikMoney =>
  MajikMoney.fromMajor(amount, currency);

function costingPlan(): ServiceCosting {
  return {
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
        name: "Materials",
        kind: "variable",
        classification: "direct",
        driver: "quantity",
        unit: "piece",
        unitCost: money(10)
      },
      {
        id: "labor",
        name: "Technician labor",
        kind: "labor",
        classification: "direct",
        unit: "hour",
        unitCost: money(120),
        increment: 0.5,
        rounding: "ceil"
      },
      {
        id: "equipment",
        name: "Equipment use",
        kind: "resource",
        classification: "indirect",
        driver: "resource",
        unit: "hour",
        unitCost: money(25)
      }
    ]
  };
}

describe("MajikService costing normalization", () => {
  it("normalizes and detaches fixed, variable, labor and resource components", () => {
    const input = costingPlan();
    const normalized = normalizeServiceCosting(input);

    expect(normalized).not.toBe(input);
    expect(normalized.components).not.toBe(input.components);
    expect(normalized.components.map((component) => component.kind)).toEqual([
      "fixed", "variable", "labor", "resource"
    ]);
    expect(normalized.components[0]?.kind === "fixed" &&
      normalized.components[0].amount).toBeInstanceOf(MajikMoney);
  });

  it("rejects duplicate IDs, mixed currencies, negative amounts and invalid drivers", () => {
    expect(() => normalizeServiceCosting({
      currency: "PHP",
      components: [
        { id: "same", name: "One", kind: "fixed", classification: "direct", amount: money(1) },
        { id: "same", name: "Two", kind: "fixed", classification: "indirect", amount: money(2) }
      ]
    })).toThrow(/duplicate|unique/i);

    expect(() => normalizeServiceCosting({
      currency: "PHP",
      components: [
        { id: "php", name: "PHP", kind: "fixed", classification: "direct", amount: money(1) },
        { id: "usd", name: "USD", kind: "fixed", classification: "direct", amount: money(1, "USD") }
      ]
    })).toThrow(/currency/i);

    expect(() => normalizeServiceCosting({
      currency: "PHP",
      components: [{ id: "bad", name: "Negative", kind: "fixed", classification: "direct", amount: money(-1) }]
    })).toThrow(/negative/i);

    expect(() => normalizeServiceCosting({
      currency: "PHP",
      components: [{ id: "bad", name: "Bad driver", kind: "variable", classification: "direct", driver: "mystery", unit: "unit", unitCost: money(1) }]
    })).toThrow(/driver/i);
  });

  it("rejects accessors without invoking their getters", () => {
    let getterCalls = 0;
    const component = Object.defineProperty(
      { id: "fixed", name: "Fixed", kind: "fixed", classification: "direct", amount: money(1) },
      "name",
      {
        enumerable: true,
        get() {
          getterCalls += 1;
          return "getter";
        }
      }
    );

    expect(() => normalizeServiceCosting({
      currency: "PHP",
      components: [component]
    })).toThrow();
    expect(getterCalls).toBe(0);
  });
});

describe("MajikService cost estimates", () => {
  it("calculates fixed, variable, labor and resource costs with reconciled classifications", () => {
    const estimate = estimateServiceCosting(costingPlan(), {
      quantities: { materials: 3, labor: 1.2, equipment: 2 }
    });

    expect(estimate.fixedCostTotal.toMinorString()).toBe("10000");
    expect(estimate.variableCostTotal.toMinorString()).toBe("26000");
    expect(estimate.directCostTotal.toMinorString()).toBe("21000");
    expect(estimate.indirectCostTotal.toMinorString()).toBe("15000");
    expect(estimate.totalCost.toMinorString()).toBe("36000");
    expect(estimate.lines[2]?.billableQuantity).toBe(1.5);
    expect(estimate.lines.map((line) => line.id)).toEqual([
      "facility", "materials", "labor", "equipment"
    ]);
  });

  it("requires explicit zero quantities and rejects missing, unknown and negative quantities", () => {
    const costing = normalizeServiceCosting({
      currency: "PHP",
      components: [{
        id: "calls",
        name: "Calls",
        kind: "variable",
        classification: "direct",
        driver: "usage",
        unit: "call",
        unitCost: money(2)
      }]
    });

    expect(() => estimateServiceCosting(costing, {})).toThrow(/calls|quantity/i);
    expect(estimateServiceCosting(costing, { quantities: { calls: 0 } }).totalCost.toMinorString()).toBe("0");
    expect(() => estimateServiceCosting(costing, { quantities: { calls: 1, other: 2 } })).toThrow(/unknown/i);
    expect(() => estimateServiceCosting(costing, { quantities: { calls: -1 } })).toThrow(/non-negative|quantity/i);
  });

  it("rounds labor time and applies minimum and maximum billable units", () => {
    const costing = normalizeServiceCosting({
      currency: "PHP",
      components: [{
        id: "labor",
        name: "Labor",
        kind: "labor",
        classification: "direct",
        unit: "hour",
        unitCost: money(100),
        increment: 0.25,
        rounding: "ceil",
        minimumBillableUnits: 0.5,
        maximumBillableUnits: 2
      }]
    });

    const minimum = estimateServiceCosting(costing, { quantities: { labor: 0.1 } });
    expect(minimum.lines[0]?.billableQuantity).toBe(0.5);
    expect(minimum.totalCost.toMinorString()).toBe("5000");
    expect(() => estimateServiceCosting(costing, { quantities: { labor: 2.1 } })).toThrow(/maximum/i);

    const largeBounds = normalizeServiceCosting({
      currency: "PHP",
      components: [{
        id: "large-labor",
        name: "Large labor allocation",
        kind: "labor",
        classification: "direct",
        unit: "hour",
        unitCost: money(1),
        increment: 1,
        rounding: "ceil",
        minimumBillableUnits: 1_000_001,
        maximumBillableUnits: 1_000_002
      }]
    });
    expect(largeBounds.components[0]?.kind).toBe("labor");
  });

  it("applies floor, nearest and ceil labor rounding deterministically", () => {
    const estimateFor = (rounding: "floor" | "nearest" | "ceil") => estimateServiceCosting({
      currency: "PHP",
      components: [{
        id: "labor",
        name: "Labor",
        kind: "labor",
        classification: "direct",
        unit: "hour",
        unitCost: money(100),
        increment: 0.5,
        rounding
      }]
    }, { quantities: { labor: 1.26 } });

    expect(estimateFor("floor").lines[0]?.billableQuantity).toBe(1);
    expect(estimateFor("nearest").lines[0]?.billableQuantity).toBe(1.5);
    expect(estimateFor("ceil").lines[0]?.billableQuantity).toBe(1.5);
  });

  it("does not mutate a normalized cost plan while estimating", () => {
    const costing = normalizeServiceCosting(costingPlan());
    const before = costing.components.map((component) => component.id);
    estimateServiceCosting(costing, {
      quantities: { materials: 1, labor: 1, equipment: 1 }
    });
    expect(costing.components.map((component) => component.id)).toEqual(before);
  });
});

describe("MajikService unit economics", () => {
  it("derives gross profit, contribution, markup, per-unit metrics and break-even", () => {
    const estimate = estimateServiceCosting(costingPlan(), {
      quantities: { materials: 3, labor: 1.2, equipment: 2 }
    });
    const analysis = calculateServiceUnitEconomics(estimate, money(600), 3);

    expect(analysis.grossProfit.toMinorString()).toBe("39000");
    expect(analysis.grossMargin).toBeCloseTo(0.65);
    expect(analysis.contribution.toMinorString()).toBe("34000");
    expect(analysis.contributionMargin).toBeCloseTo(340 / 600);
    expect(analysis.estimatedProfit.toMinorString()).toBe("24000");
    expect(analysis.markup).toBeCloseTo(2 / 3);
    expect(analysis.revenuePerUnit.toMinorString()).toBe("20000");
    expect(analysis.costPerUnit.toMinorString()).toBe("12000");
    expect(analysis.profitPerUnit.toMinorString()).toBe("8000");
    expect(analysis.breakEvenUnits).toBe(1);
    expect(analysis.breakEvenRevenue?.toMinorString()).toBe("20000");
  });

  it("returns null ratios for zero denominators and no break-even for non-positive contribution", () => {
    const estimate = estimateServiceCosting({
      currency: "PHP",
      components: [{ id: "fixed", name: "Fixed", kind: "fixed", classification: "indirect", amount: money(10) }]
    }, {});
    const zeroRevenue = calculateServiceUnitEconomics(estimate, money(0), 1);
    expect(zeroRevenue.grossMargin).toBeNull();
    expect(zeroRevenue.contributionMargin).toBeNull();
    expect(zeroRevenue.estimatedProfitMargin).toBeNull();
    expect(zeroRevenue.markup).toBeCloseTo(-1);
    expect(zeroRevenue.breakEvenUnits).toBeNull();
    expect(zeroRevenue.breakEvenRevenue).toBeNull();

    const noFixedCosts = estimateServiceCosting({
      currency: "PHP",
      components: [{ id: "variable", name: "Variable", kind: "variable", classification: "direct", driver: "quantity", unit: "unit", unitCost: money(20) }]
    }, { quantities: { variable: 1 } });
    const loss = calculateServiceUnitEconomics(noFixedCosts, money(10), 1);
    expect(loss.breakEvenUnits).toBeNull();
  });

  it("rejects mixed currencies, negative revenue and invalid unit counts", () => {
    const estimate = estimateServiceCosting({
      currency: "PHP",
      components: [{ id: "fixed", name: "Fixed", kind: "fixed", classification: "direct", amount: money(10) }]
    }, {});
    expect(() => calculateServiceUnitEconomics(estimate, money(10, "USD"), 1)).toThrow(/currency/i);
    expect(() => calculateServiceUnitEconomics(estimate, money(-1), 1)).toThrow(/negative/i);
    expect(() => calculateServiceUnitEconomics(estimate, money(10), 0)).toThrow(/units/i);
  });
});

describe("MajikService costing integration", () => {
  it("accepts costing through the factory and exposes fresh estimates and unit economics", () => {
    const service = createService({
      id: assertServiceId("costed-service"),
      name: "Costed Service",
      category: "Professional Services",
      type: "project",
      costing: costingPlan()
    });

    expect(service.metadata.costing?.components[0]?.kind).toBe("fixed");
    expect(service.getCostEstimate({
      quantities: { materials: 3, labor: 1.2, equipment: 2 }
    }).totalCost.toMinorString()).toBe("36000");
    expect(service.getUnitEconomics({
      revenue: money(600),
      units: 3,
      costInput: { quantities: { materials: 3, labor: 1.2, equipment: 2 } }
    }).estimatedProfit.toMinorString()).toBe("24000");
  });

  it("keeps failed costing updates atomic and leaves services without costing valid", () => {
    const service = createService({
      id: assertServiceId("uncosted-service"),
      name: "Uncosted Service",
      category: "Professional Services",
      type: "project"
    });
    expect(() => service.getCostEstimate({})).toThrow(/costing/i);

    service.setCosting(costingPlan());
    const previousCosting = service.metadata.costing;
    const timestamp = service.last_update;

    expect(() => service.setCosting({
      currency: "PHP",
      components: [{
        id: "mixed",
        name: "Mixed",
        kind: "fixed",
        classification: "direct",
        amount: money(1, "USD")
      }]
    })).toThrow(/currency/i);
    expect(service.metadata.costing).toBe(previousCosting);
    expect(service.last_update).toBe(timestamp);
  });
});
