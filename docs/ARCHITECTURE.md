# MajikService 2.0 Architecture

## Overview

MajikService is a service-domain extension of MajikSKU. It uses MajikSKU for shared catalogue identity and lifecycle behavior, and MajikMoney for all monetary values and arithmetic.

```text
Application
  |
  +-- MajikService
  |     +-- Shared MajikSKU identity and catalogue metadata
  |     +-- Service classification and bounded attributes
  |     +-- Runtime-only capability registry
  |     +-- Optional declarative price plan and deterministic quote calculations
  |     +-- Optional service costing and unit-economics calculations
  |     +-- Optional time-zone availability and capacity policies
  |     +-- Optional usage meters, quota windows, allowances and overage policy
  |     +-- Optional rental policy and captured terms
  |
  +-- ServiceBooking (standalone operational record — Phase 5)
  +-- ServiceRentalAgreement (standalone operational record — Phase 7)
  +-- ServiceUsageEvent (caller-persisted usage input — Phase 6)
  |
  +-- MajikSKU: common catalogue model and base envelope
  +-- MajikMoney: currency-aware monetary model and arithmetic
```

## Public package boundary (Phase 11)

The supported package surface is intentionally limited to three entry points:

- `@thezelijah/majik-service` — root curated API.
- `@thezelijah/majik-service/majik-service` — focused facade with the same named exports as the root.
- `@thezelijah/majik-service/utils` — narrow utility facade for bounded JSON cloning and ServiceId helpers.

The `package.json` export map is an allowlist with explicit declaration and ESM runtime targets. Compiled `dist/core/**` files are present only because public modules depend on them; they are not supported package subpaths. Consumers must not deep-import internal implementation files. The package tarball test checks this boundary at runtime and during external TypeScript declaration resolution.

## Dependency ownership

### MajikSKU

MajikService directly extends `MajikSKU<TMetadata, TSettings, TId>` and reuses its shared identity, name, slug, category, SKU metadata, descriptions, photos, timestamps, lifecycle, visibility, restrictions, safe updates, validation result composition and base serialization.

Use public MajikSKU entry points and contracts. Do not copy or reimplement common SKU behavior.

### MajikMoney

MajikMoney is the sole money representation for prices, future costs, deposits, surcharges and financial adjustments. Every amount in a price plan and quote uses one supported currency. Mixed currencies are rejected; conversion is never implicit and belongs to the consuming application.

## Phase 1 implementation

### Complete source tree

Phase 1 establishes the full planned `src/core` domain layout so later phases can add their implementations without moving the service foundation. The scaffold includes `pricing`, `costing`, `availability`, `capacity`, `booking`, `usage`, `rental`, `planning`, `finance`, `serialization` and `protocol`, alongside the active `capabilities`, `constants`, `contracts`, `factory`, `types`, `utils` and `validation` modules.

Future-domain folders initially contained documented index placeholders. Phases 2–7 replaced the pricing, costing, availability, capacity, booking, usage and rental placeholders with tested domain modules and added only their supported APIs to the curated `src/core/index.ts`. Planning, finance and service-level serialization remain scaffolded.

The complete repository tree is maintained in [Project Structure](./PROJECT_STRUCTURE.md).

### Service model

`src/core/majik-service.ts` implements `MajikService<TType, TId, TAttributes, TCapability>` as a direct MajikSKU subclass.

- `ServiceMetadata` extends `MajikSKUBaseMetadata` with typed JSON-compatible `attributes`.
- `ServiceSettings` extends the common `MajikSKUSettings` using service status and visibility literals.
- `ServiceType` is an extensible classification; custom string-literal types remain supported and do not disable future capabilities.
- `ServiceId` is branded and caller-supplied. The SDK never allocates IDs.
- `createService` and `createMajikService` provide conservative draft/private defaults.
- `validateSelf` combines inherited SKU validation with service-specific attribute, status and visibility validation.
- Updates snapshot nested data before delegating to MajikSKU. Rejected candidate state is rolled back by the inherited update implementation.
- `setAttributes` provides a focused, detached update for the typed attribute record.

### Data safety

