# AGENTS.md

Repository guidance for developers and coding agents working on MajikService.

## Project

- Package: `@thezelijah/majik-service`
- Repository: `https://github.com/jedlsf/majik-service`
- Target: breaking service-domain rewrite for 2.0.0.
- Purpose: typed service model built on MajikSKU and MajikMoney.
- A service definition represents one independently configurable service offering or plan.
- ServiceBooking and ServiceRentalAgreement are standalone operational records, not embedded unbounded collections.

## Read before changing

1. Read `README.md`, `MASTERPLAN.md`, `ROADMAP.md`, `CHECKLIST.md`, `docs/ARCHITECTURE.md`, `docs/API_REFERENCE.md`, `docs/PROTOCOL.md` and the relevant design/plan documents under `docs/superpowers/`, including Phases 10 and 11 when working on serialization or packaging.
2. Inspect package exports, dependencies, scripts and lockfile.
3. Read the actual source and tests for the area being changed.
4. Keep public docs synchronized with tested behavior.

## Architecture and dependency boundaries

- `src/index.ts` is the package-root facade.
- `src/majik-service.ts` is the focused public facade.
- `src/core/` contains internal domain modules. Phase 1 implements the service foundation, Phase 2 implements pricing, Phase 3 implements costing, and Phase 4 implements availability and capacity. Phase 5 implements standalone booking policy, lifecycle and V1 booking serialization. Phase 6 implements stable usage meters, bounded caller-supplied events, calendar quota windows, allowances, limits, rollover and overage evaluation. Phase 7 implements service-owned rental policies, standalone agreement lifecycle, deposits, late fees, additional charges and V1 rental serialization. Phase 8 implements standalone demand forecasts, separate supply/capacity plans and deterministic period evaluation. Phase 9 implements on-demand service-level financial projections and scenarios. Phase 10 implements the independent versioned service envelope, canonical Money DTOs and bounded service parser.
- `tests/unit/` contains runtime tests; `tests/types/` contains compile-time public API tests.
- Extend MajikSKU directly for service catalogue identity, metadata, lifecycle, validation, common safe update and base serialization.
- Do not duplicate MajikSKU functionality or import unsupported internal dependency paths.
- Use MajikMoney for all prices, costs, deposits and monetary calculations. Do not introduce custom money types or alternate money libraries.
- Service owns pricing, costing, availability, capacity, booking policies, usage configuration, rental configuration, planning, service validation, projections and service-owned protocols.
- ServiceBooking and ServiceRentalAgreement remain standalone records with their own lifecycle and protocol.
- Usage events and operational history are supplied/persisted by the consuming application; do not add unbounded history to MajikService metadata. Duplicate suppression is scoped to one supplied batch, not durable exactly-once ingestion.
- Derived quotes, cost totals and financial projections are calculated on demand, not cached in mutable metadata.
- Price and cost plans are optional, declarative and bounded. Live monetary values use MajikMoney; pricing extensions are runtime-only and never serialized.
- Costing estimates use explicit aggregate driver quantities. Fixed cost allocations are applied once per estimate scope; derived cost and unit-economics values are never cached.

## Phase 1 service foundation

- Use `ServiceMetadata<TType, TAttributes>` extending `MajikSKUBaseMetadata<TType>`.
- Use `ServiceSettings` extending `MajikSKUSettings<ServiceStatus, ServiceVisibility>`.
- Require caller-supplied branded `ServiceId`; do not generate identifiers.
- Keep custom service type literals inferable through factory/class generics.
- Service attributes are bounded JSON data; inspect only own data properties and never invoke getters.
- Compose service validation with `MajikSKUValidationResult.combine(super.validateSelf(), ...)`.
- Keep runtime capabilities in `MajikSKUCapabilityRegistry`, outside metadata and JSON.
- Preserve MajikSKU rollback/timestamp behavior for rejected updates.

## Phase 11 public API and package readiness

