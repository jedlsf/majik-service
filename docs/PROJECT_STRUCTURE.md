# MajikService 2.0 — Project Structure

This document is the canonical overview of the repository layout. The complete `src/core` domain tree is created in Phase 1; only the service foundation, shared contracts and helpers are implemented at this stage.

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
│       │   └── 2026-12-26-majik-service-v2-phase-0-foundation.md
│       └── specs/
│           └── 2026-12-26-majik-service-v2-design.md
├── scripts/
│   ├── check-doc-links.mjs
│   └── test-package.mjs
├── src/
│   ├── core/
│   │   ├── availability/
│   │   │   └── index.ts              # Phase 4 scaffold
│   │   ├── booking/
│   │   │   └── index.ts              # Phase 5 scaffold
│   │   ├── capabilities/
│   │   │   └── index.ts              # MajikSKU capability composition
│   │   ├── capacity/
│   │   │   └── index.ts              # Phase 4 scaffold
│   │   ├── constants/
│   │   │   ├── index.ts
│   │   │   └── service.ts
│   │   ├── contracts/
│   │   │   ├── index.ts
│   │   │   └── service-domain.ts
│   │   ├── costing/
│   │   │   └── index.ts              # Phase 3 scaffold
│   │   ├── factory/
│   │   │   ├── create-majik-service.ts
│   │   │   └── index.ts
│   │   ├── finance/
│   │   │   └── index.ts              # Phase 9 scaffold
│   │   ├── planning/
│   │   │   └── index.ts              # Phase 8 scaffold
│   │   ├── pricing/
│   │   │   └── index.ts              # Phase 2 scaffold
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
│   │   │   └── service-data.ts
│   │   ├── validation/
│   │   │   ├── index.ts
│   │   │   └── service-validation.ts
│   │   ├── index.ts
│   │   └── majik-service.ts
│   ├── index.ts
│   └── majik-service.ts
├── tests/
│   ├── types/
│   │   └── majik-service.types.ts
│   └── unit/
│       └── core/
│           ├── legacy-retirement.test.ts
│           ├── majik-service.test.ts
│           ├── package-exports.test.ts
│           ├── package-foundation.test.ts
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

## What is implemented in Phase 1

| Area | Current files | State |
| --- | --- | --- |
| Service model | `src/core/majik-service.ts` | Implemented |
| Service contracts | `src/core/contracts/` | Implemented |
| Types and IDs | `src/core/types/` | Implemented |
| Constants | `src/core/constants/` | Implemented |
| Factory | `src/core/factory/` | Implemented |
| Validation | `src/core/validation/` | Implemented |
| Safe data utilities | `src/core/utils/` | Implemented |
| MajikSKU capabilities | `src/core/capabilities/` | Integrated |
| All later domain directories | `src/core/{pricing,costing,availability,capacity,booking,usage,rental,planning,finance,serialization,protocol}/` | Empty scaffolds |

## Scaffolding policy

- Every planned domain has a stable directory and an `index.ts` module marker from Phase 1.
- A future-domain placeholder contains only a phase note and `export {}`; it is not an API and does not imply that the domain is implemented.
- The curated `src/core/index.ts` exports only the Phase 1 service foundation.
- A roadmap phase replaces its placeholder with focused contracts, implementation modules, tests and explicit exports.
- Package exports remain limited to the documented root, focused `majik-service` and `utils` entry points. Internal `src/core/**` paths are not package subpaths.
- Runtime tests live in `tests/unit/`; consumer-facing compile-time contracts live in `tests/types/`.

This layout is an architectural scaffold, not a promise that future domain behavior already exists. See [ROADMAP.md](../ROADMAP.md) for implementation order and [ARCHITECTURE.md](./ARCHITECTURE.md) for module responsibilities.