`cloneServiceData` walks own data descriptors only. It rejects accessors, cycles, sparse arrays, symbol keys, non-enumerable hidden data, custom `toJSON` properties, undefined values, non-finite numbers, functions, class instances and unsupported values. It applies MajikSKU depth/property limits and Phase 12 aggregate caps of 50,000 graph nodes and 1,048,576 string characters. The Money-aware clone applies the same aggregate budget while validating and projecting MajikMoney values.

Input getters are not invoked while initializing, updating or creating a service. Runtime capability lists are inspected separately from serializable metadata.

### Phase 12 security hardening

Ordinary and Money-aware service input graphs share aggregate resource budgets in addition to the existing per-container, nesting and protocol-byte limits. The three V1 protocol text parsers use a bounded scanner that rejects duplicate decoded keys before JSON materialization. Object inputs are inspected through own property descriptors and cloned into null-prototype snapshots; this avoids executing getters during ordinary data reads and keeps prototype-shaped property names inert.

Canonical serialization rejects direct subclass instances where required and avoids caller-owned method dispatch for protocol output. MajikService serialization rejects own validation/projection method shadows. ServiceBooking lifecycle and captured snapshot state use ECMAScript private fields; instances cannot be extended after construction and their prototype/class are frozen. Rejected service mutations preserve the previous state and timestamp.

These are structural and domain-integrity safeguards, not a cryptographic trust system. A valid unsigned envelope is not proof of origin, authorization, freshness or tamper evidence. Proxy traps can execute during JavaScript introspection; transparent same-realm proxies cannot be reliably detected.

### Capabilities

Each service owns a `MajikSKUCapabilityRegistry<TCapability>`. Capability keys are unique and capability count is bounded. Capability instances are excluded from metadata and the base JSON projection. The consuming application supplies capability implementations; MajikService does not serialize runtime callbacks or instances.

### JSON boundary

Phase 1 deliberately reuses the MajikSKU base JSON shape. The service validates its complete state before `toBaseJSON()` or `toJSON()`, and does not include the capability registry. A separate service `schemaVersion`, parser and domain DTO projection are reserved for the protocol phase.

## Phase 2 pricing implementation

### Optional price plans

`ServiceMetadata` may contain `pricing?: ServicePricing`. A missing plan is valid and represents a custom-quoted, complimentary or externally priced offering. Quote requests without a configured plan fail explicitly; no free price is inferred.

A plan declares one currency and bounded collections of components, modules, add-ons and adjustments. Component configurations are declarative data. The quote engine consumes explicit quantities, selections and caller-supplied tax amounts and returns a fresh line-item breakdown without persisting derived totals.

### Supported pricing composition

Components support fixed/base fees, time, quantity, sessions, bookings, projects, usage, recurring periods, volume/graduated tiers, rental-duration units, deposits and runtime extension keys. Time components specify units, increments, rounding and optional billable minimum/maximum. Volume tiers select one rate for all units; graduated tiers price units independently within ascending bands and require a final unbounded band.

Modules are selected once, add-ons by positive integer quantity, and plan adjustments are fixed or percentage discounts/surcharges. Percentage adjustments use the same pre-adjustment service subtotal; total discounts cannot exceed it. Tax lines are explicit Money inputs, never calculated from inferred tax rules. Deposits are reported separately from service revenue and divided into refundable/non-refundable totals.

### Money-aware trust boundary

MajikMoney instances contain Decimal internals and are not plain JSON graph values. Pricing metadata therefore uses a Money-aware clone/projection boundary:

- Validated `MajikMoney` instances are preserved in the service's live metadata.
- A bounded projection replaces those instances with canonical plain DTO-shaped records only while MajikSKU's generic metadata safety validator runs.
- Pricing validation separately inspects the live Money instances, verifies canonical currency identity, finite integer minor-unit representation, non-negative amounts and single-plan currency consistency.
- The public `cloneServiceData` helper remains JSON-only; Money-aware cloning is internal to the service model.
- Updates validate a complete Money-aware candidate and restore the previous metadata, settings, name, slug and timestamp if validation fails.

The quote engine is synchronous and performs only MajikMoney arithmetic. A quote result is never cached in service metadata.

### Custom runtime pricing

