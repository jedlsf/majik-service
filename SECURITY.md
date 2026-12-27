# Security Policy

## Scope

MajikService 2.0 is intended to process service definitions, price plans, costing inputs, schedules, booking data, usage records, rental agreements and financial modelling inputs. Some of these records may contain customer or operational references. Applications should avoid placing unnecessary personal or sensitive information in SDK attributes.

## Data validation

The implementation must validate untrusted input at public parsing and update boundaries. Validation should:
- use bounded plain-data graphs and own data descriptors;
- inspect ordinary plain-data inputs through own property descriptors and reject accessors rather than invoking getters;
- reject cycles, unsupported prototypes, symbol properties, sparse arrays and unsupported values;
- require callers to pass ordinary objects and arrays: JavaScript Proxy traps may execute during structural introspection, so arbitrary proxies cannot be treated as passive data. Traps that throw are converted into validation failures, but non-throwing traps cannot be reliably detected without invoking them;
- enforce documented limits for payload bytes, nesting depth, arrays, strings and object properties;
- reject unknown fields and unsupported protocol versions;
- validate all nested Money DTOs and currency consistency;
- validate time zones, periods, durations, quantities and state transitions.

## Pricing extensions

Serialized service configuration must never contain executable functions, closures or code. Custom pricing behavior must be registered by the consuming application through typed runtime extension contracts. The SDK must not evaluate arbitrary serialized expressions or dynamically execute untrusted code.

## Booking and usage safety boundaries

A ServiceBooking is a validated standalone domain object, not a persisted reservation. Booking IDs are caller-supplied. Participant and resource references are opaque; avoid placing personal or sensitive customer details in them or in participant attributes.

Booking creation may evaluate availability against caller-supplied booking/hold and resource-capacity snapshots. The result is only as current as those inputs. It does not reserve capacity, acquire a lock, provide database transactions, guarantee race-free concurrency, deduplicate retries or persist an audit trail. Applications must re-check and enforce booking writes atomically at their persistence boundary.

Temporary holds have explicit caller-supplied expiry timestamps. The SDK does not run background expiry jobs or read the system clock. Applications must schedule expiry work and invoke the lifecycle transition with a trustworthy explicit time. Cancellation and rescheduling checks use the policy snapshot captured by the booking.

The V1 booking parser enforces a maximum JSON text size, validates bounded nested structures, rejects unknown fields and unsupported schema versions, and reconstructs Money DTOs through MajikMoney. This validation does not replace application authorization, tenant isolation or access control.

Usage events are immutable, bounded inputs supplied by the application. Meter aggregation is deterministic over one supplied half-open calendar window. Duplicate IDs reject by default; `ignore-identical` suppresses only identical payloads within that one batch, and conflicting payloads always reject. This is not durable deduplication across requests or processes. Quota evaluation consumes an explicit previous-period carryover snapshot and returns a projection; it does not persist usage, transfer balances, reserve allowance, enforce concurrent requests or collect overage payments. Applications remain responsible for durable event identity, ingestion authorization, global deduplication, authoritative carryover calculation and atomic hard-limit enforcement.

## Money and financial outputs

All monetary operations use MajikMoney. Mixed currencies must be rejected unless an explicit conversion has already been performed by the application. Financial projections are estimates and must not be treated as ledger entries, tax advice, payment settlement or actual financial statements.

## Reporting a vulnerability

Please report suspected vulnerabilities privately to the repository maintainer rather than opening a public issue with exploit details. Include the affected version, relevant input shape, expected impact and a reproducible report where possible. Do not include real customer data, secrets or payment credentials.
