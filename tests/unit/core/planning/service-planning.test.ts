import { describe, expect, it } from "vitest";
import {
  assertServiceDemandForecastId,
  assertServiceId,
  assertServiceSupplyPlanId,
  assertServiceUsageMeterId,
  createService,
  createStandaloneServiceDemandForecast,
  createStandaloneServiceSupplyPlan,
  evaluateServicePlanning,
  isServicePlanningPeriod,
  normalizeServiceDemandForecast,
  normalizeServiceSupplyPlan
} from "../../../../src/index.js";
import type { ServicePlanningBasis, ServiceUsagePolicy } from "../../../../src/index.js";

const serviceId = assertServiceId("planning-service");
const weekOne = {
  startAt: "2027-01-04T00:00:00+08:00",
  endAt: "2027-01-11T00:00:00+08:00"
};
const weekTwo = {
  startAt: "2027-01-11T00:00:00+08:00",
  endAt: "2027-01-18T00:00:00+08:00"
};
const bookingBasis: ServicePlanningBasis = { kind: "bookings", unit: "booking" };

function forecast(periods: readonly {
  period: typeof weekOne;
  expectedQuantity: number;
  minimumQuantity?: number;
  maximumQuantity?: number;
}[]) {
  return createStandaloneServiceDemandForecast({
    id: assertServiceDemandForecastId("forecast-001"),
    serviceId,
    basis: bookingBasis,
    periods
  });
}

function supply(periods: readonly {
  period: typeof weekOne;
  capacityQuantity: number;
  committedQuantity: number;
}[]) {
  return createStandaloneServiceSupplyPlan({
    id: assertServiceSupplyPlanId("supply-001"),
    serviceId,
    basis: bookingBasis,
    periods
  });
}

describe("Phase 8 planning periods and normalization", () => {
  it("normalizes offset timestamps into canonical UTC interval IDs", () => {
    const normalized = forecast([{ period: weekOne, expectedQuantity: 8 }]);
    expect(normalized.periods[0]?.period).toEqual({
      id: "2027-01-03T16:00:00.000Z/2027-01-10T16:00:00.000Z",
      startAt: "2027-01-03T16:00:00.000Z",
      endAt: "2027-01-10T16:00:00.000Z"
    });
    expect(isServicePlanningPeriod(normalized.periods[0]?.period)).toBe(true);
    expect(isServicePlanningPeriod({ ...normalized.periods[0]?.period, id: "wrong" })).toBe(false);
  });

  it("sorts periods deterministically and permits adjacent half-open intervals", () => {
    const normalized = forecast([
      { period: weekTwo, expectedQuantity: 2 },
      { period: weekOne, expectedQuantity: 3 }
    ]);
    expect(normalized.periods.map((entry) => entry.expectedQuantity)).toEqual([3, 2]);
  });

  it("rejects missing periods, invalid offsets, reversed periods, duplicates and overlaps", () => {
    expect(() => normalizeServiceDemandForecast({
      id: "forecast-empty",
      serviceId,
      basis: bookingBasis,
      periods: []
    })).toThrow(/at least one period/i);

    expect(() => forecast([{
      period: { startAt: "2027-01-04T00:00:00", endAt: "2027-01-05T00:00:00Z" },
      expectedQuantity: 1
    }])).toThrow();

    expect(() => forecast([{
      period: { startAt: "2027-01-05T00:00:00Z", endAt: "2027-01-04T00:00:00Z" },
      expectedQuantity: 1
    }])).toThrow(/later/i);

    expect(() => forecast([
      { period: weekOne, expectedQuantity: 1 },
      { period: weekOne, expectedQuantity: 2 }
    ])).toThrow(/duplicate/i);

    expect(() => forecast([
      { period: weekOne, expectedQuantity: 1 },
      { period: { startAt: "2027-01-10T12:00:00Z", endAt: "2027-01-12T00:00:00Z" }, expectedQuantity: 2 }
    ])).toThrow(/overlapping/i);
  });

  it("enforces quantity ranges, integer measures, precision and configured bounds", () => {
    expect(() => forecast([{
      period: weekOne,
      expectedQuantity: 5,
      minimumQuantity: 6
    }])).toThrow(/minimumQuantity/i);

    expect(() => forecast([{
      period: weekOne,
      expectedQuantity: 1.5
    }])).toThrow(/safe integer/i);

    const timeBasis: ServicePlanningBasis = { kind: "billable-time", unit: "hour" };
    expect(() => createStandaloneServiceDemandForecast({
      id: assertServiceDemandForecastId("time-forecast"),
      serviceId,
      basis: timeBasis,
      periods: [{ period: weekOne, expectedQuantity: 1.23456 }]
    })).toThrow(/decimal places/i);

    expect(() => forecast([{
      period: weekOne,
      expectedQuantity: 1_000_000_001
    }])).toThrow(/maximum/i);

    const aggregateOverflow = Array.from({ length: 1_001 }, (_, index) => {
      const start = new Date(Date.UTC(2027, 0, 1 + index)).toISOString();
      const end = new Date(Date.UTC(2027, 0, 2 + index)).toISOString();
      return {
        period: { startAt: start, endAt: end },
        expectedQuantity: 1_000_000_000
      };
    });
    expect(() => forecast(aggregateOverflow)).toThrow(/aggregate quantity/i);
  });

  it("rejects getters without invoking them", () => {
    let calls = 0;
    const hostilePeriod = Object.defineProperty(
      { startAt: weekOne.startAt, endAt: weekOne.endAt },
      "startAt",
      {
        enumerable: true,
        get() {
          calls += 1;
          return weekOne.startAt;
        }
      }
    );
    expect(() => forecast([{ period: hostilePeriod, expectedQuantity: 1 }])).toThrow();
    expect(calls).toBe(0);
  });

  it("detaches normalized plan data from caller-owned objects", () => {
    const input = {
      period: { ...weekOne },
      expectedQuantity: 8,
      minimumQuantity: 5,
      maximumQuantity: 10
    };
    const normalized = forecast([input]);
    input.expectedQuantity = 999;
    input.period.startAt = "2027-02-01T00:00:00Z";
    expect(normalized.periods[0]?.expectedQuantity).toBe(8);
    expect(normalized.periods[0]?.period.startAt).toBe("2027-01-03T16:00:00.000Z");
  });
});