An extension component stores only a stable key and bounded JSON configuration. The caller supplies a runtime extension registry to `getPriceQuote` or `quoteServicePricing`; the callback returns a non-negative MajikMoney amount in the plan currency. Callback functions are not cloned, stored, or serialized.

## Phase 3 costing implementation

### Optional service-owned cost plans

`ServiceMetadata` may contain `costing?: ServiceCosting`, independently of optional pricing. A plan contains fixed, variable, labor and resource cost components in one MajikMoney currency. Each component is classified as direct or indirect and may have a category label.

Fixed amounts are allocated once per estimate scope. Non-fixed components consume explicit aggregate driver quantities; every such component requires a quantity, including zero for no usage. Labor components define time units, increments, rounding and optional billable minimum/maximum. Resource components accept explicit resource, time, booking, session, usage or period drivers.

### Cost estimates and unit economics

`estimateServiceCosting` returns ordered component lines and derives fixed, variable, direct, indirect and total cost totals. Component kind determines fixed/variable behavior; direct/indirect classification is orthogonal. All totals are reconciled from MajikMoney arithmetic and are never cached in metadata.

`calculateServiceUnitEconomics` combines a completed estimate with aggregate application-supplied revenue and a positive unit count for the same scope. It derives gross profit/margin from direct cost, contribution/margin from variable cost, estimated profit and markup from total cost, per-unit values and break-even. Non-positive contribution makes break-even unavailable. Zero denominators return null ratios. Revenue may be supplied from a pricing quote by the caller, but pricing is not required; tax and deposits should not be included when representing earned service revenue.

### Service integration

`setCosting` normalizes and atomically replaces the plan. `getCostEstimate` and `getUnitEconomics` produce fresh results from explicit caller inputs. Services without cost plans remain valid. Cost estimates do not represent payroll, expenses, accounting recognition, forecasts or actual financial statements.

## Phase 4 availability and capacity

Availability and capacity are optional service metadata, independent of service classification and pricing. The availability policy expresses weekly local windows in an explicit IANA time zone, date-specific closures/replacements, absolute blackouts and duration/lead-time/buffer constraints. The capacity plan expresses service concurrency limits and requirements for abstract resource classes.

Local wall-clock boundaries are resolved through the runtime IANA time-zone implementation. Repeated fall-back opening boundaries select the earlier instant and closing boundaries select the later instant; nonexistent spring-forward boundaries move forward by the transition gap. Candidate and blackout timestamps require explicit offsets. No calculation reads the implicit system clock; the caller supplies the asOf instant.

Availability and capacity evaluation consumes explicit snapshots of existing bookings/holds and resource-class capacity. It reports a deterministic result for those snapshots only. It does not create a booking, reserve capacity, persist state, acquire locks or guarantee that a later concurrent request will observe the same capacity.

Resource requirements use caller-defined category keys such as room or technician. The SDK does not own concrete rooms, people, equipment or inventory. When resource requirements exist, all overlapping occupancy records must provide their usage for those classes, and the caller must supply the current capacity for each class.

## Phase 5 standalone booking

The booking domain is separate from the catalogue service. ServiceBooking has a branded caller-supplied ID, a service reference, an offset-aware schedule, a participant count, opaque participant/resource references, an optional MajikMoney quote snapshot and a normalized booking-policy snapshot. A booking is never stored as an embedded service metadata collection.

A service may carry an optional bookingPolicy. The factory validates and normalizes it; setBookingPolicy replaces it through the existing atomic service update path. createBooking binds the service ID and captures the current policy. When availability or capacity is configured, the method requires an explicit occupancy/resource snapshot and checks the proposed interval through the Phase 4 evaluator before returning the booking. Capacity-only services are evaluated even without an operating calendar. It does not reserve the capacity or protect a later database write from a race.

The policy snapshot defines whether holds are allowed, hold duration, participant bounds, cancellation permission/notice and rescheduling permission/notice. Existing bookings retain their captured policy and quote even when the service configuration changes.

Lifecycle transitions are explicit and use caller-supplied timestamps: pending/held bookings may be confirmed; held/pending/confirmed bookings may be cancelled or rescheduled subject to their snapshot policy; held bookings may expire after their deadline; and confirmed bookings may complete after their scheduled end. Terminal states cannot transition again, and transition timestamps cannot move backwards.

