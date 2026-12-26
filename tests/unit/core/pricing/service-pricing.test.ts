import { describe, expect, it } from "vitest";
import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceId,
  createService,
  normalizeServicePricing,
  quoteServicePricing
} from "../../../../src/index.js";
import type {
  ServicePricing,
  ServicePricingExtensionRegistry
} from "../../../../src/index.js";

const money = (amount: number, currency = "PHP"): MajikMoney =>
  MajikMoney.fromMajor(amount, currency);

function fixedPlan(): ServicePricing {
  return {
    currency: "PHP",
    components: [
      { id: "setup", name: "Setup", kind: "fixed", amount: money(25) },
      {
        id: "hourly",
        name: "Hourly consultation",
        kind: "time",
        unitPrice: money(100),
        unit: "hour",
        increment: 0.5,
        rounding: "ceil"
      }
    ]
  };
}

describe("MajikService pricing normalization", () => {
  it("detaches the plan and sorts volume tiers without changing caller input", () => {
    const input = {
      currency: "PHP",
      components: [{
        id: "volume",
        name: "Volume charge",
        kind: "tiered",
        mode: "volume",
        baseUnitPrice: money(100),
        unit: "seat",
        tiers: [
          { minimumQuantity: 10, unitPrice: money(70) },
          { minimumQuantity: 5, unitPrice: money(85) }
        ]
      }]
    } as const;

    const normalized = normalizeServicePricing(input);
    const tiered = normalized.components[0];
    expect(tiered?.kind).toBe("tiered");
    if (tiered?.kind !== "tiered" || tiered.mode !== "volume") {
      throw new Error("Expected a normalized volume tier component.");
    }
    expect(tiered.tiers.map((tier) => tier.minimumQuantity)).toEqual([5, 10]);
    expect(input.components[0]?.tiers.map((tier) => tier.minimumQuantity)).toEqual([10, 5]);
  });

  it("rejects duplicate component identifiers and mixed currencies", () => {
    expect(() => normalizeServicePricing({
      currency: "PHP",
      components: [
        { id: "same", name: "One", kind: "fixed", amount: money(10) },
        { id: "same", name: "Two", kind: "fixed", amount: money(20) }
      ]
    })).toThrow(/unique|duplicate/i);

    expect(() => normalizeServicePricing({
      currency: "PHP",
      components: [
        { id: "php", name: "PHP", kind: "fixed", amount: money(10) },
        { id: "usd", name: "USD", kind: "fixed", amount: money(10, "USD") }
      ]
    })).toThrow(/currency/i);
  });

  it("rejects accessors without invoking their getters", () => {
    let getterCalls = 0;
    const component = Object.defineProperty(
      { id: "fixed", name: "Fixed", kind: "fixed", amount: money(10) },
      "name",
      {
        enumerable: true,
        get() {
          getterCalls += 1;
          return "getter";
        }
      }
    );

    expect(() => normalizeServicePricing({
      currency: "PHP",
      components: [component]
    })).toThrow();
    expect(getterCalls).toBe(0);
  });

  it("requires graduated tiers to end with an unbounded band", () => {
    expect(() => normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "graduated",
        name: "Graduated seats",
        kind: "tiered",
        mode: "graduated",
        unit: "seat",
        tiers: [
          { upToQuantity: 10, unitPrice: money(100) },
          { upToQuantity: 20, unitPrice: money(80) }
        ]
      }]
    })).toThrow(/unbounded|final|last/i);
  });
});

