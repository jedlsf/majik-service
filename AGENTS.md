# AGENTS.md

Repository guidance for developers and coding agents working on MajikService.

These instructions apply to the entire repository. Follow the published documentation and the current source code when they differ from assumptions or older notes.

## Project

- Package: `@thezelijah/majik-service`
- Repository: https://github.com/jedlsf/majik-service
- Purpose: a TypeScript service-domain SDK for defining service offerings and calculating pricing, costs, availability, capacity, bookings, usage, rentals, planning and financial estimates.
- MajikService extends [MajikSKU](https://github.com/jedlsf/majik-sku) for shared catalogue identity and lifecycle behavior.
- [MajikMoney](https://github.com/jedlsf/majik-money) is the only money representation used by this SDK.
- The supported major line is 2.x. The V2 API and V1 service, booking and rental envelopes are not compatible with the former 1.x model. Do not add automatic legacy migration or compatibility aliases unless explicitly designed and documented.

## Read before changing

1. Read `README.md` for the public package overview and supported imports.
2. Read `API_REFERENCE.md` for the public API, data contracts, limits and serialized formats.
3. Read `INSTALLATION_GUIDE.md` before changing usage examples or onboarding instructions.
4. Read `docs/ARCHITECTURE.md` before changing domain boundaries or module responsibilities.
5. Read `SECURITY.md` before changing input validation, cloning, protocol parsing or trust boundaries.
6. Read `CONTRIBUTING.md` for development and verification expectations.
7. Inspect `package.json`, the relevant source modules and their unit/type tests before editing.

Use the current implementation and tests as the final authority for actual behavior. Keep public documentation synchronized with the supported package exports and tested behavior.

## Package architecture and imports

The package has three supported public entry points:

- `@thezelijah/majik-service` — package-root public facade in `src/index.ts`.
- `@thezelijah/majik-service/majik-service` — focused facade in `src/majik-service.ts`; it intentionally exposes the same curated named API as the root.
- `@thezelijah/majik-service/utils` — narrow utility facade for the supported pure helpers.

The curated API is assembled in `src/core/index.ts`. The `src/core/**` implementation paths and `dist/core/**` build paths are not public package subpaths. Do not add deep imports to the package export map simply because an internal module exists.

Keep the current public export boundary explicit:

- Update the root and focused facades together when an API is intended to be public.
- Update the utility facade only for helpers deliberately supported as public utilities.
- Add or update package export tests and external consumer declaration tests when changing public exports.
- Do not expose internal parser, normalization or validation helpers without a deliberate public API decision.

### Source layout

- `src/core/majik-service.ts` — main MajikSKU-derived service model and service-owned behavior.
- `src/core/factory/` — validated service construction and defaults.
- `src/core/contracts/` — public service, pricing, costing, availability, capacity, booking, usage, rental, planning, financial and protocol data contracts.
- `src/core/constants/` — classifications, lifecycle values, schema versions and centralized bounds.
- `src/core/types/` — branded identifiers and typed service attributes.
- `src/core/validation/` — service-specific validation results and codes.
- `src/core/pricing/` and `src/core/costing/` — deterministic price and cost calculations.
- `src/core/availability/` and `src/core/capacity/` — time-zone schedules and snapshot-based evaluations.
- `src/core/booking/`, `src/core/usage/` and `src/core/rental/` — standalone operational records and their policies.
- `src/core/planning/` and `src/core/finance/` — demand/supply plans and derived financial projections.
- `src/core/protocol/` and `src/core/serialization/` — versioned envelopes and Money DTO conversion.
- `src/core/utils/` — internal bounded data, date/time and Money-aware helpers.

Keep domain ownership clear. Shared SKU identity and lifecycle belong to MajikSKU; do not copy or reimplement them in MajikService.

## Domain invariants

### Identity and records

- IDs are caller-supplied. Use the relevant branded ID type and assertion helper. Do not generate IDs inside the SDK.
- One MajikService represents one independently configurable service offering or plan.
- Bookings and rental agreements are standalone records, not growing arrays embedded in service metadata.
- Usage events are caller-owned inputs. The SDK does not maintain an event ledger or durable ingestion state.
- Demand forecasts and supply plans are separate caller-owned records. Financial projections are derived results, not mutable service metadata.

### Money and calculations

- Use `MajikMoney` for every monetary value and all currency arithmetic.
- Do not add a custom money type, alternate money package or native floating-point currency calculation.
- Validate that amounts use the expected supported currency. Mixed currencies must be rejected unless the application explicitly converts values before passing them to the SDK.
- Keep taxes, deposits, service revenue and other financial categories distinct. Do not imply that taxes or deposits are earned service revenue.
- Cost and financial projection results are estimates. They are not accounting entries, payments, tax calculations or financial statements.
- Do not cache derived quote totals, cost estimates or projections in mutable service metadata.

### Time and availability

- Time-sensitive calculations must use explicit offset-aware instants and caller-supplied reference times such as `asOf`. Do not read the implicit system clock to make domain decisions.
- Use IANA time-zone identifiers where a policy is based on local calendar time.
- Availability and capacity checks evaluate caller-supplied snapshots. A positive result is not a reservation, lock or guarantee that a later write will succeed.
- Persistence, race prevention, transactional capacity enforcement and distributed coordination belong to the consuming application.

## TypeScript conventions

The project uses strict TypeScript, ES modules and NodeNext module resolution.

- Preserve the compiler settings in `tsconfig.json` and `tsconfig.build.json`.
- Use `.js` suffixes for relative TypeScript import specifiers.
- Use `import type` for type-only dependencies.
- Do not introduce `any`. Prefer `unknown`, explicit contracts, narrow type guards and validated conversions.
- Preserve literal inference, generic relationships, `readonly` contracts and `exactOptionalPropertyTypes` semantics.
- Prefer named exports and curated public facades.
- Avoid broad casts. When a boundary requires a cast, keep it local and explain why runtime validation makes it safe.
- Keep functions deterministic and focused. Keep normalization and validation at public data boundaries.
- Preserve existing formatting and naming conventions in the surrounding module.

## JSDoc and developer experience

Every public exported class, constructor, method, interface, type, enum-like constant and function must have useful JSDoc.

JSDoc should explain:

- What the symbol represents or does, in plain language.
- Important parameters, accepted units, defaults and caller responsibilities.
- What is returned, including whether values are detached, immutable, derived or live `MajikMoney` instances.
- Relevant errors, limits, lifecycle constraints and important side effects.
- Protocol or compatibility constraints when they affect callers.

Use `@param`, `@returns`, `@throws`, `@example` and related tags where they add useful information. Avoid repeating the symbol name as its entire description or adding comments that merely restate the TypeScript signature.

When changing a public type or method, update both its JSDoc and the matching section of `API_REFERENCE.md`. Keep code examples copy-ready and aligned with the package's actual exports.

## Input safety and mutation rules

Treat values supplied to public constructors, update methods, normalizers and parsers as untrusted data.

- Preserve descriptor-based inspection of plain objects. Do not access input properties in a way that invokes user-defined getters before validation.
- Reject unsupported prototypes, accessors, symbol keys, sparse arrays, cycles, unsupported values and hidden/non-enumerable properties according to the existing boundary contracts.
- Preserve null-prototype snapshots where used so keys such as `__proto__` remain inert data.
- Keep aggregate graph/string budgets and per-domain limits centralized in the relevant `MAJIK_SERVICE_*_LIMITS` constants. Do not scatter duplicate magic limits through implementation code.
- Preserve strict JSON text scanning, including rejection of duplicate object keys after escape decoding, before `JSON.parse` materializes the value.
- Do not bypass bounded parsing by replacing strict parsing with an unguarded `JSON.parse` call.
- Normalize and validate detached candidate state before committing a mutation. A rejected update must not partially change service state or advance timestamps.
- Preserve rollback behavior and test it for new mutation paths.
- Runtime capabilities, callbacks and extension instances must remain separate from ordinary serializable metadata.

JavaScript proxies may execute traps during reflection. Do not claim that these checks sandbox hostile executable objects or that same-realm proxies can always be detected.

## Protocol and serialization rules

- MajikService owns its service envelope `schemaVersion`; MajikSKU owns the independent `baseSchemaVersion`. Validate both independently.
- Standalone ServiceBooking V1 and ServiceRentalAgreement V1 envelopes own their schema versions independently of MajikSKU and of each other.
- Preserve explicit type/object markers, required field sets, bounded input sizes, unknown-field rejection and lifecycle consistency checks.
- Project live Money values to the canonical DTO representation using integer minor-unit strings and currency codes. Reconstruct them through MajikMoney APIs; never use floating-point conversion.
- Keep Money restoration schema-directed. An arbitrary object in caller attributes that happens to resemble a Money marker must not be silently reconstructed as a monetary value.
- Do not serialize runtime capabilities, executable callbacks, mutable calculation caches, planning/finance snapshots or unbounded operational histories as part of the service envelope.
- Structural validity is not authenticity. Do not describe an unsigned envelope as signed, tamper-proof, authorized or proof of origin. See `SECURITY.md`.
- Any protocol change requires coordinated updates to contracts, serializer/parser tests, public JSDoc, `API_REFERENCE.md` and external consumer tests.

## Tests and verification

Runtime tests live in `tests/unit/`; compile-time public API tests live in `tests/types/`.

Use focused tests while iterating, then run the complete repository check before submitting:

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:package
npm run check:docs
npm run check
```

The `npm run check` script runs typecheck, unit tests, build, packed-package tests and documentation-link validation. The package smoke test verifies the actual packed package in an isolated consumer, including runtime imports and TypeScript declarations.

Add tests appropriate to the change:

- Runtime tests for valid behavior, invalid inputs, limits, lifecycle and rollback.
- Type tests for public generics, inference, exported types and invalid calls.
- Package tests for root/focused/utility imports, export boundaries and package contents when packaging changes.
- Protocol tests for malformed JSON, duplicate keys, unknown fields, version mismatches, Money restoration and round trips.

Do not claim tests passed unless the commands were run against the exact tree being reported. Do not weaken a test merely to make an implementation pass; correct the implementation or update the test only when the intended contract has deliberately changed.

## Documentation and package release

The canonical developer-facing documents are:

- `README.md` — project overview, quick start and links.
- `INSTALLATION_GUIDE.md` — installation and practical examples.
- `API_REFERENCE.md` — public API, data contracts, limits and protocols.
- `CLI_README.md` — explains terminal use; this package does not currently ship a CLI executable.
- `CONTRIBUTING.md` — contributor workflow.
- `SECURITY.md` — security policy and trust boundaries.
- `docs/ARCHITECTURE.md` — architecture and domain ownership.

When changing behavior, update the smallest relevant set of documents and verify local Markdown links with `npm run check:docs`.

The npm package is deliberately allowlisted through the `files` array in `package.json`. `AGENTS.md`, tests, scripts, repository configuration and internal working material are repository-maintainer resources, not package documentation. Keep `AGENTS.md` out of the npm allowlist and preserve the package smoke test that rejects it.

Do not reintroduce public phase plans, internal roadmaps, scratch notes or implementation checklists. Do not add a CLI executable unless it is actually implemented, tested and documented.

## Pull requests and release discipline

- Keep changes focused and explain user-visible effects, API/protocol implications and compatibility risks.
- Add regression tests and JSDoc for new public behavior.
- Report the exact verification commands run and any remaining blockers.
- Do not add GitHub Actions/CI workflows unless explicitly requested.
- Do not publish packages, create release tags, merge pull requests or modify external services unless explicitly authorized.
- Never commit credentials, private keys, customer information or other secrets.
