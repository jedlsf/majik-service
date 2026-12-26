# MajikService Phase 4 — Availability and Capacity Design

## Status

Implementation design for the consolidated Phase 4 availability and capacity work. This phase adds service-owned policies and pure evaluation functions. It does not implement bookings or resource inventory; those remain separate roadmap/application concerns.

## Goals

- Represent recurring service operating hours in an explicit IANA time zone.
- Support local-date closures and replacement windows, plus absolute blackout intervals.
- Validate duration, start-time increment, lead-time, booking-horizon and buffer constraints.
- Represent service-wide concurrency limits and abstract resource-class requirements.
- Evaluate a candidate interval against explicitly supplied booking/hold and resource-capacity snapshots.
- Integrate optional availability and capacity policies into the MajikService metadata, factory, validator and public facade.
- Keep all evaluation bounded, deterministic and side-effect-free.

## Non-goals

- Booking creation, reservation holds, lifecycle, persistence or synchronization.
- Calendar provider integrations, notifications or reminders.
- Customer, employee, asset, room or resource directories.
- Distributed locks, transactions, atomic reservation, race prevention or concurrency guarantees.
- Automatic suggestion of alternative time slots.
- Date recurrence beyond weekly local operating windows and explicit date overrides.
- Pricing, costing, payment or money calculations.
- Time-zone database shipping; the runtime IANA Intl implementation is used.

## Domain model

### Service availability

A service may optionally own a ServiceAvailability configuration:

- timeZone: required IANA zone identifier.
- weeklyWindows: local HH:mm intervals keyed by ISO weekday (Monday = 1, Sunday = 7).
- dateOverrides: optional local dates in YYYY-MM-DD, either closed or replace.
- blackouts: optional absolute intervals with an explicit UTC offset and optional bounded reason.
- duration: optional duration, start increment, notice, horizon and pre/post buffer policy.

A local window whose end time is earlier than its start time crosses midnight into the following local date. Equal start/end times are rejected rather than interpreted as an implicit 24-hour window. Empty weekly windows are valid and mean no recurring availability.

Date overrides replace the weekly windows anchored on their local start date. A closure does not erase a prior date's overnight window that legitimately extends into the override date.

### Time and daylight-saving rules

All schedule wall-clock rules are interpreted in the configured IANA time zone. Candidate intervals, blackouts and occupancies are absolute ISO-8601 instants with an explicit UTC offset. Candidate start and end align to whole minutes.

DST resolution is explicit and deterministic:

- During a repeated fall-back wall-clock time, an opening boundary resolves to the earlier instant and a closing boundary resolves to the later instant.
- A nonexistent spring-forward boundary moves forward by the size of the DST gap, preserving its minute position.
- Duration is measured as elapsed real minutes between instants, not as wall-clock label subtraction.

This resolution behavior is part of the Phase 4 contract and must be covered with transition tests.

### Duration policy

Optional duration constraints include minimum, maximum and default duration; duration increment; local start-time increment; minimum notice; maximum advance days; and buffers before and after the interval.

maximumAdvanceDays is an elapsed 24-hour horizon from the supplied asOf instant. No function reads the system clock: callers provide asOf explicitly. A candidate whose start is earlier than asOf is reported as unavailable.

Buffers affect blackout and capacity overlap checks. The advertised operating window only needs to contain the actual service interval, not the surrounding buffer.

### Capacity plan

A service may optionally own a ServiceCapacityPlan:

- Minimum and maximum service units per requested booking.
- Maximum concurrent booking records.
- Maximum concurrent service units.
- Abstract resource requirements, each with a stable caller-defined key and integer units consumed per service unit.

A resource key is a category/class label, not a resource entity. For example, room may represent a caller-managed pool of rooms, not an actual room record.

### Evaluation snapshots

Availability evaluation requires explicit candidate start/end, asOf, positive service units and an occupancy array (including [] when there are no existing bookings or holds).

Capacity evaluation uses half-open intervals: [start, end). Adjacent intervals therefore do not overlap unless configured buffers make them overlap.

Every overlapping occupancy must include resource usage for all resource classes configured by the service. Each required class must have an explicit capacity snapshot in the input. The evaluator rejects incomplete resource snapshots rather than assuming a missing quantity is zero.

Results include schedule issues, capacity issues, concurrent counts, remaining concurrency and per-resource capacity calculations. They describe only the supplied snapshot at the time the caller assembled it.

## Public API

Service metadata accepts:

- availability?: ServiceAvailability
- capacity?: ServiceCapacityPlan

Factory and service methods:

- createService({ availability, capacity })
- service.setAvailability(availability)
- service.setCapacity(capacity)
- service.evaluateAvailability(input)

Pure public functions:

- normalizeServiceAvailability(value)
- evaluateServiceAvailability(availability, capacity, input)
- normalizeServiceCapacity(value)
- evaluateServiceCapacity(capacity, input)

All policy replacement goes through normal service update validation. Invalid updates must leave the previous metadata and timestamp unchanged.

## Input safety and bounds

All policy and input snapshots use the existing bounded own-data clone. Getters, cycles, sparse arrays, symbol keys, non-enumerable data and unsupported object types are rejected without invoking accessors. Each policy, window, blackout, occupancy and resource collection has a centralized limit. Unknown object fields are rejected.

The SDK does not infer missing occupancy or resource values, and does not claim that a successful evaluation reserves capacity. Applications must re-evaluate and enforce the decision transactionally at their persistence boundary.

## Acceptance criteria

1. Availability and capacity are optional service metadata and accepted by the factory.
2. Invalid plans are rejected by complete service validation.
3. Availability and capacity have pure normalizers and deterministic evaluators.
4. Weekly schedules support overnight windows and ISO weekdays.
5. Date closures and replacement windows are honored.
6. Absolute blackout intervals and buffer interactions are evaluated.
7. Time-zone boundaries are tested across spring-forward gaps and fall-back repeated times.
8. Duration, start increment, minimum notice, maximum advance and past-start rules are enforced.
9. Service and abstract resource capacity are evaluated against explicit overlapping occupancy snapshots.
10. Missing resource snapshots and invalid occupancy data are rejected.
11. Service setters are atomic and do not advance timestamps on invalid updates.
12. Public TypeScript contracts and package consumer tests cover the Phase 4 APIs.
13. Documentation and package smoke expectations match the public API.
14. No booking model, persistence, locking, resource directory, new dependency, CI workflow, package publication or tag is introduced.
