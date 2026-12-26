# MajikService 2.0 — Target API Reference

> **Design proposal:** This is the intended public API surface, not a claim that the APIs below are already implemented. Exact names and signatures will be fixed in the approved implementation plan and verified against declarations.

## Supported package imports

The intended public entry points are:

- `@thezelijah/majik-service` — complete curated service-domain API.
- `@thezelijah/majik-service/majik-service` — focused service and domain facade.
- `@thezelijah/majik-service/utils` — supported public pure utility functions.

Internal `src/core/**` paths are not supported package imports.

## Service model

Target public class: `MajikService<TType, TId, TAttributes, TCapability>`.

It directly extends `MajikSKU<ProductMetadata, ServiceSettings, TId>`-style generic contracts using service-specific metadata and settings. It inherits shared name, slug, category, SKU, description, photos, timestamps, lifecycle, visibility, restrictions, safe update behavior, validation result composition and base serialization.

Target supporting APIs:

- `ServiceType`, `ServiceStatus`, `ServiceVisibility`.
- `ServiceMetadata`, `ServiceSettings`, `MajikServiceInit`, `MajikServiceUpdate`.
- `ServiceAttributes`, `ServiceId`.
- `createService(input)`.

A service type is an extensible classification. It is not a switch that disables other service capabilities.

## Pricing

Target contracts include:

- `ServicePricing` and `ServicePriceComponent`.
- `ServiceBillingUnit` and duration billing rules.
- `ServicePriceTier` with explicit `volume` or `graduated` semantics.
- `ServiceModule` and `ServiceAddOn`.
- `ServicePricingAdjustment`.
- `ServicePriceQuote` and `ServicePriceLineItem`.
- Pure helpers for normalizing a plan, resolving tiers and calculating a quote.

The quote API accepts explicit billable inputs (duration, quantity, participants, usage, selected modules/add-ons and applicable schedule context). It returns a currency-safe breakdown rather than only a scalar total.

Custom pricing strategies use typed runtime extension contracts. Serializable configuration remains data-only.

## Costing

Target contracts include `ServiceCostComponent`, `ServiceCostDriver`, `ServiceCosting` and derived cost/profitability results.

Expected operations calculate cost by unit, hour, session, booking, resource, usage quantity or service period, together with unit profit, gross margin, markup and contribution where the inputs support those metrics.

## Availability and capacity

Target contracts include `ServiceSchedule`, `ServiceAvailability`, `ServiceBlackoutPeriod`, `ServiceResourceRequirement`, `ServiceCapacityPlan` and availability query/result types.

The schedule has an explicit IANA time zone. Availability evaluation consumes caller-supplied existing bookings/holds. This is a deterministic check, not a distributed lock.

## Booking

Target standalone class: `ServiceBooking<TId, TAttributes>`.

Its state includes a service reference, caller-supplied booking ID, schedule interval, participant references/counts, resource references, selected modules/add-ons, quote snapshot and lifecycle status.

Expected public operations include validation, controlled status transitions, rescheduling, cancellation and JSON serialization/parsing. The exact transition graph and policy API will be specified before implementation.

## Usage and quotas

Target contracts include `ServiceMeter`, `ServiceUsageEvent`, `ServiceQuotaPolicy`, `ServiceUsageSummary` and quota evaluation results.

Pure functions aggregate supplied events for a meter and period, calculate remaining allowance and derive overage charges. Persisting events, deduplicating distributed ingestion and enforcing limits across concurrent requests remain application responsibilities.

## Rental

Target standalone class: `ServiceRentalAgreement<TId, TAttributes>`.

Rental configuration defines billable durations, minimums, deposits, extension rules, return rules and late-charge policies. Agreements track the actual rental lifecycle and snapshot the applicable price/deposit information.

## Planning and finance

Target contracts include `ServiceDemandForecast`, `ServiceSupplyPlan`, `ServicePlanning`, `ServiceFinancialProjection` and explicit scenario adjustments.

Projections use explicit service forecasts, capacity and monetary adjustments. They are estimates, not actual financial records.

## Money and numeric behavior

Every monetary amount is a `MajikMoney`. No custom money abstraction, implicit currency conversion or floating-point currency arithmetic is permitted. Non-monetary quantities are validated according to their domain: for example, booking participant counts and physical resource counts may require safe integers, while forecast and metered quantities may allow documented fractional values.

## Validation and serialization

Expected public APIs include structured validation results and stable issue codes. Parsers accept versioned data inputs, not live class instances masquerading as wire DTOs. Unknown fields, unsupported versions, unsafe object graphs, malformed Money values and invalid domain state are rejected.

Runtime capabilities and pricing extension implementations are not serialized.

## Explicit application responsibilities

This SDK does not expose a database adapter or claim to provide distributed booking locks, payment settlement, customer storage, notifications, audit-event retention, exactly-once metering, asset inventory, tax compliance or accounting recognition.