Participant and resource references are opaque. Participant details are bounded JSON attributes; a resource allocation names a reference, abstract resource class and positive integer quantity. Directories and identity resolution remain the application's responsibility.

The standalone booking V1 protocol is versioned independently from MajikSKU, projects MajikMoney amounts to canonical integer-minor-unit DTOs and reconstructs them through MajikMoney during parsing. It rejects unsupported schema versions, unknown fields and oversized JSON text.

## Later domain boundaries

One MajikService represents one independently configurable service offering or plan. Operational records that can grow independently remain separate:

- ServiceBooking is a standalone booking lifecycle.
- ServiceRentalAgreement is a standalone rental lifecycle.
- ServiceUsageEvent is a caller-persisted usage input, not an embedded service history.

The SDK provides deterministic validation and calculations. The consuming application owns persistence, distributed coordination, access control, payment collection, notifications, transaction identity and audit history.

## Planned module responsibilities

| Module | Responsibility |
| --- | --- |
| `core/majik-service.ts` | MajikSKU subclass, service metadata, service-owned operations |
| `core/factory/` | Service initialization and conservative defaults |
| `core/contracts/` | Service, pricing, costing, availability, capacity and later operational/protocol contracts |
| `core/constants/` | Service classifications, lifecycle values, schema versions and limits |
| `core/types/` | Branded service/booking/rental identifiers and typed attributes |
| `core/validation/` | Service-specific validation codes and complete-state validation |
| `core/pricing/` | Price-plan normalization, component calculation, tier selection, runtime extensions and quote breakdowns |
| `core/costing/` | Cost-plan normalization, fixed/variable/labor/resource estimate lines, direct/indirect totals, unit economics, margins, markup and break-even |

| `core/availability/` | IANA-zone schedules, windows, date overrides, blackouts, duration rules and schedule evaluation |
| `core/capacity/` | Service concurrency, abstract resource requirements and snapshot-based capacity calculations |
| `core/booking/` | Standalone booking policy, participant/resource snapshots, lifecycle transitions and V1 serialization |
| `core/utils/service-date-time.ts` | Internal ISO instant, local date and IANA-zone boundary helpers |
| `core/booking/` | Standalone booking model, policies, lifecycle and quote snapshots |
| `core/usage/` | Meter definitions, quota windows, event aggregation and overage calculations |
| `core/rental/` | Rental configuration, standalone agreement lifecycle and rental charges |
| `core/planning/` | Bounded demand forecast and supply/capacity plan normalization, canonical period identity and deterministic comparison |
| `core/finance/` | On-demand service-level financial projections and scenarios |
| `core/serialization/` | Explicit MajikMoney DTO projection and reconstruction |
| `core/protocol/` | Service, booking and rental versioned parsers and serializers |
| `core/capabilities/` | Composition of MajikSKU runtime capability and extension contracts |
| `core/utils/` | Bounded JSON cloning and internal Money-aware cloning/projection, plus dates, periods, quantities and common pure helpers |

The implementation may split or combine files within these responsibilities when tests and dependency direction remain clear.

## Domain model

### Service metadata

Service metadata extends MajikSKU base metadata with bounded JSON-compatible attributes and optional pricing, costing, availability/capacity, booking, usage and rental policies. Planning records remain standalone caller-owned values and are not embedded in service metadata. Not every service must be bookable, metered, rentable or planned.

Built-in service types are classifications such as appointment, project, usage-based, rental, recurring, event, digital and other. The type generic remains extensible. Capability support is not hard-coded to a service type.

### Pricing

Pricing is a composable plan of typed components. Components can represent a fixed/base fee, time, quantity, session, booking, project, recurring charge, usage, tiered charge, rental duration, module, add-on, deposit or explicit adjustment.

Time pricing specifies the billing unit, increment, rounding rule and min/max billable amount. Tiered pricing distinguishes volume tiers from graduated bands. Modules/add-ons are selected inputs, not hidden mutable service state.

