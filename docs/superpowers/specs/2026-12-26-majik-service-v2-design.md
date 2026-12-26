# MajikService 2.0 — Design Specification

**Status:** Proposed for review  
**Date:** 2026-12-26  
**Package:** `@thezelijah/majik-service`  
**Foundation:** `@thezelijah/majik-sku` and `@thezelijah/majik-money`

## 1. Intent

Rebuild MajikService as a general-purpose, service-centric TypeScript domain SDK. It should model service definitions and support composable pricing, costing, availability, bookings, usage quotas, rentals, planning and service-level financial modelling across industries.

This is a clean breaking rewrite targeting version 2.0.0. The existing 1.x API, data model and serialized shape are not compatibility requirements. MajikService is a domain SDK, not a booking marketplace or enterprise back-office system.

## 2. Context and repository findings

The current repository is a small TypeScript package with a flat source layout: `src/majik-service.ts`, `src/types.ts`, `src/enums.ts`, `src/utils.ts` and `src/index.ts`. Its main model combines service identity, a single rate, Cost of Service components, monthly capacity and cached monthly finance. The package test script is a placeholder.

MajikProduct 2.0 provides the relevant migration precedent: a focused domain extension of MajikSKU, domain-oriented `src/core` modules, explicit root and focused facades, contracts, constants, types, validation, factories, protocol and serialization, Vitest runtime/type tests, package verification and comprehensive documentation.

MajikProduct directly extends MajikSKU and uses MajikMoney. MajikService should follow that same architecture pattern while owning service-specific domains.

## 3. Approaches considered

### Booking architecture

1. **Service definition only — rejected.** MajikService would only model pricing and booking policy; consumers would have to build their own booking entity and lifecycle. This is smaller but does not provide the requested reusable booking-management domain.
2. **Bookings embedded in MajikService — rejected.** An ever-growing booking collection would make a service definition an unbounded aggregate, couple catalogue edits to operational history, and blur persistence and concurrency boundaries.
3. **Hybrid domain — selected.** MajikService owns service definitions and policies. ServiceBooking and ServiceRentalAgreement are standalone entities; usage events are separately supplied inputs. This supports a richer SDK without embedding unbounded histories or pretending to provide database transactions.

### Pricing architecture

1. **Single rate union — rejected.** One fixed/time/usage union makes combinations such as base fee plus hourly labor plus add-ons and deposits awkward, and tends to create a growing set of mutually exclusive special cases.
2. **Composable typed price components — selected.** A service price plan is a bounded composition of typed components and adjustments. This makes base-plus, modular, tiered, time, recurring, quota and rental pricing combinations explicit and testable.
3. **Arbitrary serialized pricing callbacks — rejected.** Functions are not portable data, cannot be safely parsed, and make quotes difficult to reproduce. Custom behavior uses typed runtime extension registrations while serialized configuration remains declarative JSON-compatible data.

### Service classification

A type-driven architecture where `rental` can only rent, `appointment` can only book, or `digital` can only meter was rejected. Built-in types classify a service; capabilities are independently composable and may be added through typed extensions.

## 4. Goals

- Extend `MajikSKU<TMetadata, TSettings, TId>` directly.
- Reuse MajikSKU identity, catalogue metadata, settings, lifecycle, safe update, validation, base serialization and capabilities.
- Support built-in and custom service classifications without coupling them to capabilities.
- Provide composable fixed, time, daily, session, quantity, project, recurring, tiered, usage, quota, rental, base-plus, modular and add-on pricing.
- Return deterministic quotes with line-item breakdowns.
- Model direct/indirect, fixed/variable, labor, resource, booking, time and usage-based costs.
- Model time-zone-aware availability, capacity policies, booking records, usage policies and rental agreements.
- Keep demand forecasts, supply plans and operational records distinct.
- Provide service-level financial projections and scenario analysis.
- Use MajikMoney for every monetary amount and calculation.
- Define versioned, validated service, booking and rental protocols.
- Deliver strict TypeScript, explicit public imports, Vitest runtime tests and compile-time API tests.

## 5. Non-goals and anti-goals

- No compatibility façade, alias layer or automatic parser for MajikService 1.x.
- No booking marketplace, calendar provider, CRM, customer directory, workforce system or resource directory.
- No database, persistence adapter, distributed locking, transaction coordination or concurrency guarantee.
- No payment processing, subscription collection, invoicing or refund settlement.
- No append-only usage ledger or exactly-once distributed event ingestion.
- No asset/warehouse inventory, inspection evidence or damage adjudication system.
- No accounting ledger, payroll, tax-compliance engine or actual financial statements.
- No implicit foreign-exchange conversion or floating-point money arithmetic.
- No serialized functions, callbacks, arbitrary code or executable pricing rules.
- No persistent derived finance/quote caches.
- No explicit or inferred `any`, duplicated MajikSKU logic, or alternate money library.
- No CI workflow additions unless separately requested.

