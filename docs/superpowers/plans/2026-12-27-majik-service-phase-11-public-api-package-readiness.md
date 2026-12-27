# MajikService Phase 11 — Public API and Package Readiness Implementation Plan

## Scope

Implement the Phase 11 package boundary and verification contract in one consolidated branch. The existing root, focused and utils facades are retained; the work hardens their external consumer guarantees rather than adding another public entry point.

## Tasks

### 1. Package manifest review

- [x] Retain the ESM-only package identity and current 2.0.0 version.
- [x] Keep root, focused and utils export targets aligned with emitted JavaScript and declaration files.
- [x] Preserve repository, homepage, issue tracker, funding, license, dependencies and files allowlist.
- [x] Add specific service-domain keywords for pricing, costing, booking, rental, demand forecasting and financial projections.
- [x] Do not add a release version bump, publish configuration, CI workflow, dependency or lockfile change.

### 2. Unit-level package contract

- [x] Assert only the root, focused and utils export keys are present.
- [x] Assert each subpath exposes exactly the `types`, `import` and `default` conditions.
- [x] Assert each export target stays inside the compiled `dist/` tree.
- [x] Assert the legacy `main`, `module` and `types` fields agree with the root export.
- [x] Assert repository, homepage, issue tracker, funding and discovery keywords.
- [x] Keep package dependency ownership on MajikSKU and MajikMoney.

### 3. Packed runtime consumer

- [x] Validate package identity and metadata before packing.
- [x] Normalize npm 11 array and npm 12 object `npm pack --json` results.
- [x] Require all public export targets and the Phase 0–11 documentation set in the tarball.
- [x] Reject source, tests, scripts, CI and maintainer-only configuration from the tarball.
- [x] Extract the actual tarball into an isolated consumer with installed runtime dependencies.
- [x] Verify root and focused facades expose equivalent named exports.
- [x] Verify utils exposes only its curated utility surface.
- [x] Verify internal `core/**` and `dist/core/**` package deep imports fail with `ERR_PACKAGE_PATH_NOT_EXPORTED`.

### 4. Packed declaration consumer

- [x] Compile external TypeScript against the extracted tarball under strict NodeNext settings.
- [x] Exercise root and focused facade values and types.
- [x] Exercise the utility facade's value and type exports.
- [x] Retain representative type coverage across all implemented domain families.
- [x] Assert unbranded IDs and invalid attribute values fail to compile.
- [x] Assert internal core and direct build declaration deep imports fail to resolve.

### 5. Documentation synchronization

- [x] Add this Phase 11 design specification and implementation plan.
- [x] Update README and API reference with the supported import paths.
- [x] Update architecture, project structure, maintainer instructions and documentation index.
- [x] Mark Phase 10 merged and Phase 11 implementation in progress in roadmap/masterplan/checklist.
- [x] Add Phase 11 design/plan files to the package tarball documentation allowlist.
- [x] Keep the package/release verification gate open until local verification and review are complete.

## Verification

Implementation and test coverage are authored, but the complete command suite has not been run in the authoring environment.

- [ ] `npm ci`
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run test:package`
- [ ] `npm run check:docs`
- [ ] `npm run check`
- [ ] External whole-branch review
- [ ] Phase 11 completion approved

## Exit conditions

Phase 11 is complete when the local `npm run check` passes on the final branch, the actual packed tarball passes runtime and declaration consumer checks, all package metadata and documentation assertions pass, and an independent review finds no unresolved public-surface or distribution issue. Package publication, release tags and merge remain separate explicit actions.