A quote returns normalized line items, component references, quantities, unit rates, adjustments, deposits/tax amounts where supplied, and a total breakdown. Persisted pricing configuration is declarative and JSON-compatible. Custom pricing extensions are runtime registrations with typed input/output contracts; callbacks are not serialized or executed from untrusted data.

### Costing

Cost components support fixed, variable and driver-based costs such as per hour, booking, session, resource, usage unit or service period. Cost totals and profitability are derived on demand. No stale subtotals or finance cache are stored in mutable metadata.

### Availability and capacity

Schedules use an explicit IANA time-zone identifier. Absolute intervals use unambiguous ISO timestamps. The model supports operating windows, recurring weekly availability, date overrides, blackout periods, booking duration, increments, lead times, resource requirements and capacity constraints.

Availability evaluation is deterministic over the service's policy and caller-supplied existing bookings/holds. The application is responsible for transactional enforcement and concurrency.

### Booking

ServiceBooking is a standalone operational record with a caller-supplied branded identifier, service reference, explicit schedule and lifecycle timestamps, participant count, opaque participant/resource references, captured booking-policy snapshot and optional MajikMoney quote snapshot. It is never embedded in service metadata. The Phase 5 model validates its own state and supports held, pending, confirmed, completed, cancelled and expired statuses.

The service factory accepts optional bookingPolicy configuration. MajikService.setBookingPolicy validates replacements through the atomic update path, while MajikService.createBooking binds the service ID and captures the current policy. When availability or capacity is configured, creation requires a caller-provided occupancy/resource snapshot and evaluates it using Phase 4; capacity-only services are evaluated without an operating calendar. This is a snapshot check, not a reservation or distributed lock.

The booking V1 envelope is independently versioned and implemented through serializeServiceBooking and parseServiceBooking. Every Money value is serialized to a canonical DTO and restored through MajikMoney.


### Usage and quotas

Phase 6 adds an optional declarative `ServiceUsagePolicy` to service metadata. A policy owns bounded meter definitions and at most one quota per meter. Quotas define an IANA time-zone calendar period, included units, optional advisory soft threshold, optional hard threshold, a bounded rollover cap and optional MajikMoney overage pricing. Stable branded meter/event IDs are caller-assigned.

Usage events are immutable, validated caller inputs. The SDK aggregates a bounded batch over a half-open period window, rejects duplicate IDs by default, and can ignore identical retries within that same batch. It calculates quota status, remaining allowance, overage and capped rollover from an explicit previous-carryover snapshot. It never stores events, mutates a quota ledger or claims distributed deduplication/concurrency guarantees.

### Rental

Rental policy is optional service metadata, while each rental is a standalone ServiceRentalAgreement with a caller-supplied branded ID. The factory validates rental policy and the service exposes atomic setRentalPolicy replacement plus createRentalAgreement. Creating an agreement captures the current policy and a separate deposit snapshot; future service policy edits do not rewrite existing agreements.

Agreements retain the owning ServiceId, optional booking ID, explicit-offset period, IANA time-zone label, bounded opaque asset references, policy snapshot and lifecycle history. Checkout, extension, return and cancellation use explicit timestamps and reject invalid state or backwards time. Overdue is derived from a caller-supplied instant rather than a persisted clock-driven state.

Late fees use the captured MajikMoney price per started interval with an explicit cap. Additional charges are caller-assessed positive MajikMoney records that may be added only after return. Deposits remain separate from earned revenue. The SDK does not own inventory, custody, inspection, damage adjudication, refunds, payment settlement or accounting recognition.

The standalone rental V1 serializer and parser own their version independently from MajikSKU and ServiceBooking. They project Money to canonical integer-minor-unit DTOs, bound JSON input, reject unknown fields and verify lifecycle/extension consistency. Phase 8 planning records are bounded data contracts and do not yet have a separate versioned planning wire protocol.

### Planning and finance

Phase 8 introduces standalone ServiceDemandForecast and ServiceSupplyPlan records. Each plan has a caller-assigned branded identity, owning service ID, one discriminated measure/unit basis and a bounded set of explicit half-open periods. Period boundaries are offset-aware instants normalized to canonical UTC ISO strings; the stable period ID is derived from the normalized start and end. Periods are ordered, unique and non-overlapping.

