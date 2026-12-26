import { describe, expect, it } from "vitest";
import {
  assertServiceId,
  createService,
  evaluateServiceAvailability,
  normalizeServiceAvailability
} from "../../../../src/index.js";
import type {
  ServiceAvailability,
  ServiceAvailabilityEvaluationInput
} from "../../../../src/index.js";

function weeklyAvailability(
  overrides: Partial<ServiceAvailability> = {}
): ServiceAvailability {
  return {
    timeZone: "Asia/Manila",
    weeklyWindows: [
      { id: "monday", weekday: 1, startTime: "09:00", endTime: "17:00" }
    ],
    ...overrides
  };
}

function input(
  overrides: Partial<ServiceAvailabilityEvaluationInput> = {}
): ServiceAvailabilityEvaluationInput {
  return {
    startAt: "2026-12-28T01:00:00Z",
    endAt: "2026-12-28T02:00:00Z",
    asOf: "2026-12-27T00:00:00Z",
    units: 1,
    occupancies: [],
    ...overrides
  };
}

describe("MajikService availability normalization", () => {
  it("normalizes and detaches time-zone-aware windows and constraints", () => {
    const source = {
      timeZone: "Asia/Manila",
      weeklyWindows: [
        { id: "monday", weekday: 1, startTime: "09:00", endTime: "17:00" }
      ],
      duration: { minimumDurationMinutes: 30, defaultDurationMinutes: 60 }
    };
    const normalized = normalizeServiceAvailability(source);
    source.weeklyWindows[0]!.startTime = "01:00";

    expect(normalized.weeklyWindows[0]?.startTime).toBe("09:00");
    expect(normalized.duration?.defaultDurationMinutes).toBe(60);
  });

  it("validates IANA zones, local dates, wall-clock values, overlaps and duration bounds", () => {
    expect(() => normalizeServiceAvailability({
      timeZone: "Mars/Olympus",
      weeklyWindows: []
    })).toThrow(/time-zone/i);

    expect(() => normalizeServiceAvailability({
      timeZone: "Asia/Manila",
      weeklyWindows: [{ id: "bad", weekday: 1, startTime: "9:00", endTime: "17:00" }]
    })).toThrow(/HH:mm/i);

    expect(() => normalizeServiceAvailability({
      timeZone: "Asia/Manila",
      weeklyWindows: [
        { id: "first", weekday: 1, startTime: "09:00", endTime: "12:00" },
        { id: "second", weekday: 1, startTime: "11:00", endTime: "13:00" }
      ]
    })).toThrow(/overlapping/i);

    expect(() => normalizeServiceAvailability({
      timeZone: "Asia/Manila",
      weeklyWindows: [],
      dateOverrides: [{ date: "2027-02-30", mode: "closed" }]
    })).toThrow(/calendar date/i);

    expect(() => normalizeServiceAvailability({
      timeZone: "Asia/Manila",
      weeklyWindows: [],
      duration: { minimumDurationMinutes: 90, maximumDurationMinutes: 30 }
    })).toThrow(/cannot exceed/i);
  });

  it("supports overnight windows without overlap ambiguity", () => {
    const availability = weeklyAvailability({
      weeklyWindows: [
        { id: "monday-night", weekday: 1, startTime: "22:00", endTime: "02:00" }
      ]
    });
    const result = evaluateServiceAvailability(
      availability,
      undefined,
      input({
        startAt: "2026-12-28T15:00:00Z",
        endAt: "2026-12-28T16:00:00Z"
      })
    );
    expect(result.available).toBe(true);
  });
});

