# MajikService Phase 1 — Service Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the first usable MajikService 2.0 domain model as a direct MajikSKU subclass, with typed service metadata, caller-owned identity, safe attributes, validation, a factory and runtime capability composition.

**Architecture:** MajikSKU remains the owner of shared catalogue identity, description, lifecycle, restrictions, update rollback and base JSON projection. MajikService adds only service classification, bounded JSON attributes, service lifecycle/visibility choices and a runtime-only capability registry. Pricing, costing, booking, availability, usage, rentals, financial modelling and service protocol serialization remain later phases.

**Tech Stack:** TypeScript 7.1.2, NodeNext ESM, Vitest 5.1.2, MajikSKU 0.1.0 and MajikMoney 2.2.0. All monetary abstractions remain MajikMoney-only; this phase adds no monetary fields.

**Spec:** `docs/superpowers/specs/2026-12-26-majik-service-v2-design.md`

## Global Constraints

- Target package remains `@thezelijah/majik-service@2.0.0`.
- Preserve the merged package license, Apache-2.0.
- Extend `MajikSKU<TMetadata, TSettings, TId>` directly; do not reimplement SKU fields or lifecycle behavior.
- Import MajikSKU contracts from `@thezelijah/majik-sku/majik-sku` and capability contracts/registry from `@thezelijah/majik-sku/capabilities`.
- Use `@thezelijah/majik-money` for money in later phases; this phase introduces no custom money types.
- IDs are caller-supplied. Do not generate IDs or introduce nanoid.
- Custom service type string literals must remain inferred through the factory and class generics.
- Attributes are bounded JSON data only; reject accessors, cycles, sparse arrays, symbols, undefined, non-finite numbers, class instances and unsupported values without invoking getters.
- Service validation composes `super.validateSelf()`; rejected updates must preserve state references and timestamps through MajikSKU rollback semantics.
- Runtime capabilities live in `MajikSKUCapabilityRegistry` and are excluded from base JSON.
- Do not implement pricing, costing, scheduling, booking, usage, rental, planning, financial projections or a service-specific protocol/parser in Phase 1.
- No CI workflow, package publication, release tag or merge is part of this implementation.

## Review Focus

1. **Hostile object graphs:** attributes containing accessor getters, cycles, sparse slots, symbol keys, class instances, `undefined`, `NaN` or oversized nested values must be rejected without invoking getters. A proxy trap that throws must result in a controlled rejection; JavaScript proxy traps may execute during introspection and cannot be guaranteed trap-free, so proxies are outside the supported input contract.
2. **Inherited update dispatch:** direct `update`, `updateMetadata` and `updateSettings` must all run service validation and leave original references and timestamps intact when rejected.
3. **Capability boundaries:** a getter-backed capability list, sparse/oversized list or duplicate key must be rejected; valid typed capabilities stay runtime-only.
4. **Generic inference:** factory construction must preserve custom type and attribute literal types while rejecting unbranded IDs and invalid JSON attribute types at compile time.
5. **Base JSON boundary:** `toBaseJSON()` and `toJSON()` must validate the whole service and never serialize the capability registry or capability instances.

---

### Task 1: Define service contracts, classifications, IDs and bounded attribute data

**Files:**
- Create: `src/core/constants/service.ts`
- Create: `src/core/constants/index.ts`
- Create: `src/core/types/service-id.ts`
- Create: `src/core/types/service-attributes.ts`
- Create: `src/core/types/index.ts`
- Create: `src/core/contracts/service-domain.ts`
- Create: `src/core/contracts/index.ts`
- Create: `src/core/utils/service-data.ts`
- Create: `tests/unit/core/service-data.test.ts`

**Interfaces:**
- `ServiceId`, `assertServiceId(value: unknown): ServiceId`, `isServiceId(value: unknown): value is ServiceId`.
- `ServiceAttributes` and recursive `ServiceAttributeValue`.
- `ServiceType`, `ServiceStatus`, `ServiceVisibility`, and `MAJIK_SERVICE_LIMITS`.
- `ServiceMetadata<TType, TAttributes>`, `ServiceSettings`, `MajikServiceInit<TType, TId, TAttributes, TCapability>`, `MajikServiceUpdate<TType, TAttributes>`, `CreateMajikServiceInput<TType, TId, TAttributes, TCapability>`.
- `cloneServiceData<T>(value: T, fieldName?: string): T`.

