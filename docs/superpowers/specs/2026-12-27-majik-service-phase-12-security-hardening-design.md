# MajikService Phase 12 — Security Hardening

## Goal

Harden every public input and protocol boundary against oversized data, ambiguous JSON, prototype-shaped payloads, caller-controlled accessors, method hijacking, state tampering and partial mutation. The phase is one consolidated security review of the service, booking and rental domains built in Phases 1–11.

Security guarantees must remain precise. Structural validation and bounded parsing are not substitutes for cryptographic authenticity, application authorization, durable storage integrity or distributed concurrency control.

## Threat model

Treat factory, constructor, update, parser, serializer, planning and financial inputs as untrusted caller-controlled data. Inputs can be malformed, unexpectedly broad or deep, contain duplicate JSON keys, use property names commonly involved in prototype pollution, expose accessors, or be wrapped in proxies whose traps throw or report hostile structure.

The model includes accidental and deliberate attempts to:
- exhaust memory/CPU with broad, deeply nested or string-heavy graphs;
- exploit parser ambiguity caused by duplicate object keys;
- smuggle unexpected properties or executable values through extension/configuration records;
- trigger getter side effects during validation;
- change service or booking state after validation but before serialization;
- shadow instance validation, projection or serialization methods;
- use subclass instances to influence canonical protocol output;
- make a rejected update leave partially mutated state or an advanced timestamp.

A same-realm JavaScript Proxy is executable behavior, not inert data. A proxy's traps may run during structural inspection. There is no generic way to identify every transparent proxy without invoking traps; the SDK is not a sandbox.

## Aggregate and per-boundary limits

In addition to the existing MajikSKU limits for nesting, array length, object property count and payload graph shape, every ordinary service-data clone has an aggregate budget:

| Limit | Maximum |
| --- | ---: |
| Visited graph nodes per clone operation | 50,000 |
| String characters across values and object keys per clone operation | 1,048,576 |
| ServiceBooking Money DTO amount digits | 128 |

The Money-aware clone applies the same node and string budget while validating live MajikMoney instances and projecting their canonical DTO representation. Each protocol also retains its own UTF-8 byte ceiling; the strict scanner checks bytes before parsing.

String accounting uses decoded JavaScript string values. It counts both object keys and string values. The graph budget is per clone/parse operation, not a process-wide quota. Numeric, time-zone, identifier, per-collection and domain-specific limits remain owned by their existing domain constants and validators.

## Strict JSON text parsing

JSON text is scanned before JSON.parse materializes it. The scanner:
- rejects malformed JSON grammar;
- checks the supplied UTF-8 byte maximum before scanning;
- applies MajikSKU nesting and per-container limits;
- enforces aggregate node and string budgets;
- rejects duplicate object keys after decoding JSON escapes;
- rejects escaped-equivalent duplicates such as a literal key and its Unicode-escaped spelling.

MajikService V1, ServiceBooking V1 and ServiceRentalAgreement V1 use the shared scanner for string input. Object input uses the descriptor-based clone and the same downstream domain validation. No parser silently accepts unknown fields or unsupported schema versions.

## Plain-data and Money-aware cloning

Input objects are read through own property descriptors. Accessors, symbol keys, non-enumerable properties, sparse arrays, cycles, unsupported prototypes, custom toJSON properties and unsupported values reject. Ordinary objects are materialized into null-prototype records so keys such as __proto__ are preserved as inert own data properties.

Money-aware cloning validates canonical MajikMoney instances, amount representation, supported currency identity and method-shadowing boundaries. Money DTO restoration remains schema-directed; marker-looking values inside arbitrary service attributes or extension configuration are not recursively promoted to live Money objects.

## Serializer and instance integrity

Protocol serializers must not dispatch through caller-overridden instance methods. MajikService serialization invokes the canonical prototype serializer and rejects own shadows of validation and base-projection methods. ServiceBooking serialization accepts only direct ServiceBooking instances and invokes the canonical prototype method.

ServiceBooking's mutable lifecycle and captured policy/quote state use ECMAScript private fields. The instance is made non-extensible after construction, and its prototype/class are frozen. This prevents ordinary property assignment, post-construction extension and own-method replacement from changing lifecycle state or shadowing the serializer. ServiceRentalAgreement already uses ECMAScript private state and prototype freezing; its direct-instance serializer remains canonical.

Updates must remain atomic: the full detached candidate is validated before commit, and any rejection preserves the prior name, slug, metadata, settings and update timestamp.

## Adversarial test coverage

The phase adds regression cases for:
- aggregate graph-node and string-character limits;
- duplicate root and nested keys, including escape-equivalent spellings;
- malformed JSON, protocol byte, depth, array and object-property ceilings;
- prototype-shaped properties such as __proto__ and constructor remaining inert;
- getter non-invocation and hostile proxy traps;
- booking Money amount digit bounds;
- booking subclass and method-hijack attempts;
- MajikService own validation/projection method shadows;
- update rollback and immutable identity descriptors;
- ServiceBooking private state, non-extensibility and frozen prototype behavior.

Tests are intended to prove the declared boundaries, not to claim that every possible adversarial JavaScript Proxy is inert.

## Tamper-evidence and authentication non-goals

The phase does not implement or claim:
- digital signatures, MACs, authenticated encryption or cryptographic hashes over persisted envelopes;
- key management, identity trust, certificate validation or revocation;
- tenant authorization, permission checks, access control or isolation;
- replay prevention, nonce management, freshness or timestamp authority;
- storage integrity, database transactions, concurrency locks or distributed coordination.

A structurally valid V1 envelope may still be replaced by another structurally valid envelope. Applications requiring origin authentication and tamper evidence must cryptographically bind the exact serialized bytes and enforce key trust, authorization, freshness and replay controls at their own application boundary.

## Non-goals

No dependencies, package version changes, lockfile edits, CI workflows, publication, tags, cryptographic key management, persistence or application authorization are introduced by this phase.

## Acceptance criteria

1. Aggregate graph and string limits apply to ordinary and Money-aware cloning.
2. Each V1 text parser rejects duplicate decoded keys before JSON materialization.
3. All protocol text remains within its explicit UTF-8 byte ceiling.
4. Existing domain-specific and MajikSKU size/depth limits remain in force.
5. Prototype-shaped properties cannot mutate clone prototypes.
6. Serialization cannot be hijacked by unsupported booking subclasses or own validation/projection shadows on MajikService.
7. ServiceBooking lifecycle state is not exposed as ordinary writable JavaScript properties.
8. Rejected updates preserve the full prior state and timestamps.
9. Adversarial tests cover the boundaries above.
10. Documentation accurately distinguishes structural checks from cryptographic authenticity.
11. The complete npm run check suite and independent security review pass before the phase is marked complete.