- Treat `package.json#exports` as the sole public subpath allowlist: root, `./majik-service` and `./utils`.
- Keep the root and focused facades equivalent. Keep the utils facade narrow and utility-only.
- Do not add wildcard exports or expose `src/core/**` or `dist/core/**` implementation paths.
- Verify exported JavaScript and declaration targets against actual packed tarball contents.
- Keep strict external TypeScript consumer coverage against the extracted tarball; type tests must not resolve the source checkout as the package.
- Check package identity, ESM metadata, root fallback fields, dependencies, repository links, discovery keywords and the files allowlist together.
- Keep npm 11/npm 12 `npm pack --json` compatibility.
- Do not add CommonJS output, additional public subpaths, dependency changes, CI workflows, version bumps, publication or release tags as part of package readiness.

## Phase 10 protocol and serialization

- Keep `schemaVersion` owned by MajikService and `baseSchemaVersion` owned by MajikSKU; validate both independently.
- Keep ServiceBooking V1 and ServiceRentalAgreement V1 independent from the service and MajikSKU versions.
- Serialize only schema-defined service configuration; omit runtime capabilities, callbacks, operational histories, plans and derived finance results.
- Project all schema-defined Money leaves to canonical integer-minor-unit DTOs and reconstruct them through MajikMoney; never recursively reinterpret arbitrary attribute or extension-configuration JSON.
- Bound the full payload and Money amount strings; reject unknown fields, accessors, unsupported values, malformed markers and unsupported versions before returning a service.
- Preserve caller-assigned service identity and canonical MajikSKU root projections.

## Phase 8 planning

- Demand forecasts and supply/capacity plans are separate standalone caller-owned records; never embed their histories in ServiceMetadata.
- Keep the planning basis discriminated and unit-specific: bookings, sessions, participants, billable time, configured usage meter, or rental-period count.
- Period boundaries are explicit offset-aware instants normalized to canonical UTC half-open intervals. Sort periods; reject duplicate/overlapping intervals; allow adjacency.
- Use caller-assigned branded forecast and supply IDs. The SDK never generates planning identity.
- Bound period count, quantities, decimal precision and aggregate totals centrally. Reject accessors, unknown properties and unsafe data graphs without invoking getters.
- Forecast expected demand is the total forecast. Committed supply quantity is a floor against expected demand, not an additive amount to double-count.
- Match service, measure, unit and exact period IDs before comparing plans. Usage measures must match the service usage policy's configured meter ID and unit.
- Do not infer forecasts, choose committed records, convert units, persist plans, reserve capacity or create bookings. Those operations remain application-owned.
- Planning output is an estimate; do not treat it as revenue, a financial projection, an accounting entry or a booking commitment.

## Phase 7 rental

- Store optional rentalPolicy on the service; keep each ServiceRentalAgreement standalone with a caller-assigned branded ID.
- Capture the normalized policy and a separate deposit snapshot when an agreement is created; later service changes must not rewrite extant agreements.
- Use explicit offset-aware instants and explicit IANA time-zone labels; never read the system clock.
- Keep asset references opaque and bounded. Do not implement inventory reservations, inspections or damage adjudication in the SDK.
- Calculate late fees from started intervals with MajikMoney; record additional charges only as explicit post-return Money records.
- Keep deposits separate from earned revenue, collection, refund and settlement. Do not infer any accounting treatment.
- Preserve rental V1 version ownership, canonical Money DTOs, bounded parsing, unknown-field rejection and round-trip tests.

## Phase 2 pricing

