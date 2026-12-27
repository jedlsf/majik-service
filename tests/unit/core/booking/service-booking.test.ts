import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import {
  ServiceBookingStatus,
  assertServiceBookingId,
  assertServiceId,
  createService,
  createServiceBooking,
  evaluateServiceBookingPolicy,
  normalizeServiceBookingPolicy,
  parseServiceBooking,
  serializeServiceBooking
} from "../../../../src/index.js";
import type { ServiceBookingInit } from "../../../../src/index.js";

const createdAt = "2026-12-27T00:00:00.000Z";
const schedule = {
  startAt: "2027-01-05T02:00:00.000Z",
  endAt: "2027-01-05T03:00:00.000Z",
  timeZone: "Asia/Manila"
} as const;

function quote() {
  const service = createService({
    id: assertServiceId("booking-quote-service"),
    name: "Booking Quote",
    category: "Tests",
    type: "appointment",
    pricing: {
      currency: "PHP",
      components: [
        { id: "base", name: "Base fee", kind: "fixed", amount: MajikMoney.fromMajor(500, "PHP") }
      ]
    }
  });
  return service.getPriceQuote({});
}

function createBooking(overrides: Partial<ServiceBookingInit> = {}) {
  const init: ServiceBookingInit = {
    id: assertServiceBookingId("booking-001"),
    serviceId: assertServiceId("service-001"),
    schedule,
    participantCount: 2,
    participants: [
      { reference: "customer-001", role: "organizer" },
      { reference: "customer-002", role: "attendee" }
    ],
    resources: [{ reference: "room-001", classKey: "room", units: 1 }],
    pricingSnapshot: quote(),
    policySnapshot: { allowHolds: true, holdDurationMinutes: 15 },
    createdAt
  };
  return createServiceBooking({ ...init, ...overrides });
}

