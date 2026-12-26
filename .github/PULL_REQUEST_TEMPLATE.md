## Summary

Describe the change and the user-facing or maintainer-facing outcome.

## Scope

- [ ] Service model / MajikSKU integration
- [ ] Pricing
- [ ] Costing
- [ ] Availability / capacity
- [ ] Booking
- [ ] Usage / quotas
- [ ] Rental
- [ ] Planning / financial modelling
- [ ] Protocol / serialization
- [ ] Public exports / package configuration
- [ ] Tests
- [ ] Documentation
- [ ] Security / resource limits

## Architecture and API review

- [ ] MajikService extends MajikSKU directly; shared behavior is not duplicated.
- [ ] Service classification does not restrict capability composition.
- [ ] Service definitions do not embed unbounded operational histories.
- [ ] Booking and rental records are standalone entities.
- [ ] Usage events are caller-persisted inputs, not an embedded ledger.
- [ ] Public facades and package exports match documented APIs.
- [ ] No explicit or inferred `any` has been introduced.

## Domain correctness

- [ ] All monetary values and calculations use MajikMoney.
- [ ] Currency compatibility is validated.
- [ ] Pricing components, billing increments and tier semantics are tested.
- [ ] Cost totals and financial projections are derived, not stale caches.
- [ ] Availability checks are distinguished from transactional reservation.
- [ ] Booking lifecycle transitions and quote snapshots are validated.
- [ ] Usage/quota calculations do not claim exactly-once ingestion.
- [ ] Rental deposits are distinguished from earned revenue.
- [ ] Forecasts, capacity, bookings, usage and rental records remain separate.

## Protocol and compatibility

- [ ] Service schema and MajikSKU base schema versions are independent.
- [ ] Standalone booking/rental protocol versions are explicit.
- [ ] Money fields serialize to canonical MajikMoney DTOs.
- [ ] Parsers reject unsupported versions, unknown fields and unsafe graphs.
- [ ] Legacy MajikService 1.x compatibility has not been added accidentally.

## Tests and verification

- [ ] Runtime tests added or updated.
- [ ] Compile-time public API tests added or updated.
- [ ] Invalid-input and boundary cases covered.
- [ ] `npm run typecheck` — passed.
- [ ] `npm test` — passed.
- [ ] `npm run build` — passed.
- [ ] Package tarball tests — passed where exports/package metadata changed.
- [ ] Documentation checks — passed.
- [ ] `npm run check` — passed.

Do not check commands that were not actually run. Record verification output or blockers below.

## Documentation

- [ ] README and API reference match implemented behavior.
- [ ] Architecture/protocol/security/maintainer documents updated where relevant.
- [ ] Examples and links verified.

## Risk and compatibility

Describe behavioral, protocol, package or dependency risks. State whether the change is deliberately breaking.

## Review notes

List areas requiring special reviewer attention.