- `ServiceMetadata` has optional `pricing?: ServicePricing`; absence is valid and does not imply a free quote.
- Use only `MajikMoney` for every price and quote amount. One plan has one supported currency; reject mixed currency and do not perform FX.
- The supported components are fixed, time, quantity, session, booking, project, usage, rental, recurring, volume/graduated tiers, deposits and keyed runtime extensions.
- Volume tiers apply one selected rate to all units. Graduated tiers charge each band and require a final unbounded tier.
- Percentage adjustments use the pre-adjustment service subtotal. Aggregate discounts cannot exceed that subtotal.
- Tax is caller-supplied as explicit Money lines. Do not infer tax law or calculate taxes from jurisdiction.
- Deposits are separate from service revenue and have explicit refundable flags.
- Keep serialized plans declarative; callbacks belong only in quote-time runtime extension registries.
- Keep Money-aware cloning/projection internal. The public `cloneServiceData` remains JSON-only.
- Quote calculation must be deterministic and side-effect-free. Never cache the result in service metadata.

## Phase 3 costing

- `ServiceMetadata` has optional `costing?: ServiceCosting`, independent of optional pricing.
- Supported cost components are fixed, variable, labor and resource; each is classified direct or indirect.
- Fixed costs apply once per estimate scope. Every non-fixed component requires an explicit non-negative aggregate driver quantity, including zero.
- Supported drivers are quantity, time, booking, session, resource, usage and period; labor is time-based with explicit increments, rounding and optional min/max units.
- Cost totals are derived on demand and reconcile fixed + variable and direct + indirect to total.
- Unit economics accepts aggregate application-supplied MajikMoney revenue and a positive unit count for the same scope.
- Gross profit uses direct costs; contribution uses variable costs; estimated profit and markup use total costs.
- Break-even is unavailable when unit contribution is non-positive. Zero denominators yield null ratios.
- Cost outputs are estimates, not actual expenses, payroll, tax computations or accounting recognition.

## Phase 4 availability and capacity

- Service availability and capacity are optional service metadata and remain independent of service classification and pricing.
- Weekly operating windows use ISO weekdays (Monday = 1 through Sunday = 7) and local HH:mm values in an explicit IANA time zone.
- A window ending earlier than it starts crosses midnight. Equal start/end values are invalid.
- Date overrides replace the weekly windows anchored on that local date, or close that date. Previous-day overnight windows may still extend across the date boundary.
- Candidate, blackout and occupancy intervals require ISO-8601 instants with explicit offsets. Candidate start/end align to whole minutes.
- DST fold policy: opening boundary resolves to the earlier instant; closing boundary resolves to the later instant. DST gap policy: shift the nonexistent wall-clock boundary forward by the gap.
- Duration is elapsed instant time. maximumAdvanceDays is an elapsed 24-hour horizon from caller-supplied asOf. Reject a candidate start earlier than asOf.
- Buffers affect blackout and capacity overlap checks; they do not extend the required operating-window containment interval.
- Capacity intervals are half-open [start, end). Only caller-supplied overlapping occupancies count.
- Resource keys identify abstract caller-owned classes, not concrete directory entries. When configured, every overlapping occupancy must report usage for every required class and the caller must supply capacity for every required class.
- Capacity/availability results describe the supplied snapshot only; do not claim reservation, persistence, locking, or race-free concurrency.
- Keep all policies and evaluation inputs bounded and own-data-only. Do not invoke getters or silently infer omitted occupancy/resource data.
- Service setters must use the normal service update path so failed replacements leave metadata and timestamps unchanged.

## Phase 5 standalone booking

- Keep ServiceBooking separate from MajikService metadata and histories; use caller-supplied branded ServiceBookingId.
- Keep participant and resource IDs opaque. Do not embed customer, staff, room, device or asset directory records.
- Capture a normalized booking-policy snapshot and optional MajikMoney quote snapshot at booking creation. Service edits must not rewrite existing booking snapshots.
- Use explicit offset-aware timestamps for every lifecycle transition. Never read the system clock inside domain calculations.
- Holds require an explicit expiry and an enabled captured policy. Only expire them when the caller supplies an asOf instant at/after the deadline.
- Enforce captured cancellation/rescheduling notice rules and monotonic transition timestamps.
- When MajikService.createBooking receives a service with availability or capacity configured, require an explicit occupancy/resource snapshot and evaluate it before returning the booking.
- The availability result is not a reservation or lock. The consuming application must enforce it transactionally.
- Keep booking protocol V1 independent of MajikSKU schema versioning. Serialize Money as canonical DTOs and reconstruct through MajikMoney.
- Reject unknown fields, invalid time zones/instants, duplicate references, oversized collections and malformed or internally inconsistent Money snapshots.