describe("MajikService availability evaluation", () => {
  it("requires the full candidate interval to be inside one local operating window", () => {
    const available = evaluateServiceAvailability(weeklyAvailability(), undefined, input());
    expect(available.available).toBe(true);
    expect(available.timeZone).toBe("Asia/Manila");
    expect(available.operatingWindow?.startAt).toBe("2026-12-28T01:00:00.000Z");
    expect(available.issues).toEqual([]);

    const outside = evaluateServiceAvailability(weeklyAvailability(), undefined, input({
      startAt: "2026-12-28T09:00:00Z",
      endAt: "2026-12-28T10:00:00Z"
    }));
    expect(outside.available).toBe(false);
    expect(outside.issues[0]?.code).toBe("outside-operating-hours");
  });

  it("applies date-specific closures and replacement windows", () => {
    const closed = evaluateServiceAvailability(weeklyAvailability({
      dateOverrides: [{ date: "2026-12-28", mode: "closed" }]
    }), undefined, input());
    expect(closed.available).toBe(false);

    const replaced = evaluateServiceAvailability(weeklyAvailability({
      dateOverrides: [{
        date: "2026-12-28",
        mode: "replace",
        windows: [{ id: "special", startTime: "10:00", endTime: "11:00" }]
      }]
    }), undefined, input());
    expect(replaced.available).toBe(false);

    const replacementMatch = evaluateServiceAvailability(weeklyAvailability({
      dateOverrides: [{
        date: "2026-12-28",
        mode: "replace",
        windows: [{ id: "special", startTime: "10:00", endTime: "11:00" }]
      }]
    }), undefined, input({
      startAt: "2026-12-28T02:00:00Z",
      endAt: "2026-12-28T03:00:00Z"
    }));
    expect(replacementMatch.available).toBe(true);
  });

  it("rejects absolute blackout overlap including configured buffers", () => {
    const result = evaluateServiceAvailability(weeklyAvailability({
      blackouts: [{
        id: "maintenance",
        startAt: "2026-12-28T02:05:00Z",
        endAt: "2026-12-28T02:10:00Z",
        reason: "Maintenance"
      }],
      duration: { bufferAfterMinutes: 15 }
    }), undefined, input());
    expect(result.available).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("blackout");
  });

  it("enforces duration, local start increments, notice and booking horizon", () => {
    const availability = weeklyAvailability({
      duration: {
        minimumDurationMinutes: 60,
        maximumDurationMinutes: 120,
        durationIncrementMinutes: 30,
        startTimeIncrementMinutes: 30,
        minimumNoticeMinutes: 60,
        maximumAdvanceDays: 2
      }
    });
    const tooSoon = evaluateServiceAvailability(availability, undefined, input({
      asOf: "2026-12-28T00:30:00Z"
    }));
    expect(tooSoon.available).toBe(false);
    expect(tooSoon.issues.map((issue) => issue.code)).toContain("minimum-notice");

    const tooFar = evaluateServiceAvailability(availability, undefined, input({
      startAt: "2027-01-04T01:00:00Z",
      endAt: "2027-01-04T02:00:00Z"
    }));
    expect(tooFar.issues.map((issue) => issue.code)).toContain("maximum-advance");

    const misaligned = evaluateServiceAvailability(availability, undefined, input({
      startAt: "2026-12-28T01:15:00Z",
      endAt: "2026-12-28T02:00:00Z"
    }));
    expect(misaligned.issues.map((issue) => issue.code)).toContain("start-time-increment");
    expect(misaligned.issues.map((issue) => issue.code)).toContain("minimum-duration");
  });

  it("handles daylight-saving gaps and repeated local wall-clock times deterministically", () => {
    const spring = evaluateServiceAvailability({
      timeZone: "America/New_York",
      weeklyWindows: [
        { id: "sunday", weekday: 7, startTime: "02:30", endTime: "04:00" }
      ]
    }, undefined, input({
      startAt: "2027-03-14T07:30:00Z",
      endAt: "2027-03-14T08:00:00Z",
      asOf: "2027-03-13T00:00:00Z"
    }));
    expect(spring.available).toBe(true);
    expect(spring.operatingWindow?.startAt).toBe("2027-03-14T07:30:00.000Z");

    const autumn = evaluateServiceAvailability({
      timeZone: "America/New_York",
      weeklyWindows: [
        { id: "sunday", weekday: 7, startTime: "01:30", endTime: "02:30" }
      ]
    }, undefined, input({
      startAt: "2027-11-07T05:30:00Z",
      endAt: "2027-11-07T07:30:00Z",
      asOf: "2027-11-06T00:00:00Z"
    }));
    expect(autumn.available).toBe(true);
    expect(autumn.operatingWindow?.startAt).toBe("2027-11-07T05:30:00.000Z");
    expect(autumn.operatingWindow?.endAt).toBe("2027-11-07T07:30:00.000Z");
  });

  it("rejects candidate intervals that begin before the supplied evaluation time", () => {
    const result = evaluateServiceAvailability(weeklyAvailability(), undefined, input({
      asOf: "2026-12-28T01:30:00Z"
    }));
    expect(result.available).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("start-in-past");
  });

  it("does not invoke getters while reading evaluation input snapshots", () => {
    let getterCalls = 0;
    const unsafe = Object.defineProperty(input(), "startAt", {
      enumerable: true,
      get() {
        getterCalls += 1;
        return "2026-12-28T01:00:00Z";
      }
    });
    expect(() => evaluateServiceAvailability(weeklyAvailability(), undefined, unsafe)).toThrow();
    expect(getterCalls).toBe(0);
  });

  it("integrates service configuration and keeps invalid replacements atomic", () => {
    const service = createService({
      id: assertServiceId("availability-service"),
      name: "Availability Service",
      category: "Appointments",
      type: "appointment",
      availability: weeklyAvailability(),
      capacity: { maximumConcurrentBookings: 1 }
    });
    expect(service.evaluateAvailability(input()).available).toBe(true);

    const timestamp = service.last_update;
    const previousAvailability = service.metadata.availability;
    expect(() => service.setAvailability({
      timeZone: "Invalid/Zone",
      weeklyWindows: []
    })).toThrow();
    expect(service.metadata.availability).toBe(previousAvailability);
    expect(service.last_update).toBe(timestamp);

    service.setCapacity({ maximumConcurrentBookings: 2 });
    expect(service.metadata.capacity?.maximumConcurrentBookings).toBe(2);
  });

  it("keeps services without availability valid and fails evaluation explicitly", () => {
    const service = createService({
      id: assertServiceId("no-availability"),
      name: "Custom Service",
      category: "Services",
      type: "other"
    });
    expect(() => service.evaluateAvailability(input())).toThrow(/availability policy/i);
    expect(service.validateSelf().valid).toBe(true);
  });
});
