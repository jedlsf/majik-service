# MajikService 2.0 — Protocols

> **Implementation status:** MajikService V1, standalone ServiceBooking V1 and standalone ServiceRentalAgreement V1 envelopes are implemented in Phases 10, 5 and 7 respectively. Phase 11 package readiness is merged. Phase 12 adds aggregate input budgets and duplicate-key-aware text parsing across all three V1 protocols; local verification remains pending. Usage events, demand/supply plans and financial projections remain caller-owned values without separate SDK ledger/wire protocols.

## Version ownership

MajikService serialization contains two independent versions:

- `schemaVersion` belongs to MajikService.
- `baseSchemaVersion` belongs to MajikSKU.

They must be validated independently. A MajikService record is built on MajikSKU; ServiceBooking and ServiceRentalAgreement are standalone records and do not carry the MajikSKU base version.

The version ownership is:

- `MAJIK_SERVICE_SCHEMA_VERSION` — implemented as V1 in Phase 10.
- `MAJIK_SERVICE_BOOKING_SCHEMA_VERSION` — implemented as V1 in Phase 5.
- `MAJIK_SERVICE_RENTAL_SCHEMA_VERSION` — implemented as V1 in Phase 7.

The service, booking and rental parsers reject any schema version other than their current V1. MajikService additionally checks `baseSchemaVersion` against the independently maintained `MAJIK_SKU_BASE_SCHEMA_VERSION`.

## Service envelope

The service protocol extends the MajikSKU base projection and adds service-owned metadata:

```json
{
  "schemaVersion": 1,
  "baseSchemaVersion": 1,
  "__type": "MajikService",
  "__object": "json",
  "id": "studio-hourly",
  "slug": "studio-hourly",
  "name": "Studio Rental",
  "category": "Facilities",
  "type": "rental",
  "status": "draft",
  "timestamp": "2026-12-26T00:00:00.000Z",
  "last_update": "2026-12-26T00:00:00.000Z",
  "metadata": {
    "category": "Facilities",
    "type": "rental",
    "description": { "text": "Studio Rental" },
    "attributes": {}
  },
  "settings": {
    "status": "draft",
    "visibility": "private"
  }
}
```

The root category, type and status values must match their corresponding metadata/settings values.

`serializeMajikService(service)` returns a detached `MajikServiceJSON` envelope. `parseMajikService(value)` accepts bounded JSON text or a plain data object, checks both versions, rebuilds schema-defined Money DTOs with `MajikMoney.fromMinor`, constructs the service and runs full validation before returning it. The inherited `service.serialize()` method also emits the same MajikService envelope as JSON text. The public `MajikServiceJSON` type projects live `MajikMoney` values to `ServiceMoneyDTO` at the wire boundary.

The service parser rejects unknown root, metadata, settings and description fields; unknown fields within each policy are rejected by that domain's normalizer. It also rejects malformed type/object markers, root/metadata mismatches, accessors, symbol keys, cycles, sparse arrays, non-plain objects and unsupported values. The entire payload is bounded by `MAJIK_SERVICE_PROTOCOL_LIMITS.protocolBytes` (2 MiB), and canonical Money amount strings are bounded to 128 digits. The independent `MAJIK_SKU_BASE_SCHEMA_VERSION` is not inferred from or substituted for the service schema version.

## Standalone booking envelope

A booking is not a SKU. Its independent V1 envelope is implemented and includes the required schedule, participants, resource references, policy snapshot and lifecycle fields:

```json
{
  "schemaVersion": 1,
  "__type": "ServiceBooking",
  "__object": "json",
  "id": "booking-2027-0001",
  "serviceId": "workshop",
  "status": "pending",
  "schedule": {
    "startAt": "2027-01-05T02:00:00.000Z",
    "endAt": "2027-01-05T04:00:00.000Z",
    "timeZone": "Asia/Manila"
  },
  "participantCount": 2,
  "participants": [
    { "reference": "customer-001", "role": "organizer" },
    { "reference": "customer-002", "role": "attendee" }
  ],
  "resources": [
    { "reference": "room-001", "classKey": "room", "units": 1 }
  ],
  "policySnapshot": {
    "allowHolds": false,
    "holdDurationMinutes": 15,
    "minimumParticipants": 1,
    "maximumParticipants": 10000,
    "allowCancellation": true,
    "cancellationNoticeMinutes": 0,
    "allowRescheduling": true,
    "rescheduleNoticeMinutes": 0
  },
  "pricingSnapshot": null,
  "createdAt": "2026-12-27T00:00:00.000Z",
  "updatedAt": "2026-12-27T00:00:00.000Z",
  "holdExpiresAt": null,
  "confirmedAt": null,
  "cancelledAt": null,
  "completedAt": null,
  "expiredAt": null,
  "cancellationReason": null
}
```