## Domain invariants

- Classification does not restrict capability composition.
- All money in one calculation must use the same currency; conversion is never implicit.
- Price tiers distinguish volume from graduated semantics.
- Refundable deposits are not automatically recognized as earned revenue.
- Forecasts, capacity plans, actual bookings, usage events and rental agreements are different concepts.
- Availability and capacity evaluation is a snapshot decision, not distributed locking or transactional reservation.
- Usage aggregation is not exactly-once event ingestion.
- Customer, resource and asset directories remain application-owned.
- Financial projections are estimates, not actual ledger entries or tax calculations.

## TypeScript conventions

- Strict TypeScript and ES modules, following MajikProduct's conventions.
- Use explicit named exports and curated facades.
- Use `import type` for type-only dependencies.
- Do not introduce `any`; prefer `unknown`, generics and type guards.
- Preserve literal and generic inference and exact optional-property semantics.

## Safety and mutation semantics

- Validate candidate state before committing mutations.
- Rejected updates must not partially change service state or timestamps.
- Do not invoke caller-provided getters while inspecting untrusted data.
- Keep parser size, depth, collection and property limits centralized.
- Runtime capabilities, registered resolvers and callbacks are excluded from serialized data.
- Parsers reject unsupported schema versions, unknown fields and unsafe data graphs.

## Verification

The intended full check is:

~~~bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:package
npm run check:docs
npm run check
~~~

Do not claim checks passed without current command output. Package scripts are finalized during the foundation phase.

## Scope and release discipline

- Add runtime and type tests for every changed public behavior.
- Add JSDoc for new public APIs.
- Do not add CI workflows unless explicitly requested.
- Do not publish, tag, merge or modify external services unless explicitly authorized.
- Preserve the current Apache-2.0 license unless separately approved.
- Do not reintroduce 1.x compatibility code.
- Keep design and implementation planning documents separate from customer-facing API claims.

## Phase 12 security hardening

- Treat all public factory, constructor, update, parser, serializer, planning and financial inputs as untrusted.
- Preserve explicit per-domain byte, count, length, depth and numeric bounds. Ordinary data cloning and Money-aware cloning must both apply the aggregate service graph and string budgets.
- Never read caller-controlled fields through normal property access before validating their own data descriptors when an own-descriptor path is available.
- Reject duplicate JSON keys before JSON materialization; compare decoded key values, not only their raw source spelling.
- Keep unknown protocol fields and future schema versions rejected. Preserve schema-directed Money reconstruction; do not recursively interpret arbitrary marker-looking user JSON as Money.
- Copy arbitrary data into null-prototype records; never use assignment or object spread to materialize attacker-controlled __proto__ keys before validation.
- Make MajikService reject subclass construction and prevent instance extension after validation; do not allow instance-owned methods to hijack canonical protocol output. Keep booking lifecycle state in ECMAScript private fields.
- Preserve update atomicity: failed candidate validation must not change any field or advance timestamps.
- Be precise about Proxy behavior: throwing traps reject, but transparent same-realm proxies cannot be reliably distinguished from normal objects and this code is not a sandbox.
- Distinguish structural validation from cryptographic authenticity. Do not claim that a valid envelope is signed, tamper-evident, fresh, authorized, or replay-safe unless a separate cryptographic/application mechanism establishes that property.
- Add adversarial tests for boundary±1 sizes, aggregate breadth, deep graphs, duplicate/escaped keys, malformed JSON, prototype-shaped keys, getters, throwing proxy traps, shadowed methods, subclassing, post-construction mutation and rollback.
- Do not add CI workflows, cryptographic dependencies, key management, authorization, persistence or distributed locking to this phase without separate scope approval.
