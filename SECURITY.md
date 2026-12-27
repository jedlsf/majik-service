# Security Policy

## Reporting a vulnerability

Please do not publish an unpatched vulnerability, exploit instructions, credentials, customer data, private keys or other secrets in a public issue or discussion.

Use GitHub's private vulnerability reporting feature on this repository's Security page when available. If private reporting is unavailable, open a minimal public issue asking the maintainer to arrange a private disclosure channel. Do not include sensitive details in that issue.

A useful private report includes the affected package version or commit, the relevant public API or protocol, a minimal reproduction, the potential impact and any suggested mitigation.

## Supported package line

The current package line is 2.x. The former 1.x implementation and serialized data shape are not supported by the 2.x parser. No automatic 1.x migration is provided; applications must migrate legacy data explicitly.

## What the SDK protects

MajikService is an in-memory service-domain SDK. Public input boundaries validate service policies and records, clone ordinary data using own property descriptors, and reject unsupported object shapes such as accessors, cycles, sparse arrays, symbols, custom serialization hooks and non-plain prototypes.

Service data operations enforce aggregate budgets of 50,000 visited graph nodes and 1,048,576 UTF-16 string characters across values and property names. The service, booking and rental JSON parsers enforce their own protocol byte limits and reject malformed input, duplicate decoded object keys, unsupported fields and schema versions. Known Money fields are reconstructed through MajikMoney rather than trusted as arbitrary object-shaped values.

ServiceBooking protects captured lifecycle and policy state with private fields and a non-extensible instance. MajikService rejects subclass construction and prevents post-construction instance extension. Serializers use canonical class methods and reject relevant method-shadowing attempts.

These are structural, parser and domain-integrity protections. They are not a sandbox for hostile executable objects. JavaScript proxy traps may run during prototype, own-key and property-descriptor inspection; transparent same-realm proxies cannot be reliably detected in general.

## What the SDK does not provide

A valid service, booking or rental envelope proves only that the data passed the supported structural and domain validation. It does not prove who created the data or whether the data was replaced by another valid envelope.

MajikService does not provide:

- Digital signatures, MACs, authenticated encryption, key management or cryptographic tamper evidence.
- Authentication, authorization, user identity, tenant isolation or access control.
- Replay protection, freshness guarantees or durable deduplication across requests.
- A database, trusted storage, backup integrity, migrations or audit logging.
- Database transactions, distributed locks, race-free reservations or concurrency coordination.
- Payment processing, refunds, tax calculation, accounting or legal compliance.

Applications that require authenticity or tamper evidence must cryptographically bind the exact serialized bytes and enforce key trust, authorization, freshness and replay policy at their own system boundary.

Availability and capacity calculations use caller-supplied snapshots. A successful result is not a reservation. Re-check and enforce booking writes atomically in the application's persistence layer.

All monetary values use MajikMoney. Mixed currencies are rejected unless the application explicitly performs a conversion before passing values to the SDK. Financial and costing outputs are estimates, not accounting entries or tax advice.

## Security updates

Security fixes and changes to validation limits are documented in repository releases and the public changelog when available. Review version changes before upgrading production applications.
