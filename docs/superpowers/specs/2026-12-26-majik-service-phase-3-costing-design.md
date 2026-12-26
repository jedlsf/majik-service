# MajikService Phase 3 — Costing Design

**Status:** Approved for implementation  
**Date:** 2026-12-26

## Intent

Implement the service-owned costing domain for MajikService 2.0. Cost plans describe the costs attributable to an evaluation scope; pure calculators produce deterministic cost estimates and unit-economics analysis from explicit inputs. This makes it possible to compare configured costs with application-supplied revenue without requiring a MajikService price plan.

## Goals

- Add optional `ServiceCosting` configuration to service metadata and factory input.
- Represent fixed, variable, labor and resource costs with direct/indirect classification.
- Support quantity, time, booking, session, resource, usage and period drivers.
- Normalize bounded declarative plans containing live `MajikMoney` amounts in one currency.
- Calculate fixed, variable, direct, indirect and total cost breakdowns.
- Derive per-unit revenue/cost/profit, gross profit/margin, contribution/margin, total estimated profit, markup and break-even metrics.
- Integrate costing through atomic service mutation and on-demand calculation methods.
- Keep cost plans separate from pricing and avoid requiring pricing to use the costing API.

## Non-goals

- Accounting ledgers, expense records, payroll, tax calculation, depreciation, inventory valuation, procurement or resource-directory management.
- Actual payment receipts, recognized accounting revenue or profit reporting.
- Financial forecasts, scenario planning, cash runway or budget scheduling.
- Persistence, database transactions, distributed locking, booking or usage-event ingestion.
- Currency conversion or a second money abstraction.
- Cached or persisted derived totals.

## Approaches

1. **Service-owned costing (selected):** optional costing plan on `ServiceMetadata`, mirroring the optional pricing-plan integration. Focused pure costing functions and service methods normalize, estimate and analyze on demand. Chosen because the masterplan defines cost models as service-owned configuration while preserving standalone calculations.
2. **Standalone costing only:** avoids service metadata integration but leaves service-owned cost configuration inaccessible through the canonical service object and conflicts with the masterplan.
3. **Pricing-coupled costing:** convenient for quote profitability but incorrectly assumes every service has an internal price plan and mixes independent domains.

## Domain contracts

### Cost plan

`ServiceCosting` contains one supported currency and a bounded list of uniquely identified cost components. Every component has an ID, name, direct/indirect classification and optional category label.

Component variants:

- `fixed`: a fixed `MajikMoney` amount for the complete estimate scope.
- `variable`: unit cost multiplied by an explicit quantity for a declared driver.
- `labor`: time-based unit cost with minute/hour/day unit, increment, ceil/floor/nearest rounding, and optional minimum/maximum billable units.
- `resource`: unit cost multiplied by an explicit quantity for a declared resource/usage/time/booking/session/period driver.

The component kind determines fixed/variable behavior. Classification independently determines direct/indirect grouping. A fixed amount is allocated once per estimate scope; it is not multiplied by the service unit count. Variable quantities represent aggregate driver use across that scope.

### Estimate input and output

`ServiceCostEstimateInput.quantities` maps variable component IDs to aggregate driver quantities. Every non-fixed component requires an explicit non-negative finite quantity; zero is valid. Unknown IDs are rejected. Fixed-only plans need no quantity map.

`estimateServiceCosting` returns ordered component lines and derived totals: fixed, variable, direct, indirect and total cost. It does not mutate the plan or input.

### Unit economics

`calculateServiceUnitEconomics` takes a completed cost estimate, aggregate revenue as `MajikMoney`, and the positive integer count of service units represented by both. Revenue and costs must share a currency.

- Gross profit = revenue minus direct costs.
- Contribution = revenue minus variable costs.
- Estimated profit = revenue minus total costs.
- Gross margin = gross profit / revenue.
- Contribution margin = contribution / revenue.
- Markup = estimated profit / total costs.
- Per-unit amounts are aggregate values divided by the supplied unit count.
- Break-even units = ceiling(fixed cost / contribution per unit), when contribution per unit is positive. Otherwise break-even is unavailable (`null`). With no fixed costs and positive contribution per unit, break-even units are zero; non-positive contribution always makes break-even unavailable.
- Break-even revenue is the unrounded mathematical unit revenue multiplied by the break-even unit count, converted to `MajikMoney` using its standard minor-unit rounding.

Ratios are finite signed numbers where mathematically applicable; zero denominators return `null`. Break-even counts are safe integers within the costing quantity bound or fail with `RangeError`.

### Money and safety

- Every monetary value uses `MajikMoney`; all amounts match the plan currency.
- Cost amounts must be non-negative; revenue may be zero but not negative.
- Normalize by validating exact own data fields, descriptors, unique IDs, bounded collections, supported currency, and real MajikMoney values.
- Clone costing metadata using the existing internal Money-aware service-data boundary. Keep public JSON-only helpers unchanged.
- No implicit FX, native floating-point monetary arithmetic, caching, callbacks or protocol work.

## Integration

- `ServiceMetadata.costing?` and `CreateMajikServiceInput.costing?` are optional.
- `MajikService.setCosting()` replaces the plan atomically.
- `MajikService.getCostEstimate()` calculates a fresh estimate.
- `MajikService.getUnitEconomics()` estimates costs from explicit driver quantities and analyzes them against supplied aggregate revenue/unit count.
- A service without costing remains valid. Cost estimate/unit economics requests without a plan fail explicitly.

## Validation and verification

Runtime coverage includes every component kind, direct/indirect and fixed/variable totals, labor rounding and bounds, zero and missing quantities, unknown IDs, malformed descriptors, duplicate IDs, negative/fake/mixed-currency Money, unit-economics denominators, negative contribution, break-even boundaries and service/factory atomicity. Public type tests and packed-package consumer tests exercise the new APIs. The full check remains `npm run check`. No dependencies, CI, publishing, tags or merge are included.
