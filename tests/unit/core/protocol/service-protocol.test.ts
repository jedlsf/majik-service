import { MajikMoney } from "@thezelijah/majik-money";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAJIK_SERVICE_PROTOCOL_LIMITS,
  MAJIK_SERVICE_SCHEMA_VERSION,
  MajikService,
  ServiceType,
  assertServiceId,
  assertServiceUsageMeterId,
  createService,
  parseMajikService,
  serializeMajikService
} from "../../../../src/index.js";
import type { MajikServiceJSON } from "../../../../src/index.js";

function createProtocolService() {
  const meterId = assertServiceUsageMeterId("api-requests");
  return createService({
    id: assertServiceId("service-protocol-example"),
    name: "Protocol Example",
    category: "Professional Services",
    type: ServiceType.PROJECT,
    attributes: {
      seats: 12,
      enabled: true,
      moneyLike: { __type: "MajikMoney", amount: "1250", currency: "PHP" }
    },
    description: {
      text: "A bounded service definition.",
      seo: "Service protocol test"
    },
    photos: ["https://example.test/service.png"],
    pricing: {
      currency: "PHP",
      components: [{
        id: "base",
        name: "Base fee",
        kind: "fixed",
        amount: MajikMoney.fromMajor(500, "PHP")
      }, {
        id: "custom",
        name: "Custom extension",
        kind: "extension",
        extensionKey: "custom",
        configuration: {
          moneyLike: { __type: "MajikMoney", amount: "1250", currency: "PHP" }
        }
      }, {
        id: "hourly",
        name: "Hourly",
        kind: "time",
        unitPrice: MajikMoney.fromMajor(300, "PHP"),
        unit: "hour",
        increment: 1,
        rounding: "ceil"
      }, {
        id: "tiered",
        name: "Tiered seats",
        kind: "tiered",
        mode: "volume",
        unit: "seat",
        baseUnitPrice: MajikMoney.fromMajor(100, "PHP"),
        tiers: [{ minimumQuantity: 10, unitPrice: MajikMoney.fromMajor(80, "PHP") }]
      }, {
        id: "deposit",
        name: "Refundable deposit",
        kind: "deposit",
        amount: MajikMoney.fromMajor(250, "PHP"),
        refundable: true
      }, {
        id: "recurring",
        name: "Monthly access",
        kind: "recurring",
        unitPrice: MajikMoney.fromMajor(50, "PHP"),
        interval: "month"
      }],
      modules: [{ id: "module", name: "Module", unitPrice: MajikMoney.fromMajor(40, "PHP") }],
      addOns: [{ id: "addon", name: "Add-on", unitPrice: MajikMoney.fromMajor(30, "PHP") }],
      adjustments: [{
        id: "surcharge",
        name: "Fixed surcharge",
        kind: "fixed",
        direction: "surcharge",
        amount: MajikMoney.fromMajor(10, "PHP")
      }]
    },
    costing: {
      currency: "PHP",
      components: [{
        id: "labor",
        name: "Labor",
        kind: "variable",
        classification: "direct",
        driver: "time",
        unit: "hour",
        unitCost: MajikMoney.fromMajor(200, "PHP")
      }, {
        id: "facility",
        name: "Facility allocation",
        kind: "fixed",
        classification: "indirect",
        amount: MajikMoney.fromMajor(150, "PHP")
      }]
    },
    availability: {
      timeZone: "Asia/Manila",
      weeklyWindows: [{
        id: "weekday",
        weekday: 1,
        startTime: "09:00",
        endTime: "17:00"
      }]
    },
    capacity: {
      maximumConcurrentBookings: 4
    },
    bookingPolicy: {
      allowHolds: false,
      maximumParticipants: 20
    },
    usagePolicy: {
      meters: [{ id: meterId, name: "API requests", unit: "request" }],
      quotas: [{
        id: "monthly-api",
        meterId,
        period: { unit: "month", timeZone: "Asia/Manila" },
        includedUnits: 100,
        overagePricing: {
          unitPrice: MajikMoney.fromMajor(2, "PHP"),
          billingIncrement: 1,
          rounding: "ceil"
        }
      }]
    },
    rentalPolicy: {
      minimumDurationMinutes: 60,
      maximumDurationMinutes: 600,
      allowExtensions: true,
      maximumExtensions: 2,
      deposit: {
        amount: MajikMoney.fromMajor(1_000, "PHP"),
        refundable: true
      },
      lateFee: {
        intervalMinutes: 60,
        unitPrice: MajikMoney.fromMajor(50, "PHP"),
        maximumIntervals: 4
      }
    },
    timestamp: "2026-12-01T00:00:00.000Z",
    last_update: "2026-12-02T00:00:00.000Z"
  });
}

