# MajikService 2.0 — Rewrite Checklist

Track the breaking 2.0 rewrite here. Mark implementation items complete when the behavior and focused test coverage are present on the branch. Full command execution, independent review and release approval remain separate gates.

> Phases 0–11 are merged. Phase 12 security-hardening implementation and focused adversarial coverage are present on the consolidated branch. Checked boxes indicate authored implementation and corresponding coverage only; they do not imply that npm run check has passed. Local verification, independent review and the package/release gate remain open.

## Architecture and boundaries

- [x] MajikService directly extends MajikSKU.
- [x] Shared SKU identity, metadata, lifecycle, validation, safe updates, base serialization and capabilities are inherited.
- [x] One service record represents one independently configurable offering or plan.
- [x] Service types classify offerings; they do not restrict capability composition.
- [x] Service definitions do not embed unbounded bookings, rental agreements or usage histories.
- [x] ServiceBooking and ServiceRentalAgreement are standalone domain entities.
- [x] Usage events are caller-persisted records consumed by deterministic SDK functions.
- [x] Persistence, locking, payments, notifications, event ingestion and audit history remain application-owned.
- [x] Legacy MajikService 1.x compatibility is not implemented.

## Package foundation

- [x] Package target is `@thezelijah/majik-service@2.0.0`.
- [x] MajikSKU and MajikMoney are declared at compatible versions.
- [x] Strict TypeScript, ESM and NodeNext-style relative import conventions are configured.
- [x] No explicit or inferred `any` is introduced.
- [x] Vitest runs actual runtime tests.
- [x] Type tests are included in typecheck.
- [x] `npm run check` runs all required checks.
- [x] Package tarball/export smoke tests exist.
- [x] No unrequested CI workflow is added.

## Service foundation

- [x] Service metadata extends MajikSKUBaseMetadata.
- [x] Service settings extend MajikSKUSettings.
- [x] IDs are caller-supplied and validated.
- [x] Built-in and custom service types compile.
- [x] Optional attributes are bounded JSON-compatible data.
- [x] Factory defaults are conservative and documented.
- [x] Service validation composes inherited validation results.
- [x] Failed mutations do not partially commit or advance timestamps.
- [x] Runtime capabilities are excluded from serialized service state.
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

- [x] IANA-zone weekly windows use ISO weekdays and local HH:mm values, including overnight windows.
- [x] Local-date closures/replacements and absolute-offset blackout intervals are validated.
- [x] DST gaps and repeated wall-clock times follow documented deterministic resolution rules.
- [x] Duration bounds/increments, local start increments, minimum notice and elapsed advance horizon are enforced.
- [x] Service concurrency limits and abstract resource-class requirements are distinct from actual bookings and directories.
- [x] Availability evaluation requires explicit asOf, occupancy and configured resource-capacity snapshots.
- [x] Half-open overlap, pre/post buffers, resource demand and capacity boundaries are tested.
- [x] Getters are not invoked; failed policy replacements leave metadata and timestamps unchanged.
- [x] The SDK does not claim reservation, persistence, distributed locking or concurrency guarantees.

## Booking

- [x] ServiceBooking has caller-supplied identity and a service reference.
- [x] Participants use opaque references and bounded typed details.
- [x] Group bookings and participant counts are supported.
- [x] Resource allocation references are application-owned.
- [x] Booking status transitions are explicit and validated.
- [x] Temporary holds have expiry semantics.
- [x] Booking stores a stable quote snapshot.
- [x] Rescheduling and cancellation policy checks are deterministic.
- [x] Booking protocol is versioned and round-trips all supported fields.
- [x] Payment collection, notification delivery and audit event storage remain external.

## Usage and quotas

- [x] Meter definitions have stable IDs and units.
- [x] Usage events are bounded and validated.
- [x] Quota periods support defined reset boundaries.
- [x] Included allowances, soft/hard limits and rollover policy are explicit.
- [x] Overage calculations use MajikMoney.
- [x] Usage aggregation handles duplicate inputs according to explicit caller-supplied identity rules.
- [x] No distributed exactly-once ingestion or persistence guarantee is claimed.

## Rental

- [x] Rental configuration is service-owned and separate from standalone ServiceRentalAgreement records.
- [x] Rental agreements bind a service, period, optional booking and bounded opaque asset references.
- [x] Checkout, return, extension, explicit-time overdue and cancellation transitions are validated.
- [x] Deposits are separate MajikMoney snapshots and are not recognized as earned revenue or automatically settled.
- [x] Late fees use deterministic started-interval calculations; additional charges are explicit bounded post-return records.
- [x] Asset inventory, inspection and damage adjudication remain application-owned.
- [x] Rental V1 protocol is versioned, bounded and round-trips supported fields including Money and extension history.

## Planning

- [x] Forecast inputs can represent bookings, sessions, participants, billable time, usage meters and rental periods.
- [x] Supply/capacity plans are separate from demand forecasts.
- [x] Plans use canonical UTC interval identifiers, unique sorted intervals and non-overlap rules.
- [x] Forecasts are standalone estimates, not actual bookings, recognized revenue or persisted operational history.
- [x] Planning quantities use a discriminated measure/unit basis and cannot be silently conflated.

## Financial modelling