The serializer emits this field set. The parser rejects unknown fields and unsupported schema versions. When `pricingSnapshot` is non-null, every Money amount uses the canonical DTO shown below and is reconstructed through MajikMoney when parsed.

## Standalone rental envelope

A rental agreement is not a SKU. Its standalone V1 envelope has an independent schema version and includes the full supported lifecycle, captured terms and charge state:

~~~json
{
  "schemaVersion": 1,
  "__type": "ServiceRentalAgreement",
  "__object": "json",
  "id": "rental-2027-0001",
  "serviceId": "camera-rental",
  "bookingId": null,
  "status": "reserved",
  "period": {
    "startAt": "2027-01-05T02:00:00.000Z",
    "expectedReturnAt": "2027-01-05T06:00:00.000Z",
    "timeZone": "Asia/Manila"
  },
  "assets": [
    { "reference": "camera-body-001", "quantity": 1 }
  ],
  "policySnapshot": {
    "minimumDurationMinutes": 60,
    "maximumDurationMinutes": 720,
    "allowExtensions": true,
    "maximumExtensions": 2,
    "allowCancellation": true,
    "lateFee": {
      "intervalMinutes": 60,
      "unitPrice": { "__type": "MajikMoney", "amount": "5000", "currency": "PHP" },
      "maximumIntervals": 6
    }
  },
  "depositSnapshot": {
    "amount": { "__type": "MajikMoney", "amount": "50000", "currency": "PHP" },
    "refundable": true
  },
  "extensions": [],
  "createdAt": "2027-01-04T00:00:00.000Z",
  "updatedAt": "2027-01-04T00:00:00.000Z",
  "checkedOutAt": null,
  "returnedAt": null,
  "cancelledAt": null,
  "cancellationReason": null,
  "lateCharge": null,
  "additionalCharges": []
}
~~~

The rental parser accepts a bounded plain data object or JSON text, rejects unknown fields and unsupported versions, validates all nested records and Money DTOs, and verifies extension history against the final expected-return boundary. Its text limit is 1 MiB. Optional booking identity is serialized as a string or null; optional lifecycle timestamps, cancellation reason, late charge and deposit snapshot use explicit nulls. Extension and additional-charge collections are always arrays.

The period uses offset-aware instants; the time-zone value records locality context and is validated as an IANA identifier. It does not resolve wall-clock values. Deposits are a separate snapshot and are not settlement instructions. Late fees are captured calculations. Additional charges are explicit caller-supplied post-return records, not damage findings or proof of payment.

## Usage configuration and event boundaries

Phase 6 adds `ServiceUsagePolicy` to service-owned declarative metadata. It can describe meter IDs/units, IANA quota periods, allowances, thresholds, rollover caps and MajikMoney overage rates. The policy is carried in the Phase 10 MajikService V1 envelope; Phase 6 does not claim a separate service-usage schema version.

A `ServiceUsageEvent` is a bounded caller-supplied input record with a stable caller-assigned ID, meter ID, integer quantity and offset-aware occurredAt instant. Applications persist and transport these records. The SDK creates a validated immutable event value and consumes supplied event batches in deterministic aggregation/quota functions, but does not serialize an event log, persist ingestion checkpoints or guarantee exactly-once processing. Cross-request idempotency and authoritative quota state remain application responsibilities.

## Planning records and persistence boundary

Phase 8 defines bounded ServiceDemandForecast and ServiceSupplyPlan values, but does not introduce a planning wire protocol or embed plans in the MajikService JSON envelope. Each plan remains a standalone caller-owned record with a branded caller-assigned ID, service reference, discriminated measure/unit basis and explicit canonical periods. Applications decide how to persist, version, authorize and transport these values.

