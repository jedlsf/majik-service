# MajikService Phase 3 Costing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement optional service-owned costing plans, deterministic cost estimates and derived service unit economics for MajikService 2.0.

**Architecture:** Add typed declarative cost contracts, a strict normalizer and pure estimate/economics calculators under `src/core/costing/`. Integrate optional costing into service metadata, validation, factory and atomic service methods using the existing Money-aware data boundary. Keep costing independent of pricing.

**Tech Stack:** TypeScript 7, ESM/NodeNext, Vitest 5, `@thezelijah/majik-money`, existing `@thezelijah/majik-sku`; no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-majik-service-phase-3-costing-design.md`

## Global Constraints

- Keep MajikSKU responsible for shared catalogue identity, lifecycle, validation and base behavior.
- Use MajikMoney for every monetary value and calculation; one currency per plan and analysis.
- Do not store derived cost totals or profitability metrics in metadata.
- Persist declarative data only; no callbacks or runtime capability instances in costing plans.
- Inspect untrusted inputs with own data descriptors; reject accessors, symbols, cycles, unsupported values and over-bound collections.
- Validate the complete candidate before mutation; rejected updates do not advance timestamps or partially mutate service state.
- Do not introduce custom money types, dependencies, CI workflows, protocol behavior, publishing, tags or merging.

## Review Focus

- Cost quantities are aggregate across an estimate scope; fixed costs are allocated once, not multiplied by output units.
- Labor increments and decimal boundaries must be deterministic and respect min/max billable units.
- Zero revenue or zero total cost must produce `null` ratios instead of division errors.
- Non-positive unit contribution must make break-even unavailable; extremely large break-even results must be bounded.
- Direct/indirect classification is independent of fixed/variable behavior and totals must reconcile exactly.

---

## File Structure

### Create
- `src/core/contracts/service-costing.ts`: costing plan/component/estimate/unit-economics contracts.
- `src/core/costing/service-costing.ts`: safe plan normalization and Money validation.
- `src/core/costing/service-cost-estimate.ts`: deterministic component estimate and totals.
- `src/core/costing/service-unit-economics.ts`: profitability, per-unit and break-even calculations.
- `tests/unit/core/costing/service-costing.test.ts`: normalization, estimate, unit economics and integration runtime coverage.
- `tests/types/majik-service-costing.types.ts`: public contract/API type coverage.

### Modify
- `src/core/constants/service.ts`, `src/core/constants/index.ts`: costing limits.
- `src/core/contracts/service-domain.ts`, `src/core/contracts/index.ts`: optional costing contract.
- `src/core/costing/index.ts`, `src/core/index.ts`: curated costing exports.
- `src/core/validation/service-validation.ts`, `src/core/validation/index.ts`: costing validation code and normalization.
- `src/core/majik-service.ts`, `src/core/factory/create-majik-service.ts`: costing construction, mutation and calculation APIs.
- `scripts/test-package.mjs`: packed runtime/type costing coverage and design/plan expected files.
- `tests/unit/core/majik-service.test.ts`: service-level costing integration regression coverage if needed.
- `README.md`, `ROADMAP.md`, `CHECKLIST.md`, `docs/API_REFERENCE.md`, `docs/ARCHITECTURE.md`, `docs/PROJECT_STRUCTURE.md`, `AGENTS.md`: documented shipped behavior and phase status.

## Interfaces

- `normalizeServiceCosting(value: unknown): ServiceCosting`
- `estimateServiceCosting(costing: ServiceCosting, input: ServiceCostEstimateInput): ServiceCostEstimate`
- `calculateServiceUnitEconomics(cost: ServiceCostEstimate, revenue: MajikMoney, units: number): ServiceUnitEconomics`
- `MajikService.setCosting(costing: ServiceCosting): this`
- `MajikService.getCostEstimate(input: ServiceCostEstimateInput): ServiceCostEstimate`
- `MajikService.getUnitEconomics(input: ServiceUnitEconomicsInput): ServiceUnitEconomics`

### Task 1: Contracts, limits and plan normalization

**Files:** contracts, constants, `service-costing.ts`, costing test.
- [ ] Add failing normalization tests for valid fixed/variable/labor/resource plans, detached arrays/configuration, duplicate IDs, invalid descriptors, negative/fake/mixed-currency Money, invalid unit/category/driver and collection/quantity limits.
- [ ] Implement discriminated contracts, costing limits and `normalizeServiceCosting`; preserve live MajikMoney instances using safe clone/projection patterns.
- [ ] Verify plan normalization tests and existing pricing/service tests.

### Task 2: Cost estimate calculation

**Files:** `service-cost-estimate.ts`, costing test.
- [ ] Add tests for fixed amounts; variable/resource driver quantities; labor increment rounding, minimum/maximum bounds; direct/indirect and fixed/variable aggregation; required zero quantities; unknown inputs and no plan mutation.
- [ ] Implement `estimateServiceCosting` with deterministic line ordering, MajikMoney-only arithmetic and reconciled totals.
- [ ] Verify the focused costing test suite.

### Task 3: Unit economics and break-even

**Files:** `service-unit-economics.ts`, costing test.
- [ ] Add tests for revenue/cost/unit totals; gross profit/margin, contribution/margin, estimated profit, markup and per-unit results; zero denominators; no-positive-contribution and break-even boundaries.
- [ ] Implement `calculateServiceUnitEconomics` with decimal-safe ratios, MajikMoney monetary results and bounded safe-integer break-even counts.
- [ ] Verify all costing unit tests.

### Task 4: Service and factory integration

**Files:** service domain, service model, factory, validation, integration tests.
- [ ] Add tests for constructor/factory costing retention, `setCosting` detachment and atomic rollback, missing-plan errors, fresh estimates and unit-economics delegation.
- [ ] Integrate optional costing into metadata/factory validation and add `setCosting`, `getCostEstimate`, `getUnitEconomics`.
- [ ] Verify costing, pricing, service and factory regression suites.

### Task 5: Public exports, package smoke and documentation

**Files:** public barrels, type tests, package smoke and docs.
- [ ] Add public type tests for valid costing plans, branded service IDs, all calculators/methods and invalid raw-number/missing fields.
- [ ] Add packed runtime/type consumer coverage and expected design/plan documentation files.
- [ ] Update API, architecture, README, roadmap, checklist, project structure and maintainer guidance.
- [ ] Run `npm run check`; record exact outcome. The PR remains Draft pending user-side verification if checks cannot be run here.

## Completion Contract

The Phase 3 PR contains the complete service-owned costing API and tests, no undocumented public symbols, no dependency or CI changes, and no claims that any check passed without fresh command output. No merge, tag or publish is included.
