/** Stable protocol version for standalone ServiceBooking envelopes. */
export const MAJIK_SERVICE_BOOKING_SCHEMA_VERSION = 1 as const;

/** Booking lifecycle values. */
export const ServiceBookingStatus = Object.freeze({
  HELD: "held",
  PENDING: "pending",
  CONFIRMED: "confirmed",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  EXPIRED: "expired"
} as const);

/** Bounded collections and values accepted by the booking domain. */
export const MAJIK_SERVICE_BOOKING_LIMITS = Object.freeze({
  participants: 500,
  resources: 100,
  participantCount: 10_000,
  referenceLength: 128,
  roleLength: 64,
  classKeyLength: 128,
  cancellationReasonLength: 256,
  holdDurationMinutes: 10_080,
  noticeMinutes: 525_600,
  scheduleTimeZoneLength: 128,
  quoteLines: 1_000,
  moneyAmountDigits: 128,
  protocolBytes: 1_048_576
} as const);

/** Type of supported booking lifecycle states. */
export type ServiceBookingStatus = (typeof ServiceBookingStatus)[keyof typeof ServiceBookingStatus];
