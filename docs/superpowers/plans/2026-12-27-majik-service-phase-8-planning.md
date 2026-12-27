# MajikService Phase 8 — Consolidated Planning Implementation Plan

**Date:** 27 December 2026
**Branch:** `feat/majik-service-phase-8-planning`
**Delivery:** one consolidated draft PR

## Implementation tasks

### Contracts and identity

- [x] Add bounded planning constants.
- [x] Add caller-assigned branded demand-forecast and supply-plan IDs.
- [x] Define a discriminated measure/unit basis for booking, session, participant, billable time, usage meter and rental-period counts.
- [x] Define period, forecast, supply and evaluation contracts.

### Pure planning domain

- [x] Normalize explicit-offset periods to canonical UTC and derive stable interval IDs.
- [x] Sort periods, allow adjacent intervals, reject duplicates and overlaps.
- [x] Normalize forecast bounds and enforce min/expected/max relationships.
- [x] Normalize capacity and explicit committed-quantity snapshots.
- [x] Validate usage meter identity and unit against the service policy.
- [x] Evaluate exact matching periods, projected demand, headroom, uncovered demand and utilization.
- [x] Apply bounded per-period and aggregate quantity limits.
- [x] Avoid invoking getters while inspecting external data.

### Service integration and public API

- [x] Add service methods to create and evaluate standalone planning records.
- [x] Bind the service ID rather than accepting an alternate service from service methods.
- [x] Export planning contracts, functions, limits and branded ID helpers through curated facades.

### Tests and package coverage

- [x] Add runtime validation, boundary, measure, period and evaluation tests.
- [x] Add consumer-facing TypeScript contract tests and negative assertions.
- [x] Extend packed-package build-file, runtime and declaration-consumer checks.

### Documentation and progress

- [x] Update README, roadmap, checklist and masterplan.
- [x] Update API reference, architecture, protocol, project structure and docs index.
- [x] Update SECURITY.md and AGENTS.md with planning invariants.
- [x] Add Phase 8 design specification and implementation plan.

## Verification and review gates

- [ ] Run `npm ci` on the final branch.
- [ ] Run `npm run check` (typecheck, Vitest, build, packed-package smoke tests and documentation-link check).
- [ ] Review public API and declaration output.
- [ ] Review resource bounds and adversarial input handling.
- [ ] Confirm docs and examples match generated declarations.
- [ ] Independent review completed.

Verification was not executed in the PR authoring environment. The checkboxes above intentionally remain open until the author runs the commands locally and reviews the resulting output.

## Scope constraints

- No new dependencies or lockfile changes.
- No CI workflow additions.
- No package version bump, publish, release tag or merge.
- No finance projection implementation (Phase 9).
- No service envelope or planning wire protocol implementation (Phase 10).
- No persistence, booking creation, reservations or committed-record reconciliation.