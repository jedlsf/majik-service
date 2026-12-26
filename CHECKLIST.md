# MajikService 2.0 — Rewrite Checklist

Track the breaking 2.0 rewrite here. Do not mark an item complete until its implementation and verification exist on the branch.

> The Phase 0 scaffold and regenerated npm lockfile are merged. Confirm Phase 0 with `npm ci` and `npm run check`. The Phase 1 service-foundation implementation is under review; do not mark its items complete until its runtime tests and strict typecheck pass.

## Architecture and boundaries

- [ ] MajikService directly extends MajikSKU.
- [ ] Shared SKU identity, metadata, lifecycle, validation, safe updates, base serialization and capabilities are inherited.
- [ ] One service record represents one independently configurable offering or plan.
- [ ] Service types classify offerings; they do not restrict capability composition.
- [ ] Service definitions do not embed unbounded bookings, rental agreements or usage histories.
- [ ] ServiceBooking and ServiceRentalAgreement are standalone domain entities.
- [ ] Usage events are caller-persisted records consumed by deterministic SDK functions.
- [ ] Persistence, locking, payments, notifications, event ingestion and audit history remain application-owned.
- [ ] Legacy MajikService 1.x compatibility is not implemented.

## Package foundation

- [ ] Package target is `@thezelijah/majik-service@2.0.0`.
- [ ] MajikSKU and MajikMoney are declared at compatible versions.
- [ ] Strict TypeScript, ESM and NodeNext-style relative import conventions are configured.
- [ ] No explicit or inferred `any` is introduced.
- [ ] Vitest runs actual runtime tests.
- [ ] Type tests are included in typecheck.
- [ ] `npm run check` runs all required checks.
- [ ] Package tarball/export smoke tests exist.
- [ ] No unrequested CI workflow is added.

## Service foundation

- [ ] Service metadata extends MajikSKUBaseMetadata.
- [ ] Service settings extend MajikSKUSettings.
- [ ] IDs are caller-supplied and validated.
- [ ] Built-in and custom service types compile.
- [ ] Optional attributes are bounded JSON-compatible data.
- [ ] Factory defaults are conservative and documented.
- [ ] Service validation composes inherited validation results.
- [ ] Failed mutations do not partially commit or advance timestamps.
- [ ] Runtime capabilities are excluded from serialized service state.
- [x] Complete v2 domain folder tree is scaffolded under `src/core/`; future-phase placeholders do not expose unimplemented APIs.

## Pricing

- [ ] Composable price plans support fixed and base charges.
- [ ] Hourly, daily, weekly, monthly, session, booking, project and quantity billing are supported.
- [ ] Duration billing defines increments, rounding and minimum/maximum billable duration.
- [ ] Modules and add-ons can be selected and quoted independently.
- [ ] Volume tiers and graduated tiers have distinct, tested semantics.
- [ ] Usage and quota overage rates can be quoted.
- [ ] Recurring and rental duration components are representable.
- [ ] Deposits are distinguished from earned revenue.
- [ ] Explicit discounts, surcharges and tax amounts are represented without inferring tax law.
- [ ] Quotes include deterministic line-item breakdowns.
- [ ] Custom pricing extensions use typed runtime hooks and declarative serializable configuration, never serialized callbacks.
- [ ] All money uses MajikMoney and mixed currencies are rejected.

## Costing and finance

- [ ] Cost components support fixed, variable, labor, resource, booking, time and usage drivers.
- [ ] Cost totals are derived rather than cached.
- [ ] Unit/booking/session/resource cost and profitability are calculated on demand.
- [ ] Gross margin, markup, contribution and break-even semantics are documented.
- [ ] Period projections accept explicit forecast and adjustment inputs.
- [ ] No projection is represented as actual accounting data.
- [ ] No native floating-point currency arithmetic is used.

## Availability and capacity

