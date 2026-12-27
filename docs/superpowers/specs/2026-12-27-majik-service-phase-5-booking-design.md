# MajikService Phase 5 — Standalone Booking Design

## Status and objective

Phase 5 introduces standalone, service-linked booking records. A booking has its own caller-supplied identity, schedule, participant and resource references, policy snapshot, optional price-quote snapshot and validated lifecycle. It is not a MajikSKU and is never embedded as an unbounded collection inside service metadata.

This design extends the service-owned policy/evaluation foundation from Phase 4 while preserving the infrastructure boundary: the SDK validates records and evaluates explicitly supplied snapshots; the consuming application persists bookings, coordinates concurrent writes and owns customer/resource directories.

## Domain boundaries

- MajikService owns optional booking policy configuration and creates a booking associated with its own service ID.
- ServiceBooking is a standalone operational record with its own branded ServiceBookingId.
- Participant and resource values are opaque caller-owned references. They do not become customer, staff, room, device or asset records.
- Group bookings declare a participant count separately from the bounded participant reference list. The participant count is the number of service capacity units consumed by the booking.
- A booking captures its policy and optional quote when it is created. Later service pricing or policy changes must not mutate an existing booking snapshot.
- Booking state and lifecycle timestamps are updated only through explicit methods with caller-supplied instants.
- The service availability or capacity evaluator consumes a caller-supplied occupancy/resource snapshot before the service factory returns a booking. Capacity-only configurations are evaluated even when no weekly operating calendar is defined. That result is only a decision about that snapshot, not a reservation.

## Identity and input safety

ServiceBookingId is a branded string. It must be non-empty, trimmed and within the shared MajikSKU ID limit. The SDK never creates a booking ID.

Every public booking input is normalized through bounded data cloning and own-data-descriptor checks. Unknown fields, getters, cycles, sparse arrays, symbols, unsupported prototypes, invalid instants, unsupported IANA time zones, duplicate references and oversized collections are rejected. No getter is invoked intentionally. JavaScript Proxy traps remain an inherent limitation of structural introspection and are documented in the repository security guidance.

Participant references and resource references are opaque strings. Participant details are bounded JSON-compatible attributes; resource allocations contain a reference, abstract resource-class key and positive integer units.

## Booking policy

A service may define an optional bookingPolicy. The policy is normalized and copied into each new booking. The captured policy controls:
- whether temporary holds are accepted;
- maximum hold duration;
- minimum and maximum participant counts;
- whether cancellation is allowed and its minimum notice period;
- whether rescheduling is allowed and its minimum notice period.

Default behavior is conservative: holds are disabled, cancellation and rescheduling are enabled, and no advance notice is required. Limits are explicit and bounded. Policy evaluation receives the current schedule and an explicit asOf timestamp; it never reads the system clock.

A policy snapshot is immutable from the caller's perspective. Changing the service policy only affects subsequently created bookings.

## Schedule, participants, resources and price snapshot

A schedule contains offset-aware startAt and endAt instants plus an explicit IANA timeZone. The end must be later than the start. Rescheduling requires a future start relative to the explicit transition time.

Participant references are unique within a booking. The declared participant count is bounded and constrained by the captured policy; the listed participant details may be a subset of that count. Resource references are unique within the booking and have a bounded class key and positive integer units.

The optional pricingSnapshot is the complete MajikMoney quote captured for the booking. It retains live MajikMoney values in memory and is detached from caller-owned objects. Serialization projects every amount to the canonical Money DTO: integer minor-unit string plus currency code. Parsing reconstructs each value through MajikMoney. The quote snapshot is not recalculated when service pricing changes, and its component lines and totals must reconcile.

## Lifecycle

Supported statuses:
- held: awaiting confirmation until an explicit hold deadline;
- pending: created without a temporary hold;
- confirmed: accepted and confirmed;
- completed: confirmed and past its scheduled end;
- cancelled: cancelled subject to the captured cancellation policy;
- expired: a held booking whose deadline has elapsed.

Transitions require explicit timestamps and cannot move the booking's update time backwards:
- confirm(asOf): pending or unexpired held → confirmed;
- cancel({ asOf, reason? }): held, pending or confirmed → cancelled, subject to policy and hold expiry;
- reschedule({ schedule, asOf }): held, pending or confirmed → same active status with a new future schedule, subject to policy and hold expiry;
- expire(asOf): held → expired at or after its deadline;
- complete(asOf): confirmed → completed at or after the scheduled end.

Terminal statuses do not transition again. Lifecycle timestamps must be valid offset-aware instants and cannot precede creation. A held booking needs a valid expiry within the captured hold duration. The SDK does not silently expire holds based on the current time; the caller invokes expire(asOf).

## Versioned booking protocol

Bookings have a standalone V1 envelope with schemaVersion: 1, __type: "ServiceBooking" and __object: "json". It is independent of MajikSKU's base schema version because a booking is not a SKU.

The V1 parser accepts JSON text or a plain data object, applies a byte limit to text input, rejects unknown root/nested fields and unsupported versions, validates every nested value and reconciles the Money quote, then reconstructs Money DTOs through MajikMoney. The protocol is round-trippable using serializeServiceBooking and parseServiceBooking. Legacy MajikService 1.x data is not accepted.

## Public API

- assertServiceBookingId, isServiceBookingId, ServiceBookingId
- ServiceBookingStatus, MAJIK_SERVICE_BOOKING_SCHEMA_VERSION, MAJIK_SERVICE_BOOKING_LIMITS
- normalizeServiceBookingPolicy, evaluateServiceBookingPolicy
- ServiceBooking, createServiceBooking, normalizeServiceBookingPriceSnapshot
- serializeServiceBooking, parseServiceBooking
- MajikService.setBookingPolicy(policy)
- MajikService.createBooking(input)

## Explicit non-goals

Phase 5 does not implement persistence, transactional reservations, distributed locks, optimistic concurrency, idempotency, payment processing, notifications, customer records, resource directories, audit event storage, booking search or a hosted calendar. Availability checks are only as current as the explicit occupancy/resource snapshot supplied by the caller. Applications must re-check and enforce availability within their own transactional write boundary.
