# MajikService 2.0 — Protocols

> **Design status:** The standalone ServiceBooking V1 envelope, bounded parser and round-trip behavior are implemented in Phase 5. Phase 6 adds declarative usage configuration and caller-supplied usage event/evaluation contracts, but does not add an independent usage-event wire envelope or ledger protocol. The MajikService and ServiceRentalAgreement envelopes remain proposals.

## Version ownership

MajikService serialization contains two independent versions:

- `schemaVersion` belongs to MajikService.
- `baseSchemaVersion` belongs to MajikSKU.

They must be validated independently. A MajikService record is built on MajikSKU; ServiceBooking and ServiceRentalAgreement are standalone records and do not carry the MajikSKU base version.

The version ownership is:

- `MAJIK_SERVICE_SCHEMA_VERSION` — proposed for the later service-envelope phase.
- `MAJIK_SERVICE_BOOKING_SCHEMA_VERSION` — implemented as V1 in Phase 5.
- `MAJIK_SERVICE_RENTAL_SCHEMA_VERSION` — proposed for the rental phase.

The booking parser rejects any schema version other than V1. Service and rental versions will be fixed with their implementations and round-trip tests.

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
  "metadata": {},
  "settings": {
    "status": "draft",
    "visibility": "private"
  }
}
```

The empty metadata object is illustrative only; it is not a valid complete service payload. The root category, type and status values must match their corresponding metadata/settings values.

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

A rental agreement is not a SKU. It has its own protocol version:

```json
{
  "schemaVersion": 1,
  "__type": "ServiceRentalAgreement",
  "__object": "json",
  "id": "rental-2026-0001",
  "serviceId": "studio-hourly",
  "bookingId": "booking-2026-0001",
  "status": "reserved",
  "period": {
    "start": "2026-12-27T02:00:00.000Z",
    "expectedReturn": "2026-12-28T02:00:00.000Z",
    "timeZone": "Asia/Manila"
  },
  "depositSnapshot": null
}
```

The complete DTO will include return/extension state and applicable charge snapshots. The example is illustrative, not a complete valid record.


## Usage configuration and event boundaries

Phase 6 adds `ServiceUsagePolicy` to service-owned declarative metadata. It can describe meter IDs/units, IANA quota periods, allowances, thresholds, rollover caps and MajikMoney overage rates. The policy remains part of service metadata until the MajikService envelope and parser are implemented in the later service-protocol phase; Phase 6 does not claim a separate service-usage schema version.

A `ServiceUsageEvent` is a bounded caller-supplied input record with a stable caller-assigned ID, meter ID, integer quantity and offset-aware occurredAt instant. Applications persist and transport these records. The SDK creates a validated immutable event value and consumes supplied event batches in deterministic aggregation/quota functions, but does not serialize an event log, persist ingestion checkpoints or guarantee exactly-once processing. Cross-request idempotency and authoritative quota state remain application responsibilities.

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

The protocol may contain service definitions, pricing configuration, cost inputs, schedules, capacity plans, policies, bookings, quote snapshots, usage configuration and rental agreements.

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

## Compatibility

The former MajikService 1.x API and serialized representation are not supported by the 2.0 rewrite. No automatic 1.x parser, alias layer or heuristic migration is planned.

Applications holding 1.x data must implement and test an explicit migration before passing data to a 2.0 parser.
