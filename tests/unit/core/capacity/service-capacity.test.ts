import { describe, expect, it } from "vitest";
import {
  evaluateServiceCapacity,
  normalizeServiceCapacity
} from "../../../../src/index.js";
import type {
  ServiceCapacityEvaluationInput,
  ServiceCapacityPlan
} from "../../../../src/index.js";

const baseline: ServiceCapacityPlan = {
  minimumUnitsPerBooking: 1,
  maximumUnitsPerBooking: 5,
  maximumConcurrentBookings: 2,
  maximumConcurrentUnits: 8,
  resourceRequirements: [{ key: "room", unitsPerBooking: 1 }]
};

function input(
  overrides: Partial<ServiceCapacityEvaluationInput> = {}
): ServiceCapacityEvaluationInput {
  return {
    startAt: "2026-12-28T01:00:00Z",
    endAt: "2026-12-28T02:00:00Z",
    units: 2,
    occupancies: [],
    resourceCapacities: [{ key: "room", capacity: 4 }],
    ...overrides
  };
}

describe("MajikService capacity normalization", () => {
  it("detaches bounded resource requirements and preserves independent service limits", () => {
    const source = {
      maximumConcurrentBookings: 3,
      resourceRequirements: [{ key: "room", unitsPerBooking: 2 }]
    };
    const normalized = normalizeServiceCapacity(source);
    source.resourceRequirements[0]!.unitsPerBooking = 9;

    expect(normalized.maximumConcurrentBookings).toBe(3);
    expect(normalized.resourceRequirements).toEqual([
      { key: "room", unitsPerBooking: 2 }
    ]);
  });

  it("rejects unknown properties, duplicate resource keys and inconsistent limits", () => {
    expect(() => normalizeServiceCapacity({
      minimumUnitsPerBooking: 4,
      maximumUnitsPerBooking: 2
    })).toThrow(/minimumUnitsPerBooking/i);

    expect(() => normalizeServiceCapacity({
      resourceRequirements: [
        { key: "room", unitsPerBooking: 1 },
        { key: "room", unitsPerBooking: 2 }
      ]
    })).toThrow(/duplicate/i);

    expect(() => normalizeServiceCapacity({
      resourceRequirements: [{ key: "room", unitsPerBooking: 1.5 }]
    })).toThrow(/safe integer/i);

    expect(() => normalizeServiceCapacity({
      maximumSeats: 10
    })).toThrow(/unsupported field/i);
  });

  it("rejects accessors without invoking getters", () => {
    let getterCalls = 0;
    const plan = Object.defineProperty({}, "maximumConcurrentUnits", {
      enumerable: true,
      get() {
        getterCalls += 1;
        return 5;
      }
    });
    expect(() => normalizeServiceCapacity(plan)).toThrow();
    expect(getterCalls).toBe(0);
  });
});

describe("MajikService capacity evaluation", () => {
  it("evaluates available service and resource capacity from explicit snapshots", () => {
    const result = evaluateServiceCapacity(baseline, input());
    expect(result.available).toBe(true);
    expect(result.concurrentBookings).toBe(0);
    expect(result.concurrentUnits).toBe(0);
    expect(result.remainingBookings).toBe(2);
    expect(result.remainingUnits).toBe(8);
    expect(result.resources).toEqual([
      { key: "room", capacity: 4, occupied: 0, requested: 2, remaining: 4 }
    ]);
    expect(result.issues).toEqual([]);
  });

  it("rejects limits exceeded by overlapping holds and concurrent service units", () => {
    const result = evaluateServiceCapacity(baseline, input({
      units: 4,
      occupancies: [{
        reference: "hold-001",
        startAt: "2026-12-28T01:15:00Z",
        endAt: "2026-12-28T01:45:00Z",
        units: 5,
        resources: [{ key: "room", units: 3 }]
      }]
    }));

    expect(result.available).toBe(false);
    expect(result.concurrentBookings).toBe(1);
    expect(result.concurrentUnits).toBe(5);
    expect(result.issues.map((issue) => issue.code)).toEqual([
      "maximum-concurrent-units",
      "resource-capacity-exceeded"
    ]);
  });

  it("honors half-open interval boundaries and optional buffers", () => {
    const plan: ServiceCapacityPlan = {
      maximumConcurrentBookings: 1
    };
    const noBuffer = evaluateServiceCapacity(plan, input({
      occupancies: [{
        startAt: "2026-12-28T00:00:00Z",
        endAt: "2026-12-28T01:00:00Z",
        units: 1
      }]
    }));
    expect(noBuffer.available).toBe(true);

    const buffered = evaluateServiceCapacity(plan, input({
      bufferBeforeMinutes: 15,
      occupancies: [{
        startAt: "2026-12-28T00:00:00Z",
        endAt: "2026-12-28T00:50:00Z",
        units: 1
      }]
    }));
    expect(buffered.available).toBe(false);
    expect(buffered.issues[0]?.code).toBe("maximum-concurrent-bookings");
  });

  it("requires resource capacity and complete resource-usage snapshots when configured", () => {
    expect(() => evaluateServiceCapacity(baseline, input({
      resourceCapacities: []
    }))).toThrow(/missing the required resource key/i);

    expect(() => evaluateServiceCapacity(baseline, input({
      occupancies: [{
        startAt: "2026-12-28T01:00:00Z",
        endAt: "2026-12-28T02:00:00Z",
        units: 1
      }]
    }))).toThrow(/resource usage/i);
  });

  it("counts minimum and maximum booking-unit policy failures", () => {
    const result = evaluateServiceCapacity(baseline, input({ units: 6 }));
    expect(result.available).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("maximum-units-per-booking");
  });

  it("rejects invalid instants, duplicate occupancy references and unsafe counts", () => {
    expect(() => evaluateServiceCapacity(undefined, input({
      startAt: "2026-12-28 01:00",
    }))).toThrow(/ISO-8601/i);

    expect(() => evaluateServiceCapacity(undefined, input({
      startAt: "2026-02-30T01:00:00Z"
    }))).toThrow(/calendar date/i);

    expect(() => evaluateServiceCapacity(undefined, input({
      occupancies: [
        { reference: "same", startAt: "2026-12-28T01:00:00Z", endAt: "2026-12-28T02:00:00Z", units: 1 },
        { reference: "same", startAt: "2026-12-28T01:00:00Z", endAt: "2026-12-28T02:00:00Z", units: 1 }
      ]
    }))).toThrow(/duplicate reference/i);

    expect(() => evaluateServiceCapacity(undefined, input({ units: Number.MAX_SAFE_INTEGER }))).toThrow();
  });
});
