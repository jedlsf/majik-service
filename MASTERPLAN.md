# MajikService 2.0 — Masterplan

## Mission

MajikService is a strongly typed, service-centric domain SDK for defining, pricing, costing, scheduling, booking, metering, renting, planning, and financially modelling services across industries.

It is built on MajikSKU rather than introducing a second catalogue foundation. MajikSKU owns shared service identity and catalogue behavior; MajikService adds service-specific commercial, operational, and lifecycle models. MajikMoney is the sole monetary abstraction.

The target is a clean, breaking 2.0.0 release. The legacy 1.x API and serialized shape are not compatibility requirements.

## Service definition

One MajikService represents one independently configurable service offering or service plan. It owns its catalogue identity, service classification, descriptions, pricing, cost model, availability and capacity policies, and optional operational configuration such as booking, usage, and rental policies.

Related offerings may share an optional family grouping identifier. A family is a grouping relationship, not a parent object that embeds service definitions or shares mutable pricing and capacity state.

Built-in service types are classifications rather than capability switches. A service may combine booking, recurring billing, usage quotas, resources, and rental behavior regardless of its primary type. Applications may add string-literal service types.

## Selected architecture: hybrid domain

MajikService owns service definitions and the policies used to evaluate them. Operational records that can grow independently are separate domain entities:

- MajikService — catalogue definition and policy.
- ServiceBooking — one booking or reservation lifecycle.
- ServiceRentalAgreement — one rental lifecycle linked to a service and, where relevant, a booking.
- ServiceUsageEvent — a bounded usage input record; usage history is persisted by the consuming application.

A service definition must not contain an unbounded collection of bookings, rentals, or raw usage events.

The SDK provides deterministic validation, calculations, normalization, and state transitions. The consuming application owns persistence, distributed coordination, access control, payment collection, notifications, transaction identity, and actual audit history.

## Supported service domains

| Domain | Examples | Model support |
| --- | --- | --- |
| Professional services | Consulting, legal, accounting, design, editing | Project, hourly, session and modular pricing; labor costing; bookings and forecasts |
| Appointments | Clinics, salons, coaching, repair appointments | Availability, duration, staff/resource requirements, booking policies and lifecycle |
| Events and group services | Workshops, classes, seminars, tours | Participant counts, group bookings, capacity, per-seat pricing and scheduling |
| Digital services | SaaS features, API access, hosting, downloads-as-a-service | Recurring and usage pricing, meters, quotas, included allowances and overages |
| Rentals | Vehicles, equipment, rooms, studios, facilities | Duration pricing, deposits, availability, extensions, returns and late charges |
| Operational services | Maintenance, logistics, cleaning, managed services | Resource-based costs, recurring schedules, capacity and financial projections |
| Custom services | Industry-specific or application-defined offerings | Extensible service type, typed attributes, capabilities and pricing extensions |

## Goals

1. Extend MajikSKU directly and reuse its identity, metadata, settings, lifecycle, validation, safe updates, base serialization, and capability contracts.
2. Provide a composable pricing engine that supports fixed, time, daily, recurring, session, quantity, tiered, usage, quota, rental, base-plus, modules, add-ons, and explicit adjustments.
3. Model direct, indirect, fixed, variable, labor, resource, and usage-driven service costs.
4. Separate service availability, capacity policies, and operational bookings.
5. Provide standalone booking and rental lifecycle models without embedding their records in a service.
6. Model meters, quota policies, usage events, and deterministic consumption/overage calculations.
7. Keep forecasts, planned capacity, actual bookings, usage events, and rental agreements distinct.
8. Provide on-demand service-level financial estimates and runway-model inputs.
9. Define explicit, versioned serialization contracts for service definitions and standalone operational records.
10. Publish a small, explicit, strongly typed ESM API with runtime and compile-time tests.
11. Document the boundary between SDK domain behavior and application infrastructure.

## Pricing design principles

Pricing is a composition of typed components, not a single `amount + unit` pair. A price plan can combine a base charge, time or quantity charges, tiers, modules, add-ons, recurring components, usage components, deposits, and explicit adjustments.

Tiered pricing distinguishes:
- **Volume tiers:** one selected tier rate applies to all billable units.
- **Graduated tiers:** each rate applies only to units within its own band.

Duration billing defines its unit, increment, rounding, minimum, and maximum rules. Pricing calculations return a deterministic quote with line-item breakdowns. All monetary values use MajikMoney and one quote currency.

