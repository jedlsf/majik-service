# MajikService 2.0 — Phase 0 Foundation and Legacy Retirement Implementation Plan

> **License update:** This plan was first drafted with ISC as the proposed license. The merged Phase 0 implementation selected Apache-2.0; that later decision supersedes the earlier wording throughout this plan.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the MajikService 1.x package foundation with a clean, testable 2.0.0 ESM package, remove its obsolete flat implementation files, and establish the public facades and verification tooling used by later domain phases.

**Architecture:** Keep the repository's approved MajikSKU/MajikMoney direction. Phase 0 establishes package metadata, strict TypeScript, Vitest, package exports, build output, package-tarball verification, and documentation checks. It deletes the obsolete 1.x implementation rather than preserving wrappers; the public facade points into the new `src/core` structure, which later phases populate.

**Tech Stack:** TypeScript 7.1.2, NodeNext ESM, Vitest 5.1.2, `@thezelijah/majik-sku@^0.1.0`, `@thezelijah/majik-money@^2.2.0`, npm package tarball smoke tests.

**Spec:** `docs/superpowers/specs/2026-12-26-majik-service-v2-design.md`

## Global Constraints

- Package target is `@thezelijah/majik-service` version `2.0.0`.
- Extend MajikSKU directly in the service-domain implementation phase; Phase 0 must not copy MajikSKU implementation.
- Use `@thezelijah/majik-money` for every monetary value and calculation.
- Preserve the current Apache-2.0 license; do not change the license.
- Use strict TypeScript, ESM, NodeNext module resolution, and `.js` relative import specifiers.
- Do not introduce explicit or inferred `any`.
- Keep internal `src/core/**` paths out of package exports.
- Do not retain legacy 1.x APIs, JSON parsers, aliases, adapters or compatibility wrappers.
- Remove `nanoid`; IDs will be caller-supplied and validated by the new domain model.
- Use MajikSKU and MajikMoney versions matching the existing MajikProduct 2.0 dependency baseline: `^0.1.0` and `^2.2.0`.
- Use TypeScript `^7.1.2` and Vitest `^5.1.2` as development dependencies.
- Do not add CI workflows.
- Do not publish, tag or merge implementation work without explicit approval.

## Review Focus

1. **Stale legacy imports:** no remaining source file, script, package export or documentation example may import the deleted legacy enums/types/utils or call removed 1.x methods.
2. **Export-target drift:** each declared root, focused and utility export must exist in the packed tarball as both JavaScript and declarations.
3. **Dependency/lockfile drift:** the lockfile must resolve the manifest's MajikSKU, MajikMoney, TypeScript and Vitest versions after clean installation.
4. **Build/test boundary leakage:** type tests and Vitest config must be included in typechecking but excluded from emitted package build output.
5. **Published development files:** the tarball must contain only intended runtime output and consumer documentation, not source, tests, scripts, configuration, agent guidance or the lockfile.

---

