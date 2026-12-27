# MajikService Phase 8 — Demand and Supply Planning Design

**Status:** implementation proposal for Phase 8
**Date:** 27 December 2026

## Purpose

Add a deterministic, bounded planning domain to MajikService. The domain represents expected demand and separate planned supply/capacity for a single service across explicit periods. It provides comparison outputs without turning forecasts into bookings, reservations, persisted histories, financial statements or an optimization engine.

## Scope

- Standalone demand forecast records with caller-assigned branded IDs.
- Separate standalone supply/capacity plan records with caller-assigned branded IDs.
- A discriminated planning basis that prevents quantity units from being silently mixed.
- Canonical UTC half-open periods derived from offset-aware instants.
- Bounded demand ranges (minimum, expected and maximum).
- Explicit planned capacity and committed-quantity snapshots.
- Deterministic period and aggregate headroom, uncovered-demand and utilization evaluation.
- Optional MajikService methods that bind the current service identity and check usage-meter definitions.
- Runtime, declaration and packed-package consumer coverage.

## Non-goals

- Demand prediction algorithms, statistical forecasting, ML or automatic seasonality.
- Inventory, resource directories, roster/staff scheduling, transactional capacity reservation or lock management.
- Creating, mutating or persisting actual bookings, usage events or rental agreements.
- Authoritative determination of which booking/event records are committed; the application supplies the snapshot.
- Pricing or financial modelling (Phase 9), accounting recognition, cash-flow, tax, invoicing or MajikRunway.
- A new serialized planning protocol; plans are bounded API values only in Phase 8.
- CI workflows, new dependencies, package publication, release tags or merge.

## Domain model

### Planning basis

Each forecast and corresponding supply plan uses exactly one ServicePlanningBasis:

| kind | unit | quantity semantics |
| --- | --- | --- |
| bookings | booking | Whole booking count |
| sessions | session | Whole session count |
| participants | participant | Whole participant count |
| billable-time | minute, hour or day | Non-negative numeric time quantity with four-decimal precision |
| usage | configured meter ID and its exact unit | Whole quantity for that meter |
| rental-periods | rental-period | Whole count of planned rental periods |

Usage bases must identify a meter in the service usage policy, and their unit must match that meter. Rental-period counts are not asset-days, inventory occupancy or duration units. A plan cannot contain multiple bases; callers create separate plans for separate measures.

### Period identity

Inputs provide `startAt` and `endAt` as absolute instants with explicit offsets. The normalizer converts them to canonical UTC ISO strings and computes a stable period ID from the normalized boundaries. Periods are half-open `[startAt, endAt)`, so adjacent intervals do not overlap. Reversed, zero-length, duplicate and overlapping intervals are rejected. Normalized periods are sorted chronologically regardless of input order.

### Demand forecast

Each forecast has a caller-owned branded `ServiceDemandForecastId`, a `ServiceId`, one basis and at least one period. Each period has `expectedQuantity` and optional `minimumQuantity` / `maximumQuantity`; omitted bounds equal expected demand. The invariant is `minimum <= expected <= maximum`.

Forecast values are demand estimates, not actual confirmed bookings. The expected forecast is understood to include already committed demand; a current committed count must not be added to expected demand again.

### Supply/capacity plan

Each supply plan has a separate caller-owned branded `ServiceSupplyPlanId`, a `ServiceId`, the same basis and one or more periods. Each period provides `capacityQuantity` and `committedQuantity`. Committed quantity is an explicit caller snapshot. It may exceed capacity; the evaluator reports that shortfall rather than clipping the input.

### Evaluation semantics

Evaluation requires same service ID, same basis (including usage meter and unit), and exactly matching period IDs. It does not interpolate or fill missing periods.

For each matching period:

- `projectedDemand = max(expectedDemand, committedQuantity)`
- `headroom = capacity - projectedDemand`
- `uncoveredDemand = max(0, -headroom)`
- `utilization = projectedDemand / capacity`, or `null` when capacity is zero

Minimum and maximum forecasts remain visible for scenario context but do not silently replace expected demand in the primary utilization calculation. Utilization may exceed 1 when projected demand exceeds capacity.

Aggregate demand, capacity and committed values are sums of matching per-period values, with bounded accumulation. Aggregate utilization is aggregate projected demand divided by aggregate capacity, or null at zero capacity. Headroom is aggregate capacity minus aggregate projected demand. Aggregate uncovered demand is the sum of each period's positive shortfall; spare capacity in one interval must not cancel unmet demand in another.

## Validation and security

- All identifiers are caller-assigned, branded and length/pattern bounded.
- Require plain data records, enumerable own data properties and supported fields only.
- Reject getters/accessors, symbols, unexpected keys, cycles and unsupported graphs without invoking accessors.
- Bound period count, unit length, individual quantities and aggregate totals.
- Count, usage and rental-period measures require safe integers; billable time is capped to four decimal places.
- Enforce `minimum <= expected <= maximum` and non-negative supply values.
- Validate explicit-offset instant strings and positive intervals; canonicalize to UTC.
- Reject duplicated or overlapping periods; allow touching boundaries.
- Usage meter IDs and units must match the service usage policy.
- Validate complete plan inputs before returning a detached normalized record.

## API shape

Pure functions normalize or create standalone demand/supply values and evaluate matching plans. MajikService adds `createDemandForecast`, `createSupplyPlan` and `evaluatePlanning` methods that bind or verify its own service ID. No mutable planning state is added to service metadata.

## Testing strategy

Runtime tests cover valid bases, all supported measures, period canonicalization, sorting, half-open adjacency, overlaps, duplicate periods, invalid offsets, bound ordering, integer/decimal validation, size limits, getter avoidance, detached inputs, usage meter matching, mismatched plan identity/bases/periods, committed-demand floor semantics, zero capacity and over-capacity evaluation.

Type tests cover branded IDs, discriminated basis/unit pairs, exported plan/result contracts and service methods. Packed-package tests exercise built JS exports and an independent TypeScript consumer.

## Acceptance criteria

1. Demand forecast and supply plan are distinct standalone records.
2. Every plan is caller-identified and bound to a service.
3. Measures and units cannot be silently combined.
4. Periods have canonical identities, sorted unique non-overlapping half-open boundaries.
5. Inputs, quantities and aggregates are bounded and safely inspected.
6. Usage plans match an actual configured service meter.
7. Evaluation requires matching service, basis and periods, and uses committed quantity as a floor rather than double-counting.
8. Runtime, type and packed-package tests exercise the public API.
9. README, API, architecture, protocol, security, roadmap, checklist and maintainer docs reflect the tested contracts.
10. Full `npm run check` and review remain explicit gates before merge or release.

## Boundary statement

MajikService supplies deterministic planning primitives over caller-owned snapshots. It does not promise that a forecast is accurate, capacity is reservable, commitments are complete, or a projection is an actual transaction. Persistence, forecasting methodology, operational enforcement and financial recognition remain application-owned.