Period IDs are derived from normalized UTC interval boundaries. The evaluator consumes matching forecast and supply snapshots and returns a derived result; that result is not persisted as mutable plan state. No booking, usage-event or rental-agreement history is serialized as part of a planning record. Any future portable storage format must define explicit version ownership and bounded parsing before it is treated as a supported protocol.
## Financial projection boundary

Phase 9 financial projections are derived, in-memory results and do not have a wire envelope or schema version. A projection combines caller-owned planning snapshots with explicit pricing and costing inputs; its calculated Money values remain live MajikMoney instances in the runtime result. Applications that need to persist a projection must define their own bounded, versioned representation and retain the exact source input snapshots needed to explain the estimate.

A financial projection is not part of the MajikService envelope and does not serialize demand forecasts, supply plans, quote/cost caches, scenarios, transactions, ledger entries or accounting history. Service revenue is derived from the quote service total; explicit taxes and deposits are separate informational fields. Scenario adjustments are caller assumptions, not postings. The SDK does not claim revenue recognition, tax compliance, cash-flow completeness or financial-statement correctness.

## Money representation

Every live MajikMoney value is projected to the canonical MajikMoney JSON representation, for example:

```json
{
  "__type": "MajikMoney",
  "amount": "150000",
  "currency": "PHP"
}
```

Amounts are canonical integer strings in minor currency units. Parsing reconstructs values through MajikMoney and must not convert money through native floating-point arithmetic.

Currency must remain consistent within each quote, cost calculation, deposit and financial projection. Currency conversion is explicit and external to implicit pricing and costing.

## Serialized and runtime-only data

The implemented protocols are MajikService V1, standalone booking V1 and standalone rental agreement V1. Phase 8 demand forecasts and supply plans are not part of a versioned wire envelope.

The protocol must not serialize:
- live runtime capability or extension instances;
- executable callbacks, closures or functions;
- derived finance caches or quote calculation caches;
- unbounded booking, rental or usage history collections embedded in a service definition;
- database handles, locks or application infrastructure state.

## Parsing requirements

Parsers accept JSON text or bounded plain data objects. They must:

1. enforce payload, nesting, collection and property limits;
2. reject cycles, accessors, symbol keys, sparse arrays, unsupported values and unknown fields;
3. validate the type marker and the correct schema version(s);
4. validate every known nested domain object;
5. reconstruct all MajikMoney fields through MajikMoney;
6. normalize data deterministically and validate complete state before construction;
7. reject unsupported future versions and malformed records.

A live MajikMoney instance is not a substitute for a serialized Money DTO in a protocol object.

## Phase 12 strict parsing and tamper boundaries

All three V1 text parsers first run a bounded JSON scanner before materializing the value. The scanner enforces the supplied protocol's UTF-8 byte ceiling, MajikSKU nesting and per-container limits, and service-wide aggregate limits of 50,000 graph nodes and 1,048,576 string characters. It rejects duplicate object keys after JSON escape decoding, rather than accepting ambiguous last-key-wins objects.

Plain object inputs do not pass through the text scanner. They are copied through the own-descriptor graph validator, which rejects accessors, unsupported prototypes, symbols, sparse arrays, cycles and values outside the JSON/Money-aware data model. Null-prototype copies keep keys such as __proto__ as inert data. Money reconstruction stays schema-directed and booking Money amount strings are capped at 128 digits.

Serializers use the canonical class implementation and reject unsupported subclass dispatch. Service protocol serialization rejects instances that shadow validation or base-projection methods. ServiceBooking protects lifecycle and captured snapshot state with ECMAScript private fields, prevents instance extension and freezes its prototype/class.

These controls detect malformed or structurally inconsistent data; they do not authenticate its author or detect replacement with a different but valid envelope. No digital signature, MAC, authenticated encryption, freshness, replay, authorization, tenant isolation or trusted storage guarantee is implied. Applications requiring tamper evidence must cryptographically bind the exact serialized bytes and enforce key trust and replay policy at their own boundary.

## Compatibility

The former MajikService 1.x API and serialized representation are not supported by the 2.0 rewrite. No automatic 1.x parser, alias layer or heuristic migration is planned.

Applications holding 1.x data must implement and test an explicit migration before passing data to a 2.0 parser.