function cloneEnvelope<TValue>(value: TValue): TValue {
  return JSON.parse(JSON.stringify(value)) as TValue;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("MajikService V1 protocol", () => {
  it("round-trips every service-owned declarative policy and reconstructs Money", () => {
    const service = createProtocolService();
    const envelope: MajikServiceJSON = serializeMajikService(service);

    expect(envelope.schemaVersion).toBe(MAJIK_SERVICE_SCHEMA_VERSION);
    expect(envelope.baseSchemaVersion).toBe(1);
    expect(envelope.__type).toBe("MajikService");
    expect(envelope.__object).toBe("json");
    expect(envelope.category).toBe(envelope.metadata.category);
    expect(envelope.type).toBe(envelope.metadata.type);
    expect(envelope.status).toBe(envelope.settings.status);

    expect((envelope.metadata.pricing?.components[0] as unknown as { amount: unknown } | undefined)?.amount).toEqual({
      __type: "MajikMoney",
      amount: "50000",
      currency: "PHP"
    });
    expect((envelope.metadata.costing?.components[0] as unknown as { unitCost: unknown } | undefined)?.unitCost).toEqual({
      __type: "MajikMoney",
      amount: "20000",
      currency: "PHP"
    });
    expect((envelope.metadata.usagePolicy?.quotas[0]?.overagePricing as unknown as { unitPrice: unknown } | undefined)?.unitPrice).toEqual({
      __type: "MajikMoney",
      amount: "200",
      currency: "PHP"
    });
    expect((envelope.metadata.rentalPolicy?.deposit as unknown as { amount: unknown } | undefined)?.amount).toEqual({
      __type: "MajikMoney",
      amount: "100000",
      currency: "PHP"
    });
    expect((envelope.metadata.rentalPolicy?.lateFee as unknown as { unitPrice: unknown } | undefined)?.unitPrice).toEqual({
      __type: "MajikMoney",
      amount: "5000",
      currency: "PHP"
    });
    expect((envelope.metadata.pricing!.components[2] as unknown as { unitPrice: unknown }).unitPrice).toEqual({
      __type: "MajikMoney", amount: "30000", currency: "PHP"
    });
    expect((envelope.metadata.pricing!.components[3] as unknown as { baseUnitPrice: unknown }).baseUnitPrice).toEqual({
      __type: "MajikMoney", amount: "10000", currency: "PHP"
    });
    expect((envelope.metadata.pricing!.components[3] as unknown as { tiers: readonly { unitPrice: unknown }[] }).tiers[0]!.unitPrice).toEqual({
      __type: "MajikMoney", amount: "8000", currency: "PHP"
    });
    expect((envelope.metadata.pricing!.components[4] as unknown as { amount: unknown }).amount).toEqual({
      __type: "MajikMoney", amount: "25000", currency: "PHP"
    });
    expect((envelope.metadata.pricing!.components[5] as unknown as { unitPrice: unknown }).unitPrice).toEqual({
      __type: "MajikMoney", amount: "5000", currency: "PHP"
    });
    expect(envelope.metadata.pricing!.modules?.[0]?.unitPrice).toEqual({
      __type: "MajikMoney", amount: "4000", currency: "PHP"
    });
    expect(envelope.metadata.pricing!.addOns?.[0]?.unitPrice).toEqual({
      __type: "MajikMoney", amount: "3000", currency: "PHP"
    });
    expect((envelope.metadata.pricing!.adjustments?.[0] as unknown as { amount: unknown }).amount).toEqual({
      __type: "MajikMoney", amount: "1000", currency: "PHP"
    });
    expect((envelope.metadata.costing!.components[1] as unknown as { amount: unknown }).amount).toEqual({
      __type: "MajikMoney", amount: "15000", currency: "PHP"
    });

    expect("capabilities" in envelope).toBe(false);
    expect("forecasts" in envelope.metadata).toBe(false);
    expect("financialProjection" in envelope.metadata).toBe(false);

    const parsed = parseMajikService(envelope);
    expect(parsed).toBeInstanceOf(MajikService);
    expect(parsed.id).toBe(service.id);
    expect(parsed.slug).toBe(service.slug);
    expect((parsed.metadata.pricing?.components[0] as unknown as { amount: unknown } | undefined)?.amount).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.costing?.components[0] as unknown as { unitCost: unknown } | undefined)?.unitCost).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.usagePolicy?.quotas[0]?.overagePricing as unknown as { unitPrice: unknown } | undefined)?.unitPrice).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.rentalPolicy?.deposit as unknown as { amount: unknown } | undefined)?.amount).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.rentalPolicy?.lateFee as unknown as { unitPrice: unknown } | undefined)?.unitPrice).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.pricing!.components[2] as unknown as { unitPrice: unknown }).unitPrice).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.pricing!.components[3] as unknown as { baseUnitPrice: unknown }).baseUnitPrice).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.pricing!.components[3] as unknown as { tiers: readonly { unitPrice: unknown }[] }).tiers[0]!.unitPrice).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.pricing!.components[4] as unknown as { amount: unknown }).amount).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.pricing!.components[5] as unknown as { unitPrice: unknown }).unitPrice).toBeInstanceOf(MajikMoney);
    expect(parsed.metadata.pricing!.modules?.[0]?.unitPrice).toBeInstanceOf(MajikMoney);
    expect(parsed.metadata.pricing!.addOns?.[0]?.unitPrice).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.pricing!.adjustments?.[0] as unknown as { amount: unknown }).amount).toBeInstanceOf(MajikMoney);
    expect((parsed.metadata.costing!.components[1] as unknown as { amount: unknown }).amount).toBeInstanceOf(MajikMoney);

    // JSON-shaped user attributes remain JSON and are not mistaken for live Money.
    expect(parsed.metadata.attributes.moneyLike).toEqual({
      __type: "MajikMoney",
      amount: "1250",
      currency: "PHP"
    });
    expect(parsed.metadata.attributes.moneyLike).not.toBeInstanceOf(MajikMoney);
    expect(
      (parsed.metadata.pricing?.components[1] as unknown as { configuration: { moneyLike: unknown } }).configuration.moneyLike
    ).toEqual({ __type: "MajikMoney", amount: "1250", currency: "PHP" });
    expect(
      (parsed.metadata.pricing?.components[1] as unknown as { configuration: { moneyLike: unknown } }).configuration.moneyLike
    ).not.toBeInstanceOf(MajikMoney);

    expect(serializeMajikService(parsed)).toEqual(envelope);
    expect(parseMajikService(service.serialize()).toJSON()).toEqual(envelope);
    Object.defineProperty(service, "toJSON", {
      configurable: true,
      value: () => ({ schemaVersion: 999, __type: "attacker" })
    });
    expect(serializeMajikService(service)).toEqual(envelope);

    const shadowedValidator = createProtocolService();
    Object.defineProperty(shadowedValidator, "assertValid", {
      configurable: true,
      value: () => undefined
    });
    expect(() => serializeMajikService(shadowedValidator))
      .toThrow(/cannot shadow validation or projection methods/i);

    const shadowedProjection = createProtocolService();
    Object.defineProperty(shadowedProjection, "toBaseJSON", {
      configurable: true,
      value: () => ({ __type: "attacker" })
    });
    expect(() => serializeMajikService(shadowedProjection))
      .toThrow(/cannot shadow validation or projection methods/i);
    expect(JSON.parse(service.serialize())).toEqual(envelope);
  });

  it("seals MajikService instances against method and subclass hijacking", () => {
    const service = createProtocolService();
    expect(Object.isExtensible(service)).toBe(false);
    for (const method of ["toJSON", "assertValid", "toBaseJSON"] as const) {
      expect(() => Object.defineProperty(service, method, {
        configurable: true,
        value: () => ({ schemaVersion: 999, __type: "attacker" })
      })).toThrow();
    }

    class HijackedMajikService extends MajikService {}
    const subclassInit = {
      id: assertServiceId("service-protocol-subclass"),
      name: "Subclass"
    } as unknown as ConstructorParameters<typeof MajikService>[0];
    expect(() => new HijackedMajikService(subclassInit))
      .toThrow(/does not support subclassing/i);
  });

  it("keeps the service and MajikSKU base versions independent", () => {
    const envelope = cloneEnvelope(serializeMajikService(createProtocolService()));
    (envelope as unknown as Record<string, unknown>).schemaVersion = 99;
    expect(() => parseMajikService(envelope)).toThrow(/MajikService schema version/i);

    const baseVersion = cloneEnvelope(serializeMajikService(createProtocolService()));
    (baseVersion as unknown as Record<string, unknown>).baseSchemaVersion = 99;
    expect(() => parseMajikService(baseVersion)).toThrow(/MajikSKU base schema version/i);

    const baseOnly = cloneEnvelope(serializeMajikService(createProtocolService())) as unknown as Record<string, unknown>;
    delete baseOnly.schemaVersion;
    expect(() => parseMajikService(baseOnly)).toThrow(/service.schemaVersion is required/i);
  });

  it("rejects wrong markers, unknown fields and inconsistent duplicated projections", () => {
    const source = serializeMajikService(createProtocolService());

    const wrongType = cloneEnvelope(source);
    (wrongType as unknown as Record<string, unknown>).__type = "MajikSKU";
    expect(() => parseMajikService(wrongType)).toThrow(/type or object marker/i);

    const wrongObject = cloneEnvelope(source);
    (wrongObject as unknown as Record<string, unknown>).__object = "class";
    expect(() => parseMajikService(wrongObject)).toThrow(/type or object marker/i);

    const unknownRoot = cloneEnvelope(source) as unknown as Record<string, unknown>;
    unknownRoot.extra = true;
    expect(() => parseMajikService(unknownRoot)).toThrow(/unsupported field/i);

    const unknownMetadata = cloneEnvelope(source);
    (unknownMetadata.metadata as unknown as Record<string, unknown>).futurePolicy = {};
    expect(() => parseMajikService(unknownMetadata)).toThrow(/unsupported field/i);

    const unknownSettings = cloneEnvelope(source);
    (unknownSettings.settings as unknown as Record<string, unknown>).futureFlag = true;
    expect(() => parseMajikService(unknownSettings)).toThrow(/unsupported field/i);

    const categoryMismatch = cloneEnvelope(source);
    (categoryMismatch as unknown as Record<string, unknown>).category = "Other";
    expect(() => parseMajikService(categoryMismatch)).toThrow(/must match metadata\/settings/i);

    const typeMismatch = cloneEnvelope(source);
    (typeMismatch.metadata as unknown as Record<string, unknown>).type = "other";
    expect(() => parseMajikService(typeMismatch)).toThrow(/must match metadata\/settings/i);

    const statusMismatch = cloneEnvelope(source);
    (statusMismatch.settings as unknown as Record<string, unknown>).status = "active";
    expect(() => parseMajikService(statusMismatch)).toThrow(/must match metadata\/settings/i);
  });

  it("rejects duplicate JSON keys before last-key-wins parsing", () => {
    const text = JSON.stringify(serializeMajikService(createProtocolService()))
      .replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1');
    expect(() => parseMajikService(text)).toThrow(/duplicate object key/i);
  });

  it("rejects malformed Money DTOs rather than coercing or rounding them", () => {
    const source = serializeMajikService(createProtocolService());

    const nonCanonical = cloneEnvelope(source);
    ((nonCanonical.metadata.pricing!.components[0] as unknown as { amount: unknown }).amount as { amount: string }).amount = "050000";
    expect(() => parseMajikService(nonCanonical)).toThrow(/canonical integer string/i);

    const invalidCurrency = cloneEnvelope(source);
    ((invalidCurrency.metadata.pricing!.components[0] as unknown as { amount: unknown }).amount as { currency: string }).currency = "NOT_A_CURRENCY";
    expect(() => parseMajikService(invalidCurrency)).toThrow(/unsupported currency/i);

    const oversized = cloneEnvelope(source);
    ((oversized.metadata.pricing!.components[0] as unknown as { amount: unknown }).amount as { amount: string }).amount =
      "1".repeat(MAJIK_SERVICE_PROTOCOL_LIMITS.moneyAmountDigits + 1);
    expect(() => parseMajikService(oversized)).toThrow(/bounded canonical integer string/i);

    const extraMoneyField = cloneEnvelope(source);
    ((extraMoneyField.metadata.pricing!.components[0] as unknown as { amount: unknown }).amount as Record<string, unknown>).extra = true;
    expect(() => parseMajikService(extraMoneyField)).toThrow(/exactly __type, amount and currency/i);
  });

  it("rejects accessors, cycles, sparse arrays, symbols and oversized JSON text", () => {
    const source = serializeMajikService(createProtocolService());
    const accessor = cloneEnvelope(source);
    let getterCalled = false;
    Object.defineProperty(accessor, "name", {
      enumerable: true,
      get() {
        getterCalled = true;
        return "unexpected";
      }
    });
    expect(() => parseMajikService(accessor)).toThrow(/data property/i);
    expect(getterCalled).toBe(false);

    const cyclic = cloneEnvelope(source);
    (cyclic.metadata.attributes as Record<string, unknown>).cycle = cyclic;
    expect(() => parseMajikService(cyclic)).toThrow(/circular reference/i);

    const sparse = cloneEnvelope(source);
    (sparse.metadata as unknown as Record<string, unknown>).photos = new Array(2);
    expect(() => parseMajikService(sparse)).toThrow(/dense array/i);

    const withSymbol = cloneEnvelope(source) as unknown as Record<PropertyKey, unknown>;
    withSymbol[Symbol("hidden")] = true;
    expect(() => parseMajikService(withSymbol)).toThrow(/symbol/i);

    expect(() =>
      parseMajikService(" ".repeat(MAJIK_SERVICE_PROTOCOL_LIMITS.protocolBytes + 1))
    ).toThrow(/protocol byte limit/i);
  });

  it("rejects service instances from unsupported subclasses during serialization", () => {
    class DerivedService extends MajikService {}
    const service = new DerivedService({
      id: assertServiceId("derived-protocol-service"),
      name: "Derived",
      metadata: {
        category: "Tests",
        type: ServiceType.OTHER,
        description: { text: "Derived service" },
        attributes: {}
      },
      settings: { status: "draft", visibility: "private" }
    });
    // Erase the generic signature here so TypeScript does not instantiate
    // MajikSKU's recursive deep-readonly type for this intentionally invalid call.
    const serializeUnknown = serializeMajikService as unknown as (
      ...args: unknown[]
    ) => unknown;
    expect(() => Reflect.apply(serializeUnknown, undefined, [service])).toThrow(
      /direct MajikService instance/i
    );
  });
});
