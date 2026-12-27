# MajikService 2.0 — Project Structure

This document is the canonical overview of the repository layout. Phase 1 created the complete v2 domain tree. Phases 2–10 implement pricing, costing, availability/capacity, standalone booking, usage/quota evaluation, rental agreements, demand/supply planning, financial projections and the versioned service-definition protocol. Phase 11 verifies the public facades, package export map, declaration output, tarball consumer behavior and distribution metadata. Phase 12 adds aggregate input budgets, strict duplicate-key-aware protocol parsing and adversarial security tests.

## Repository tree

```text
majik-service/
├── .github/
│   └── PULL_REQUEST_TEMPLATE.md
├── docs/
│   ├── API_REFERENCE.md
│   ├── ARCHITECTURE.md
│   ├── PROJECT_STRUCTURE.md
│   ├── PROTOCOL.md
│   ├── README.md
│   └── superpowers/
│       ├── plans/
│       │   ├── 2026-12-26-majik-service-phase-1-service-foundation.md
│       │   ├── 2026-12-26-majik-service-phase-2-pricing.md
│       │   ├── 2026-12-26-majik-service-phase-3-costing.md
│       │   ├── 2026-12-27-majik-service-phase-4-availability-capacity.md
│       │   ├── 2026-12-27-majik-service-phase-5-booking.md
│       │   ├── 2026-12-27-majik-service-phase-6-usage-quotas.md
│       │   ├── 2026-12-27-majik-service-phase-7-rental.md
│       │   ├── 2026-12-27-majik-service-phase-8-planning.md
│       │   ├── 2026-12-27-majik-service-phase-9-financial-modelling.md
│       │   ├── 2026-12-27-majik-service-phase-10-protocol-serialization.md
│       │   ├── 2026-12-27-majik-service-phase-11-public-api-package-readiness.md
│       │   ├── 2026-12-27-majik-service-phase-12-security-hardening.md
│       │   └── 2026-12-26-majik-service-v2-phase-0-foundation.md
│       └── specs/
│           ├── 2026-12-26-majik-service-phase-2-pricing-design.md
│           ├── 2026-12-26-majik-service-phase-3-costing-design.md
│           ├── 2026-12-27-majik-service-phase-4-availability-capacity-design.md
│           ├── 2026-12-27-majik-service-phase-5-booking-design.md
│           ├── 2026-12-27-majik-service-phase-6-usage-quotas-design.md
│           ├── 2026-12-27-majik-service-phase-7-rental-design.md
│           ├── 2026-12-27-majik-service-phase-8-planning-design.md
│           ├── 2026-12-27-majik-service-phase-9-financial-modelling-design.md
│           ├── 2026-12-27-majik-service-phase-10-protocol-serialization-design.md
│           ├── 2026-12-27-majik-service-phase-11-public-api-package-readiness-design.md
│           ├── 2026-12-27-majik-service-phase-12-security-hardening-design.md
│           └── 2026-12-26-majik-service-v2-design.md
├── scripts/
│   ├── check-doc-links.mjs
│   └── test-package.mjs
├── src/
│   ├── core/
│   │   ├── availability/
│   │   │   ├── index.ts
│   │   │   └── service-availability.ts # Phase 4 schedule normalization and evaluation
│   │   ├── booking/
│   │   │   ├── booking-policy.ts
│   │   │   ├── booking-protocol.ts
│   │   │   ├── service-booking.ts
│   │   │   └── index.ts              # Phase 5 booking facade
│   │   ├── capabilities/
│   │   │   └── index.ts              # MajikSKU capability composition
│   │   ├── capacity/
│   │   │   ├── index.ts
│   │   │   └── service-capacity.ts     # Phase 4 capacity normalization and evaluation
│   │   ├── constants/
│   │   │   ├── index.ts
│   │   │   ├── service-booking.ts     # Booking status, schema version and limits
│   │   │   ├── service-usage.ts       # Meter, event, quota and aggregation limits
│   │   │   ├── service-rental.ts      # Rental policy, lifecycle and protocol limits
│   │   │   ├── service-planning.ts    # Forecast/supply planning bounds
│   │   │   ├── service-financial.ts   # Phase 9 projection and scenario bounds
│   │   │   ├── service-protocol.ts    # Phase 10 service envelope version and limits
│   │   │   └── service.ts             # Service, pricing, costing, availability and capacity limits
│   │   ├── contracts/
│   │   │   ├── index.ts
│   │   │   ├── service-domain.ts
│   │   │   ├── service-pricing.ts
│   │   │   ├── service-costing.ts
│   │   │   ├── service-availability.ts
│   │   │   ├── service-booking.ts
│   │   │   ├── service-capacity.ts
│   │   │   ├── service-usage.ts
│   │   │   ├── service-rental.ts
│   │   │   ├── service-planning.ts
│   │   │   ├── service-financial.ts
│   │   │   └── service-protocol.ts
│   │   ├── costing/
│   │   │   ├── index.ts
│   │   │   ├── service-costing.ts
│   │   │   ├── service-cost-estimate.ts
│   │   │   └── service-unit-economics.ts
│   │   ├── factory/
│   │   │   ├── create-majik-service.ts
│   │   │   └── index.ts
│   │   ├── finance/
│   │   │   ├── index.ts
│   │   │   └── service-financial-projection.ts # Phase 9 projection/scenario engine
│   │   ├── planning/
│   │   │   ├── index.ts
│   │   │   └── service-planning.ts   # Phase 8 forecasts, supply plans and evaluation
│   │   ├── pricing/
│   │   │   ├── index.ts
│   │   │   ├── service-pricing.ts
│   │   │   └── service-pricing-quote.ts
│   │   ├── protocol/
│   │   │   ├── index.ts
│   │   │   └── service-protocol.ts   # Phase 10 envelope serializer/parser
│   │   ├── rental/
│   │   │   ├── index.ts
│   │   │   ├── rental-policy.ts
│   │   │   ├── rental-protocol.ts
│   │   │   └── service-rental-agreement.ts
│   │   ├── serialization/
│   │   │   ├── index.ts
│   │   │   └── service-money-serialization.ts # Schema-directed Money DTO restoration
│   │   ├── types/
│   │   │   ├── index.ts
│   │   │   ├── service-attributes.ts
│   │   │   ├── service-booking-id.ts
│   │   │   ├── service-id.ts
│   │   │   ├── service-usage-id.ts
│   │   │   ├── service-rental-id.ts
│   │   │   └── service-planning-id.ts
│   │   ├── usage/
│   │   │   ├── index.ts
│   │   │   ├── service-usage-policy.ts
│   │   │   ├── service-usage-event.ts
│   │   │   ├── service-usage-period.ts
│   │   │   ├── service-usage-aggregation.ts
│   │   │   └── service-usage-quota.ts
│   │   ├── utils/
│   │   │   ├── index.ts
│   │   │   ├── service-data.ts
│   │   │   ├── service-money-data.ts
│   │   │   └── service-date-time.ts
│   │   ├── validation/
│   │   │   ├── index.ts
│   │   │   └── service-validation.ts
│   │   ├── index.ts
│   │   └── majik-service.ts
│   ├── index.ts
│   └── majik-service.ts
├── tests/
│   ├── types/
│   │   ├── majik-service-pricing.types.ts
│   │   ├── majik-service-costing.types.ts
│   │   ├── majik-service-availability.types.ts
│   │   ├── majik-service-booking.types.ts
│   │   ├── majik-service-usage.types.ts
│   │   ├── majik-service-rental.types.ts
│   │   ├── majik-service-planning.types.ts
│   │   ├── majik-service-financial.types.ts
│   │   ├── majik-service-protocol.types.ts
│   │   └── majik-service.types.ts
│   └── unit/
│       └── core/
│           ├── legacy-retirement.test.ts
│           ├── majik-service.test.ts
│           ├── package-exports.test.ts
│           ├── package-foundation.test.ts
│           ├── pricing/
│           │   └── service-pricing.test.ts
│           ├── costing/
│           │   └── service-costing.test.ts
│           ├── availability/
│           │   └── service-availability.test.ts
│           ├── capacity/
│           │   └── service-capacity.test.ts
│           ├── usage/
│           │   └── service-usage.test.ts
│           ├── rental/
│           │   └── service-rental.test.ts
│           ├── planning/
│           │   └── service-planning.test.ts
│           ├── finance/
│           │   └── service-financial-projection.test.ts
│           ├── protocol/
│           │   └── service-protocol.test.ts
│           ├── service-data.test.ts
│           └── service-factory.test.ts
├── .gitignore
├── AGENTS.md
├── CHECKLIST.md
├── FUNDING.yaml
├── LICENSE
├── MASTERPLAN.md
├── README.md
├── ROADMAP.md
├── SECURITY.md
├── package-lock.json
├── package.json
├── tsconfig.build.json
├── tsconfig.json
└── vitest.config.ts
```

