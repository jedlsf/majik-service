# MajikService 2.0 — Roadmap

This roadmap describes the intended delivery order for the breaking MajikService 2.0 rewrite. It is a planning outline; no phase is considered complete until implemented and verified.

| Phase | Area | Intended outcome |
| --- | --- | --- |
| 0 | Package foundation | 2.0 package skeleton, strict ESM TypeScript, Vitest, package scripts, dependency and export baseline |
| 1 | Service foundation | Direct MajikSKU inheritance, service contracts, types, constants, attributes, factory, validation and capability composition |
| 2 | Pricing | Composable price plans, billing units, base charges, fixed/time/quantity/session/recurring/usage/rental components, volume and graduated tiers, modules, add-ons, adjustments and quote breakdowns |
| 3 | Costing | Service cost components, cost drivers, labor/resource costs, unit economics, margins and break-even calculations |
| 4 | Availability and capacity | Time-zone-aware schedules, operating windows, blackout periods, durations, resource requirements, capacity plans and availability evaluation |
| 5 | Booking | Standalone ServiceBooking model, policy checks, participant/resource references, holds, lifecycle transitions, quote snapshots and booking protocol |
| 6 | Usage and quotas | Meter definitions, usage event contracts, quota windows, included allowances, limits, rollover and overage calculations |
| 7 | Rental | Rental configuration, standalone agreements, deposits, checkout/return, extensions, late charges and rental protocol |
| 8 | Planning | Demand forecasts and supply/capacity plans for bookings, billable time, participants, usage and rental periods |
| 9 | Financial modelling | Period projections, service revenue, direct costs, gross profit, contribution, utilization, break-even and scenario adjustments |
| 10 | Protocol and serialization | Independent service, booking and rental schema versions; Money DTOs; safe parsing and round-trip tests |
| 11 | Public API and package readiness | Root/focused/utils facades, package exports, declaration checks, tarball consumer tests and package metadata |
| 12 | Security hardening | Adversarial input, size/depth limits, mutation rollback, accessor/proxy and protocol-boundary testing |
| 13 | Documentation and release readiness | API/architecture/protocol/security docs, examples, full verification, independent review and 2.0.0 release decision |

## Cross-phase rules

- Keep MajikSKU responsible for shared identity, common metadata, lifecycle, visibility, restriction, validation, base serialization and common capabilities.
- Use MajikMoney for all currency values and calculations.
- Keep pricing, costing, availability, capacity, booking, usage, rental, planning and finance in focused domain modules.
- Service definitions must not embed unbounded operational histories.
- Keep all business calculations deterministic from explicit input values.
- Never claim database-level booking safety, exactly-once usage ingestion, payment settlement, tax compliance or accounting recognition.
- Add runtime and compile-time tests with each domain phase.
- Preserve the current repository license unless a separate decision changes it.
- Do not add CI workflows, publish the package, create tags or merge implementation work without explicit authorization.

## Phase exit expectations

Each phase should have:
1. typed domain contracts and documented invariants;
2. focused runtime tests for normal, invalid and boundary behavior;
3. compile-time tests for public type behavior where relevant;
4. no duplicated MajikSKU or money functionality;
5. a reviewable commit or PR with a clear scope;
6. updated API, architecture or protocol documentation when public contracts change.

## Release gate

The 2.0.0 release is ready for consideration only after all phases are complete, `npm run check` passes on the final tree, package exports are exercised from a packed tarball, documentation matches the tested API, and an independent review finds no unresolved critical domain, security, or compatibility issue. Publication and tagging require separate explicit approval.
