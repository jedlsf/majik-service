import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import {
  assertServiceId,
  assertServiceUsageEventId,
  assertServiceUsageMeterId,
  createService,
  createServiceUsageEvent,
  aggregateServiceUsageEvents,
  evaluateServiceUsageQuota,
  normalizeServiceUsagePolicy,
  resolveServiceUsageWindow
} from "../../../../src/index.js";
import type {
  ServiceUsageEvent,
  ServiceUsagePolicy,
  ServiceUsageQuotaPeriod
} from "../../../../src/index.js";

const meterId = assertServiceUsageMeterId("api-requests");
const period: ServiceUsageQuotaPeriod = {
  unit: "month",
  timeZone: "Asia/Manila"
};

function policy(): ServiceUsagePolicy {
  return {
    meters: [{
      id: meterId,
      name: "API Requests",
      unit: "request",
      maximumEventQuantity: 1_000
    }],
    quotas: [{
      id: "monthly-api",
      meterId,
      period,
      includedUnits: 100,
      softLimitUnits: 120,
      hardLimitUnits: 150,
      rollover: { maximumCarryoverUnits: 20 },
      overagePricing: {
        unitPrice: MajikMoney.fromMajor(0.5, "PHP"),
        billingIncrement: 10,
        rounding: "ceil"
      }
    }]
  };
}

function event(id: string, quantity: number, occurredAt = "2026-12-10T10:00:00+08:00"): ServiceUsageEvent {
  return createServiceUsageEvent({
    id: assertServiceUsageEventId(id),
    meterId,
    quantity,
    occurredAt
  });
}

