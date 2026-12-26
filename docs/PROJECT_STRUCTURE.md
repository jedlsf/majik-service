# MajikService 2.0 — Project Structure

This document is the canonical overview of the repository layout. Phase 1 created the complete v2 domain tree. Phases 2–4 implement pricing, costing, availability and capacity; later booking, usage, rental, planning and protocol domains remain structural placeholders until their roadmap phases.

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
│       │   └── 2026-12-26-majik-service-v2-phase-0-foundation.md
│       └── specs/
│           ├── 2026-12-26-majik-service-phase-2-pricing-design.md
│           ├── 2026-12-26-majik-service-phase-3-costing-design.md
│           ├── 2026-12-27-majik-service-phase-4-availability-capacity-design.md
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
│   │   │   └── index.ts              # Phase 5 scaffold
│   │   ├── capabilities/
│   │   │   └── index.ts              # MajikSKU capability composition
│   │   ├── capacity/
│   │   │   ├── index.ts
│   │   │   └── service-capacity.ts     # Phase 4 capacity normalization and evaluation
│   │   ├── constants/
│   │   │   ├── index.ts
│   │   │   └── service.ts             # Service, pricing, costing, availability and capacity limits
│   │   ├── contracts/
│   │   │   ├── index.ts
│   │   │   ├── service-domain.ts
│   │   │   ├── service-pricing.ts
│   │   │   ├── service-costing.ts
│   │   │   ├── service-availability.ts
│   │   │   └── service-capacity.ts
│   │   ├── costing/
│   │   │   ├── index.ts
│   │   │   ├── service-costing.ts
│   │   │   ├── service-cost-estimate.ts
│   │   │   └── service-unit-economics.ts
│   │   ├── factory/
│   │   │   ├── create-majik-service.ts
│   │   │   └── index.ts
│   │   ├── finance/
│   │   │   └── index.ts              # Phase 9 scaffold
│   │   ├── planning/
│   │   │   └── index.ts              # Phase 8 scaffold
│   │   ├── pricing/
│   │   │   ├── index.ts
│   │   │   ├── service-pricing.ts
│   │   │   └── service-pricing-quote.ts
│   │   ├── protocol/
│   │   │   └── index.ts              # Phase 10 scaffold
│   │   ├── rental/
│   │   │   └── index.ts              # Phase 7 scaffold
│   │   ├── serialization/
│   │   │   └── index.ts              # Phase 10 scaffold
│   │   ├── types/
│   │   │   ├── index.ts
│   │   │   ├── service-attributes.ts
│   │   │   └── service-id.ts
│   │   ├── usage/
│   │   │   └── index.ts              # Phase 6 scaffold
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
| Service, pricing, costing, availability and capacity contracts | `src/core/contracts/` | Phase 1–4 implemented |
| Types and IDs | `src/core/types/` | Phase 1 implemented |
| Constants and limits | `src/core/constants/` | Phase 1–4 implemented |
| Factory | `src/core/factory/` | Phase 1–4 implemented |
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
| Public type tests | `tests/types/` | Phase 1–4 coverage added |

## Future-domain scaffolding

- Every planned domain has a stable directory from Phase 1.
- The pricing and costing placeholders have been replaced by the Phase 2 and Phase 3 implementation files.
- Availability and capacity now contain the Phase 4 policies, normalizers and evaluators; booking, usage, rental, planning, finance, serialization and protocol remain future phases.
- The curated `src/core/index.ts` exports the implemented Phase 1–4 APIs.
- The package still exposes only the root, focused `majik-service` and curated `utils` subpaths; internal `src/core/**` paths are not package imports.
- Runtime tests live in `tests/unit/`; consumer-facing compile-time contracts live in `tests/types/`.

This layout distinguishes implemented behavior from planned domain directories. See [ROADMAP.md](../ROADMAP.md) for delivery order and [ARCHITECTURE.md](./ARCHITECTURE.md) for module responsibilities.