- [x] Financial projections combine matching demand forecasts and supply/capacity plans.
- [x] Each planning interval requires one bounded explicit pricing/costing input record.
- [x] Deliverable units are capped by planned capacity; uncovered demand remains separate.
- [x] Service revenue excludes explicit tax and deposit totals.
- [x] Fixed, variable, direct, indirect and total costs are derived through the MajikMoney costing engine.
- [x] Gross profit, contribution, estimated profit, margins, utilization, per-unit amounts and break-even are calculated on demand.
- [x] Scenario overlays support bounded other-income and other-expense adjustments without mutating the base projection.
- [x] Zero delivery, zero denominators, negative estimated profit and decimal time-based measures are handled explicitly.
- [x] Runtime, adversarial, TypeScript consumer and packed-package coverage are authored.

## Protocol and serialization

- [x] MajikService schema version is independent of MajikSKU base schema version.
- [x] Standalone booking and rental protocols have explicit version ownership.
- [x] All schema-defined service Money values are projected to canonical MajikMoney DTOs.
- [x] Runtime capability instances, executable extensions and derived calculations are excluded.
- [x] Parsers validate bounded graphs without invoking getters.
- [x] Unknown fields and unsupported schema versions are rejected.
- [x] Parser reconstructs Money fields through MajikMoney.
- [x] Round-trip tests cover each service-owned policy and every Money-bearing policy.
- [x] Legacy 1.x JSON is rejected by the required V1 envelope/version markers.

- [x] MajikService V1 toJSON/serialize include the service-owned schema version and base MajikSKU version.
- [x] Public serializeMajikService and parseMajikService APIs are exported from the root and focused facades.
- [x] Arbitrary JSON values with a MajikMoney-like marker are not reconstructed unless they occupy a schema-defined Money field.

## Public API, quality and docs

- [x] Root and focused facades are explicit and tested.
- [x] Utilities export is curated and matches package exports.
- [x] Internal core paths are not public package imports; packed runtime and declaration consumers reject deep imports.
- [x] Runtime tests cover positive, negative and boundary cases.
- [x] Type tests cover custom service types, identifiers, attributes, capabilities, booking, rental, planning and financial projection contracts.
- [x] README examples use the implemented API.
- [x] API reference matches declarations.
- [x] Architecture, protocol, security and maintainer guidance match behavior.
- [x] Documentation links and package paths are checked by the package verification scripts.

## Phase 11 public API and package readiness

- [x] Root, focused MajikService and utility facades are explicit and have distinct intended roles.
- [x] Root and focused facade exports are verified as equivalent.
- [x] Utilities remain a curated surface without service classes, factories or full domain barrels.
- [x] Package exports contain only root, focused and utils subpaths.
- [x] Export targets have ESM runtime and declaration conditions that resolve inside `dist/`.
- [x] Internal core and direct build deep imports are rejected by packed Node and TypeScript consumers.
- [x] External strict TypeScript consumer checks the declarations extracted from the actual tarball.
- [x] Package identity, root fallback fields, dependencies, repository links, discovery keywords and files allowlist are asserted.
- [x] Tarball includes the required compiled artifacts, documentation and legal files.
- [x] Tarball excludes source, tests, scripts, CI and maintainer-only configuration.
- [x] npm 11 and npm 12 pack JSON response shapes are normalized by the package smoke test.
- [x] No dependencies, lockfile changes, version bump, CI workflow, publish, tag or release action is included.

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

## Phase 12 security hardening

- [x] Apply aggregate graph-node limits to ordinary service-data cloning.
- [x] Apply aggregate string-character limits to values and object keys.
- [x] Apply the same aggregate budget to Money-aware cloning and canonical Money DTO projection.
- [x] Retain inherited nesting, per-array, per-object and protocol byte limits.
- [x] Scan JSON text before materialization and reject duplicate decoded keys, including escaped-equivalent names.
- [x] Route MajikService V1, ServiceBooking V1 and ServiceRentalAgreement V1 JSON text parsing through the shared strict scanner.
- [x] Keep object-input parsing on own-data-descriptor clone and validation paths.
- [x] Keep prototype-pollution-shaped keys inert in null-prototype snapshots.
- [x] Bound booking Money DTO minor-unit amount strings.
- [x] Use canonical serializer dispatch and reject booking subclasses.
- [x] Encapsulate booking lifecycle and captured policy/quote data with ECMAScript private fields.
- [x] Prevent booking instance extension and freeze its prototype/class.
- [x] Reject MajikService subclass construction and prevent instance extension after successful validation.
- [x] Reject MajikService instances that shadow validation or base-projection methods during protocol serialization.
- [x] Cover duplicate keys, oversized graphs/strings, malformed JSON, prototype-shaped keys, hostile proxy traps, serializer shadowing, and update rollback with adversarial tests.
- [ ] npm run typecheck
- [ ] npm test
- [ ] npm run build
- [ ] npm run test:package
- [ ] npm run check:docs
- [ ] npm run check
- [ ] Independent whole-branch security review.
- [ ] Phase 12 exit approval.

Security limits are denial-of-service bounds, not a promise that every possible JavaScript object is inert. Proxy traps may run during structural inspection; transparent same-realm proxies cannot be reliably detected. Protocol parsing validates structure and domain invariants but does not cryptographically authenticate or authorize payloads.
