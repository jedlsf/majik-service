# MajikService Phase 9 — Financial Modelling Design

## Status

Implementation proposal for the consolidated Phase 9 financial-modelling change. This phase builds on the merged Phase 8 demand and supply planning contracts. The implementation remains an estimate engine, not an accounting, payment or treasury subsystem.

## Goals

- Derive bounded period-level service revenue and cost projections from explicit caller-supplied planning, pricing and costing inputs.
- Report gross profit/margin, contribution/margin, estimated profit/margin, utilization, per-unit economics and break-even.
- Preserve separate treatment of service revenue, explicit taxes and deposits.
- Support named scenarios containing explicit other-income and other-expense adjustments.
- Reuse MajikMoney, pricing, costing and planning implementations without duplicating their business rules.
- Keep all outputs deterministic, on-demand, detached from mutable metadata and unpersisted.
- Add runtime, adversarial, type-consumer and packed-package coverage.

## Domain model

### Projection scope

A projection consumes a ServiceDemandForecast and ServiceSupplyPlan that already satisfy Phase 8 service, measure, unit and exact-period matching. For every interval, the caller supplies a ServiceFinancialPeriodInput containing:

- the canonical period ID;
- price quote driver inputs when the interval has deliverable service units;
- cost estimate driver quantities for that interval.

Every interval is an independent estimate scope. Fixed cost components therefore apply once per interval. The caller chooses interval granularity based on its accounting/planning horizon; the SDK does not assume that a forecast period is a month, quarter or billing cycle.

### Delivered service units

The planning evaluator's projected demand applies the explicit committed quantity as a floor against expected demand. For a period, deliverable service units are:

`min(projectedDemand, capacity)`

Uncovered demand remains independently reported. If the capacity is zero, service units are zero and utilization is null. The SDK does not create bookings or reserve capacity.

Planning basis quantities are not automatically mapped onto arbitrary price and cost component drivers. A price plan may contain several independent components and a cost plan may use a different mix of quantity, labor, resource, usage or period drivers. The caller supplies the price quote quantities and cost estimate quantities for each interval and is responsible for ensuring they represent the same service scope as the delivered units.

### Revenue, tax and deposits

Only `ServicePriceQuote.serviceTotal` is service revenue. It includes the configured service subtotal less discounts plus surcharges. The following remain separate outputs and are not counted as service revenue:

- explicit tax lines supplied to the quote;
- deposits, including refundable deposits.

No tax is inferred. No deposit is automatically recognized, collected, refunded or forfeited. Late fees and rental additional charges are not silently included; an application may represent an explicit charge through its own pricing/adjustment inputs when appropriate.

### Costs and profitability

Each interval uses `estimateServiceCosting` with caller-supplied cost-driver quantities. Fixed costs apply once in each interval scope; non-fixed drivers, including zero, must be explicit.

For an interval or the aggregate projection:

- Gross profit = service revenue − direct costs.
- Contribution = service revenue − variable costs.
- Estimated profit = service revenue − total costs.
- Margins use service revenue as their denominator and are null when service revenue is zero.
- Markup uses total cost as its denominator and is null when total cost is zero.
- Revenue, cost, profit and contribution per unit are null when delivered service units are zero.

These are management estimates and do not claim accounting recognition or tax treatment.

### Break-even

Break-even is calculated from total fixed cost and the blended contribution per delivered unit over the complete projection scope. It is unavailable when no service units are delivered or aggregate contribution is not positive. The result is rounded up to the next whole unit, except values within the established floating-point tolerance of an integer. Break-even revenue uses the projection's blended service revenue per delivered unit.

### Scenario adjustments

Scenarios are named, bounded alternatives that do not mutate the base result. Each adjustment references exactly one projection period and contains a positive MajikMoney amount classified as:

- `other-income`;
- `other-expense`.

Adjusted scenario profit equals base estimated profit plus other income less other expenses. These adjustments are explicit caller assumptions, not journal entries, transactions, actual expenses or recognized revenue. The scenario margin uses base service revenue as its denominator; no scenario amount is treated as service revenue.

## Public API

- `projectServiceFinancials(pricing, costing, input, usagePolicy?, extensions?)`
- `MajikService.projectFinancials(input, extensions?)`
- `ServiceFinancialProjectionInput`, period, scenario and projection contracts.
- `MAJIK_SERVICE_FINANCIAL_LIMITS` for period, scenario, adjustment, quantity, precision and monetary-magnitude bounds.

The class method requires the service to have both pricing and costing policies configured. It checks that the planning records belong to that service. The pure function can be used independently with explicit plans and planning records.

## Validation and safety

- Clone caller inputs through the existing bounded Money-aware data boundary.
- Reject unknown properties, accessors, sparse collections, unsupported prototypes, cycles and malformed data.
- Limit periods, scenarios, per-scenario adjustments, identifier/name lengths and quantity aggregates.
- Require exact equality between supplied financial period inputs and planning periods.
- Require one supported currency across price plan, cost plan, quotes, costs and scenario adjustments.
- Require explicit quote input when service units are positive; reject quote input when service units are zero.
- Require bounded, non-negative scenario amounts. Profit outputs may be negative and remain MajikMoney.
- Keep calculations pure and avoid mutating plans, forecasts, supply records or service metadata.

## Non-goals

This phase does not provide:

- financial ledgers, journal entries, invoices, payment settlement or refunds;
- cash-flow statements, company runway, treasury or bank balances;
- tax calculation, tax advice, payroll or regulatory accounting treatment;
- revenue recognition, deferred revenue, deposit accounting or accrual accounting;
- demand generation, capacity optimization, unit conversion, FX or automated driver mapping;
- persistent projection storage, scheduled refreshes or financial wire serialization.

## Acceptance criteria

1. Pure and service-bound projection APIs are exported.
2. Every forecast/supply interval has exactly one explicit pricing/costing input record.
3. Revenue, tax and deposit amounts are separately reported and reconciled.
4. Cost/profit metrics use the existing MajikMoney pricing and costing engines.
5. Zero delivery and zero denominators are explicit and safe.
6. Scenarios are bounded, period-bound and independent of the base projection.
7. Inputs reject malformed, oversized, accessor-based and unknown-field structures.
8. Runtime and compile-time tests cover valid, invalid and boundary behavior.
9. Packed package smoke tests exercise root exports and the service method.
10. Roadmap, API, architecture, security, protocol and maintainer docs match the implementation.
