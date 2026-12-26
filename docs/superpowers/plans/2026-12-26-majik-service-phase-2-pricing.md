# MajikService Phase 2 Pricing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the complete Phase 2 composable service-pricing domain, including declarative price plans, deterministic quotes, typed extension hooks, and public package tests.

**Architecture:** `ServiceMetadata` gains optional `ServicePricing` backed by live `MajikMoney` instances. A Money-aware safety projection lets the service preserve those instances while passing only plain data to MajikSKU's inherited validation. A pure pricing normalizer and quote calculator own pricing semantics; `MajikService` exposes focused mutation and quote methods.

**Tech Stack:** TypeScript 7, ESM/NodeNext, Vitest 5, `@thezelijah/majik-money`, existing `@thezelijah/majik-sku` contracts. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-majik-service-phase-2-pricing-design.md`

## Global Constraints

- Target `@thezelijah/majik-service@2.0.0`.
- Extend `MajikSKU<TMetadata, TSettings, TId>` directly; do not duplicate its shared behavior.
- Use `MajikMoney` for every monetary amount and arithmetic operation.
- All amounts inside one price plan and its quote use the plan's single currency; never perform implicit FX.
- Persisted pricing configuration is declarative bounded data; callbacks exist only in caller-supplied runtime extension registries.
- Do not cache quotes or derived totals in service metadata.
- Strict TypeScript, ESM, explicit named exports, `import type` for type-only imports, and no explicit or inferred `any`.
- Inspect untrusted inputs via own data descriptors; reject getters, cycles, sparse arrays, symbols, non-finite values, unknown fields and oversized graphs.
- Failed service mutations must not partially change metadata or advance timestamps.
- No new dependencies, CI workflows, package publication, tags or merge.

## Review Focus

- **Money instances nested inside constructor/factory/update metadata:** Money-aware cloning must preserve real instances while the base validator receives only a safe DTO projection; tests pin constructor, factory, update and rollback.
- **Forged or altered Money instances:** own fields, canonical currency-object identity, finite integer minor units, and shadowed methods must be rejected before calculation.
- **Tier boundary and rounding inputs:** exact thresholds, final unbounded graduated tier, negative/zero/unsafe quantities, and decimal increment rounding must produce deterministic outcomes.
- **Adjustment interactions:** percent adjustments must all use the same pre-adjustment service subtotal, and total discounts must never exceed it.
- **Extension and selection trust boundaries:** unknown IDs, duplicate selections, absent extensions, non-Money output, negative output and mixed-currency output must fail without modifying the plan or service.

---

## File Structure

### Create
- `src/core/contracts/service-pricing.ts` — price components, plan, selections, quote inputs/results, line items and runtime extension contracts.
- `src/core/pricing/service-pricing.ts` — safe normalization, canonical tier ordering and Money validation.
- `src/core/pricing/service-pricing-quote.ts` — pure line construction, component calculations, adjustments and totals.
- `src/core/utils/service-money-data.ts` — Money-aware clone and safe plain-data projection used by the service model.
- `tests/unit/core/pricing/service-pricing.test.ts` — component normalization, validation, quote, tiers, adjustments and extensions.
- `tests/types/majik-service-pricing.types.ts` — public API inference and invalid-input type assertions.

### Modify
- `src/core/constants/service.ts` — bounded pricing component, option, adjustment and quote limits.
- `src/core/contracts/service-domain.ts` — optional `pricing?: ServicePricing`; optional factory input.
- `src/core/contracts/index.ts` — export pricing contracts.
- `src/core/pricing/index.ts` — export pricing normalizer and quote calculator.
- `src/core/validation/service-validation.ts` — service pricing validation and stable issue codes.
- `src/core/majik-service.ts` — Money-aware construction/update/validation; `setPricing` and `getPriceQuote`.
- `src/core/factory/create-majik-service.ts` — accept, detach and normalize optional pricing.
- `src/core/index.ts` — curated exports for implemented pricing APIs.
- `src/index.ts`, `src/majik-service.ts` — retain facade exports through core barrel.
- `tests/unit/core/majik-service.test.ts`, `tests/types/majik-service.types.ts` — preserve Phase 1 guarantees and add pricing coverage as required.
- `scripts/test-package.mjs` — exercise pricing through packed runtime and declaration entry points.
- `docs/API_REFERENCE.md`, `docs/ARCHITECTURE.md`, `README.md`, `ROADMAP.md`, `CHECKLIST.md`, `docs/PROJECT_STRUCTURE.md`, `AGENTS.md` — document only implemented public pricing behavior.
- `docs/superpowers/plans/2026-12-26-majik-service-phase-2-pricing.md` — implementation checklist.

## Interfaces

### Task 1 produces
- `cloneServiceMoneyData<T>(value: T, fieldName?: string): T` — clone bounded plain data and preserve validated `MajikMoney` instances.
- `createServiceMoneyProjection(value: unknown, fieldName?: string): unknown` — bounded plain-data graph with Money projected to validated canonical DTO objects.
- `ServicePricing`, `ServicePriceComponent`, all discriminated component types, option/adjustment types, quote input/output types, and runtime extension contracts.

### Task 2 produces
- `normalizeServicePricing(value: unknown): ServicePricing` — exact-field validation, Money/currency checks, canonical component and tier ordering, detached nested configuration.
- `validateServicePricing(value: unknown): readonly PricingIssue[]` — stable pricing-specific errors consumed by service validation.

### Task 3 consumes Task 2 and produces
- `quoteServicePricing(pricing: ServicePricing, input: ServicePriceQuoteInput, extensions?: ServicePricingExtensionRegistry): ServicePriceQuote` — synchronous deterministic calculation.
- Quote lines identify source component/option/adjustment, requested and billable quantity, rate/unit where relevant, and line amount.
- Quote totals expose service subtotal, discounts, surcharges, service total, taxes, total deposits split by refundable flag, and grand total.

### Task 4 consumes Tasks 1–3 and produces
- `MajikService.setPricing(pricing: ServicePricing): this`.
- `MajikService.getPriceQuote(input: ServicePriceQuoteInput, extensions?: ServicePricingExtensionRegistry): ServicePriceQuote`.
- Factory input accepts optional `pricing?: ServicePricing`; services without a plan remain valid.

---

### Task 1: Pricing Contracts and Money-Aware Data Boundary

**Files:**
- Create: `src/core/contracts/service-pricing.ts`
- Create: `src/core/utils/service-money-data.ts`
- Modify: `src/core/constants/service.ts`
- Modify: `src/core/contracts/service-domain.ts`
- Modify: `src/core/contracts/index.ts`
- Test: `tests/unit/core/pricing/service-pricing.test.ts`
- Test: `tests/unit/core/majik-service.test.ts`

- [ ] **Step 1: Write failing Money-aware construction tests**
  - A service constructed with a valid `MajikMoney` fixed component retains a real `MajikMoney` instance and detaches all containing arrays/records.
  - A service plan with a different currency from its declared plan currency is rejected.
  - An accessor nested in a pricing component is rejected without invoking the getter.
- [ ] **Step 2: Run the targeted test**
  - Run: `npm test -- tests/unit/core/pricing/service-pricing.test.ts tests/unit/core/majik-service.test.ts`
  - Expected: fail because pricing contracts and Money-aware service data handling do not exist.
- [ ] **Step 3: Define exact contracts**
  - Use the component kinds and fields from the Phase 2 design: `fixed`, `time`, `quantity`, `session`, `booking`, `project`, `usage`, `rental`, `recurring`, `tiered`, `deposit`, `extension`.
  - Time units: minute/hour/day/week/month; time rounding: ceil/floor/nearest.
  - Recurrence intervals: day/week/month/year.
  - Options are typed module/add-on entries; adjustments are fixed or percent discounts/surcharges.
  - Extensions use stable keys and JSON config, with callback definitions only in a runtime registry.
- [ ] **Step 4: Implement Money-aware data helpers**
  - Verify a Money instance by `instanceof`, exactly expected own `amount` and `currency` fields, canonical currency reference, canonical integer minor-unit string, and unshadowed public methods.
  - Clone plain data recursively with MajikSKU depth/property limits, own enumerable data descriptors and no getters.
  - Projection replaces Money with a plain `{ __type: "MajikMoney", amount, currency }` record; clone preserves the Money object.
- [ ] **Step 5: Add shared limits and optional pricing metadata**
  - Add explicit maximums for components, options, adjustments, quote quantities, names/IDs and extension config.
  - Keep `pricing` optional in service metadata and factory input.
- [ ] **Step 6: Run the targeted suite**
  - Run: `npm test -- tests/unit/core/pricing/service-pricing.test.ts tests/unit/core/majik-service.test.ts`
  - Expected: PASS with Money retained, unsafe properties rejected, and mismatched plan currency rejected.
- [ ] **Step 7: Commit**
  - Message: `feat: add service pricing contracts and Money-aware data boundary`.

### Task 2: Price Plan Normalization and Validation

**Files:**
- Create: `src/core/pricing/service-pricing.ts`
- Modify: `src/core/pricing/index.ts`
- Modify: `src/core/validation/service-validation.ts`
- Test: `tests/unit/core/pricing/service-pricing.test.ts`

- [ ] **Step 1: Add failing normalization tests**
  - Normalize valid component arrays and optional collections into detached canonical values.
  - Reject unknown fields, sparse arrays, accessors, duplicate IDs, invalid names/units and collection overflows.
  - Reject negative/fake/altered Money, unsupported currency codes and mixed currencies.
  - Normalize volume and graduated tiers into ascending canonical order; require strictly ascending unique thresholds and a final null upper bound for graduated tiers.
  - Reject invalid increment/minimum/maximum billing rules, invalid recurrence values, extension config with unsupported JSON data, and percentage rates outside 0..1.
- [ ] **Step 2: Run targeted tests and observe expected failures**
  - Run: `npm test -- tests/unit/core/pricing/service-pricing.test.ts`
  - Expected: FAIL on missing `normalizeServicePricing` exports/behavior.
- [ ] **Step 3: Implement normalization**
  - Use own descriptors only and exact known field sets for each discriminated variant.
  - Validate Money through the Task 1 helpers and require every amount to match plan currency.
  - Use safe integer bounds for tier thresholds and positive finite bounded numbers for billable quantities/increments.
  - Return a detached plan; arrays are bounded and tier lists are sorted without mutating caller input.
- [ ] **Step 4: Integrate pricing validation**
  - Validate live pricing from a bounded Money-aware graph; return stable `majik-service.pricing.*` codes and issue fields.
  - Keep no-plan metadata valid.
- [ ] **Step 5: Run pricing and foundation tests**
  - Run: `npm test -- tests/unit/core/pricing/service-pricing.test.ts tests/unit/core/majik-service.test.ts tests/unit/core/service-factory.test.ts`
  - Expected: PASS; invalid plans are rejected and all Phase 1 service tests remain green.
- [ ] **Step 6: Commit**
  - Message: `feat: normalize and validate service price plans`.

### Task 3: Deterministic Quote Engine

**Files:**
- Create: `src/core/pricing/service-pricing-quote.ts`
- Modify: `src/core/pricing/index.ts`
- Test: `tests/unit/core/pricing/service-pricing.test.ts`

- [ ] **Step 1: Add failing quote tests**
  - Cover fixed/base and each unit component.
  - Cover time increment ceil/floor/nearest, minimum and maximum billable units.
  - Cover recurring positive safe-integer periods.
  - Cover volume tier base/below/exact/between/above thresholds.
  - Cover graduated bands, including the last unbounded band.
  - Cover selected modules once and add-ons with quantities.
  - Cover fixed and percentage discounts/surcharges based on the pre-adjustment service subtotal.
  - Cover taxes supplied as Money lines and refundable/non-refundable deposits reported separately.
  - Cover runtime extension success, missing key, thrown error, negative output and mixed-currency output.
  - Cover unknown IDs, duplicate selections, missing variable quantities and extra quantity keys.
- [ ] **Step 2: Run targeted tests and observe expected failures**
  - Run: `npm test -- tests/unit/core/pricing/service-pricing.test.ts`
  - Expected: FAIL because `quoteServicePricing` is not implemented.
- [ ] **Step 3: Implement pure calculation**
  - Use only `MajikMoney` arithmetic and plan currency zero values.
  - Use explicit, deterministic line order: components, selected modules, selected add-ons, adjustments, taxes, deposits.
  - Apply independent percentage adjustments to the same service subtotal.
  - Reject combined discounts greater than the service subtotal.
  - Keep taxes and deposits separate from service revenue lines.
  - Never mutate plan or quote input.
- [ ] **Step 4: Run targeted quote tests**
  - Run: `npm test -- tests/unit/core/pricing/service-pricing.test.ts`
  - Expected: PASS for all quote paths and adversarial inputs.
- [ ] **Step 5: Commit**
  - Message: `feat: calculate deterministic service price quotes`.

### Task 4: MajikService and Factory Integration

**Files:**
- Modify: `src/core/majik-service.ts`
- Modify: `src/core/factory/create-majik-service.ts`
- Modify: `src/core/validation/service-validation.ts`
- Test: `tests/unit/core/majik-service.test.ts`
- Test: `tests/unit/core/service-factory.test.ts`

- [ ] **Step 1: Add failing service integration tests**
  - Factory and constructor accept optional pricing and retain live Money values.
  - `setPricing` replaces the plan, detaches mutable caller structures, and updates service timestamp on success.
  - `getPriceQuote` returns the pure quote and rejects a missing plan with `RangeError`.
  - Invalid mixed-currency pricing through `setPricing` leaves metadata references and timestamp unchanged.
  - Updating unrelated service metadata preserves Money instances and pricing references safely.
  - Invalid combined updates roll back metadata, settings, name, slug and timestamp.
- [ ] **Step 2: Run targeted tests and observe expected failures**
  - Run: `npm test -- tests/unit/core/majik-service.test.ts tests/unit/core/service-factory.test.ts`
  - Expected: FAIL because the factory, class methods and update paths do not accept pricing.
- [ ] **Step 3: Integrate Money-aware init/update validation**
  - Constructor snapshot uses Money-aware clone for metadata and plain clone for attributes/settings.
  - Base initialization/validation receives a safe Money projection, while live metadata retains `MajikMoney`.
  - Overrides validate complete candidate state atomically and roll back all inherited fields/timestamp on rejection.
  - Preserve current behavior for Phase 1 services without pricing.
- [ ] **Step 4: Integrate factory and class methods**
  - Add optional pricing to factory allowlist and metadata.
  - Normalize pricing before construction.
  - Add `setPricing` and `getPriceQuote`.
- [ ] **Step 5: Run integration and full unit tests**
  - Run: `npm test -- tests/unit/core/majik-service.test.ts tests/unit/core/service-factory.test.ts tests/unit/core/pricing/service-pricing.test.ts`
  - Expected: PASS; all existing Phase 1 tests continue passing.
- [ ] **Step 6: Commit**
  - Message: `feat: integrate pricing with MajikService`.

### Task 5: Public API, Type Tests, Package Smoke and Documentation

**Files:**
- Modify: `src/core/index.ts`, `src/core/contracts/index.ts`, `src/core/pricing/index.ts`
- Modify: `tests/types/majik-service-pricing.types.ts`, `tests/types/majik-service.types.ts`
- Modify: `scripts/test-package.mjs`
- Modify: `docs/API_REFERENCE.md`, `docs/ARCHITECTURE.md`, `README.md`, `ROADMAP.md`, `CHECKLIST.md`, `docs/PROJECT_STRUCTURE.md`, `AGENTS.md`
- Test: `tests/unit/core/package-exports.test.ts`

- [ ] **Step 1: Add failing public API tests**
  - Assert root and focused service entry points expose the pricing contracts, normalizer, quote function, and service methods.
  - Assert branded ServiceId and custom service type inference remain intact.
  - Add `@ts-expect-error` checks for raw numbers used as prices, unsupported component kinds, and missing required variant properties.
  - Extend packed runtime and external TypeScript consumer test with a fixed + time quote.
- [ ] **Step 2: Run targeted tests and observe expected failures**
  - Run: `npm test -- tests/unit/core/package-exports.test.ts`
  - Expected: FAIL because the new pricing symbols are not yet exported.
- [ ] **Step 3: Add curated exports and compile-time tests**
  - Export only tested Phase 2 API symbols from root and focused facades.
  - Preserve `/utils` exports unchanged; do not expose internal pricing file paths.
- [ ] **Step 4: Update docs and status**
  - Document pricing semantics, rounding, tier modes, tax/deposit boundaries, optional pricing, extension safety and all limits.
  - Mark only Phase 2 pricing checklist/roadmap entries implemented; later phases remain targets.
  - Update project structure to list concrete pricing files and tests.
- [ ] **Step 5: Run complete verification**
  - Run: `npm run check`
  - Expected: typecheck, all Vitest tests, build, packed runtime/type consumer checks and docs link checks pass.
- [ ] **Step 6: Commit**
  - Message: `docs: publish MajikService Phase 2 pricing API`.

## Completion Contract

Phase 2 is complete only when Tasks 1–5 are implemented and committed, the complete `npm run check` exits successfully, package-tarball runtime and declaration tests exercise pricing, documentation matches actual exports and behavior, and a whole-branch review finds no Critical or Important issues. Open one consolidated PR against `main`; do not merge it.