### Task 1: Establish the MajikService 2.0 package and toolchain

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json` (regenerate through npm; do not hand-edit)
- Modify: `tsconfig.json`
- Create: `tsconfig.build.json`
- Create: `vitest.config.ts`
- Create: `tests/unit/core/package-foundation.test.ts`
- Create: `LICENSE` (Apache-2.0 license text; preserve the existing package license)

**Interfaces:**
- Produces package scripts: `build`, `typecheck`, `test`, `test:watch`, `check`, `prepublishOnly`, `test:package`, `check:docs`.
- Produces supported package export targets: root, `./majik-service`, and `./utils`.
- Produces a strict TypeScript configuration shared by no-emit checks and declaration builds.

- [ ] **Step 1: Write the failing package contract test**

Create `tests/unit/core/package-foundation.test.ts`. Assert:
  - package name is `@thezelijah/majik-service`;
  - version is `2.0.0`;
  - license remains `Apache-2.0`;
  - `type` is `module` and `sideEffects` is `false`;
  - dependencies are `@thezelijah/majik-sku: ^0.1.0` and `@thezelijah/majik-money: ^2.2.0`;
  - `nanoid` is absent from dependencies;
  - TypeScript and Vitest are development dependencies;
  - exports exactly map `.`, `./majik-service` and `./utils` to their `dist` JavaScript and declaration targets;
  - all required package scripts have the exact commands defined below.

- [ ] **Step 2: Configure the package manifest and toolchain**

Set the package scripts to:

```json
{
  "build": "tsc -p tsconfig.build.json",
  "typecheck": "tsc --noEmit -p tsconfig.json",
  "test": "vitest run",
  "test:watch": "vitest",
  "check": "npm run typecheck && npm test && npm run build && npm run test:package && npm run check:docs",
  "prepublishOnly": "npm run check",
  "test:package": "node scripts/test-package.mjs",
  "check:docs": "node scripts/check-doc-links.mjs"
}
```

Set the package to version `2.0.0`, preserve `Apache-2.0`, set `type: module` and `sideEffects: false`, and define these exports:

- `.`: `types ./dist/index.d.ts`, `import ./dist/index.js`, `default ./dist/index.js`.
- `./majik-service`: `types ./dist/majik-service.d.ts`, `import ./dist/majik-service.js`, `default ./dist/majik-service.js`.
- `./utils`: `types ./dist/core/utils/index.d.ts`, `import ./dist/core/utils/index.js`, `default ./dist/core/utils/index.js`.

Set `files` to include `dist`, `README.md`, `LICENSE`, `SECURITY.md` and `docs`. Keep `nanoid` out of dependencies. Set MajikSKU and MajikMoney to the versions in Global Constraints. Put TypeScript and Vitest in `devDependencies`.

Use the strict compiler options from MajikProduct's `tsconfig.json`: ES2022, NodeNext, strict mode, no implicit any, no implicit returns/override, no unchecked indexed access, exact optional property types, unknown catch variables and verbatim module syntax. Include `src/**/*.ts`, `tests/**/*.ts` and `vitest.config.ts` in the no-emit configuration. The build configuration extends it, enables declarations/maps/source maps, sets `rootDir: ./src`, `outDir: ./dist`, and includes only `src/**/*.ts`.

Configure Vitest for Node and `tests/unit/**/*.test.ts`, with mock clearing and restoration enabled. Add the Apache-2.0 license text to `LICENSE`; this makes the existing package license explicit without changing it.

- [ ] **Step 3: Regenerate and verify the dependency lockfile**

Run: `npm install`

Expected: `package-lock.json` is regenerated from the new manifest and no direct legacy `nanoid` dependency remains.

Then run: `npm ci`

Expected: clean installation succeeds from the regenerated lockfile without modifying it.

- [ ] **Step 4: Run the package foundation test**

Run: `npm test -- tests/unit/core/package-foundation.test.ts`

Expected: PASS after the manifest and configuration match every contract assertion.

- [ ] **Step 5: Commit the package foundation**

```bash
git add package.json package-lock.json tsconfig.json tsconfig.build.json vitest.config.ts tests/unit/core/package-foundation.test.ts LICENSE
git commit -m "chore: establish MajikService v2 package foundation"
```

---

### Task 2: Remove the legacy implementation and establish the new source facades

**Files:**
- Delete: `src/enums.ts`
- Delete: `src/types.ts`
- Delete: `src/utils.ts`
- Replace: `src/majik-service.ts` with the focused facade
- Replace: `src/index.ts` with the package-root facade
- Create: `src/core/index.ts`
- Create: `src/core/utils/index.ts`
- Create: `tests/unit/core/legacy-retirement.test.ts`

**Interfaces:**
- Root facade: `src/index.ts` re-exports the focused facade from `./majik-service.js`.
- Focused facade: `src/majik-service.ts` re-exports the internal curated surface from `./core/index.js`.
- Core facade: `src/core/index.ts` is the single internal barrel later domain phases populate.
- Utility facade: `src/core/utils/index.ts` is the sole source of the supported `./utils` package subpath.
- Phase 0 intentionally exports no 1.x compatibility API. Phase 1 adds the first usable MajikService domain API.

- [ ] **Step 1: Write the legacy-retirement test**

Create `tests/unit/core/legacy-retirement.test.ts`. Assert that:
  - `src/enums.ts`, `src/types.ts` and `src/utils.ts` do not exist;
  - `src/majik-service.ts` is a focused re-export and no longer contains the legacy `class MajikService` implementation, `static initialize`, `parseFromJSON` or legacy finance/capacity methods;
  - `src/index.ts` re-exports the focused facade;
  - the new core and utility barrel files exist.

- [ ] **Step 2: Run the retirement test before changing source**

Run: `npm test -- tests/unit/core/legacy-retirement.test.ts`

Expected: FAIL because the legacy files and implementation still exist.

- [ ] **Step 3: Replace the source entry points and delete obsolete files**

Replace `src/index.ts` with a root-facade re-export of `./majik-service.js`. Replace `src/majik-service.ts` with a curated re-export from `./core/index.js`. Create `src/core/index.ts` and `src/core/utils/index.ts` as valid empty ESM barrels using `export {}` until the service foundation and utility domains are introduced in later phases.

Delete `src/enums.ts`, `src/types.ts` and `src/utils.ts`. Do not keep forwarding exports, deprecated symbols, adapters, aliases or legacy parsers. Do not change the already-approved design/specification documents to imply that 2.0 APIs are implemented before their phases land.

- [ ] **Step 4: Run the retirement and foundation tests**

Run: `npm test`

Expected: PASS, including both package contract and legacy-retirement suites.

- [ ] **Step 5: Build the clean source surface**

Run: `npm run build`

Expected: PASS and emit `dist/index.js`, `dist/index.d.ts`, `dist/majik-service.js`, `dist/majik-service.d.ts`, `dist/core/index.js`, `dist/core/index.d.ts`, `dist/core/utils/index.js` and `dist/core/utils/index.d.ts`.

- [ ] **Step 6: Commit the legacy retirement**

```bash
git add -A src tests/unit/core/legacy-retirement.test.ts
git commit -m "refactor: retire legacy MajikService implementation"
```

---

### Task 3: Add package-tarball and documentation verification

**Files:**
- Create: `scripts/test-package.mjs`
- Create: `scripts/check-doc-links.mjs`
- Create: `tests/unit/core/package-exports.test.ts`
- Modify: `tests/unit/core/package-foundation.test.ts` only if the package smoke contract adds manifest assertions.

**Interfaces:**
- `npm run test:package` builds no code itself; it verifies previously emitted `dist` output and the actual `npm pack` tarball.
- `npm run check:docs` verifies relative Markdown links inside the repository.
- Package smoke test dynamically imports the extracted tarball through root, focused and utility exports.

- [ ] **Step 1: Write the package export contract test**

Create `tests/unit/core/package-exports.test.ts`. Assert that all three export keys exist and every `types`, `import` and `default` target maps to the expected `dist` path. Also assert that internal `src/core/**` paths are not present as package exports.

- [ ] **Step 2: Run the focused package export test**

Run: `npm test -- tests/unit/core/package-exports.test.ts`

Expected: PASS with the export map established by Task 1.

- [ ] **Step 3: Implement the packed-package smoke script**

Create `scripts/test-package.mjs`. It must:
  - fail with a clear message if the required `dist` JavaScript or declaration targets are missing;
  - run `npm pack --json` into a unique temporary directory;
  - verify the tarball contains `package.json`, `README.md`, `LICENSE`, `SECURITY.md`, the intended `docs/**` and every declared export target;
  - verify it excludes `src/**`, `tests/**`, `scripts/**`, `.github/**`, `AGENTS.md`, `package-lock.json` and TypeScript/Vitest configuration;
  - extract the actual tarball into a temporary consumer package and dynamically import `@thezelijah/majik-service`, `@thezelijah/majik-service/majik-service` and `@thezelijah/majik-service/utils`;
  - clean up the temporary directory in a `finally` block.

  Do not assert the presence of domain symbols in Phase 0; the service public API is introduced in Phase 1.

- [ ] **Step 4: Implement the Markdown link checker**

Create `scripts/check-doc-links.mjs` by adapting MajikProduct's local-link checker. Scan Markdown files while ignoring `.git`, `node_modules`, `dist` and `coverage`. Verify relative destinations remain inside the repository and resolve to existing paths. External URLs and fragment-only links are not fetched.

- [ ] **Step 5: Run package and documentation checks**

Run: `npm run build && npm run test:package && npm run check:docs`

Expected:
  - the tarball contains each declared export target;
  - all three package import paths resolve from the extracted tarball;
  - no development-only files are shipped;
  - the local Markdown link checker reports no missing paths.

- [ ] **Step 6: Commit package verification tooling**

```bash
git add scripts/test-package.mjs scripts/check-doc-links.mjs tests/unit/core/package-exports.test.ts
git commit -m "test: verify MajikService package exports and docs"
```

---

### Task 4: Verify the complete Phase 0 foundation

**Files:**
- Modify: `ROADMAP.md`
- Modify: `CHECKLIST.md`
- Modify: `docs/README.md` if the new plan or phase status requires an index link.

- [ ] **Step 1: Confirm the public package tree contains only the new architecture**

Inspect `src/` and confirm the legacy `enums.ts`, `types.ts`, and `utils.ts` files are gone. Confirm the old `MajikService` implementation has been replaced, not retained behind the focused facade.

- [ ] **Step 2: Run the complete verification command**

Run: `npm run check`

Expected: PASS for typecheck, Vitest, build, packed-package import smoke test and documentation link checks.

- [ ] **Step 3: Update phase tracking**

Add a status column to the `ROADMAP.md` phase table and mark only Phase 0 complete. Mark only Phase 0 foundation and legacy-retirement items complete in `CHECKLIST.md`. Leave the usable service model, pricing, costing and all later domain phases unchecked.

- [ ] **Step 4: Review the final diff for accidental compatibility**

Confirm no old 1.x class, type, enum, helper, parser, capacity/finance cache or compatibility export remains. Confirm Apache-2.0 license is preserved, no CI workflow was added, and no package release/tag was created.

- [ ] **Step 5: Commit the Phase 0 completion record**

```bash
git add ROADMAP.md CHECKLIST.md docs/README.md
git commit -m "docs: record MajikService v2 foundation completion"
```

## Completion Contract

Phase 0 is complete only when:
- the package manifest and lockfile are aligned at 2.0.0;
- the package uses MajikSKU `^0.1.0` and MajikMoney `^2.2.0`;
- strict typecheck, Vitest and build pass;
- all three package subpaths resolve from an extracted npm tarball;
- package tarball contents exclude development files;
- documentation link checks pass;
- the legacy source files have been removed and no old API implementation is retained;
- the final `npm run check` passes on the completed source tree.

This phase intentionally leaves the public package without the completed service-domain API. Phase 1 introduces the usable MajikService foundation and direct MajikSKU inheritance. Do not publish the intermediate package state.

## Execution Handoff

After this plan is reviewed and approved, execute it on a dedicated implementation branch. The work is sequential across manifest setup, source retirement and package verification, so native inline execution is recommended when no subagent runner is available. Use test-first changes and verify every task before marking it complete.