Custom pricing must remain safe and portable. Persisted configuration is declarative JSON-compatible data. Applications may register runtime pricing extensions through typed capability/extension contracts; arbitrary JavaScript callbacks are never serialized or executed while parsing untrusted data.

The engine calculates configured amounts; it does not infer tax law, payment fees, exchange rates, or external market prices. Explicit adjustments may be supplied by the application.

## Booking and resource boundaries

ServiceBooking is a standalone entity with caller-supplied identity, service reference, schedule, participants, selected modules/add-ons, resource references, a pricing snapshot, and a validated lifecycle.

A booking snapshots its agreed quote so later changes to the service price plan do not silently rewrite an existing booking. The SDK may evaluate availability against a caller-supplied set of existing bookings and holds, but it does not own a database, lock resources across processes, or guarantee concurrency safety. The application must implement transactional persistence, locking or optimistic concurrency, and idempotency.

Customer and resource directories remain application-owned. Booking records use opaque references and bounded, typed data rather than attempting to become a CRM or resource-management database.

## Usage and quota boundaries

A service may define meters, quota periods, included allowances, soft or hard limits, rollover policy, and overage pricing. Usage events are supplied to pure aggregation and evaluation functions. The SDK does not persist an append-only event ledger or provide distributed exactly-once ingestion. The application owns event persistence, deduplication, authorization, and enforcement across concurrent requests.

## Rental boundaries

Rental configuration belongs to a service definition; each actual rental is represented by a separate ServiceRentalAgreement. The agreement captures a bounded period, optional booking link, opaque asset references, policy snapshot, deposit snapshot, checkout/return state, extensions, late-charge result and explicit post-return additional charges. Deposits are kept separate from earned service revenue; settlement and accounting recognition are application-owned.

Physical asset inventory, inspection evidence, damage adjudication, payment refunds, and legal rental terms remain application-owned integrations or records.

## Planning and financial modelling

Service planning keeps demand forecasts and supply/capacity plans separate. Forecast inputs may represent bookings, sessions, participants, billable time, usage units, or rental periods. These quantities must not be treated as interchangeable.

Monthly and period-based projections derive expected revenue, direct costs, gross profit, contribution margin, utilization, and configurable net scenarios from current pricing/costing and explicit forecast inputs. No derived financial values are persisted as mutable cache state.

Forecasts are estimates, not actual bookings, usage, cash receipts, accounting entries, tax calculations, or financial statements. MajikService may expose clean inputs and outputs for MajikRunway but does not become a company-wide runway or treasury engine.

### Phase 9 financial projection rules

Financial projections are assembled from a matched demand forecast and supply plan plus an explicit input for every interval. Delivered units are `min(projectedDemand, capacity)`; the caller is responsible for aligning price and cost driver quantities to those units. The interval is the estimate scope, so fixed cost components apply once per interval.

Service revenue is the configured quote's `serviceTotal`. Explicit quote taxes and deposits are surfaced separately and excluded from revenue; deposits are not automatically collected, refunded or recognized. Profit metrics reuse MajikMoney calculations and the existing cost estimate engine. Scenario overlays contain only explicit other-income and other-expense adjustments and never mutate the base projection.

These outputs are estimates, not a ledger, cash-flow statement, tax computation, payment settlement, payroll, financial statement or company-wide runway. Projections are not persisted or serialized as a financial protocol.

## Non-goals

MajikService is not:
- a booking marketplace, calendar hosting service, CRM, workforce scheduler, or resource directory;
- a database, event store, transaction processor, distributed lock manager, or concurrency-control service;
- a payment gateway, invoicing system, subscription collection engine, or refund processor;
- an accounting ledger, tax-compliance engine, payroll system, or source of actual financial statements;
- an external forecasting, demand-planning, or optimization service;
- a legacy 1.x compatibility or migration layer.

## Engineering constraints

- Package target: `@thezelijah/majik-service` version `2.0.0`.
- Extend `MajikSKU<TMetadata, TSettings, TId>` directly.
- Use public MajikSKU entry points and contracts; do not copy its implementation.
- Use `@thezelijah/majik-money` for every monetary value and calculation.
- Use strict TypeScript, ESM, explicit public facades, and no explicit or inferred `any`.
- Validate bounded own-data input without invoking caller-defined getters.
- Validate complete candidate state before mutation; failed updates must not partially commit or advance timestamps.
- Do not persist derived quote, cost, or finance caches in mutable metadata.
- Keep protocol versions explicit and reject unsupported versions and unknown fields.
- Keep runtime capabilities and executable extension instances out of serialized data.
- No CI workflow additions unless separately requested.
- No package publication, release tag, or merge is implied by this design.