describe("MajikService Phase 5 booking domain", () => {
  it("creates caller-identified standalone group bookings with opaque references", () => {
    const booking = createBooking();
    expect(booking.id).toBe("booking-001");
    expect(booking.serviceId).toBe("service-001");
    expect(booking.status).toBe(ServiceBookingStatus.PENDING);
    expect(booking.participantCount).toBe(2);
    expect(booking.participants.map((participant) => participant.reference)).toEqual([
      "customer-001", "customer-002"
    ]);
    expect(booking.resources[0]).toEqual({
      reference: "room-001", classKey: "room", units: 1
    });
    expect(booking.pricingSnapshot?.total.toMinorString()).toBe("50000");
  });

  it("detaches participant, resource, schedule, policy and quote snapshots", () => {
    const participants = [{ reference: "member-001", attributes: { tier: "gold" } }];
    const resources = [{ reference: "room-002", classKey: "room", units: 1 }];
    const booking = createBooking({
      participants,
      resources,
      participantCount: 1,
      schedule: { ...schedule },
      policySnapshot: { maximumParticipants: 4 }
    });
    participants[0]!.attributes!.tier = "changed";
    resources[0]!.units = 9;
    expect(booking.participants[0]?.attributes?.tier).toBe("gold");
    expect(booking.resources[0]?.units).toBe(1);
    const exposed = booking.participants as unknown as { reference: string }[];
    exposed[0]!.reference = "mutated";
    expect(booking.participants[0]?.reference).toBe("member-001");
  });

  it("enforces participant bounds, unique references and bounded resource allocations", () => {
    expect(() => createBooking({
      participantCount: 1,
      policySnapshot: { minimumParticipants: 2 }
    })).toThrow(/participantCount/i);
    expect(() => createBooking({
      participants: [{ reference: "same" }, { reference: "same" }]
    })).toThrow(/duplicate/i);
    expect(() => createBooking({
      resources: [{ reference: "room", classKey: "room", units: 0 }]
    })).toThrow(/positive safe integer/i);
  });

  it("confirms a pending booking and an unexpired hold with explicit time", () => {
    const pending = createBooking();
    pending.confirm("2026-12-27T00:01:00.000Z");
    expect(pending.status).toBe(ServiceBookingStatus.CONFIRMED);
    expect(pending.confirmedAt).toBe("2026-12-27T00:01:00.000Z");

    const held = createBooking({
      status: ServiceBookingStatus.HELD,
      holdExpiresAt: "2026-12-27T00:15:00.000Z"
    });
    held.confirm("2026-12-27T00:14:59.000Z");
    expect(held.status).toBe(ServiceBookingStatus.CONFIRMED);
  });

  it("requires holds to be enabled and bounds hold expiry", () => {
    expect(() => createBooking({
      status: ServiceBookingStatus.HELD,
      holdExpiresAt: "2026-12-27T00:15:00.000Z",
      policySnapshot: { allowHolds: false }
    })).toThrow(/not allowed/i);
    expect(() => createBooking({
      status: ServiceBookingStatus.HELD,
      holdExpiresAt: "2026-12-27T00:20:00.000Z",
      policySnapshot: { allowHolds: true, holdDurationMinutes: 15 }
    })).toThrow(/within the captured hold duration/i);
  });

  it("expires holds only at or after their deadline and rejects late confirmation", () => {
    const booking = createBooking({
      status: ServiceBookingStatus.HELD,
      holdExpiresAt: "2026-12-27T00:15:00.000Z"
    });
    expect(() => booking.expire("2026-12-27T00:14:59.000Z")).toThrow(/before its deadline/i);
    booking.expire("2026-12-27T00:15:00.000Z");
    expect(booking.status).toBe(ServiceBookingStatus.EXPIRED);
    expect(() => booking.confirm("2026-12-27T00:16:00.000Z")).toThrow(/Only pending bookings/i);

    const late = createBooking({
      status: ServiceBookingStatus.HELD,
      holdExpiresAt: "2026-12-27T00:15:00.000Z"
    });
    expect(() => late.confirm("2026-12-27T00:15:00.000Z")).toThrow(/hold has expired/i);
  });

  it("enforces cancellation/reschedule policy cutoffs and preserves captured snapshots", () => {
    const booking = createBooking({
      policySnapshot: {
        cancellationNoticeMinutes: 60,
        rescheduleNoticeMinutes: 30
      }
    });
    expect(() => booking.cancel({ asOf: "2027-01-05T01:30:00.000Z" })).toThrow(/cancellation notice window/i);
    expect(() => booking.reschedule({
      schedule: { ...schedule, startAt: "2027-01-06T02:00:00.000Z", endAt: "2027-01-06T03:00:00.000Z" },
      asOf: "2027-01-05T01:45:00.000Z"
    })).toThrow(/rescheduling notice window/i);

    const originalTotal = booking.pricingSnapshot?.total.toMinorString();
    booking.reschedule({
      schedule: { ...schedule, startAt: "2027-01-06T02:00:00.000Z", endAt: "2027-01-06T03:00:00.000Z" },
      asOf: "2027-01-04T12:00:00.000Z"
    });
    expect(booking.schedule.startAt).toBe("2027-01-06T02:00:00.000Z");
    expect(booking.pricingSnapshot?.total.toMinorString()).toBe(originalTotal);
    booking.cancel({ asOf: "2027-01-04T12:01:00.000Z", reason: "Customer requested cancellation" });
    expect(booking.status).toBe(ServiceBookingStatus.CANCELLED);
  });

  it("completes only confirmed bookings after their scheduled end", () => {
    const booking = createBooking();
    expect(() => booking.complete("2027-01-05T02:30:00.000Z")).toThrow(/Only confirmed/i);
    booking.confirm("2026-12-27T00:01:00.000Z");
    expect(() => booking.complete("2027-01-05T02:59:59.000Z")).toThrow(/before its scheduled end/i);
    booking.complete("2027-01-05T03:00:00.000Z");
    expect(booking.status).toBe(ServiceBookingStatus.COMPLETED);
  });

  it("never moves lifecycle timestamps backwards", () => {
    const booking = createBooking();
    booking.confirm("2026-12-27T00:01:00.000Z");
    expect(() => booking.cancel({ asOf: "2026-12-27T00:00:59.000Z" })).toThrow(/move time backwards/i);
  });

  it("rejects contradictory imported lifecycle timestamps", () => {
    expect(() => createBooking({
      status: ServiceBookingStatus.PENDING,
      confirmedAt: createdAt,
      updatedAt: createdAt
    })).toThrow(/active unconfirmed booking/i);

    expect(() => createBooking({
      status: ServiceBookingStatus.CANCELLED,
      confirmedAt: "2026-12-27T00:01:00.000Z",
      cancelledAt: "2026-12-27T00:00:30.000Z",
      updatedAt: "2026-12-27T00:01:00.000Z"
    })).toThrow(/cancelledAt cannot precede confirmedAt/i);

    expect(() => createBooking({
      status: ServiceBookingStatus.COMPLETED,
      confirmedAt: createdAt,
      completedAt: "2027-01-05T02:59:00.000Z",
      updatedAt: "2027-01-05T02:59:00.000Z"
    })).toThrow(/scheduled end/i);
  });

  it("evaluates policies deterministically from an explicit time", () => {
    const policy = normalizeServiceBookingPolicy({
      allowCancellation: false,
      allowRescheduling: true,
      rescheduleNoticeMinutes: 120
    });
    expect(evaluateServiceBookingPolicy(policy, {
      action: "cancel", schedule, asOf: createdAt
    }).allowed).toBe(false);
    expect(evaluateServiceBookingPolicy(policy, {
      action: "reschedule", schedule, asOf: "2027-01-05T00:30:00.000Z"
    }).allowed).toBe(false);
  });

  it("serializes and restores the V1 protocol, including canonical Money DTOs", () => {
    const booking = createBooking();
    const dto = serializeServiceBooking(booking);
    expect(dto.schemaVersion).toBe(1);
    expect(dto.__type).toBe("ServiceBooking");
    expect(dto.pricingSnapshot?.total).toEqual({
      __type: "MajikMoney", amount: "50000", currency: "PHP"
    });
    const restored = parseServiceBooking(JSON.stringify(dto));
    expect(restored).toBeInstanceOf(Object);
    expect(restored.toJSON()).toEqual(dto);
    expect(restored.pricingSnapshot?.total).toBeInstanceOf(MajikMoney);
    expect(restored.pricingSnapshot?.total.toMinorString()).toBe("50000");
  });

  it("rejects unknown fields, unsupported versions, malformed Money and oversized JSON", () => {
    const dto = createBooking().toJSON();
    expect(() => parseServiceBooking({ ...dto, extra: true })).toThrow(/unsupported field/i);
    expect(() => parseServiceBooking({ ...dto, schemaVersion: 2 })).toThrow(/Unsupported ServiceBooking schema/i);
    const broken = {
      ...dto,
      pricingSnapshot: {
        ...dto.pricingSnapshot!,
        total: { __type: "MajikMoney", amount: "1.5", currency: "PHP" }
      }
    };
    expect(() => parseServiceBooking(broken)).toThrow(/canonical integer string/i);

    const inconsistent = {
      ...dto,
      pricingSnapshot: {
        ...dto.pricingSnapshot!,
        total: { ...dto.pricingSnapshot!.total, amount: "1" }
      }
    };
    expect(() => parseServiceBooking(inconsistent)).toThrow(/does not reconcile/i);
    const inconsistentDeposit = {
      ...dto,
      pricingSnapshot: {
        ...dto.pricingSnapshot!,
        refundableDepositTotal: { ...dto.pricingSnapshot!.refundableDepositTotal, amount: "1" }
      }
    };
    expect(() => parseServiceBooking(inconsistentDeposit)).toThrow(/refundable and non-refundable deposit lines/i);
    expect(() => parseServiceBooking(" ".repeat(1_048_577))).toThrow(/byte limit/i);
    expect(() => parseServiceBooking(JSON.stringify("é".repeat(524_288))))
      .toThrow(/byte limit/i);
  });

  it("rejects duplicate JSON keys and oversized Money DTO strings", () => {
    const dto = createBooking().toJSON();
    const duplicateText = JSON.stringify(dto).replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1');
    expect(() => parseServiceBooking(duplicateText)).toThrow(/duplicate object key/i);
    const oversized = JSON.parse(JSON.stringify(dto)) as { pricingSnapshot: { total: { amount: string } } };
    oversized.pricingSnapshot.total.amount = "9".repeat(129);
    expect(() => parseServiceBooking(oversized)).toThrow(/bounded canonical integer/i);
  });

  it("uses a canonical serializer and rejects subclass and own-method hijacks", () => {
    const booking = createBooking();
    expect(Object.isExtensible(booking)).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(booking, "state")).toBe(false);
    expect(Reflect.set(booking, "state", { status: ServiceBookingStatus.CANCELLED })).toBe(false);
    expect(booking.status).toBe(ServiceBookingStatus.PENDING);
    expect(() => Object.defineProperty(booking, "toJSON", {
      configurable: true,
      value: () => ({ schemaVersion: 999, __type: "attacker" })
    })).toThrow();
    expect(serializeServiceBooking(booking).schemaVersion).toBe(1);
    const subclassPrototype = Object.create(Object.getPrototypeOf(booking)) as object;
    const subclassLike = Object.create(subclassPrototype) as typeof booking;
    expect(subclassLike).toBeInstanceOf(Object.getPrototypeOf(booking).constructor);
    expect(() => serializeServiceBooking(subclassLike)).toThrow(/direct ServiceBooking instance/i);
  });

  it("rejects malformed inputs without invoking getters", () => {
    let calls = 0;
    const init = {
      id: assertServiceBookingId("getter-booking"),
      serviceId: assertServiceId("service-001"),
      schedule,
      createdAt
    };
    Object.defineProperty(init, "createdAt", {
      enumerable: true,
      get() { calls += 1; return createdAt; }
    });
    expect(() => createServiceBooking(init as never)).toThrow();
    expect(calls).toBe(0);
    expect(() => createBooking({
      schedule: { startAt: "2027-01-05T02:00:00Z", endAt: "2027-01-05T01:00:00Z", timeZone: "Asia/Manila" }
    })).toThrow(/later than startAt/i);
  });

  it("creates bookings through MajikService and requires current availability snapshots", () => {
    const service = createService({
      id: assertServiceId("bookable-service"),
      name: "Bookable Workshop",
      category: "Events",
      type: "event",
      bookingPolicy: { maximumParticipants: 20 },
      availability: {
        timeZone: "Asia/Manila",
        weeklyWindows: [{ id: "monday", weekday: 1, startTime: "09:00", endTime: "17:00" }]
      },
      capacity: { maximumConcurrentBookings: 3 }
    });
    const input = {
      id: assertServiceBookingId("workshop-booking"),
      schedule: {
        startAt: "2027-01-04T01:00:00.000Z",
        endAt: "2027-01-04T02:00:00.000Z",
        timeZone: "Asia/Manila"
      },
      createdAt,
      participantCount: 4
    };
    expect(() => service.createBooking(input)).toThrow(/availabilitySnapshot is required/i);
    const booking = service.createBooking({
      ...input,
      availabilitySnapshot: { occupancies: [] }
    });
    expect(booking.serviceId).toBe(service.id);
    expect(booking.policySnapshot.maximumParticipants).toBe(20);
    expect(() => service.createBooking({ ...input, policySnapshot: { allowCancellation: false } } as never)).toThrow(/unsupported field/i);
  });

  it("enforces standalone service capacity even when no availability calendar is configured", () => {
    const service = createService({
      id: assertServiceId("capacity-only-service"),
      name: "Capacity Only Workshop",
      category: "Events",
      type: "event",
      capacity: { maximumConcurrentBookings: 1 }
    });
    const input = {
      id: assertServiceBookingId("capacity-only-booking"),
      schedule: {
        startAt: "2027-01-04T01:00:00.000Z",
        endAt: "2027-01-04T02:00:00.000Z",
        timeZone: "Asia/Manila"
      },
      createdAt,
      availabilitySnapshot: {
        occupancies: [{
          reference: "existing",
          startAt: "2027-01-04T01:00:00.000Z",
          endAt: "2027-01-04T02:00:00.000Z",
          units: 1
        }]
      }
    };
    expect(() => service.createBooking({
      id: input.id,
      schedule: input.schedule,
      createdAt
    } as never)).toThrow(/availabilitySnapshot is required/i);
    expect(() => service.createBooking({ ...input, availabilitySnapshot: undefined } as never))
      .toThrow(/availabilitySnapshot is required/i);
    expect(() => service.createBooking(input)).toThrow(/Booking is unavailable/i);
  });

  it("rejects service booking creation when the supplied capacity snapshot is full", () => {
    const service = createService({
      id: assertServiceId("full-service"),
      name: "Full Workshop",
      category: "Events",
      type: "event",
      availability: {
        timeZone: "Asia/Manila",
        weeklyWindows: [{ id: "monday", weekday: 1, startTime: "09:00", endTime: "17:00" }]
      },
      capacity: { maximumConcurrentBookings: 1 }
    });
    expect(() => service.createBooking({
      id: assertServiceBookingId("blocked-booking"),
      schedule: {
        startAt: "2027-01-04T01:00:00.000Z",
        endAt: "2027-01-04T02:00:00.000Z",
        timeZone: "Asia/Manila"
      },
      createdAt,
      availabilitySnapshot: {
        occupancies: [{
          reference: "existing",
          startAt: "2027-01-04T01:00:00.000Z",
          endAt: "2027-01-04T02:00:00.000Z",
          units: 1
        }]
      }
    })).toThrow(/Booking is unavailable/i);
  });
});
