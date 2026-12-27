# MajikService Phase 9 — Financial Modelling Implementation Plan

> **Execution note:** Consolidated implementation for the Phase 9 financial projection domain. Keep this work in one reviewable PR. Do not add CI workflows, dependencies or a package version bump.

## 1. Domain contracts and limits

- [x] Add bounded financial projection limits.
- [x] Define explicit interval pricing and costing inputs.
- [x] Define period, aggregate and scenario output contracts.
- [x] Define positive other-income/other-expense scenario adjustments.
- [x] Keep MajikMoney as the only monetary type.

## 2. Projection engine

- [x] Match forecast and supply plan through the Phase 8 evaluator.
- [x] Require exact interval input coverage.
- [x] Derive deliverable service units from projected demand and planned capacity.
- [x] Reuse the current pricing engine for every deliverable interval.
- [x] Reuse the current costing engine for every interval.
- [x] Separate service revenue, tax and deposits.
- [x] Derive period/aggregate profit, contribution, margins, utilization, per-unit results and break-even.
- [x] Evaluate independent scenario overlays without mutating base results.
- [x] Bound and validate financial inputs and outputs.

## 3. MajikService and public API

- [x] Add `projectFinancials` with configured-plan and owning-service checks.
- [x] Export `projectServiceFinancials` through the root facade.
- [x] Export contracts and financial limits through curated facades.

## 4. Verification coverage

- [x] Add runtime projection and scenario tests.
- [x] Add zero-delivery and decimal billable-time coverage.
- [x] Add malformed-input, boundary, service/currency mismatch and getter-rejection tests.
- [x] Add compile-time consumer contract tests.
- [x] Extend packed package runtime and type-consumer smoke tests.
- [ ] Run `npm ci`.
- [ ] Run `npm run check`.
- [ ] Review actual test output and resolve failures.

## 5. Documentation and release discipline

- [x] Add Phase 9 design and implementation plan.
- [x] Update README and API reference.
- [x] Update architecture, roadmap, checklist and masterplan.
- [x] Update protocol, security and project structure docs.
- [ ] Check documentation links and verify package paths.
- [ ] Independent review of full PR.
- [ ] Keep this PR draft until local verification and review are complete.

## Explicit exclusions

- No CI workflow changes.
- No dependencies, lockfile edits, version bumps or package publishing.
- No ledger, cashflow, company-wide runway, tax, payroll, payment or accounting system.
- No persistence, financial protocol, automated forecast or capacity reservation.