describe("MajikService price quotes", () => {
  it("quotes fixed and time components with deterministic increment rounding", () => {
    const quote = quoteServicePricing(fixedPlan(), {
      quantities: { hourly: 1.2 }
    });

    expect(quote.serviceSubtotal.toMinorString()).toBe("17500");
    expect(quote.total.toMinorString()).toBe("17500");
    expect(quote.lines.map((line) => line.id)).toEqual(["setup", "hourly"]);
    expect(quote.lines[1]?.quantity).toBe(1.2);
    expect(quote.lines[1]?.billableQuantity).toBe(1.5);
    expect(quote.lines[1]?.amount.toMinorString()).toBe("15000");
  });

  it("applies volume tiers to every unit after the selected threshold", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "seats",
        name: "Seats",
        kind: "tiered",
        mode: "volume",
        unit: "seat",
        baseUnitPrice: money(100),
        tiers: [
          { minimumQuantity: 5, unitPrice: money(90) },
          { minimumQuantity: 10, unitPrice: money(75) }
        ]
      }]
    });

    expect(quoteServicePricing(pricing, { quantities: { seats: 4 } }).serviceSubtotal.toMinorString()).toBe("40000");
    expect(quoteServicePricing(pricing, { quantities: { seats: 5 } }).serviceSubtotal.toMinorString()).toBe("45000");
    expect(quoteServicePricing(pricing, { quantities: { seats: 10 } }).serviceSubtotal.toMinorString()).toBe("75000");
  });

  it("prices graduated tiers by the quantity contained in each band", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "usage",
        name: "Usage",
        kind: "tiered",
        mode: "graduated",
        unit: "unit",
        tiers: [
          { upToQuantity: 5, unitPrice: money(10) },
          { upToQuantity: 10, unitPrice: money(8) },
          { upToQuantity: null, unitPrice: money(5) }
        ]
      }]
    });
    const quote = quoteServicePricing(pricing, { quantities: { usage: 12 } });

    expect(quote.serviceSubtotal.toMinorString()).toBe("10000");
    expect(quote.lines.filter((line) => line.source === "component").map((line) => line.amount.toMinorString())).toEqual([
      "5000", "4000", "1000"
    ]);
  });

  it("quotes selected modules, add-ons, recurring charges, taxes, discounts and deposits separately", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [
        { id: "base", name: "Base", kind: "fixed", amount: money(100) },
        { id: "subscription", name: "Subscription", kind: "recurring", interval: "month", unitPrice: money(50) },
        { id: "deposit", name: "Equipment deposit", kind: "deposit", amount: money(200), refundable: true }
      ],
      modules: [{ id: "support", name: "Priority support", unitPrice: money(25) }],
      addOns: [{ id: "recording", name: "Recording", unitPrice: money(10), maxQuantity: 3 }],
      adjustments: [
        { id: "discount", name: "Discount", kind: "percentage", direction: "discount", rate: 0.1 },
        { id: "surcharge", name: "Admin", kind: "fixed", direction: "surcharge", amount: money(5) }
      ]
    });
    const quote = quoteServicePricing(pricing, {
      quantities: { subscription: 2 },
      selectedModules: ["support"],
      addOns: [{ id: "recording", quantity: 2 }],
      taxes: [{ id: "tax", name: "Tax input", amount: money(12.5) }]
    });

    expect(quote.serviceSubtotal.toMinorString()).toBe("24500");
    expect(quote.discountTotal.toMinorString()).toBe("2450");
    expect(quote.surchargeTotal.toMinorString()).toBe("500");
    expect(quote.serviceTotal.toMinorString()).toBe("22550");
    expect(quote.taxTotal.toMinorString()).toBe("1250");
    expect(quote.refundableDepositTotal.toMinorString()).toBe("20000");
    expect(quote.nonRefundableDepositTotal.toMinorString()).toBe("0");
    expect(quote.total.toMinorString()).toBe("43800");
    expect(quote.lines.some((line) => line.source === "tax")).toBe(true);
    expect(quote.lines.some((line) => line.source === "deposit" && line.refundable)).toBe(true);
  });

  it("rejects excess discounts and unknown or missing quote quantities", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [
        { id: "base", name: "Base", kind: "fixed", amount: money(10) },
        { id: "hours", name: "Hours", kind: "quantity", unit: "hour", unitPrice: money(5) }
      ],
      adjustments: [
        { id: "discount", name: "Discount", kind: "fixed", direction: "discount", amount: money(16) }
      ]
    });
    const exactSubtotalDiscount = normalizeServicePricing({
      currency: "PHP",
      components: [
        { id: "base", name: "Base", kind: "fixed", amount: money(10) },
        { id: "hours", name: "Hours", kind: "quantity", unit: "hour", unitPrice: money(5) }
      ],
      adjustments: [
        { id: "discount", name: "Discount", kind: "fixed", direction: "discount", amount: money(15) }
      ]
    });

    expect(() => quoteServicePricing(pricing, { quantities: { hours: 1 } })).toThrow(/discount/i);
    expect(
      quoteServicePricing(exactSubtotalDiscount, { quantities: { hours: 1 } }).serviceTotal.toMinorString()
    ).toBe("0");
    expect(() => quoteServicePricing({ ...pricing, adjustments: [] }, { quantities: {} })).toThrow(/hours|quantity/i);
    expect(() => quoteServicePricing({ ...pricing, adjustments: [] }, { quantities: { hours: 1, unknown: 2 } })).toThrow(/unknown|quantity/i);
  });

  it("uses caller-supplied runtime extension behavior without persisting callbacks", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "custom",
        name: "Custom charge",
        kind: "extension",
        extensionKey: "custom.rate",
        configuration: { multiplier: 2 }
      }]
    });
    const extensions: ServicePricingExtensionRegistry = new Map([
      ["custom.rate", ({ quantity, configuration }) =>
        money(quantity * Number(configuration.multiplier))]
    ]);
    const quote = quoteServicePricing(pricing, {
      quantities: { custom: 3 }
    }, extensions);

    expect(quote.serviceSubtotal.toMinorString()).toBe("600");
    expect(JSON.stringify(pricing)).not.toContain("function");
    expect(() => quoteServicePricing(pricing, { quantities: { custom: 3 } })).toThrow(/extension/i);
  });

  it("rejects invalid and mixed-currency extension results", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "custom",
        name: "Custom charge",
        kind: "extension",
        extensionKey: "custom.rate",
        configuration: {}
      }]
    });

    const invalid: ServicePricingExtensionRegistry = new Map([
      ["custom.rate", () => money(-1)]
    ]);
    const mixed: ServicePricingExtensionRegistry = new Map([
      ["custom.rate", () => money(1, "USD")]
    ]);
    const input = { quantities: { custom: 1 } };

    expect(() => quoteServicePricing(pricing, input, invalid)).toThrow(/negative|non-negative/i);
    expect(() => quoteServicePricing(pricing, input, mixed)).toThrow(/currency/i);
  });

  it("rejects duplicate and unknown add-on selections", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [],
      addOns: [{ id: "extra", name: "Extra", unitPrice: money(10) }]
    });

    expect(() => quoteServicePricing(pricing, {
      addOns: [{ id: "extra", quantity: 1 }, { id: "extra", quantity: 1 }]
    })).toThrow(/duplicate|unique/i);
    expect(() => quoteServicePricing(pricing, {
      addOns: [{ id: "missing", quantity: 1 }]
    })).toThrow(/unknown|add.on/i);
  });
});


