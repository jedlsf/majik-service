# MajikService 2.0 Architecture

## Overview

MajikService is a service-domain extension of MajikSKU. It uses MajikSKU for shared catalogue identity and lifecycle behavior, and MajikMoney for monetary values and arithmetic.

```text
Application
  |
  +-- MajikService
  |     +-- Service identity and metadata
  |     +-- Pricing plans and quote calculation
  |     +-- Cost components and unit economics
  |     +-- Availability, schedules and capacity policies
  |     +-- Booking policies
  |     +-- Usage meters and quota policies
  |     +-- Rental configuration
  |     +-- Forecasts and financial projections
  |     +-- Service JSON protocol
  |
  +-- ServiceBooking (standalone operational record)
  +-- ServiceRentalAgreement (standalone operational record)
  +-- ServiceUsageEvent (caller-persisted usage input)
  |
  +-- MajikSKU: common catalogue model and base envelope
  +-- MajikMoney: currency-aware monetary model and arithmetic
```

## Dependency ownership

### MajikSKU

MajikService should extend `MajikSKU<TMetadata, TSettings, TId>` directly and reuse its shared identity, name, slug, category, SKU metadata, descriptions, photos, timestamps, lifecycle, visibility, restrictions, safe updates, validation result composition, base serialization and capability registry contracts.

Use public entry points and types from MajikSKU. Do not copy or reimplement its common behavior.

### MajikMoney

MajikMoney is the only money representation for prices, costs, deposits, surcharges and financial adjustments. Values participating in one service calculation must use the configured service currency. Mixed currencies are rejected; conversion is never implicit and must be explicit in the consuming application.

## Identity and aggregate boundaries

One MajikService represents one independently configurable offering or plan. Related services may share an optional grouping identifier, but no embedded parent/child catalogue aggregate is required.

ServiceBooking and ServiceRentalAgreement are separate entities because their count and lifecycle can grow independently of the service definition. ServiceUsageEvent is an input record, not a persistent history collection owned by MajikService.

The SDK does not own a database, booking ledger, event store, asset register, customer directory, payment system or audit store.

## Module responsibilities

| Module | Responsibility |
| --- | --- |
| `core/majik-service.ts` | MajikSKU subclass, service metadata, cohesive service operations |
| `core/factory/` | Service initialization and conservative defaults |
| `core/contracts/` | Service, pricing, booking, usage, rental, planning and protocol contracts |
| `core/constants/` | Service classifications, lifecycle values, schema versions and limits |
| `core/types/` | Branded service/booking/rental identifiers and typed attributes |
| `core/validation/` | Service-specific validation codes and complete-state validation |
| `core/pricing/` | Pricing normalization, component calculation, tier selection and quote breakdowns |
| `core/costing/` | Cost component normalization and cost-driver calculations |
| `core/availability/` | Time-zone-aware schedules, windows, blackout periods and overlap evaluation |
| `core/capacity/` | Service and resource capacity models and utilization calculations |
| `core/booking/` | Standalone booking model, policies, lifecycle and quote snapshots |
| `core/usage/` | Meter definitions, quota windows, event aggregation and overage calculations |
| `core/rental/` | Rental configuration, standalone agreement lifecycle and rental charges |
| `core/planning/` | Demand forecasts and supply/capacity plan normalization |
| `core/finance/` | On-demand service-level financial projections and scenarios |
| `core/serialization/` | Explicit MajikMoney DTO projection and reconstruction |
| `core/protocol/` | Service, booking and rental versioned parsers and serializers |
| `core/capabilities/` | Composition of MajikSKU runtime capability and extension contracts |
| `core/utils/` | Bounded cloning, dates, periods, quantities and common pure helpers |

The implementation may split or combine files within these responsibilities when tests and dependency direction remain clear.

## Domain model

### Service metadata

Service metadata extends MajikSKU's base metadata with typed JSON-compatible attributes and service-owned configuration. Pricing and costing are core domain data. Availability, booking, usage and rental configuration are optional capabilities; not every service must be bookable, metered or rentable. Planning may be empty by default.

Built-in service types are classifications such as appointment, project, usage-based, rental, recurring, event, digital and other. The type generic remains extensible. Capability support must not be hard-coded to one service type.

### Pricing

Pricing is a composable plan of typed components. Components can represent a fixed/base fee, time, quantity, session, booking, project, recurring charge, usage, tiered charge, rental duration, module, add-on, deposit or explicit adjustment.

Time pricing specifies the billing unit, increment, rounding rule and min/max billable amount. Tiered pricing distinguishes volume tiers from graduated bands. Modules/add-ons are selected inputs, not hidden mutable service state.

A quote returns normalized line items, component references, quantities, unit rates, adjustments, deposits/tax amounts where supplied, and a total breakdown. The exact public union and quote signatures are finalized during implementation planning.

Persisted pricing configuration is declarative and JSON-compatible. Custom pricing extensions are runtime registrations with typed input/output contracts; callbacks are not serialized, parsed or executed from untrusted JSON.

### Costing

Cost components support fixed, variable and driver-based costs such as per hour, booking, session, resource, usage unit or service period. Cost totals and profitability are derived on demand. No stale subtotals or finance cache are stored in mutable metadata.

### Availability and capacity

Schedules use an explicit IANA time-zone identifier. Absolute intervals use unambiguous ISO timestamps. The model supports operating windows, recurring weekly availability, date overrides, blackout periods, booking duration, increments, lead times, resource requirements and capacity constraints.

Availability evaluation is deterministic over the service's policy and caller-supplied existing bookings/holds. The application is responsible for transactional enforcement and concurrency.

Capacity plans describe planned supply, staff/resource capacity or available service units. They are not actual bookings, inventory movements or usage records.

### Booking

A ServiceBooking contains a caller-supplied identifier, service reference, schedule, opaque participant references, optional resource references, selected modules/add-ons, pricing snapshot and status. Lifecycle transitions are explicit and validated.

A booking quote snapshot preserves the agreed price even when current service pricing changes. The SDK provides state transition rules; the application stores the record, audit events and payment state.

### Usage

Service metadata may define usage meters, quota periods, included allowances, rollover, soft/hard limits and overage pricing. ServiceUsageEvent records are passed to aggregation functions. The SDK does not persist the event stream or guarantee distributed exactly-once delivery.

### Rental

Rental policies are part of service configuration. A ServiceRentalAgreement is standalone and contains a service reference, optional booking reference, rental interval, deposit snapshot, lifecycle and explicit charges. Deposits are not automatically classified as earned revenue.

### Planning and finance

Demand forecasts and capacity plans are separate collections. Period projections calculate estimated revenue, direct cost, gross profit, contribution, margin, utilization and net scenarios from explicit inputs. They are not actual accounting results or company cash runway.

## Mutation and validation

Mutations prepare detached candidate data, normalize supported nested structures, validate the complete candidate and then commit. Rejected changes must not partially mutate state or advance timestamps.

Input inspection must use own data descriptors and bounded plain-data graph checks. Do not invoke user-defined getters or accept unbounded object graphs. Runtime extension instances and calculated outputs remain outside serialized configuration.

## Protocol ownership

MajikService owns `MAJIK_SERVICE_SCHEMA_VERSION` and also includes the independently owned MajikSKU base schema version. ServiceBooking and ServiceRentalAgreement are not MajikSKU records and own separate protocol versions. All Money fields are explicitly projected to MajikMoney JSON DTOs.

See [Protocol](./PROTOCOL.md).