## Implemented domains

| Area | Current files | State |
| --- | --- | --- |
| Service model | `src/core/majik-service.ts` | Phase 1 implemented |
| Service, pricing, costing, availability, capacity, booking, usage, rental, planning, financial and protocol contracts | `src/core/contracts/` | Phase 1–10 implemented |
| Types and IDs | `src/core/types/` | Service, booking, usage, rental, demand forecast and supply plan IDs implemented through Phase 8 |
| Constants and limits | `src/core/constants/` | Phase 1–10 implemented |
| Factory | `src/core/factory/` | Phase 1–8 integrated |
| Pricing normalization | `src/core/pricing/service-pricing.ts` | Phase 2 implemented |
| Quote calculation | `src/core/pricing/service-pricing-quote.ts` | Phase 2 implemented |
| Pricing validation | `src/core/validation/service-validation.ts` | Phase 2 implemented |
| Money-aware data boundary | `src/core/utils/service-money-data.ts` | Phase 2–3 internal helper |
| MajikSKU capabilities | `src/core/capabilities/` | Integrated |
| Runtime pricing tests | `tests/unit/core/pricing/` | Phase 2 coverage added |
| Costing normalization and calculators | `src/core/costing/` | Phase 3 implementation |
| Runtime costing tests | `tests/unit/core/costing/` | Phase 3 coverage added |
| Availability and capacity evaluators | `src/core/availability/`, `src/core/capacity/` | Phase 4 implementation |
| Runtime availability/capacity tests | `tests/unit/core/availability/`, `tests/unit/core/capacity/` | Phase 4 coverage added |
| Booking policy, lifecycle and protocol | `src/core/booking/` | Phase 5 implementation |
| Runtime booking tests | `tests/unit/core/booking/` | Phase 5 coverage added |
| Booking type tests | `tests/types/majik-service-booking.types.ts` | Phase 5 coverage added |
| Usage policy, event, period, aggregation and quota evaluator | `src/core/usage/` | Phase 6 implementation |
| Runtime usage tests | `tests/unit/core/usage/` | Phase 6 coverage added |
| Usage type tests | `tests/types/majik-service-usage.types.ts` | Phase 6 coverage added |
| Rental policy, agreement lifecycle and V1 protocol | `src/core/rental/` | Phase 7 implementation |
| Demand forecasts, supply plans and evaluation | `src/core/planning/` | Phase 8 implementation |
| Financial projection and scenario engine | `src/core/finance/` | Phase 9 implementation |
| Service protocol serializer/parser | `src/core/protocol/service-protocol.ts` | Phase 10 implementation |
| Schema-directed Money DTO restoration | `src/core/serialization/service-money-serialization.ts` | Phase 10 implementation |
| Duplicate-key-aware bounded JSON scanner | `src/core/serialization/strict-json.ts` | Phase 12 implementation |
| Aggregate ordinary and Money-aware input budgets | `src/core/utils/service-data.ts`, `src/core/utils/service-money-data.ts` | Phase 12 implementation |
| Security regression tests | `tests/unit/core/strict-json.test.ts` and focused service/booking/rental tests | Phase 12 coverage authored |
| Runtime service protocol tests | `tests/unit/core/protocol/` | Phase 10 coverage added |
| Public protocol type tests | `tests/types/majik-service-protocol.types.ts` | Phase 10 coverage added |
| Runtime planning tests | `tests/unit/core/planning/` | Phase 8 coverage added |
| Runtime financial projection tests | `tests/unit/core/finance/` | Phase 9 coverage added |
| Planning type tests | `tests/types/majik-service-planning.types.ts` | Phase 8 coverage added |
| Financial type tests | `tests/types/majik-service-financial.types.ts` | Phase 9 coverage added |
| Runtime rental tests | `tests/unit/core/rental/` | Phase 7 coverage added |
| Rental type tests | `tests/types/majik-service-rental.types.ts` | Phase 7 coverage added |
| Public type tests | `tests/types/` | Phase 1–9 coverage added |