## Acceptance criteria

1. MajikService directly extends MajikSKU and does not duplicate shared catalogue behavior.
2. Built-in and custom service types are strongly typed.
3. Pricing supports the documented composable charge types, tiers, billing increments, modules, add-ons, quotas, and deterministic breakdowns.
4. All money uses MajikMoney; mixed currencies and invalid monetary values are rejected.
5. Costing supports unit, time, booking, resource, usage, fixed, and variable drivers without stale cached subtotals.
6. Availability, capacity, and bookings are distinct; booking conflicts are evaluated only against supplied records.
7. ServiceBooking exposes validated standalone lifecycle transitions and immutable pricing snapshots.
8. Usage/quota evaluation is deterministic and does not claim distributed deduplication or persistence.
9. Rental agreements are standalone and distinguish refundable deposits from earned revenue.
10. Forecasts, capacity plans, bookings, usage events, and rentals remain separate.
11. Financial outputs are derived estimates, not actual accounting records.
12. Versioned service, booking, and rental protocols round-trip supported fields and reject unsafe or unsupported payloads.
13. Public package exports, declarations, tests, examples, and documentation agree.
14. Type tests, unit tests, typecheck, build, package smoke tests, and documentation checks pass before release review.

## Implementation progress

As of 27 December 2026, Phases 0–11 have been merged. Phase 10 introduced the independent MajikService V1 envelope, schema-aware Money DTO projection and reconstruction, and bounded protocol parsing. Phase 11 completed the curated public facades, package export allowlist, packed-tarball declaration/runtime checks and package metadata contract.

Phase 12 is being delivered as one consolidated security-hardening PR. It applies aggregate graph-node and string-character budgets to ordinary and Money-aware input cloning; rejects duplicate JSON object keys before last-key-wins parsing; routes the service, booking and rental V1 text parsers through a shared bounded JSON scanner; bounds booking Money DTO amounts; rejects booking serializer subclass dispatch; and encapsulates booking lifecycle state in ECMAScript private fields. Adversarial tests cover prototype-shaped keys, accessors, proxy traps, rollback, duplicate keys, oversized payloads and serializer shadowing. Local npm run check and independent review remain outstanding. This progress note does not claim cryptographic authenticity for unsigned protocol data.

## Phase 12 security hardening

The SDK treats caller-supplied objects and protocol text as untrusted input. A successful parse establishes structural and domain validity only. It does not authenticate an author, authorize a tenant, prevent replay, establish freshness, or prove that a persisted copy has not been replaced.

The implementation uses explicit per-protocol byte ceilings, MajikSKU's existing nesting and per-container ceilings, plus service-wide aggregate limits of 50,000 visited graph nodes and 1,048,576 string characters. Keys and decoded string values count toward the character budget. Money-aware cloning accounts for the canonical Money DTO representation as well as ordinary data.

JSON text is scanned before materialization. Duplicate decoded keys, including escaped-equivalent spellings, are rejected rather than silently resolved by JSON's last-key-wins behavior. Object inputs are copied through own property descriptors; accessors and unsupported graph shapes reject. Null-prototype snapshots keep names such as __proto__ inert.

Service, booking and rental serializers must use canonical class behavior rather than caller-overridden dispatch. Booking lifecycle internals use ECMAScript private fields and instances cannot be extended after construction. Failed updates must leave the prior state and update timestamp unchanged. Proxy traps may run during JavaScript introspection; same-realm transparent proxies cannot be generically detected and this SDK is not a JavaScript sandbox.

This phase does not add signatures, MACs, authenticated encryption, storage integrity, tenant authorization, replay protection, locking, or distributed concurrency guarantees. Applications needing tamper evidence or source authenticity must add a cryptographic and authorization layer appropriate to their trust model.

## Relationship to implementation planning

This document is the design proposal for review. The task-by-task Superpowers implementation plan will be written only after this architecture and its domain boundaries are approved. The phase roadmap below is a delivery outline, not an instruction to begin implementation before approval.