## 6. Architectural decisions

### MajikSKU owns shared catalogue foundations

Use MajikSKU directly. Reuse caller-supplied identity, name/slug/category, SKU metadata, descriptions, photos, timestamps, status, visibility, restrictions, validation composition, safe updates, base JSON projection and capability registry contracts. Do not copy these behaviors.

### MajikMoney owns monetary representation

All live prices, cost values, deposits and financial adjustments are MajikMoney instances. Values in a calculation must share the configured currency. Mixed currencies are rejected; explicit conversion belongs to the consuming application.

### Service identity and classification

One MajikService represents one independently configurable service offering or plan. Optional family grouping may relate offerings without creating embedded children. Built-in types include appointment, project, usage-based, rental, recurring, event, digital and other; custom string-literal types remain supported. Status, visibility and capability configuration remain separate.

## 7. Domain model

### Service metadata and capabilities

Service metadata extends MajikSKU base metadata with service-specific attributes and configuration for pricing, costing, planning, and optional operational capabilities. Booking, availability, usage and rental settings may be absent for service types that do not need them. A service may combine any of these capabilities.

### Composable pricing

A ServicePricing plan contains a bounded, ordered set of typed components and adjustments. Component kinds cover:
- fixed/base fee;
- time/duration (minute, hour, day, week, month or application-defined supported unit);
- session, booking, project or quantity;
- recurring charge;
- volume or graduated tier;
- usage and quota overage;
- rental duration;
- module and add-on;
- deposit and explicit adjustment.

Time components define billable increment, rounding mode and optional minimum/maximum duration. Tier definitions distinguish volume from graduated semantics. Conditions/modifiers can use supported declarative context such as day/time windows, quantity and booking lead time. Application-specific pricing uses registered typed extensions.

A price quote is deterministic from the plan and explicit quote inputs. It returns line items, quantity/unit information, applied tier/modifier details, subtotal/adjustments/deposit/tax inputs and total. Refundable deposits and tax amounts are distinguishable from earned service revenue. The engine does not calculate tax law or infer external fees.

### Costing

ServiceCostComponent supports fixed, variable or driver-based values including per booking, hour, session, resource, usage unit and service period. Component IDs are stable and caller-supplied. Subtotals, unit cost, unit profit, margin, markup and contribution are derived from inputs and MajikMoney; they are not cached.

### Availability and capacity

Availability models include an IANA time zone, weekly operating windows, date overrides, blackout periods, booking duration, booking increments, lead-time constraints and resource requirements. Absolute intervals use unambiguous ISO timestamps.

Capacity plans describe expected available units, people, resource-hours or other explicit capacity measures. They are not actual bookings. Availability checks evaluate policy against supplied existing booking/hold records; the SDK does not lock a resource or guarantee that two concurrent applications cannot claim the same slot.

### ServiceBooking

ServiceBooking is a standalone record, not a MajikSKU subclass. It uses a caller-supplied ID and contains service reference, schedule, participant/customer references, resource references, selected modules/add-ons, a quote snapshot and lifecycle state.

The lifecycle has explicit validated transitions for request/hold/confirmation, progress, completion, cancellation, no-show and expiry. Exact state names and transition graph are implementation decisions governed by the public contract and tests. Holds require expiry semantics. A booking snapshots the accepted price plan/quote so current service pricing changes do not rewrite the historic agreement.

The application owns persistence, access checks, audit events, notifications, payment state, locking, optimistic concurrency and idempotency.

### Usage and quotas

ServiceUsagePolicy defines meters, units, quota periods, included quantities, rollover, soft/hard limits and overage pricing. ServiceUsageEvent is a bounded record supplied by the application. Pure aggregation functions calculate consumption, remaining quota and overage. The application owns storage, authorization, deduplication and concurrent enforcement.

### Rental agreements

ServiceRental configuration defines allowed durations, rate basis, minimum rental period, deposit, extension policy, return policy and late charges. ServiceRentalAgreement is a standalone lifecycle entity linked to a service and optionally a booking. It snapshots applicable commercial terms. Deposits are separately tracked from earned revenue; the SDK does not determine when a deposit is legally or financially recognized.

### Planning

Demand forecasts and supply/capacity plans remain distinct. Forecast metrics can represent bookings, sessions, participants, billable time, usage or rental periods, with explicit units. Actual bookings and usage events are not generated from forecasts.

