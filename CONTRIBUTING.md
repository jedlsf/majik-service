# Contributing

Thank you for helping improve MajikService. Contributions should preserve the service-domain boundaries, type safety, financial correctness and documented public API.

## Before you start

Read the [README](./README.md), [Installation Guide](./INSTALLATION_GUIDE.md), [API Reference](./API_REFERENCE.md), [Security Policy](./SECURITY.md) and [Architecture](./docs/ARCHITECTURE.md). Search the open issues and pull requests for related work before starting a change.

For a new public feature, protocol change or breaking API change, discuss the intended behavior before implementation.

## Development setup

Use Node.js and npm. From the repository root:

~~~bash
npm ci
~~~

Run the complete verification suite before submitting a change:

~~~bash
npm run check
~~~

This command runs TypeScript checks, unit tests, the package build, packed-package consumer checks and the Markdown link audit. Do not describe a check as passing unless you ran it against the exact tree you are submitting.

## Project layout

- src/index.ts is the public package entry point.
- src/majik-service.ts is the focused service entry point.
- src/core/ contains internal domain modules and implementation details.
- tests/unit/ contains runtime behavior and security tests.
- tests/types/ checks public TypeScript declarations and inference.
- scripts/ contains package and documentation verification tools.
- docs/ARCHITECTURE.md explains the main implementation boundaries.

Consumers should import from the package entry points in the README, not internal source paths.

## Code and API conventions

- Add or update tests for every behavior change.
- Add compile-time tests when changing a public type, generic, overload or export.
- Add JSDoc to every public class, constructor, method, type, interface, enum-like constant and exported function. Explain inputs, return values, defaults and important errors.
- Use MajikMoney for every monetary value and currency calculation. Do not create a second money abstraction.
- Keep IDs caller-supplied. The SDK validates and brands identifiers; it does not allocate them.
- Keep service definitions separate from standalone bookings, usage events, rental agreements, forecasts, supply plans and financial estimates.
- Do not add persistence, authentication, payment, tax, accounting or distributed locking behavior to this SDK.
- Preserve explicit timestamps and deterministic calculations; do not silently depend on the system clock.
- Treat plain object inputs as untrusted and retain bounded validation at public boundaries.

## Documentation

When changing public behavior, update the README, Installation Guide, API Reference, CLI Guide, Security Policy or Architecture where relevant. Keep examples copy-ready and test them against the actual public package API. Do not add internal phase plans, scratch notes or implementation checklists to the published package.

## Pull requests

A pull request should explain:

1. The user-facing problem and the behavior changed.
2. Any public API, compatibility or serialized-format implications.
3. The tests and verification commands run, with their results.

Keep each change focused and call out breaking changes clearly. Never include credentials, private keys, customer data or other secrets in commits, issues or pull requests.

## License

By contributing, you agree that your contributions are provided under the repository's Apache-2.0 license.
