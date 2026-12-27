# MajikService Phase 11 — Public API and Package Readiness

## Goal

Deliver a predictable, verifiable public package boundary for `@thezelijah/majik-service@2.0.0`. The package must expose only its three supported entry points, ship the declarations and runtime files those entry points require, and behave the same when consumed from the published tarball as it does from the repository build.

Phase 11 does not add service-domain behavior. It finishes the distribution contract around the APIs implemented in Phases 1–10.

## Public entry points

The supported imports are:

| Entry point | Package target | Responsibility |
| --- | --- | --- |
| `@thezelijah/majik-service` | `dist/index.js` / `dist/index.d.ts` | Package-root curated API |
| `@thezelijah/majik-service/majik-service` | `dist/majik-service.js` / `dist/majik-service.d.ts` | Focused MajikService facade; same named API as root |
| `@thezelijah/majik-service/utils` | `dist/core/utils/index.js` / `dist/core/utils/index.d.ts` | Curated pure utility functions and ServiceId type |

The root and focused facades must expose the same named exports. The utility facade intentionally remains narrower and must not expose the service class, factory or domain implementation barrels.

`package.json#exports` is the authoritative subpath allowlist. Each supported path has exactly `types`, `import` and `default` conditions. The package remains ESM-only; CommonJS support is not introduced.

## Internal implementation boundary

The build emits `dist/core/**` because the public facade declarations and runtime modules depend on the compiled internal modules. Their physical presence in a tarball does not make them supported package imports.

The following classes of path remain private and unsupported:

- `@thezelijah/majik-service/core` and `/core/**`;
- direct build paths such as `/dist/core/**`;
- implementation paths beneath the root or focused facade.

Node package resolution must reject these paths with `ERR_PACKAGE_PATH_NOT_EXPORTED`. TypeScript consumers resolving the packed package under NodeNext must also fail to import internal implementation declarations. Do not add wildcard exports or aliases that make implementation paths public.

## Declaration contract

The package build emits declaration files for the root, focused and utility entry points. The packed-package consumer test compiles an external TypeScript consumer against the extracted tarball, not the source tree.

The external declaration consumer must demonstrate:

- root and focused facade imports;
- preservation of service type literals and branded ServiceId types;
- public service, pricing, costing, availability/capacity, booking, usage, rental, planning, financial and service-protocol contracts;
- public MajikMoney integration and service protocol DTO typing;
- utility subpath value and type imports;
- expected type errors for unbranded identifiers, invalid attributes and internal deep imports.

The declaration test uses strict mode, exact optional properties, unchecked indexed access and NodeNext resolution. It does not add a generated declaration API unrelated to the public export map.

## Package metadata and tarball contract

The manifest must stay internally consistent:

- package identity remains `@thezelijah/majik-service@2.0.0`;
- `type` remains `module`, `sideEffects` remains `false`, and the license remains Apache-2.0;
- legacy root `main`, `module` and `types` fields agree with the root export targets;
- repository, homepage, issue tracker and funding metadata identify the project;
- keywords describe the service-domain, pricing, booking, rental, planning and financial-projection use cases;
- the `files` allowlist includes compiled distribution artifacts, project documentation and legal files while excluding source, tests, scripts, lockfile and maintainer-only configuration.

The tarball test validates every export target against packed files, checks the required documentation and generated declarations, rejects development-only files, extracts the tarball into an isolated consumer, runs ESM behavior and compiles external declarations. It normalizes the supported `npm pack --json` output shapes from npm 11 and npm 12.

## Documentation boundary

README, API reference, architecture, project structure, roadmap, checklist, maintainer guidance and the package smoke test must agree on the three public entry points and the private internal paths. The Markdown link checker remains part of `npm run check`.

## Non-goals

Phase 11 does not:

- add new service-domain APIs or protocol formats;
- publish the package, create a release tag or change the package version;
- introduce CommonJS output or additional package subpaths;
- add dependencies, alter lockfiles or add CI workflows;
- declare the 2.0.0 release ready or replace the separate release approval gate.

## Acceptance criteria

1. The root, focused and utility facades have explicit, tested contracts.
2. Root and focused facade exports match; utility exports remain curated.
3. Only the three declared package subpaths are supported.
4. Internal core and direct distribution deep imports fail under Node package resolution.
5. External TypeScript compilation consumes declarations from the packed tarball and rejects internal deep imports.
6. Every manifest export target exists in the tarball and is inside `dist/`.
7. Package identity, root fallbacks, dependency ownership, repository metadata, discovery keywords and file allowlist are asserted.
8. The tarball contains required docs and declarations but no development-only source/configuration.
9. API, architecture, structure, maintainer and release-status documentation agree with the package boundary.
10. `npm run check` and an independent whole-branch review pass before Phase 11 is marked complete.
