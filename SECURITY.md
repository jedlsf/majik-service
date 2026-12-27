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

## Rental safety boundaries

A ServiceRentalAgreement is a validated standalone domain record, not an inventory reservation, custody transfer, inspection result or payment. Agreement IDs are caller-supplied. Asset references are opaque and bounded; do not place personal or sensitive customer information in them.

Rental lifecycle operations use explicit offset-aware timestamps and captured policy snapshots. The SDK does not read the system clock or run expiry jobs. Checkout and return results do not reserve or release inventory and do not protect concurrent application writes. Applications must persist agreement transitions and asset allocations atomically within their own transaction boundary.

Deposits are separate MajikMoney snapshots with a refundable flag. They are not automatically collected, refunded, forfeited, applied to late fees or recognized as revenue. Late fees are deterministic calculations from the captured rate and returnedAt, with bounded started intervals. Additional charges are explicit positive-Money records added after return; they are not findings of damage, missing equipment, cleaning needs or inspection outcomes. Payment collection, refunds, evidence, approval, tax and accounting treatment remain application-owned.

The rental V1 parser enforces a maximum JSON text size, bounded arrays and fields, strict schema version and field allowlists, validates Money DTOs and verifies lifecycle and extension history. It does not replace tenant authorization, agreement acceptance, legal review or access control.

## Money and financial outputs

All monetary operations use MajikMoney. Mixed currencies must be rejected unless an explicit conversion has already been performed by the application. Financial projections are estimates and must not be treated as ledger entries, tax advice, payment settlement or actual financial statements.

Financial projection inputs must be bounded and inspected through own data descriptors without invoking caller getters. Require exact one-to-one coverage of planning periods, valid price/cost driver input shapes, supported currency consistency and bounded scenario counts/adjustments. Scenario adjustments must be positive MajikMoney amounts tied to a known projection period. Keep outputs detached and non-persistent; never reinterpret explicit taxes or deposits as service revenue, or caller scenario assumptions as ledger postings. Financial calculations do not authenticate or authorize the caller, validate accounting policy, enforce revenue recognition or establish the completeness of cash-flow information.

## Reporting a vulnerability

Please report suspected vulnerabilities privately to the repository maintainer rather than opening a public issue with exploit details. Include the affected version, relevant input shape, expected impact and a reproducible report where possible. Do not include real customer data, secrets or payment credentials.

## Planning inputs

Demand forecasts and supply plans are untrusted caller-provided planning snapshots. Keep plan IDs caller-assigned and branded, periods offset-aware and bounded, normalized to canonical UTC half-open intervals, and strictly ordered without duplicate or overlapping ranges. Validate each measure/unit pair, meter identity, quantity precision, per-period bounds, collection length and aggregate totals. Inspect only enumerable own data properties; do not invoke getters. Planning comparisons require matching service identity, basis, unit and exact periods. Treat committed quantities as explicit application snapshots and forecast estimates, not transactional reservations or proof of actual bookings. Never persist a derived evaluation as an authoritative accounting result.


## Service protocol boundary

The MajikService V1 parser accepts only the service-owned envelope and the currently supported MajikSKU base version. It checks both versions independently, rejects unknown root/metadata/settings/description fields, verifies duplicated root projections against metadata/settings, and validates the complete reconstructed service before returning it. JSON text is bounded by the service protocol byte limit; object input is cloned through the shared bounded graph validator. Money DTOs are restored only at schema-defined pricing, costing, usage-overage and rental-policy fields. Arbitrary service attributes and pricing-extension configuration remain caller JSON and must never be reinterpreted as live Money based only on a type marker.

The service envelope excludes runtime capability instances, executable extension callbacks, operational histories, planning snapshots, derived financial projections and calculated caches. A valid envelope proves structural/domain validity only; it does not authenticate its source, authorize a tenant, attest to policy ownership, or establish that the service definition is current. Applications remain responsible for signatures, authorization, storage integrity, version migration and access control. MajikService 1.x payloads are not accepted; migration must be explicit and application-owned.

## Phase 12 aggregate input and protocol hardening

The ordinary service-data clone and Money-aware clone enforce an aggregate budget in addition to MajikSKU's per-container and nesting ceilings:

- At most 50,000 visited graph nodes per clone operation.
- At most 1,048,576 UTF-16 string characters across values and property names per clone operation.
- Protocol text remains subject to each envelope's explicit UTF-8 byte ceiling.
- JSON parsing additionally enforces nesting, per-object property and per-array element ceilings before calling the platform JSON materializer.
- Booking Money DTO minor-unit strings are bounded by the booking Money amount limit (128 digits).

The JSON text scanner rejects duplicate object keys before JSON.parse can apply last-key-wins semantics. Duplicate comparison occurs after escape decoding, so equivalent keys written with different JSON escapes are still duplicates. Service V1, booking V1 and rental V1 use this parser for string input; plain object input uses bounded descriptor-based cloning. Unknown fields, unsupported versions and invalid domain values remain rejected.

Ordinary object snapshots use null-prototype records, so attacker-controlled property names such as __proto__ and constructor remain data fields rather than changing the clone's prototype. Own accessors, symbols, non-enumerable data, cycles, sparse arrays, custom toJSON properties and unsupported prototypes reject. The implementation reads own property descriptors instead of invoking ordinary getters.

ServiceBooking stores mutable lifecycle state and captured policy/quote values in ECMAScript private fields. Booking instances cannot be extended after construction, and the class prototype is frozen. Its protocol serializer accepts only direct ServiceBooking instances and uses the canonical prototype method. MajikService rejects subclass construction, prevents instance extension after validation, and its protocol serializer rejects own shadowing of validation and base-projection methods.

JavaScript Proxy traps can run during Array.isArray, prototype inspection, own-key enumeration and descriptor inspection. Throwing traps fail validation. There is no reliable general-purpose way to detect every transparent same-realm Proxy without invoking its traps; callers must provide ordinary data objects. This validator is not a sandbox for hostile executable objects.

### Tamper-evidence and authenticity boundary

The protocol parsers reject malformed, duplicate-key, unsupported, over-budget and domain-inconsistent payloads. Those checks do not prove who created a payload or whether a valid payload was replaced by another valid payload. They do not provide a digital signature, MAC, authenticated encryption, replay protection, tenant authorization, freshness, or trusted storage. Applications that need origin authentication or tamper evidence must bind the serialized bytes to a cryptographic signature/MAC and enforce key trust, authorization, freshness and replay policy at their own boundary. Do not describe plain schema validation as cryptographic tamper detection.
