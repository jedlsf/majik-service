# MajikService Phase 12 — Security Hardening Plan

## Implementation

- [x] Audit existing public input, clone, update and V1 protocol boundaries.
- [x] Add service-wide aggregate graph-node and string-character budgets.
- [x] Apply aggregate limits to plain-data clone and Money-aware clone/projection.
- [x] Add a strict bounded JSON text scanner with duplicate decoded-key rejection.
- [x] Route MajikService, ServiceBooking and ServiceRentalAgreement text parsing through the scanner.
- [x] Bound booking Money DTO minor-unit amount strings.
- [x] Harden booking serializer prototype checks and canonical method dispatch.
- [x] Move ServiceBooking mutable lifecycle and captured snapshot data into ECMAScript private fields.
- [x] Prevent ServiceBooking instances from being extended and freeze its prototype/class.
- [x] Reject MajikService instances that shadow validation and base-projection methods during canonical serialization.
- [x] Add adversarial tests for oversized/aggregate input, duplicate/escaped keys, malformed JSON, prototype-shaped keys, proxy/accessor behavior, serializer hijacking and rollback.

## Documentation and distribution

- [x] Add this Phase 12 security-hardening design and implementation plan.
- [x] Synchronize SECURITY.md and AGENTS.md with the tested behavior and proxy limitations.
- [x] Update protocol, architecture, project-structure, README, roadmap, masterplan and checklist.
- [x] Include the Phase 12 design and plan in packed-package documentation expectations.
- [x] Keep cryptographic authenticity, authorization, persistence and distributed locking outside this phase.
- [x] Keep CI workflows, dependency changes, lockfile changes, package version changes, publication and tagging out of scope.

## Verification

Implementation and regression coverage are authored. The full commands have not been executed in the authoring environment and must not be treated as passing.

- [ ] npm run typecheck
- [ ] npm test
- [ ] npm run build
- [ ] npm run test:package
- [ ] npm run check:docs
- [ ] npm run check
- [ ] Independent whole-branch review
- [ ] Phase 12 completion approved

## Exit criteria

Phase 12 is complete only when the full npm run check command passes on the final consolidated branch, the new security tests pass, the packed package includes the phase documentation, and independent review confirms that the implementation and documented trust boundaries agree. Merge and release approval remain separate actions.
- [x] Seal MajikService instances against post-construction own-method hijacking and reject subclass construction.