describe("MajikService pricing integration", () => {
  it("accepts optional pricing in the factory and calculates a service quote", () => {
    const service = createService({
      id: assertServiceId("pricing-service"),
      name: "Consultation",
      category: "Professional Services",
      type: "appointment",
      pricing: fixedPlan()
    });

    expect(service.metadata.pricing?.currency).toBe("PHP");
    expect(service.metadata.pricing?.components[0]?.kind).toBe("fixed");
    expect(service.getPriceQuote({ quantities: { hourly: 2 } }).total.toMinorString()).toBe("22500");
  });

  it("keeps services without a configured price plan valid but rejects quote requests", () => {
    const service = createService({
      id: assertServiceId("custom-quote-service"),
      name: "Custom Proposal",
      category: "Professional Services",
      type: "project"
    });

    expect(() => service.assertValid()).not.toThrow();
    expect(() => service.getPriceQuote({})).toThrow(/does not have a configured price plan/i);
  });

  it("replaces pricing atomically and preserves the existing plan on invalid currency", () => {
    const service = createService({
      id: assertServiceId("pricing-update-service"),
      name: "Consultation",
      category: "Professional Services",
      type: "appointment",
      pricing: fixedPlan()
    });
    const previousMetadata = service.metadata;
    const previousTimestamp = service.last_update;
    const invalidPlan: ServicePricing = {
      currency: "PHP",
      components: [{
        id: "usd",
        name: "USD component",
        kind: "fixed",
        amount: money(10, "USD")
      }]
    };

    expect(() => service.setPricing(invalidPlan)).toThrow(/currency/i);
    expect(service.metadata).toBe(previousMetadata);
    expect(service.last_update).toBe(previousTimestamp);

    const replacement: ServicePricing = {
      currency: "PHP",
      components: [{ id: "new-base", name: "New base", kind: "fixed", amount: money(50) }]
    };
    service.setPricing(replacement);
    expect(service.metadata.pricing?.components[0]?.id).toBe("new-base");
    expect(service.metadata.pricing).not.toBe(replacement);
  });

  it("retains live MajikMoney instances when unrelated metadata is updated", () => {
    const service = createService({
      id: assertServiceId("pricing-metadata-update"),
      name: "Consultation",
      category: "Professional Services",
      type: "appointment",
      pricing: fixedPlan()
    });
    const originalPrice = service.metadata.pricing?.components[0];
    service.update({
      metadata: { attributes: { delivery: "remote" } }
    });

    expect(service.metadata.pricing?.components[0]).toBe(originalPrice);
    expect(service.metadata.pricing?.components[0]?.kind).toBe("fixed");
    if (service.metadata.pricing?.components[0]?.kind === "fixed") {
      expect(service.metadata.pricing.components[0].amount).toBeInstanceOf(MajikMoney);
    }
  });
});