### Financial modelling

Period projections calculate estimated gross/net revenue, direct cost, gross profit, contribution, margin, utilization, break-even and scenario outputs from explicit forecast, pricing and cost inputs. Taxes and operating expenses are explicit scenario amounts supplied by the application; the SDK does not infer tax treatment. Outputs are estimates, not accounting entries or actual cash flows.

## 8. Validation and mutation semantics

- Compose inherited and service-specific validation results.
- Provide stable service-domain validation codes.
- Validate all monetary values, currency, component IDs, quantities, tiers, durations, time zones, intervals, schedules, quota periods, booking transitions, rental states and planning data.
- Inspect bounded own data properties without executing accessors.
- Reject cycles, sparse arrays, unsupported values and unsafe data graphs at protocol boundaries.
- Prepare detached candidate state, normalize it, validate the full candidate and commit atomically.
- Failed mutations must not change state or timestamps.
- Keep derived values out of serialized mutable metadata.

## 9. Protocol and serialization

MajikService owns a service `schemaVersion` and includes the independent MajikSKU `baseSchemaVersion`. ServiceBooking and ServiceRentalAgreement are standalone records with their own protocol versions.

All MajikMoney values are explicitly converted to canonical MajikMoney JSON DTOs. Runtime extension/capability instances, callbacks, derived projections and operational histories are not embedded in the service envelope.

Parsers accept JSON text or bounded plain data objects, reject unknown fields and unsupported versions, validate every supported domain object, reconstruct Money values and validate the final model. The 1.x JSON shape is rejected; migration is explicit and external.

## 10. Public API and package layout

Public import paths:
- `@thezelijah/majik-service`
- `@thezelijah/majik-service/majik-service`
- `@thezelijah/majik-service/utils`

Expected layout:
- `src/index.ts` — root facade.
- `src/majik-service.ts` — focused service-domain facade.
- `src/core/**` — implementation modules by domain.
- `tests/unit/**` — runtime tests.
- `tests/types/**` — compile-time API tests.
- `docs/**` — API, architecture, protocol and maintenance documentation.

Internal `src/core/**` paths are not public imports.

## 11. Engineering constraints

- Strict TypeScript and ES modules, following MajikProduct's package and test conventions.
- Reuse current MajikProduct dependency conventions: MajikSKU as a dependency and MajikMoney for every money operation. Exact minimum versions are checked when implementation starts.
- Use import type for type-only imports and explicit named public exports.
- No explicit/inferred `any`.
- Use Vitest; type tests must be included in typecheck.
- Include package-tarball import tests and documentation link checks.
- Preserve current ISC license unless separately approved.
- No CI workflow addition unless separately requested.
- Keep version 2.0.0 as the target package version.
- Do not merge, publish, tag or release without explicit approval.

## 12. Delivery roadmap

0. Package foundation.
1. Service foundation and MajikSKU integration.
2. Composable pricing.
3. Costing.
4. Availability and capacity.
5. Booking lifecycle.
6. Usage and quotas.
7. Rental lifecycle.
8. Planning.
9. Financial modelling.
10. Protocol and serialization.
11. Public API and package readiness.
12. Security hardening.
13. Documentation and release readiness.

Each phase requires focused runtime tests and compile-time tests where relevant. See `ROADMAP.md` and `CHECKLIST.md`.

## 13. Acceptance criteria

The rewrite is acceptable when the goals and boundaries above are implemented, verified, documented, and independently reviewed. Specifically: direct MajikSKU inheritance; extensible typed service model; deterministic composable pricing; MajikMoney-only monetary logic; domain-separated costing, availability, capacity, booking, usage, rental and planning; standalone operational entities; safe versioned protocols; tested public package exports; and no accidental 1.x compatibility.

## 14. Builder review

This proposal was reviewed from the perspective of an implementation engineer. The material choices are specified: hybrid entity ownership, pricing composition, capability extensibility, currency ownership, protocol boundaries and application-owned infrastructure. Exact public signatures, validation limits, state transition names and focused file decomposition are left to the implementation plan, provided they satisfy this specification.

## 15. Repository evidence reviewed

- Current MajikService main: flat TypeScript source, one rate object, Cost of Service, monthly capacity and cached finance; test command is a placeholder.
- MajikProduct 2.0 main: direct MajikSKU inheritance, domain modules, typed contracts, protocol/serialization, Vitest, package checks and documentation conventions.
- MajikSKU main: shared SKU superclass, generic metadata/settings, validation/update/serialization, capability registry and safe-data utilities.
- MajikProduct package metadata currently depends on MajikSKU and MajikMoney, providing the nearest existing dependency convention for this rewrite.
