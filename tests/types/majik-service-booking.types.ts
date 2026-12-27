import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceBookingId,
  assertServiceId,
  createService,
  createServiceBooking,
  evaluateServiceBookingPolicy,
  parseServiceBooking,
  ServiceBookingStatus,
  serializeServiceBooking
} from "../../src/index.js";
import type {
  ServiceBooking,
  ServiceBookingId,
  ServiceBookingInit,
  ServiceBookingJSON,
  ServiceBookingPolicy,
  ServiceBookingSchedule,
  ServiceBookingStatus as BookingStatus,
  ServiceBookingPriceSnapshot
} from "../../src/index.js";

const bookingId: ServiceBookingId = assertServiceBookingId("type-booking-001");
const serviceId = assertServiceId("type-service-001");
const schedule: ServiceBookingSchedule = {
  startAt: "2027-01-05T02:00:00.000Z",
  endAt: "2027-01-05T03:00:00.000Z",
  timeZone: "Asia/Manila"
};
const policy: ServiceBookingPolicy = {
  allowHolds: true,
  holdDurationMinutes: 15,
  minimumParticipants: 1,
  maximumParticipants: 12,
  allowCancellation: true,
  cancellationNoticeMinutes: 60,
  allowRescheduling: true,
  rescheduleNoticeMinutes: 30
};
const init: ServiceBookingInit = {
  id: bookingId,
  serviceId,
  schedule,
  participantCount: 4,
  participants: [{ reference: "organizer-001", role: "organizer", attributes: { vip: true } }],
  resources: [{ reference: "room-001", classKey: "room", units: 1 }],
  policySnapshot: policy,
  createdAt: "2026-12-27T00:00:00.000Z"
};
const booking: ServiceBooking = createServiceBooking(init);
const wire: ServiceBookingJSON = serializeServiceBooking(booking);
const restored: ServiceBooking = parseServiceBooking(wire);
const bookingStatus: BookingStatus = ServiceBookingStatus.PENDING;
booking.confirm("2026-12-27T00:01:00.000Z");
booking.reschedule({
  schedule: { ...schedule, startAt: "2027-01-06T02:00:00.000Z", endAt: "2027-01-06T03:00:00.000Z" },
  asOf: "2026-12-27T00:02:00.000Z"
});

const policyDecision = evaluateServiceBookingPolicy(policy, {
  action: "cancel",
  schedule,
  asOf: "2026-12-27T00:00:00.000Z"
});

const service = createService({
  id: serviceId,
  name: "Booking Service",
  category: "Tests",
  type: "appointment",
  bookingPolicy: policy
});
const serviceBooking = service.createBooking({
  id: assertServiceBookingId("service-created-booking"),
  schedule,
  createdAt: "2026-12-27T00:00:00.000Z",
  pricingSnapshot: {
    currency: "PHP",
    lines: [],
    serviceSubtotal: MajikMoney.fromMajor(0, "PHP"),
    discountTotal: MajikMoney.fromMajor(0, "PHP"),
    surchargeTotal: MajikMoney.fromMajor(0, "PHP"),
    serviceTotal: MajikMoney.fromMajor(0, "PHP"),
    taxTotal: MajikMoney.fromMajor(0, "PHP"),
    depositTotal: MajikMoney.fromMajor(0, "PHP"),
    refundableDepositTotal: MajikMoney.fromMajor(0, "PHP"),
    nonRefundableDepositTotal: MajikMoney.fromMajor(0, "PHP"),
    total: MajikMoney.fromMajor(0, "PHP")
  }
});
const capturedQuote: ServiceBookingPriceSnapshot | undefined = serviceBooking.pricingSnapshot;

// @ts-expect-error Booking IDs must be caller-supplied branded identifiers.
createServiceBooking({ ...init, id: "unbranded-booking-id" });

// @ts-expect-error Service references must use the branded ServiceId.
createServiceBooking({ ...init, serviceId: "unbranded-service-id" });

// @ts-expect-error Booking schedules require an explicit time zone.
const invalidSchedule: ServiceBookingSchedule = { startAt: schedule.startAt, endAt: schedule.endAt };

// @ts-expect-error Participant references are opaque required values.
const invalidParticipant: ServiceBookingInit["participants"] = [{ role: "attendee" }];

void restored;
void bookingStatus;
void policyDecision;
void capturedQuote;
void invalidSchedule;
void invalidParticipant;
void serviceBooking;