## Future-domain scaffolding

- Every planned domain has a stable directory from Phase 1.
- The pricing and costing placeholders have been replaced by the Phase 2 and Phase 3 implementation files.
- Availability and capacity contain the Phase 4 policies, normalizers and evaluators. Booking contains standalone records, policy normalization/evaluation, lifecycle transitions and the independent V1 protocol. Usage contains declarative meters/quotas, event validation, IANA calendar windows, bounded duplicate-aware aggregation and explicit quota/overage evaluation. Rental contains service-owned policy normalization, standalone agreement lifecycle, deposit and charge snapshots, and the independent bounded V1 protocol. Planning contains bounded standalone forecasts, supply plans and deterministic evaluation. Finance contains bounded period-level financial projections and non-mutating scenario overlays. Phase 10 adds the MajikService V1 protocol serializer/parser and schema-aware Money DTO conversion.
- The curated `src/core/index.ts` exports the implemented Phase 1–10 APIs.
- The package exposes only the root, focused `majik-service` and curated `utils` subpaths; Phase 11 runtime and declaration consumers verify that internal `src/core/**` and direct `dist/core/**` paths are not public package imports.
- Package metadata, export conditions, tarball contents and external consumer declarations are verified by `tests/unit/core/package-exports.test.ts`, `tests/unit/core/package-foundation.test.ts` and `scripts/test-package.mjs`.
- Runtime tests live in `tests/unit/`; consumer-facing compile-time contracts live in `tests/types/`, with the packed-package consumer compiling the published declarations from an isolated extraction.

This layout distinguishes implemented behavior from planned domain directories. See [ROADMAP.md](../ROADMAP.md) for delivery order and [ARCHITECTURE.md](./ARCHITECTURE.md) for module responsibilities.
