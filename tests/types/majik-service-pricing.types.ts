import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceId,
  createService,
  normalizeServicePricing,
  quoteServicePricing
} from "../../src/index.js";
import type {
  ServicePriceQuote,
  ServicePricing,
  ServicePricingExtensionRegistry
} from "../../src/index.js";

const pricing: ServicePricing = {
  currency: "PHP",
  components: [
    { id: "setup", name: "Setup", kind: "fixed", amount: MajikMoney.fromMajor(500, "PHP") },
    {
      id: "hour",
      name: "Hourly",
      kind: "time",
      unitPrice: MajikMoney.fromMajor(100, "PHP"),
      unit: "hour",
      increment: 0.5,
      rounding: "ceil"
    }
  ],
  modules: [
    { id: "support", name: "Priority support", unitPrice: MajikMoney.fromMajor(50, "PHP") }
  ],
  addOns: [
    { id: "recording", name: "Recording", unitPrice: MajikMoney.fromMajor(25, "PHP"), maxQuantity: 2 }
  ]
};

const service = createService({
  id: assertServiceId("typed-pricing-service"),
  name: "Typed Consultation",
  category: "Professional Services",
  type: "appointment",
  pricing
});
const quote: ServicePriceQuote = service.getPriceQuote({
  quantities: { hour: 1.2 },
  selectedModules: ["support"],
  addOns: [{ id: "recording", quantity: 1 }]
});
const standaloneQuote: ServicePriceQuote = quoteServicePricing(
  normalizeServicePricing(pricing),
  { quantities: { hour: 1 } }
);
const extensionRegistry: ServicePricingExtensionRegistry = new Map([
  ["custom", ({ quantity, currency }) => MajikMoney.fromMajor(quantity * 2, currency)]
]);

// @ts-expect-error Price values must be MajikMoney, not raw numeric amounts.
const invalidPrice: ServicePricing = {
  currency: "PHP",
  components: [{ id: "bad", name: "Bad", kind: "fixed", amount: 500 }]
};

// @ts-expect-error A time component requires its unit and rounding configuration.
const invalidTimeComponent: ServicePricing = {
  currency: "PHP",
  components: [{
    id: "invalid-time",
    name: "Invalid time",
    kind: "time",
    unitPrice: MajikMoney.fromMajor(1, "PHP")
  }]
};

// @ts-expect-error Only declared component kinds are supported.
const invalidComponentKind: ServicePricing = {
  currency: "PHP",
  components: [{ id: "bad-kind", name: "Bad kind", kind: "arbitrary" }]
};

void quote;
void standaloneQuote;
void extensionRegistry;
void invalidPrice;
void invalidTimeComponent;
void invalidComponentKind;