- [ ] **Step 1: Write attribute and ID boundary tests**
  - Accept nested primitives, records and dense arrays.
  - Reject `undefined`, non-finite numbers, functions, symbols, bigint, Date/class instances, symbol keys, `toJSON`, sparse arrays and extra array properties.
  - Reject accessors without invoking them, circular graphs, excessive nesting and excessive collection sizes.
  - Accept valid caller IDs; reject empty, whitespace-padded and over-limit IDs.

- [ ] **Step 2: Run the focused service-data test**
  Run: `npm test -- tests/unit/core/service-data.test.ts`
  Expected: FAIL because the Phase 1 contracts and data helper do not exist.

- [ ] **Step 3: Implement constants, branded IDs and recursive attribute types**
  - Built-in types: `appointment`, `project`, `usage-based`, `rental`, `recurring`, `event`, `digital`, `other`.
  - Statuses: `draft`, `active`, `archived`, `discontinued`.
  - Visibility: `private`, `public`, `unlisted`.
  - ID validation follows MajikSKU's 256-character identifier limit.

- [ ] **Step 4: Implement `cloneServiceData`**
  - Snapshot with own property descriptors only; never read an input property directly.
  - Require plain records and dense arrays; reject accessors, symbol keys, non-enumerable hidden data, extra array properties and unsupported values.
  - Detect circular ancestry; enforce MajikSKU nesting/property limits.
  - Call `assertSafeDataGraph` on the completed snapshot to enforce aggregate payload bytes.

- [ ] **Step 5: Run the focused data tests**
  Run: `npm test -- tests/unit/core/service-data.test.ts`
  Expected: PASS with all invalid graph cases rejected and accessor call counts remaining zero.

- [ ] **Step 6: Commit the contracts and data boundary**
  `git commit -m "feat: define MajikService foundation contracts"`

---

### Task 2: Implement MajikService, service validation and runtime capabilities

**Files:**
- Create: `src/core/majik-service.ts`
- Create: `src/core/validation/service-validation.ts`
- Create: `src/core/validation/index.ts`
- Create: `src/core/capabilities/index.ts`
- Create: `tests/unit/core/majik-service.test.ts`

**Interfaces:**
- `MajikService<TType extends string, TId extends string, TAttributes extends ServiceAttributes, TCapability extends MajikSKUCapability>`.
- `validateMajikService(metadata: unknown, settings: unknown): MajikSKUValidationResult`.
- `MAJIK_SERVICE_VALIDATION_CODES` and `MajikServiceValidationCode`.

- [ ] **Step 1: Write service model runtime tests**
  - Verify `MajikService` is an instance of `MajikSKU` and inherits identity, description, category, SKU, status, visibility, restrictions and timestamps.
  - Verify caller ID, custom type, attributes and settings are retained as typed state.
  - Verify constructor detaches input metadata/settings/attributes.
  - Verify only supported service statuses/visibilities are accepted.
  - Verify `validateSelf` combines base and service issues.
  - Verify invalid metadata/settings changes through all inherited update entry points roll back state references and `last_update`.
  - Verify valid attribute updates detach input objects.
  - Verify capability registry lookups, duplicate rejection and max count.
  - Verify getter-backed or sparse capability arrays are rejected without executing getters.
  - Verify `toBaseJSON` and `toJSON` exclude capabilities and reject invalid live service state.

- [ ] **Step 2: Run the focused service model test**
  Run: `npm test -- tests/unit/core/majik-service.test.ts`
  Expected: FAIL because `MajikService` and its service validator do not exist.

- [ ] **Step 3: Implement service validation**
  - Reuse `MajikSKUValidationResult` and return stable service-specific issue codes.
  - Validate an attributes object using `cloneServiceData` without replacing the live reference.
  - Restrict status and visibility to the exported built-in values; keep service type extensible as any valid non-empty string.