Demand and supply stay separate. A forecast supplies expected demand and optional minimum/maximum bounds for exactly one measure: bookings, sessions, participants, billable time, one configured usage meter or rental-period counts. A supply plan supplies planned capacity plus an explicit committed-quantity snapshot in the same unit. Counts, usage and rental-period values are integers; billable time has bounded decimal precision. Meter-based plans must match the service usage policy's meter ID and unit.

The pure evaluator requires the same service, measure, unit and exact period set. Forecast demand already represents total expected demand; committed quantity is treated as a floor, not added again. Projected demand is max(expected demand, committed quantity), headroom is capacity minus projected demand, per-period uncovered demand is its positive shortfall, and aggregate uncovered demand sums period shortfalls so spare capacity in one interval cannot mask demand in another. Utilization is projected demand divided by capacity (null at zero capacity). Aggregates are checked against configured bounds.

Plans are caller-owned estimates and snapshots. MajikService can bind its own service ID when creating them, but it does not generate plan IDs, persist or refresh plans, infer demand, choose committed records, reserve resources, create bookings or make accounting claims.

### Financial projections

Phase 9 adds an on-demand financial projection domain in `src/core/finance/`. The pure `projectServiceFinancials` function combines a matching forecast and supply plan with an explicit quote and cost-estimate input for every period. `MajikService.projectFinancials` binds the configured service pricing, costing and usage policy and rejects plans belonging to another service.

Each interval is an independent quote/cost scope. Delivered service units are projected demand capped by capacity. The caller maps those units to each pricing and costing component by supplying its own driver quantities; no implicit conversion or component inference occurs. Fixed costs apply once per interval scope. The period and aggregate outputs include service revenue, separate explicit taxes and deposits, fixed/variable/direct/indirect/total cost, gross profit, contribution, estimated profit, utilization, margin and per-unit metrics. Zero-denominator ratios and zero-delivery per-unit values are null.

Only the quote's service subtotal is treated as service revenue. Taxes and deposits remain separate. Break-even uses aggregate fixed costs and blended contribution per delivered unit. Optional scenario overlays apply bounded other-income and other-expense amounts to explicit periods and leave the base projection unchanged. Results are derived estimates, not accounting records, ledger entries, tax outputs, cash flow or company-wide runway. No projection is persisted or serialized.

## Mutation and validation

Mutations prepare detached candidate data, normalize supported nested structures, validate the complete candidate and then commit. Rejected changes must not partially mutate state or advance timestamps.

Input inspection must use own data descriptors and bounded plain-data graph checks. Do not invoke user-defined getters or accept unbounded object graphs. Runtime extension instances and calculated outputs remain outside serialized configuration.

## Protocol ownership

Phase 10 implements the MajikService V1 envelope with two independent version owners: `schemaVersion` is MajikService-owned, while `baseSchemaVersion` is read from the MajikSKU public contract. The serializer emits the complete MajikSKU projection plus service metadata/settings and a `MajikService` JSON marker. Parsing accepts JSON text or a bounded plain data object, rejects unknown fields and version/marker mismatches, verifies duplicated root category/type/status values, reconstructs the schema-defined Money leaves and runs full service validation before returning.

`MajikService.toJSON()` adds the service schema version to the inherited base projection; inherited `serialize()` therefore emits the same service envelope. The explicit `serializeMajikService` / `parseMajikService` functions provide the typed wire API. `MajikServiceJSON` projects live `MajikMoney` values to canonical `ServiceMoneyDTO` values; parsing uses `MajikMoney.fromMinor` and never floating-point conversion. Money restoration is schema-aware: it targets pricing, costing, usage-overage and rental-policy Money fields only, so an arbitrary JSON object with a MajikMoney type marker inside attributes or extension configuration remains ordinary data.

The service envelope excludes runtime capabilities, callbacks, demand/supply planning snapshots, financial projections, calculated quotes/cost caches and unbounded operational histories. The parser applies a 2 MiB protocol bound and a 128-digit Money amount bound, while nested policy validation delegates to each existing domain normalizer. ServiceBooking V1 and ServiceRentalAgreement V1 remain independent standalone protocols with their own versions and DTO reconstruction.

See [Protocol](./PROTOCOL.md).
