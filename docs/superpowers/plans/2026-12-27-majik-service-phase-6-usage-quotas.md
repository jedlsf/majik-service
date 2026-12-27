# Phase 6 implementation plan — Usage and quotas

## Objective

Implement the Phase 6 meter, event and quota domain as one reviewable change. The service owns declarative meter/quota configuration; the consumer owns event storage, ingestion and atomic enforcement.

## Tasks

1. **Contracts and identity**
   - Add bounded usage limits.
   - Add caller-branded meter and event identifiers with assert/is helpers.
   - Define typed meter, event, period, window, quota, rollover, overage, aggregate and evaluator contracts.
2. **Policy normalization**
   - Validate exact own data fields and bounded arrays/strings/quantities.
   - Require unique meters, unique quota IDs and at most one quota per meter.
   - Validate referenced meters, IANA time zones, thresholds, rollover and non-negative canonical MajikMoney overage rates.
3. **Usage events**
   - Add immutable event construction with caller identity, bounded positive safe-integer quantity and explicit-offset timestamp normalization.
   - Reject accessors, unknown fields and invalid event identities.
4. **Quota periods**
   - Resolve day/week/month/year boundaries from explicit instants and IANA local dates.
   - Support configurable ISO weekday starts.
   - Reuse the existing DST boundary helpers; do not use fixed-duration approximations for calendar periods.
   - Validate supplied windows against canonical period boundaries.
5. **Aggregation**
   - Add one-meter, one-window aggregation with bounded event arrays and safe integer totals.
   - Reject duplicate IDs by default.
   - Support an explicit identical-only retry suppression mode; conflicting duplicate payloads must always reject.
6. **Quota evaluation**
   - Apply included allowance and explicit previous carryover.
   - Return remaining units, overage units, soft/hard status and an allowed projection.
   - Calculate optional billable increments and overage Money with MajikMoney.
   - Return a capped next-period rollover projection without persisting state.
7. **MajikService integration and exports**
   - Add optional `usagePolicy` to service metadata and factory input.
   - Add complete service policy validation and atomic `setUsagePolicy`.
   - Export the public contracts, IDs, constants and usage functions from the curated root facade.
8. **Tests**
   - Add runtime tests for valid/invalid policy, stable IDs, event validation, IANA calendar boundaries and DST, half-open event inclusion, duplicate behavior, batch/event/total limits, carryover, soft/hard limits and overage calculations.
   - Add service factory/setter and mutation rollback tests.
   - Add public consumer type tests for branded IDs and service policy integration.
9. **Package and documentation**
   - Extend packed-package runtime and declaration smoke checks.
   - Document implemented API and operational boundaries.
   - Update ROADMAP, CHECKLIST, MASTERPLAN, README, architecture, API reference, protocol, project structure, security and maintainer guidance.
   - Do not add CI workflows, dependencies, release tags or publication steps.

## Verification

Run locally on the phase branch:

```powershell
npm ci
npm run check
```

The full gate comprises typecheck, Vitest, build, packed consumer/runtime/declaration smoke tests and documentation-link validation. Full command execution, independent review and release approval remain separate from checked implementation items.

## Exit criteria

- All public contracts are root-exported and compile from an isolated package consumer.
- Policy, event, period, aggregate and quota inputs are bounded and validated.
- Calendar windows use local IANA boundaries including DST transitions.
- Duplicate identity behavior is deterministic and explicit.
- Overage money uses MajikMoney only.
- No persistence, exactly-once, locking, payment or concurrency guarantee is claimed.
- Documentation and tarball smoke tests match the implementation.