- [ ] **Step 4: Implement the MajikSKU subclass**
  - Call `super` with a sanitized `MajikSKUInit` snapshot and no capabilities.
  - Clone metadata and settings, install a non-writable `MajikSKUCapabilityRegistry`, validate a bounded own-data capability array, and call `assertValid()` after setup.
  - Protect immutable identity/discriminator/base fields.
  - Override `update` only to detach and validate input data before delegating to `super.update`; retain MajikSKU's rollback and timestamp semantics.
  - Override `validateSelf` to combine inherited and service-owned results.
  - Override `toJSON` to assert complete service validity then return the MajikSKU base projection. Do not add a service protocol version yet.
  - Add `setAttributes` as a focused service-domain update.

- [ ] **Step 5: Run focused and complete current tests**
  Run: `npm test -- tests/unit/core/majik-service.test.ts`, then `npm test`.
  Expected: the focused service model suite and all existing suites pass.

- [ ] **Step 6: Commit the MajikService model**
  `git commit -m "feat: add MajikSKU-backed MajikService model"`

---

### Task 3: Add the service factory, public facades and compile-time API tests

**Files:**
- Create: `src/core/factory/create-majik-service.ts`
- Create: `src/core/factory/index.ts`
- Modify: `src/core/index.ts`
- Modify: `src/core/utils/index.ts`
- Modify: `src/majik-service.ts`
- Create: `tests/types/majik-service.types.ts`
- Create: `tests/unit/core/service-factory.test.ts`

**Interfaces:**
- `createMajikService(input)` and alias `createService(input)`.
- Public root/focused exports for service class, contracts, constants, branded ID helpers, validation result codes and factory.
- Utility subpath exports only for supported pure helpers.

- [ ] **Step 1: Write factory and public type tests**
  - Verify conservative defaults: description from name, empty attributes, draft status and private visibility.
  - Verify caller ID is never generated or replaced.
  - Verify explicit options and capabilities are preserved.
  - Verify accessors, extra keys and invalid inputs are rejected.
  - Compile a custom service type, custom attribute shape and a closed capability union.
  - Include `@ts-expect-error` checks for unbranded IDs, unsupported built-in types and non-JSON attribute values.

- [ ] **Step 2: Run focused tests and typecheck**
  Run: `npm test -- tests/unit/core/service-factory.test.ts`
  Expected: FAIL because the factory is not yet implemented.
  Run: `npm run typecheck`
  Expected: FAIL because the Phase 1 public API has not been implemented.

- [ ] **Step 3: Implement the factory**
  - Snapshot the input using data descriptors and reject unknown/accessor/symbol properties.
  - Require and validate the caller-supplied ID; do not generate one.
  - Default description to the service name, attributes to an empty object, status to draft, and visibility to private.
  - Read runtime capabilities separately, then construct `MajikService`.

- [ ] **Step 4: Assemble the explicit export surface**
  - Export only curated service contracts, class, factory and supported pure service helpers.
  - Never export `src/core/**` as package subpaths.
  - Keep root, focused and utility export targets compatible with the existing package manifest.

- [ ] **Step 5: Run runtime tests and strict typecheck**
  Run: `npm test` and `npm run typecheck`.
  Expected: PASS, including the custom generic and compile-time rejection cases.

- [ ] **Step 6: Commit the factory and public API**
  `git commit -m "feat: expose MajikService factory and public API"`

---

### Task 4: Synchronize documentation and record Phase 1 status

**Files:**
- Modify: `README.md`
- Modify: `docs/API_REFERENCE.md`
- Modify: `docs/ARCHITECTURE.md`
- Modify: `docs/README.md`
- Modify: `AGENTS.md`
- Modify: `CHECKLIST.md`
- Modify: `ROADMAP.md`
- Modify: `docs/superpowers/specs/2026-12-26-majik-service-v2-design.md`

- [ ] **Step 1: Document only the API implemented in Phase 1**
  - Replace the placeholder status with the actual service foundation implementation state.
  - Document the direct MajikSKU inheritance, generic custom types, attributes, lifecycle/visibility, ID ownership, factory defaults and runtime-only capabilities.
  - Keep future pricing, booking, usage, rental and protocol APIs marked as planned.

