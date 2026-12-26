# MajikService 2.0 — Rewrite Checklist

Track the breaking 2.0 rewrite here. Do not mark an item complete until its implementation and verification exist on the branch.

> Phases 0–3 are merged. Phase 4 availability and capacity are implemented on the current feature branch; Phase 4 items remain unchecked until the full `npm run check` has passed.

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

- [x] Composable price plans support fixed and base charges.
- [x] Hourly, daily, weekly, monthly, session, booking, project and quantity billing are supported.
- [x] Duration billing defines increments, rounding and minimum/maximum billable duration.
- [x] Modules and add-ons can be selected and quoted independently.
- [x] Volume tiers and graduated tiers have distinct, tested semantics.
- [x] Usage and quota overage rates can be quoted.
- [x] Recurring and rental duration components are representable.
- [x] Deposits are distinguished from earned revenue.
- [x] Explicit discounts, surcharges and tax amounts are represented without inferring tax law.
- [x] Quotes include deterministic line-item breakdowns.
- [x] Custom pricing extensions use typed runtime hooks and declarative serializable configuration, never serialized callbacks.
- [x] All money uses MajikMoney and mixed currencies are rejected.

## Costing (Phase 3)

- [x] Optional service-owned costing plans use MajikMoney and one currency.
- [x] Fixed, variable, labor and resource components support direct/indirect classification.
- [x] Quantity, time, booking, session, resource, usage and period drivers are represented.
- [x] Fixed costs are allocated once per estimate scope; non-fixed quantities are explicit and aggregate.
- [x] Labor increment rounding and minimum/maximum billable units are deterministic.
- [x] Cost estimates expose reconciled fixed, variable, direct, indirect and total amounts.
- [x] Unit economics derives gross profit/margin, contribution/margin, estimated profit, markup and per-unit amounts.
- [x] Break-even uses positive contribution per unit and is bounded; unavailable cases are explicit.
- [x] Cost calculations are on demand and do not mutate or cache derived totals.
- [x] Revenue inputs represent the same scope and unit count as cost estimates.
- [x] Cost outputs are estimates, not actual accounting data, payroll or recognized expenses.

## Availability and capacity

- [ ] IANA-zone weekly windows use ISO weekdays and local HH:mm values, including overnight windows.
- [ ] Local-date closures/replacements and absolute-offset blackout intervals are validated.
- [ ] DST gaps and repeated wall-clock times follow documented deterministic resolution rules.
- [ ] Duration bounds/increments, local start increments, minimum notice and elapsed advance horizon are enforced.
- [ ] Service concurrency limits and abstract resource-class requirements are distinct from actual bookings and directories.
- [ ] Availability evaluation requires explicit asOf, occupancy and configured resource-capacity snapshots.
- [ ] Half-open overlap, pre/post buffers, resource demand and capacity boundaries are tested.
- [ ] Getters are not invoked; failed policy replacements leave metadata and timestamps unchanged.
- [ ] The SDK does not claim reservation, persistence, distributed locking or concurrency guarantees.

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
