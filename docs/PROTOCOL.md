# MajikService 2.0 — Protocol Proposal

> **Design proposal:** These envelopes describe the intended data contracts. Exact DTO field names and supported limits will be fixed alongside implementation and round-trip tests.

## Version ownership

MajikService serialization contains two independent versions:

- `schemaVersion` belongs to MajikService.
- `baseSchemaVersion` belongs to MajikSKU.

They must be validated independently. A MajikService record is built on MajikSKU; ServiceBooking and ServiceRentalAgreement are standalone records and do not carry the MajikSKU base version.

The proposed protocol version constants are:

- `MAJIK_SERVICE_SCHEMA_VERSION`
- `MAJIK_SERVICE_BOOKING_SCHEMA_VERSION`
- `MAJIK_SERVICE_RENTAL_SCHEMA_VERSION`

Initial protocol versions are proposed as V1 for each envelope.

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

A booking is not a SKU. It has its own protocol version and type marker:

```json
{
  "schemaVersion": 1,
  "__type": "ServiceBooking",
  "__object": "json",
  "id": "booking-2026-0001",
  "serviceId": "studio-hourly",
  "status": "confirmed",
  "schedule": {
    "start": "2026-12-27T02:00:00.000Z",
    "end": "2026-12-27T04:00:00.000Z",
    "timeZone": "Asia/Manila"
  },
  "pricingSnapshot": {},
  "participants": [],
  "resources": []
}
```

The complete DTO will include all required lifecycle and policy snapshot fields. This example is an envelope sketch only.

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
