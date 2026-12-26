# MajikService Phase 4 — Consolidated Availability and Capacity Plan

## Objective

Implement the complete Phase 4 schedule and capacity domain in one reviewable feature branch, preserving the MajikSKU and MajikMoney dependency boundaries and all existing Phase 1–3 contracts.

## Tasks

### 1. Contracts and limits

- Define weekly/local windows, date overrides, blackouts, duration policy and evaluation result/input types.
- Define service capacity, abstract resource requirements, occupancy snapshots and per-resource results.
- Centralize collection, identifier, duration, buffer, count and string limits.

### 2. Date and time primitives

- Parse explicit-offset ISO instants and strict local calendar dates.
- Resolve IANA-zone wall-clock boundaries without depending on the host's local time zone.
- Specify deterministic handling for DST gaps and repeated times.
- Keep time helpers internal.

### 3. Capacity engine

- Normalize service concurrency limits and resource requirements.
- Validate caller-supplied occupancy and resource-capacity snapshots.
- Evaluate overlap using half-open intervals and explicit pre/post buffers.
- Return service concurrency and per-resource capacity breakdowns.
- Reject missing resource usage or capacity information.

### 4. Availability engine

- Normalize IANA-zone weekly windows, overnight intervals, local date overrides, blackouts and duration constraints.
- Reject duplicate IDs, malformed intervals and overlapping recurring windows.
- Resolve the candidate interval against local operating windows.
- Evaluate date closures, replacements, blackouts, duration, increments, notice, horizon and past starts.
- Delegate concurrency/resource decisions to the capacity engine.

### 5. MajikService integration and public API

- Add optional availability/capacity metadata and factory inputs.
- Extend service-specific complete validation and stable issue codes.
- Add atomic setAvailability and setCapacity methods.
- Add evaluateAvailability for a combined schedule/capacity snapshot.
- Export focused domain APIs from the curated core/root facades.

### 6. Verification

- Runtime tests for normal, invalid, boundary, overlap, buffer, DST and update-rollback behavior.
- Compile-time tests for service policy and evaluator contracts.
- Package tarball runtime/type smoke coverage.
- No new dependencies or CI workflow.

### 7. Documentation

- Publish this design and implementation plan.
- Update README, API reference, architecture, project structure, roadmap, checklist and maintainer guidance.
- Document the explicit-snapshot boundary and the absence of reservation/concurrency guarantees.

## Verification commands

Run locally on the feature branch:

~~~powershell
npm run typecheck
npm test
npm run build
npm run test:package
npm run check:docs
npm run check
~~~

The branch authoring environment cannot execute the repository npm toolchain. Do not treat the PR as verified until these commands pass in the repository environment.

## Exit criteria

- All Phase 4 public contracts and service integration are present.
- Runtime and type coverage exercise the declared behavior.
- Package smoke and documentation expectations include Phase 4.
- Existing Phase 1–3 behavior remains in the full check.
- One consolidated draft PR is opened against main.
- No merge, release, tag, publication or CI configuration changes.