describe("MajikService pricing boundary behavior", () => {


  it("handles decimal time increments at exact boundaries and enforces maximum billable units", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "duration",
        name: "Duration",
        kind: "time",
        unitPrice: money(10),
        unit: "hour",
        increment: 0.1,
        rounding: "ceil",
        maximumBillableUnits: 0.5
      }]
    });

    const exactBoundary = quoteServicePricing(pricing, { quantities: { duration: 0.3 } });
    const roundedUp = quoteServicePricing(pricing, { quantities: { duration: 0.31 } });

    expect(exactBoundary.lines[0]?.billableQuantity).toBeCloseTo(0.3);
    expect(roundedUp.lines[0]?.billableQuantity).toBeCloseTo(0.4);
    expect(() => quoteServicePricing(pricing, { quantities: { duration: 0.6 } })).toThrow(/maximum billable/i);

    const floorPricing = normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "duration",
        name: "Duration",
        kind: "time",
        unitPrice: money(10),
        unit: "hour",
        increment: 0.1,
        rounding: "floor"
      }]
    });
    const nearestPricing = normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "duration",
        name: "Duration",
        kind: "time",
        unitPrice: money(10),
        unit: "hour",
        increment: 0.1,
        rounding: "nearest"
      }]
    });
    const minimumPricing = normalizeServicePricing({
      currency: "PHP",
      components: [{
        id: "duration",
        name: "Duration",
        kind: "time",
        unitPrice: money(10),
        unit: "hour",
        increment: 0.5,
        rounding: "floor",
        minimumBillableUnits: 1
      }]
    });

    expect(quoteServicePricing(floorPricing, { quantities: { duration: 0.31 } }).lines[0]?.billableQuantity).toBeCloseTo(0.3);
    expect(quoteServicePricing(nearestPricing, { quantities: { duration: 0.15 } }).lines[0]?.billableQuantity).toBeCloseTo(0.2);
    expect(quoteServicePricing(minimumPricing, { quantities: { duration: 0.1 } }).lines[0]?.billableQuantity).toBe(1);
  });

  it("rejects explicit null values for quote collections instead of treating them as omitted", () => {
    const pricing = normalizeServicePricing({
      currency: "PHP",
      components: [],
      modules: [{ id: "module", name: "Module", unitPrice: money(10) }],
      addOns: [{ id: "addon", name: "Add-on", unitPrice: money(10) }]
    });

    expect(() => quoteServicePricing(pricing, { quantities: null } as never)).toThrow();
    expect(() => quoteServicePricing(pricing, { selectedModules: null } as never)).toThrow();
    expect(() => quoteServicePricing(pricing, { addOns: null } as never)).toThrow();
    expect(() => quoteServicePricing(pricing, { taxes: null } as never)).toThrow();
  });
});