- [ ] Time-zone-aware operating windows and schedule definitions are validated.
- [ ] Absolute intervals use unambiguous ISO timestamps.
- [ ] Blackout dates and unavailable periods are supported.
- [ ] Service duration, booking interval and lead-time constraints are supported.
- [ ] Capacity and resource requirements are distinct from actual bookings.
- [ ] Availability evaluation accepts externally supplied existing bookings/holds.
- [ ] Overlap, boundary, daylight-saving and time-zone cases are tested.
- [ ] The SDK does not claim distributed locking or concurrency guarantees.

## Booking

- [ ] ServiceBooking has caller-supplied identity and a service reference.
- [ ] Participants use opaque references and bounded typed details.
- [ ] Group bookings and participant counts are supported.
- [ ] Resource allocation references are application-owned.
- [ ] Booking status transitions are explicit and validated.
- [ ] Temporary holds have expiry semantics.
- [ ] Booking stores a stable quote snapshot.
- [ ] Rescheduling and cancellation policy checks are deterministic.
- [ ] Booking protocol is versioned and round-trips all supported fields.
- [ ] Payment collection, notification delivery and audit event storage remain external.

## Usage and quotas

- [ ] Meter definitions have stable IDs and units.
- [ ] Usage events are bounded and validated.
- [ ] Quota periods support defined reset boundaries.
- [ ] Included allowances, soft/hard limits and rollover policy are explicit.
- [ ] Overage calculations use MajikMoney.
- [ ] Usage aggregation handles duplicate inputs according to explicit caller-supplied identity rules.
- [ ] No distributed exactly-once ingestion or persistence guarantee is claimed.

## Rental

- [ ] Rental configuration is separate from ServiceRentalAgreement records.
- [ ] Rental agreement references service, schedule and optional booking.
- [ ] Checkout, return, extension, overdue and cancellation transitions are validated.
- [ ] Deposits are separately represented and excluded from earned revenue until explicitly recognized by the application.
- [ ] Late fees and additional charges are explicit and deterministic.
- [ ] Asset inventory, inspection and damage adjudication remain application-owned.
- [ ] Rental protocol is versioned and round-trips supported fields.

## Planning

- [ ] Forecast inputs can represent bookings, sessions, people, billable time, usage or rental periods.
- [ ] Supply/capacity plans are separate from demand forecasts.
- [ ] Plans use canonical period identifiers and stable uniqueness rules.
- [ ] Forecasts are not actual bookings or recognized revenue.
- [ ] Planning quantities are not silently conflated across units.

## Protocol and serialization

- [ ] MajikService schema version is independent of MajikSKU base schema version.
- [ ] Standalone booking and rental protocols have explicit version ownership.
- [ ] All Money values are projected to canonical MajikMoney DTOs.
- [ ] Runtime capability instances and derived calculations are excluded.
- [ ] Parsers validate bounded graphs without invoking getters.
- [ ] Unknown fields and unsupported schema versions are rejected.
- [ ] Parser reconstructs Money fields through MajikMoney.
- [ ] Round-trip tests cover each supported serialized field.
- [ ] Legacy 1.x JSON is rejected.

## Public API, quality and docs

- [ ] Root and focused facades are explicit and tested.
- [ ] Utilities export is curated and matches package exports.
- [ ] Internal core paths are not public package imports.
- [ ] Runtime tests cover positive, negative and boundary cases.
- [ ] Type tests cover custom service types, identifiers, attributes, capabilities and booking contracts.
- [ ] README examples use the implemented API.
- [ ] API reference matches declarations.
- [ ] Architecture, protocol, security and maintainer guidance match behavior.
- [ ] Documentation links and package paths are checked.

## Release gate

- [ ] `npm ci` succeeds.
- [ ] `npm run typecheck` passes.
- [ ] `npm test` passes.
- [ ] `npm run build` passes.
- [ ] Package tarball tests pass.
- [ ] Documentation checks pass.
- [ ] `npm run check` passes.
- [ ] Independent whole-branch review completed.
- [ ] 1.x compatibility code is absent.
- [ ] 2.0.0 release explicitly approved.
- [ ] Package publication and Git tag explicitly approved.
