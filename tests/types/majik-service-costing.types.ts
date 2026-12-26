import { MajikMoney } from "@thezelijah/majik-money";
import { assertServiceId, calculateServiceUnitEconomics, createService, estimateServiceCosting, normalizeServiceCosting } from "../../src/index.js";
import type { ServiceCostComponent, ServiceCostEstimate, ServiceCosting, ServiceUnitEconomics } from "../../src/index.js";

const costing: ServiceCosting = {
  currency: "PHP",
  components: [
    { id: "setup", name: "Setup", kind: "fixed", classification: "indirect", amount: MajikMoney.fromMajor(500, "PHP") },
    { id: "materials", name: "Materials", kind: "variable", classification: "direct", driver: "quantity", unit: "piece", unitCost: MajikMoney.fromMajor(10, "PHP") },
    { id: "labor", name: "Labor", kind: "labor", classification: "direct", unit: "hour", unitCost: MajikMoney.fromMajor(100, "PHP"), increment: 0.25, rounding: "ceil" },
    { id: "equipment", name: "Equipment", kind: "resource", classification: "indirect", driver: "resource", unit: "hour", unitCost: MajikMoney.fromMajor(25, "PHP") }
  ]
};

const normalized = normalizeServiceCosting(costing);
const estimate: ServiceCostEstimate = estimateServiceCosting(normalized, { quantities: { materials: 2, labor: 1.1, equipment: 2 } });
const analysis: ServiceUnitEconomics = calculateServiceUnitEconomics(estimate, MajikMoney.fromMajor(1000, "PHP"), 2);
const service = createService({ id: assertServiceId("typed-costing-service"), name: "Typed Costing Service", category: "Professional Services", type: "project", costing });
const serviceEstimate: ServiceCostEstimate = service.getCostEstimate({ quantities: { materials: 2, labor: 1, equipment: 1 } });
const serviceAnalysis: ServiceUnitEconomics = service.getUnitEconomics({ revenue: MajikMoney.fromMajor(500, "PHP"), units: 1, costInput: { quantities: { materials: 1, labor: 1, equipment: 1 } } });

const validComponent: ServiceCostComponent = { id: "fixed", name: "Fixed", kind: "fixed", classification: "direct", amount: MajikMoney.fromMajor(1, "PHP") };

// @ts-expect-error Cost amounts must be MajikMoney, not numbers.
const invalidMoney: ServiceCostComponent = { id: "invalid", name: "Invalid", kind: "fixed", classification: "direct", amount: 100 };

// @ts-expect-error Variable costs require an explicit driver and unit.
const invalidVariable: ServiceCostComponent = { id: "invalid-variable", name: "Invalid variable", kind: "variable", classification: "direct", unitCost: MajikMoney.fromMajor(1, "PHP") };

// @ts-expect-error Cost classification must be direct or indirect.
const invalidClassification: ServiceCostComponent = { id: "invalid-classification", name: "Invalid", kind: "fixed", classification: "overhead", amount: MajikMoney.fromMajor(1, "PHP") };

void analysis;
void serviceEstimate;
void serviceAnalysis;
void validComponent;
void invalidMoney;
void invalidVariable;
void invalidClassification;
