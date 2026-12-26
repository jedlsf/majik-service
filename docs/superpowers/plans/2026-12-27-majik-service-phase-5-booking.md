# MajikService Phase 5 — Consolidated Booking Implementation Plan

## Objective

Implement the complete Phase 5 standalone booking domain in one reviewable branch. Preserve Phase 0–4 public contracts, MajikSKU's ownership of common catalogue behavior, MajikMoney as the only monetary abstraction and the separation between SDK domain logic and application infrastructure.

## Tasks

### 1. Contracts, identity and limits

- Add ServiceBookingId with caller-supplied validation.
- Define schedule, participant, resource, policy, lifecycle, price-snapshot and V1 protocol contracts.
- Centralize participant, resource, reference, hold, notice, quote-line and protocol-byte limits.
- Define stable booking lifecycle constants and the independent booking schema version.

### 2. Policy normalizer and deterministic policy evaluation

- Normalize a bounded booking policy with explicit conservative defaults.
- Support optional hold policy, participant bounds, cancellation and rescheduling policy.
- Evaluate cancellation/rescheduling from explicit schedule and asOf inputs.
- Reject unknown fields, invalid IANA zones, malformed intervals and unsafe data without invoking getters.

### 3. Standalone booking model

- Implement ServiceBooking with its own branded identity and service reference.
- Normalize and detach schedule, participant details, opaque resource allocations, policy and optional MajikMoney quote snapshots.
- Validate initial status and lifecycle timestamp consistency.
- Protect immutable identity, participant/resource/policy/quote snapshots and creation time from caller mutation.
- Return detached views from snapshot getters.
- Implement explicit, monotonic confirm, cancel, reschedule, expire and complete transitions.
- Reject illegal transitions, policy violations, expired holds, backwards timestamps and completion before scheduled end.

### 4. Service integration

- Add optional booking policy metadata and factory support.
- Validate policy during complete MajikService validation.
- Add atomic setBookingPolicy.
- Add createBooking which binds the service ID and captures the current policy.
- When service availability or capacity is configured, require an explicit occupancy/resource snapshot and evaluate it before returning the booking, including capacity-only services.
- Reject unsupported input fields and ensure callers cannot override service-owned booking identity or policy.

### 5. Versioned booking protocol

- Serialize the standalone booking V1 envelope.
- Project all live MajikMoney values to canonical integer-minor-unit DTOs.
- Parse JSON text and plain objects with payload size, version, marker and unknown-field validation.
- Reconstruct money through MajikMoney and validate the full booking on construction.
- Reconcile quote line and total amounts before accepting the snapshot.
- Add round-trip and malformed-input tests.

### 6. Runtime and type verification coverage

- Cover group participants, opaque resources, references and input detachment.
- Cover policy defaults and boundary checks.
- Cover temporary hold creation, confirmation, expiration and illegal transitions.
- Cover cancellation/rescheduling windows, monotonic times and terminal states.
- Cover immutable pricing snapshots and MajikMoney protocol conversion.
- Cover service integration with availability, capacity-only services and services without either configuration.
- Add public type tests for branded IDs, factory inputs, booking APIs and the versioned envelope.
- Extend packed-package runtime/type smoke coverage for the new root exports and protocol.

### 7. Documentation and package readiness

- Add this plan and the Phase 5 design specification.
- Update README, API reference, architecture, protocol, project structure, roadmap, checklist, documentation index, AGENTS.md and SECURITY.md.
- Include the new documents in the npm package smoke-test allowlist.
- Document that storage, resource/customer directories, transactional enforcement and notifications remain application-owned.

## Verification commands

Run locally on the feature branch:

~~~powershell
npm ci
npm run typecheck
npm test
npm run build
npm run test:package
npm run check:docs
npm run check
~~~

No local check results are claimed in this PR authoring environment. Treat Phase 5 verification as pending until the full command sequence passes on the branch.

## Exit criteria

- All Phase 5 contracts, normalizers, service integration, lifecycle transitions and protocol APIs are implemented.
- Every public behavior has focused runtime coverage and the public API has compile-time coverage.
- Root and focused facades expose booking APIs without exporting internal module paths.
- Packed package smoke tests consume the booking model and protocol.
- Documentation matches the implemented contract and safety boundaries.
- Phase 0–4 regressions are caught by the existing full check.
- One consolidated draft PR is opened against main.
- No new dependencies, lockfile changes, CI workflows, merge, release tag or package publication.
