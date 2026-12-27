# Phase 7 implementation plan — Rental

## Objective

Implement service-owned rental policy and standalone rental agreement records as one cohesive change, including lifecycle, separate deposit snapshots, deterministic late fees, explicit post-return additional charges, V1 protocol, tests and documentation.

## Tasks

1. **Contracts and identity**
   - Add rental policy, period, deposit, late-fee, asset reference, extension, additional-charge and agreement contracts.
   - Add caller-assigned branded agreement IDs and assert/is helpers.
   - Add explicit status, schema version and bounded rental limits.
2. **Policy normalization**
   - Validate exact own-data fields, bounded duration and extension rules, booleans and optional Money policies.
   - Require non-negative canonical MajikMoney; reject mixed deposit/late-fee currencies.
   - Keep deposit separate from agreement policy snapshots.
3. **Standalone agreement model**
   - Snapshot service and optional booking identity, period, asset references, policy and deposit.
   - Validate duration, explicit-offset timestamps, IANA zone labels, duplicate asset refs and immutable identity.
   - Model reserved, checked-out, returned and cancelled states using explicit-time commands.
4. **Lifecycle and charges**
   - Implement checkout and cancellation boundaries.
   - Implement bounded extensions with immutable history and canonical deadline chaining.
   - Derive overdue state from an explicit instant; do not persist a ticking state.
   - Calculate late fees using started intervals, MajikMoney multiplication and a hard global cap.
   - Permit only explicit bounded additional-charge records after return; do not infer damage or inventory charges.
5. **V1 protocol**
   - Serialize all supported fields, canonical Money DTOs and explicit nulls/arrays.
   - Parse bounded object or JSON input; reject unknown keys, future versions, malformed Money and contradictory history.
   - Round-trip extension chains, deposits, late charges and additional charges.
6. **Service integration and exports**
   - Add optional rentalPolicy to service metadata and factory input.
   - Integrate complete policy validation and atomic setRentalPolicy.
   - Add createRentalAgreement on MajikService.
   - Export all public contracts, IDs, constants, domain functions and protocol APIs.
7. **Tests**
   - Cover policy defaults, invalid fields, accessors, Money/currency validation and rollback.
   - Cover service creation, setter and policy capture.
   - Cover checkout, return, extension, overdue, cancellation and time monotonicity boundaries.
   - Cover duration, asset, history, additional-charge and collection limits.
   - Cover deterministic late-fee intervals and caps.
   - Cover V1 round-trip, unknown fields, unsupported versions, malformed and oversized JSON.
   - Add strict consumer type tests for branded IDs and public declarations.
8. **Package and docs**
   - Extend packed runtime/declaration smoke tests for rental public API.
   - Update README, roadmap, checklist, masterplan, architecture, API reference, protocol, project structure, security and maintainer guidance.
   - Add this design and implementation plan to the packaged documentation.

## Verification

Run locally on the phase branch:

\`\`\`powershell
npm ci
npm run check
\`\`\`

The repository gate comprises strict typecheck, Vitest, build, isolated packed-package runtime/declaration smoke tests and documentation-link validation. Local command execution and independent review are distinct from authored test coverage.

## Exit criteria

- Service rental policy is optional, bounded, validated and atomically replaceable.
- Agreements are standalone records with caller-supplied branded IDs and captured policy/deposit snapshots.
- Lifecycle transitions are deterministic from explicit instants and reject backwards or invalid changes.
- Extension history round-trips and reconciles to the final return deadline.
- Late fees and explicit post-return additional charges use MajikMoney and remain separate from deposits and earned revenue.
- The V1 agreement parser/serializer rejects unsupported input and round-trips every supported field.
- Root declarations, tarball runtime, tests and documentation agree.
- No CI, dependency, release, publish, tag or merge operation is added.