describe("MajikService Phase 6 usage metering and quotas", () => {
  it("normalizes bounded meters, periods, quotas and canonical Money overage rates", () => {
    const normalized = normalizeServiceUsagePolicy(policy());
    expect(normalized.meters).toHaveLength(1);
    expect(normalized.quotas[0]?.period).toEqual(period);
    expect(normalized.quotas[0]?.overagePricing?.unitPrice).toBeInstanceOf(MajikMoney);
    expect(normalized.quotas[0]?.overagePricing?.unitPrice.toMinorString()).toBe("50");
  });

  it("rejects duplicate meter IDs, unknown meter references and duplicate quota definitions", () => {
    const base = policy();
    expect(() => normalizeServiceUsagePolicy({
      meters: [...base.meters, base.meters[0]],
      quotas: []
    })).toThrow(/duplicate meter ID/i);
    expect(() => normalizeServiceUsagePolicy({
      meters: base.meters,
      quotas: [{ ...base.quotas[0]!, meterId: assertServiceUsageMeterId("missing-meter") }]
    })).toThrow(/unknown meter ID/i);
    expect(() => normalizeServiceUsagePolicy({
      meters: base.meters,
      quotas: [base.quotas[0]!, { ...base.quotas[0]!, id: "second-quota" }]
    })).toThrow(/one quota per meter/i);
  });

  it("validates thresholds, rollover bounds and overage Money", () => {
    const base = policy();
    expect(() => normalizeServiceUsagePolicy({
      ...base,
      quotas: [{ ...base.quotas[0]!, softLimitUnits: -1 }]
    })).toThrow(/non-negative bounded safe integer/i);
    expect(() => normalizeServiceUsagePolicy({
      ...base,
      quotas: [{ ...base.quotas[0]!, softLimitUnits: 80 }]
    })).not.toThrow();
    expect(() => normalizeServiceUsagePolicy({
      ...base,
      quotas: [{ ...base.quotas[0]!, hardLimitUnits: 119 }]
    })).toThrow(/cannot be lower than softLimitUnits/i);
    expect(() => normalizeServiceUsagePolicy({
      ...base,
      quotas: [{ ...base.quotas[0]!, rollover: { maximumCarryoverUnits: 1_000_000_001 } }]
    })).toThrow(/carryover maximum/i);
    expect(() => normalizeServiceUsagePolicy({
      ...base,
      quotas: [{
        ...base.quotas[0]!,
        overagePricing: {
          unitPrice: MajikMoney.fromMajor(-1, "PHP"),
          billingIncrement: 1,
          rounding: "ceil"
        }
      }]
    })).toThrow(/non-negative amount/i);
  });

  it("creates immutable usage events with bounded IDs, quantities and canonical UTC timestamps", () => {
    const created = event("event-001", 3);
    expect(created.occurredAt).toBe("2026-12-10T02:00:00.000Z");
    expect(Object.isFrozen(created)).toBe(true);
    expect(() => createServiceUsageEvent({
      id: assertServiceUsageEventId("event-zero"),
      meterId,
      quantity: 0,
      occurredAt: "2026-12-10T10:00:00+08:00"
    })).toThrow(/positive bounded safe integer/i);
    expect(() => createServiceUsageEvent({
      id: assertServiceUsageEventId("event-invalid-time"),
      meterId,
      quantity: 1,
      occurredAt: "2026-12-10T10:00:00"
    })).toThrow(/explicit UTC offset/i);
  });

  it("rejects accessors without invoking usage event getters", () => {
    let getterCalls = 0;
    const unsafe = Object.defineProperties({}, {
      id: { enumerable: true, value: assertServiceUsageEventId("getter-event") },
      meterId: { enumerable: true, value: meterId },
      quantity: { enumerable: true, value: 1 },
      occurredAt: {
        enumerable: true,
        get() {
          getterCalls += 1;
          return "2026-12-10T10:00:00+08:00";
        }
      }
    });
    expect(() => createServiceUsageEvent(unsafe as never)).toThrow(/own data property/i);
    expect(getterCalls).toBe(0);
  });

  it("resolves local calendar windows for daily, weekly, monthly and yearly quotas", () => {
    const at = "2026-12-10T10:00:00+08:00";
    const daily = resolveServiceUsageWindow({ unit: "day", timeZone: "Asia/Manila" }, at);
    const weekly = resolveServiceUsageWindow({ unit: "week", timeZone: "Asia/Manila", weekStartsOn: 7 }, at);
    const monthly = resolveServiceUsageWindow(period, at);
    const yearly = resolveServiceUsageWindow({ unit: "year", timeZone: "Asia/Manila" }, at);
    expect(daily.startAt).toBe("2026-12-09T16:00:00.000Z");
    expect(weekly.id).toContain("week:2026-12-06");
    expect(monthly.id).toContain("month:2026-12-01");
    expect(yearly.id).toContain("year:2026-01-01");
  });

  it("uses IANA local calendar boundaries across daylight-saving changes", () => {
    const window = resolveServiceUsageWindow(
      { unit: "day", timeZone: "America/New_York" },
      "2026-03-08T12:00:00-04:00"
    );
    const duration = Date.parse(window.endAt) - Date.parse(window.startAt);
    expect(duration).toBe(23 * 60 * 60 * 1000);
  });

  it("aggregates events over a half-open window and rejects events outside it", () => {
    const window = resolveServiceUsageWindow(period, "2026-12-10T10:00:00+08:00");
    const result = aggregateServiceUsageEvents(
      policy().meters[0]!,
      window,
      [
        event("inside-start", 2, window.startAt),
        event("inside-end", 3, "2026-12-31T23:59:59.999+08:00")
      ]
    );
    expect(result.totalUnits).toBe(5);
    expect(result.eventCount).toBe(2);
    expect(() => aggregateServiceUsageEvents(
      policy().meters[0]!,
      window,
      [event("outside", 1, window.endAt)]
    )).toThrow(/inside the supplied half-open quota window/i);
  });

  it("rejects duplicate event IDs by default and can ignore identical retries", () => {
    const window = resolveServiceUsageWindow(period, "2026-12-10T10:00:00+08:00");
    const original = event("duplicate-event", 7, window.startAt);
    expect(() => aggregateServiceUsageEvents(
      policy().meters[0]!,
      window,
      [original, original]
    )).toThrow(/duplicate event ID/i);
    const aggregated = aggregateServiceUsageEvents(
      policy().meters[0]!,
      window,
      [original, original],
      { duplicatePolicy: "ignore-identical" }
    );
    expect(aggregated.totalUnits).toBe(7);
    expect(aggregated.eventCount).toBe(1);
    expect(aggregated.duplicateEventsIgnored).toBe(1);
    expect(() => aggregateServiceUsageEvents(
      policy().meters[0]!,
      window,
      [original, event("duplicate-event", 8, window.startAt)],
      { duplicatePolicy: "ignore-identical" }
    )).toThrow(/conflicting payloads/i);
  });

  it("evaluates included allowances, carryover, soft limits and rounded Money overages", () => {
    const currentPolicy = policy();
    const window = resolveServiceUsageWindow(period, "2026-12-10T10:00:00+08:00");
    const events = [event("quota-1", 70, window.startAt), event("quota-2", 60, "2026-12-20T10:00:00+08:00")];
    const result = evaluateServiceUsageQuota(currentPolicy, "monthly-api", {
      window,
      events,
      previousCarryoverUnits: 10
    });
    expect(result.effectiveIncludedUnits).toBe(110);
    expect(result.usedUnits).toBe(130);
    expect(result.overageUnits).toBe(20);
    expect(result.billableOverageUnits).toBe(20);
    expect(result.overageAmount?.toMinorString()).toBe("1000");
    expect(result.softLimitExceeded).toBe(true);
    expect(result.hardLimitExceeded).toBe(false);
    expect(result.allowed).toBe(true);
    expect(result.rolloverToNextPeriod).toBe(0);
  });

  it("rounds overage billing increments using integer arithmetic", () => {
    const window = resolveServiceUsageWindow(period, "2026-12-10T10:00:00+08:00");
    const base = policy();
    const baseQuota = base.quotas[0]!;
    const makePolicy = (rounding: "ceil" | "floor" | "nearest"): ServiceUsagePolicy => ({
      meters: base.meters,
      quotas: [{
        ...baseQuota,
        includedUnits: 0,
        softLimitUnits: undefined,
        hardLimitUnits: undefined,
        rollover: undefined,
        overagePricing: {
          unitPrice: MajikMoney.fromMajor(1, "PHP"),
          billingIncrement: 3,
          rounding
        }
      }]
    });
    const events = [event("round-4", 4, window.startAt)];
    const ceil = evaluateServiceUsageQuota(makePolicy("ceil"), "monthly-api", { window, events });
    const floor = evaluateServiceUsageQuota(makePolicy("floor"), "monthly-api", { window, events });
    const nearestDown = evaluateServiceUsageQuota(makePolicy("nearest"), "monthly-api", { window, events });
    const nearestUp = evaluateServiceUsageQuota(makePolicy("nearest"), "monthly-api", {
      window,
      events: [event("round-5", 5, window.startAt)]
    });
    expect(ceil.billableOverageUnits).toBe(6);
    expect(floor.billableOverageUnits).toBe(3);
    expect(nearestDown.billableOverageUnits).toBe(3);
    expect(nearestUp.billableOverageUnits).toBe(6);
  });

  it("returns a blocked decision at the hard limit and caps unused rollover", () => {
    const currentPolicy = policy();
    const window = resolveServiceUsageWindow(period, "2026-12-10T10:00:00+08:00");
    const blocked = evaluateServiceUsageQuota(currentPolicy, "monthly-api", {
      window,
      events: [event("over-hard-1", 100, window.startAt), event("over-hard-2", 60, window.startAt)]
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.limitStatus).toBe("hard-limit-exceeded");
    expect(blocked.rolloverToNextPeriod).toBe(0);
    const unused = evaluateServiceUsageQuota(currentPolicy, "monthly-api", {
      window,
      events: [event("unused", 80, window.startAt)]
    });
    expect(unused.rolloverToNextPeriod).toBe(20);
  });

  it("rejects windows that do not match the quota's configured reset boundaries", () => {
    const window = resolveServiceUsageWindow(period, "2026-12-10T10:00:00+08:00");
    const wrongWindow = { ...window, id: "month:2026-11-01@Asia/Manila" };
    expect(() => evaluateServiceUsageQuota(policy(), "monthly-api", {
      window: wrongWindow,
      events: []
    })).toThrow(/does not match its canonical calendar boundaries/i);
  });

  it("enforces policy configuration on MajikService factory and atomic setter", () => {
    const currentPolicy = policy();
    const service = createService({
      id: assertServiceId("usage-enabled-service"),
      name: "Usage Enabled Service",
      category: "Digital Services",
      type: "usage-based",
      usagePolicy: currentPolicy
    });
    expect(service.metadata.usagePolicy?.meters[0]?.id).toBe(meterId);
    const previousMetadata = service.metadata;
    const previousTimestamp = service.last_update;
    expect(() => service.setUsagePolicy({
      meters: [currentPolicy.meters[0]!, currentPolicy.meters[0]!],
      quotas: []
    })).toThrow(/duplicate meter ID/i);
    expect(service.metadata).toBe(previousMetadata);
    expect(service.last_update).toBe(previousTimestamp);
  });

  it("enforces event batch bounds and meter-specific quantity limits", () => {
    const window = resolveServiceUsageWindow(period, "2026-12-10T10:00:00+08:00");
    expect(() => aggregateServiceUsageEvents(
      { ...policy().meters[0]!, maximumEventQuantity: 2 },
      window,
      [event("too-many", 3, window.startAt)]
    )).toThrow(/meter maximum/i);
    expect(() => aggregateServiceUsageEvents(
      policy().meters[0]!,
      window,
      Array.from({ length: 10_001 }, () => ({})) as unknown as ServiceUsageEvent[]
    )).toThrow(/maximum event batch size/i);
  });
});