- [ ] **Step 2: Align repository guidance and license references**
  - Update stale references to ISC to Apache-2.0, matching the merged manifest and LICENSE.
  - Keep the no-CI, no-publish and no-compatibility constraints.

- [ ] **Step 3: Update phase tracking**
  - Mark Phase 1 implemented only after its runtime and type tests pass.
  - Do not mark Phase 0 complete unless the maintainer verification recorded in the merged Phase 0 PR is confirmed.
  - Keep all later domain phases unchecked.

- [ ] **Step 4: Run final verification and inspect the branch diff**
  Run: `npm run check`.
  Expected: PASS for typecheck, Vitest, build, package tarball tests and docs links.
  Inspect: no 1.x class/parser/helpers, no unsupported package exports, no serialized capability registry, no unrelated phase implementation.

- [ ] **Step 5: Commit documentation and phase status**
  `git commit -m "docs: record MajikService Phase 1 foundation"`


---

### Task 5: Scaffold the complete v2 domain and repository structure

**Files:**
- Create: `src/core/availability/index.ts`
- Create: `src/core/booking/index.ts`
- Create: `src/core/capacity/index.ts`
- Create: `src/core/costing/index.ts`
- Create: `src/core/finance/index.ts`
- Create: `src/core/planning/index.ts`
- Create: `src/core/pricing/index.ts`
- Create: `src/core/protocol/index.ts`
- Create: `src/core/rental/index.ts`
- Create: `src/core/serialization/index.ts`
- Create: `src/core/usage/index.ts`
- Create: `docs/PROJECT_STRUCTURE.md`
- Modify: `tests/unit/core/legacy-retirement.test.ts`
- Modify: `scripts/test-package.mjs`

- [ ] **Step 1: Test the Phase 1 structure contract**
  - Replace Phase 0 assertions that expected empty `src/core/index.ts` and `src/core/utils/index.ts` barrels.
  - Assert the populated core barrel exports only current Phase 1 modules and the utility barrel exports the safe helpers.
  - Assert all 11 future domain directories have an `index.ts` placeholder.

- [ ] **Step 2: Scaffold future domain folders**
  - Add a concise, phase-labelled module comment and `export {};` to each placeholder.
  - Do not add business logic, contracts or package subpath exports for future phases.
  - Do not re-export placeholders from `src/core/index.ts`.

- [ ] **Step 3: Document the complete repository tree**
  - Add `docs/PROJECT_STRUCTURE.md` showing root tooling, docs/plans, scripts, source modules and tests.
  - Distinguish implemented Phase 1 modules from empty future-phase scaffolds.
  - Link the structure document from README and the documentation index.

- [ ] **Step 4: Extend package structure verification**
  - Require `docs/PROJECT_STRUCTURE.md` in the packed package file allowlist.
  - Keep internal source files out of the package tarball.

- [ ] **Step 5: Verify the structural contract**
  Run: `npm test -- tests/unit/core/legacy-retirement.test.ts`.
  Expected: PASS with all legacy v1 paths absent, Phase 1 barrels populated, and all future domain folders present.

---


## Completion Contract

Phase 1 is complete only when:
- MajikService directly extends MajikSKU.
- Shared SKU identity and lifecycle logic are inherited rather than copied.
- Service-specific metadata and settings extend MajikSKU's base contracts.
- Caller-supplied IDs are validated and never generated.
- Built-in and custom service type literals are supported.
- Service attributes are bounded JSON values and unsafe object graphs are rejected without getter execution.
- Factory defaults are conservative and caller input is detached.
- Service validation composes inherited validation.
- Invalid updates preserve state references and timestamps.
- Runtime capabilities are registered outside serializable service metadata.
- Runtime tests and compile-time API tests pass.
- Documentation and public exports match the implemented API.
- The complete v2 domain source tree exists, with future phases represented only by non-exported placeholders.

The package remains at version 2.0.0. Do not add pricing, costing, booking, availability, usage, rental, planning, financial projection or protocol implementation to this phase.