describe("Phase 8 demand and supply evaluation", () => {
  it("compares the same measure and periods without double-counting commitments", () => {
    const demand = forecast([{
      period: weekOne,
      expectedQuantity: 80,
      minimumQuantity: 70,
      maximumQuantity: 100
    }]);
    const provision = supply([{
      period: weekOne,
      capacityQuantity: 90,
      committedQuantity: 60
    }]);
    const result = evaluateServicePlanning(demand, provision);

    expect(result.expectedDemand).toBe(80);
    expect(result.committed).toBe(60);
    expect(result.projectedDemand).toBe(80);
    expect(result.headroom).toBe(10);
    expect(result.uncoveredDemand).toBe(0);
    expect(result.utilization).toBeCloseTo(80 / 90);
    expect(result.periods[0]?.minimumDemand).toBe(70);
    expect(result.periods[0]?.maximumDemand).toBe(100);
  });

  it("uses existing commitments as a floor and reports over-capacity demand", () => {
    const result = evaluateServicePlanning(
      forecast([{ period: weekOne, expectedQuantity: 80 }]),
      supply([{ period: weekOne, capacityQuantity: 90, committedQuantity: 95 }])
    );
    expect(result.projectedDemand).toBe(95);
    expect(result.headroom).toBe(-5);
    expect(result.uncoveredDemand).toBe(6);
    expect(result.utilization).toBeCloseTo(95 / 90);
  });

  it("aggregates quantities across intervals and handles zero capacity without division by zero", () => {
    const demand = forecast([
      { period: weekOne, expectedQuantity: 4 },
      { period: weekTwo, expectedQuantity: 6 }
    ]);
    const provision = supply([
      { period: weekOne, capacityQuantity: 5, committedQuantity: 2 },
      { period: weekTwo, capacityQuantity: 0, committedQuantity: 1 }
    ]);
    const result = evaluateServicePlanning(demand, provision);
    expect(result.expectedDemand).toBe(10);
    expect(result.capacity).toBe(5);
    expect(result.projectedDemand).toBe(10);
    expect(result.uncoveredDemand).toBe(5);
    expect(result.utilization).toBe(2);
    expect(result.periods[1]?.utilization).toBeNull();
  });

  it("rejects service, measure, unit and period mismatches", () => {
    const demand = forecast([{ period: weekOne, expectedQuantity: 1 }]);
    const wrongService = createStandaloneServiceSupplyPlan({
      id: "other-supply" as never,
      serviceId: assertServiceId("other-service"),
      basis: bookingBasis,
      periods: [{ period: weekOne, capacityQuantity: 2, committedQuantity: 0 }]
    });
    expect(() => evaluateServicePlanning(demand, wrongService)).toThrow(/same service/i);

    const wrongBasis = createStandaloneServiceSupplyPlan({
      id: "participant-supply" as never,
      serviceId,
      basis: { kind: "participants", unit: "participant" },
      periods: [{ period: weekOne, capacityQuantity: 2, committedQuantity: 0 }]
    });
    expect(() => evaluateServicePlanning(demand, wrongBasis)).toThrow(/same planning basis/i);

    const wrongPeriods = supply([{
      period: weekTwo,
      capacityQuantity: 2,
      committedQuantity: 0
    }]);
    expect(() => evaluateServicePlanning(demand, wrongPeriods)).toThrow(/same periods|matching/i);
  });

  it("supports time, participants and rental-period measures without unit conflation", () => {
    const timeBasis: ServicePlanningBasis = { kind: "billable-time", unit: "hour" };
    const timeForecast = createStandaloneServiceDemandForecast({
      id: "time-forecast" as never,
      serviceId,
      basis: timeBasis,
      periods: [{ period: weekOne, expectedQuantity: 10.5 }]
    });
    const timeSupply = createStandaloneServiceSupplyPlan({
      id: assertServiceSupplyPlanId("time-supply"),
      serviceId,
      basis: timeBasis,
      periods: [{ period: weekOne, capacityQuantity: 12, committedQuantity: 4.25 }]
    });
    expect(evaluateServicePlanning(timeForecast, timeSupply).headroom).toBe(1.5);

    const sessionBasis: ServicePlanningBasis = { kind: "sessions", unit: "session" };
    const sessionForecast = createStandaloneServiceDemandForecast({
      id: assertServiceDemandForecastId("session-forecast"),
      serviceId,
      basis: sessionBasis,
      periods: [{ period: weekOne, expectedQuantity: 8 }]
    });
    const sessionSupply = createStandaloneServiceSupplyPlan({
      id: assertServiceSupplyPlanId("session-supply"),
      serviceId,
      basis: sessionBasis,
      periods: [{ period: weekOne, capacityQuantity: 10, committedQuantity: 4 }]
    });
    expect(evaluateServicePlanning(sessionForecast, sessionSupply).headroom).toBe(2);

    const rentalForecast = createStandaloneServiceDemandForecast({
      id: assertServiceDemandForecastId("rental-forecast"),
      serviceId,
      basis: { kind: "rental-periods", unit: "rental-period" },
      periods: [{ period: weekOne, expectedQuantity: 3 }]
    });
    const rentalSupply = createStandaloneServiceSupplyPlan({
      id: assertServiceSupplyPlanId("rental-supply"),
      serviceId,
      basis: { kind: "rental-periods", unit: "rental-period" },
      periods: [{ period: weekOne, capacityQuantity: 4, committedQuantity: 2 }]
    });
    expect(evaluateServicePlanning(rentalForecast, rentalSupply).headroom).toBe(1);
  });

  it("requires a usage meter and unit from the service usage policy", () => {
    const meterId = assertServiceUsageMeterId("api-requests");
    const usagePolicy: ServiceUsagePolicy = {
      meters: [{ id: meterId, name: "API requests", unit: "request" }],
      quotas: []
    };
    const service = createService({
      id: serviceId,
      name: "Usage planning",
      category: "Digital",
      type: "usage-based",
      usagePolicy
    });
    const demand = service.createDemandForecast({
      id: "usage-demand" as never,
      basis: { kind: "usage", meterId, unit: "request" },
      periods: [{ period: weekOne, expectedQuantity: 1_000 }]
    });
    const provision = service.createSupplyPlan({
      id: "usage-supply" as never,
      basis: { kind: "usage", meterId, unit: "request" },
      periods: [{ period: weekOne, capacityQuantity: 1_200, committedQuantity: 800 }]
    });
    expect(service.evaluatePlanning(demand, provision).headroom).toBe(200);

    expect(() => service.createDemandForecast({
      id: "unknown-meter" as never,
      basis: { kind: "usage", meterId: assertServiceUsageMeterId("unknown"), unit: "request" },
      periods: [{ period: weekOne, expectedQuantity: 1 }]
    })).toThrow(/configured by the service usage policy/i);

    expect(() => service.createDemandForecast({
      id: "wrong-unit" as never,
      basis: { kind: "usage", meterId, unit: "byte" },
      periods: [{ period: weekOne, expectedQuantity: 1 }]
    })).toThrow(/match the configured usage meter unit/i);
  });

  it("requires this service's plans when using the service evaluator", () => {
    const service = createService({
      id: serviceId,
      name: "Planner",
      category: "Tests",
      type: "other"
    });
    const demand = forecast([{ period: weekOne, expectedQuantity: 1 }]);
    const provision = supply([{ period: weekOne, capacityQuantity: 2, committedQuantity: 0 }]);
    expect(() => service.evaluatePlanning(demand, provision)).not.toThrow();
    const other = createService({
      id: assertServiceId("different-service"),
      name: "Other",
      category: "Tests",
      type: "other"
    });
    expect(() => other.evaluatePlanning(demand, provision)).toThrow(/this service/i);
  });
});
