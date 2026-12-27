# MajikService

**MajikService 2.0 is under active implementation.** Phases 1–4 establish the MajikSKU-backed service model, composable pricing and costing, and time-zone-aware availability/capacity evaluation. Phase 5 adds standalone bookings with policy snapshots, participant/resource references, lifecycle transitions, immutable quote snapshots and a versioned booking protocol. Phase 6 adds caller-persisted usage events, stable meters, IANA calendar quota windows, allowances, limits, rollover and deterministic MajikMoney overage calculations. Phase 7 adds service-owned rental policies, standalone agreements, deposits, lifecycle transitions, late fees, explicit additional charges and a V1 rental protocol. Phase 8 adds standalone demand forecasts and separate supply/capacity plans. Phase 9 adds deterministic service-level financial projections and scenario overlays based on explicit planning, pricing and costing inputs. Phase 10 adds the versioned MajikService service-definition envelope, strict bounded parsing and canonical Money DTO projection. Phase 11 hardens the public package entry points, declaration surface, package metadata and packed-tarball consumer guarantees. Phase 12 strengthens aggregate input bounds, strict protocol parsing, serializer anti-hijack behavior and adversarial validation.

MajikService is a service-centric TypeScript SDK for defining and managing service offerings across industries. It extends [MajikSKU](https://github.com/jedlsf/majik-sku) and uses [MajikMoney](https://github.com/jedlsf/majik-money) for every monetary value and calculation.

> **Implementation status:** Phases 0–11 are merged. Phase 12 security hardening is being delivered in one consolidated draft PR; aggregate input budgets, duplicate-key-aware parsing and adversarial tests are authored, with local verification pending. Do not publish the intermediate 2.0 package until the complete roadmap and release gate are satisfied. The published 1.x release remains a separate breaking-change predecessor.

## Public package entry points

The supported package imports are:

- `@thezelijah/majik-service` — root curated service API.
- `@thezelijah/majik-service/majik-service` — focused service facade with the same named exports as the root.
- `@thezelijah/majik-service/utils` — curated pure helpers and the `ServiceId` type.

The package export map is an allowlist. Internal `core/**` modules and direct `dist/core/**` paths are implementation details, even though compiled internal files ship in the tarball to support the public entry points. Consumers should import only through the three supported package paths.

## Phase 1 service foundation

A service represents one independently configurable offering or plan. MajikSKU owns shared identity, name, slug, category, description, photos, timestamps, lifecycle, visibility, restrictions, validated update behavior and the base JSON projection.

The complete repository and `src/core` domain layout is documented in [Project Structure](./docs/PROJECT_STRUCTURE.md). Phase 1 creates the stable directory tree; future-domain folders contain placeholders only until their roadmap phases implement them.

MajikService adds:

- Built-in service classifications such as appointment, project, usage-based, rental, recurring, event and digital, while preserving custom string-literal types.
- Typed, bounded JSON-compatible service attributes.
- Service lifecycle states and visibility values.
- A caller-supplied, branded service identifier. The SDK does not generate IDs.
- Runtime capabilities through the MajikSKU capability registry. Capabilities are not serialized with service metadata.

## Example

```ts
import {
  assertServiceId,
  createService,
  ServiceType
} from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("consulting-hourly"),
  name: "Professional Consultation",
  category: "Professional Services",
  type: ServiceType.APPOINTMENT,
  attributes: {
    delivery: "remote",
    durationMinutes: 60
  }
});

console.log(service.id);
console.log(service.metadata.attributes.durationMinutes);
console.log(service.status); // "draft"
```

The factory defaults the description to the service name, attributes to an empty object, status to `draft`, and visibility to `private`. The supplied ID is retained; invalid identifiers are rejected.

## Phase 2 composable pricing

A service may optionally define a price plan combining fixed fees, time-based charges, per-unit/session/booking/project charges, recurring periods, volume or graduated tiers, modules, add-ons, explicit adjustments and deposits.

All amounts are `MajikMoney` instances in one plan currency. A quote is calculated on demand from explicit quantities and selections:

```ts
import { MajikMoney } from "@thezelijah/majik-money";
import { assertServiceId, createService } from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("consulting-session"),
  name: "Professional Consultation",
  category: "Professional Services",
  type: "appointment",
  pricing: {
    currency: "PHP",
    components: [
      { id: "base", name: "Base fee", kind: "fixed", amount: MajikMoney.fromMajor(500, "PHP") },
      {
        id: "hourly",
        name: "Consultation time",
        kind: "time",
        unitPrice: MajikMoney.fromMajor(1200, "PHP"),
        unit: "hour",
        increment: 0.5,
        rounding: "ceil"
      }
    ]
  }
});

const quote = service.getPriceQuote({
  quantities: { hourly: 1.25 }
});

console.log(quote.total.format());
```

Pricing remains optional for custom-quoted or externally priced services. Explicit taxes are supplied by the application; the SDK does not infer tax rules. Refundable deposits remain separate from service charges and earned revenue. Custom pricing extensions receive typed runtime callbacks separately from persisted declarative configuration.

## Phase 3 service costing

A service may optionally define a costing plan independently of its price plan. Plans combine fixed allocations, variable driver costs, labor and resource costs, each classified as direct or indirect.

```ts
import { MajikMoney } from "@thezelijah/majik-money";
import { assertServiceId, createService } from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("studio-production"),
  name: "Studio Production",
  category: "Creative Services",
  type: "project",
  costing: {
    currency: "PHP",
    components: [
      { id: "facility", name: "Facility allocation", kind: "fixed", classification: "indirect", amount: MajikMoney.fromMajor(500, "PHP") },
      { id: "labor", name: "Production labor", kind: "labor", classification: "direct", unit: "hour", unitCost: MajikMoney.fromMajor(800, "PHP"), increment: 0.5, rounding: "ceil" }
    ]
  }
});

const estimate = service.getCostEstimate({ quantities: { labor: 3.25 } });
const economics = service.getUnitEconomics({
  revenue: MajikMoney.fromMajor(5000, "PHP"),
  units: 2,
  costInput: { quantities: { labor: 3.25 } }
});
```

Fixed costs are allocated once across the complete estimate scope. Variable, labor and resource quantities represent aggregate driver use across that scope; every non-fixed component requires an explicit quantity, including zero when there is no usage. Unit economics derives gross profit/margin, contribution/margin, estimated profit, markup, per-unit amounts and break-even. Revenue is supplied by the application, so costing also works for custom-quoted or externally priced services.

These outputs are estimates, not actual accounting records. Payroll, expense capture, depreciation, inventory valuation, resource directories and accounting recognition remain application-owned.

## Phase 4 availability and capacity

A service may optionally define a local operating schedule and a separate capacity plan. Weekly windows use ISO weekdays (Monday = 1 through Sunday = 7) and local 24-hour HH:mm times in an explicit IANA time zone. Overnight windows are supported. Date overrides can close a local date or replace its weekly windows; blackouts are absolute ISO timestamps with an explicit UTC offset.

~~~ts
import { assertServiceId, createService } from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("consultation-room"),
  name: "Consultation Room",
  category: "Appointments",
  type: "appointment",
  availability: {
    timeZone: "Asia/Manila",
    weeklyWindows: [
      { id: "weekday", weekday: 1, startTime: "09:00", endTime: "17:00" }
    ],
    duration: {
      minimumDurationMinutes: 30,
      maximumDurationMinutes: 120,
      durationIncrementMinutes: 30,
      startTimeIncrementMinutes: 15,
      bufferBeforeMinutes: 10,
      bufferAfterMinutes: 10
    }
  },
  capacity: {
    maximumConcurrentBookings: 4,
    maximumConcurrentUnits: 16,
    resourceRequirements: [{ key: "room", unitsPerBooking: 1 }]
  }
});

const result = service.evaluateAvailability({
  startAt: "2026-12-28T01:00:00Z",
  endAt: "2026-12-28T02:00:00Z",
  asOf: "2026-12-27T00:00:00Z",
  units: 2,
  occupancies: [],
  resourceCapacities: [{ key: "room", capacity: 8 }]
});

console.log(result.available);
~~~

Candidate intervals, blackouts and existing occupancy records use absolute instants with an explicit UTC offset. The caller supplies asOf instead of relying on the system clock. Ambiguous daylight-saving fall-back openings resolve to the earlier instant and closings to the later instant; nonexistent spring-forward boundaries shift forward by the gap.

Capacity uses explicit snapshots of existing bookings or holds. When resource requirements are configured, each resource class needs a capacity snapshot and each overlapping occupancy must report its usage for every configured class. These keys describe resource classes, not resource directory records.

Availability and capacity evaluation is a deterministic snapshot decision. It does not create bookings, reserve resources, persist holds, or provide distributed locking or concurrency guarantees. The application must enforce the decision transactionally.

## Phase 7 standalone rentals

Rental configuration lives on a service, while each rental agreement is a separate caller-identified record. Agreements can reference an existing booking and opaque application-owned asset references. The service policy and deposit are captured when the agreement is created, so later policy edits do not rewrite active agreements.

~~~ts
import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceId,
  assertServiceRentalAgreementId,
  createService,
  parseServiceRentalAgreement,
  serializeServiceRentalAgreement
} from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("camera-rental"),
  name: "Camera Rental",
  category: "Equipment",
  type: "rental",
  rentalPolicy: {
    minimumDurationMinutes: 60,
    maximumDurationMinutes: 720,
    allowExtensions: true,
    maximumExtensions: 2,
    deposit: {
      amount: MajikMoney.fromMajor(500, "PHP"),
      refundable: true
    },
    lateFee: {
      intervalMinutes: 60,
      unitPrice: MajikMoney.fromMajor(50, "PHP"),
      maximumIntervals: 6
    }
  }
});

const agreement = service.createRentalAgreement({
  id: assertServiceRentalAgreementId("camera-rental-001"),
  period: {
    startAt: "2027-01-05T02:00:00.000Z",
    expectedReturnAt: "2027-01-05T06:00:00.000Z",
    timeZone: "Asia/Manila"
  },
  createdAt: "2027-01-04T00:00:00.000Z"
});

agreement.checkout("2027-01-05T02:00:00.000Z");
agreement.extend({
  expectedReturnAt: "2027-01-05T08:00:00.000Z",
  asOf: "2027-01-05T05:00:00.000Z"
});
agreement.returnRental("2027-01-05T09:01:00.000Z");
agreement.addAdditionalCharge({
  id: "cleaning-001",
  description: "Post-return cleaning",
  amount: MajikMoney.fromMajor(100, "PHP"),
  asOf: "2027-01-05T09:02:00.000Z"
});

const saved = serializeServiceRentalAgreement(agreement);
const restored = parseServiceRentalAgreement(saved);
~~~

The `agreement.isOverdue(asOf)` check derives overdue status from an explicit instant. Late fees round up to started intervals and use MajikMoney. Additional charges are supplied explicitly after return; the SDK does not infer damage, loss or cleaning fees. Deposits remain separate from service revenue and are not automatically collected, forfeited or refunded. Inventory, inspections, payment and accounting remain application-owned.

## Phase 8 demand and supply planning

Planning is deliberately separate from service metadata and operational records. A service can create standalone demand forecasts and supply/capacity plans; the application decides where to persist or version those plans.

Each plan uses one explicit measure and unit: bookings, sessions, participants, billable time, a configured usage meter, or rental-period counts. Billable time may use minutes, hours or days. Usage plans must reference a meter and unit in the service usage policy. Rental-period quantity counts rental agreements/period units in the planning interval; it does not represent asset-days or inventory custody.

Intervals are explicit offset-aware timestamps normalized to canonical UTC half-open periods. A period ID is derived from its normalized start/end instants. Plans reject duplicate or overlapping intervals. Forecasts provide expected demand and optional minimum/maximum bounds; supply plans provide planned capacity and the caller's committed-quantity snapshot.

~~~ts
import {
  assertServiceDemandForecastId,
  assertServiceSupplyPlanId,
  assertServiceId,
  createService
} from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("workshop"),
  name: "Security Workshop",
  category: "Professional Services",
  type: "event"
});

const period = {
  startAt: "2027-01-01T00:00:00Z",
  endAt: "2027-02-01T00:00:00Z"
};
const forecast = service.createDemandForecast({
  id: assertServiceDemandForecastId("workshop-demand-2027-01"),
  basis: { kind: "participants", unit: "participant" },
  periods: [{ period, expectedQuantity: 80, minimumQuantity: 60, maximumQuantity: 100 }]
});
const supply = service.createSupplyPlan({
  id: assertServiceSupplyPlanId("workshop-supply-2027-01"),
  basis: { kind: "participants", unit: "participant" },
  periods: [{ period, capacityQuantity: 90, committedQuantity: 50 }]
});
const evaluation = service.evaluatePlanning(forecast, supply);

console.log(evaluation.headroom, evaluation.uncoveredDemand, evaluation.utilization);
~~~

Evaluation matches service, measure, unit and exact period IDs. Existing commitments are treated as a floor against total forecast demand, not added to it a second time. Headroom is capacity minus projected demand; aggregate uncovered demand sums period shortfalls, so unused capacity in one interval cannot cancel unmet demand in another. Utilization is null when capacity is zero and may exceed 100% when demand exceeds capacity. The SDK does not forecast demand automatically, reserve capacity, create bookings, persist plans or infer accounting results.

## Phase 9 financial modelling

Financial projections combine a matched demand forecast and supply plan with explicit per-period pricing and costing inputs. Delivered service units are projected demand capped by capacity. The caller supplies price and cost driver quantities for each period because planning measures do not necessarily map one-to-one to multiple independently configured price/cost components.

`MajikService.projectFinancials(input)` and the pure `projectServiceFinancials(pricing, costing, input)` derive service revenue, explicit tax and deposit totals, direct/indirect and fixed/variable costs, gross profit, contribution, estimated profit, margins, utilization, per-unit results and break-even. Only the quote's service subtotal is treated as service revenue; taxes and deposits remain separate. Named scenarios may apply explicit other-income and other-expense assumptions without changing the base projection.

Results are on-demand estimates, not ledger entries, cash-flow statements, actual financial statements, tax calculations, payment settlement or company-wide runway. No projections are persisted or serialized as a financial protocol.

## Phase 10 service protocol and serialization

MajikService defines an independent V1 service envelope alongside the shared MajikSKU base version. `serializeMajikService(service)` returns a detached canonical envelope, `parseMajikService(value)` reconstructs a validated service from JSON text or a plain data object, and `service.serialize()` writes the same envelope as JSON text. Both schema versions are validated independently.

Every schema-defined MajikMoney field in pricing, costing, usage overage and rental policy is projected to the canonical DTO with a MajikMoney type marker, integer-minor-unit amount string and currency code, then reconstructed through `MajikMoney.fromMinor`. Arbitrary service attributes and extension configuration remain JSON data even when they contain a similarly shaped object. Runtime capabilities, executable pricing extensions, demand/supply plans, financial projections, derived quotes and operational histories are excluded.

The parser enforces the shared bounded data-graph rules plus the service protocol byte and Money-amount limits. It rejects unknown fields, accessors, unsupported markers and versions, inconsistent root/metadata projections, and malformed nested policies. ServiceBooking V1 and ServiceRentalAgreement V1 remain independent standalone protocols.

## Planned domains

- **Pricing:** implemented in Phase 2; optional composable plans, tiers, add-ons, adjustments, deposits and quote breakdowns.
- **Costing:** implemented in Phase 3; optional cost plans, driver-based estimates, profitability and break-even.
- **Availability and capacity:** implemented in Phase 4; IANA-zone schedules, date overrides, blackouts, duration rules and snapshot-based resource capacity evaluation.
- **Bookings:** Phase 5 implements standalone ServiceBooking records, group participant references, opaque resource allocations, captured booking policies and MajikMoney quote snapshots, guarded lifecycle transitions and a V1 booking protocol.
- **Usage and quotas:** Phase 6 implements stable meter IDs, bounded immutable usage events, IANA calendar windows, duplicate-aware aggregation, included allowances, soft/hard limits, caller-supplied rollover and MajikMoney overage calculations.
- **Rentals:** Phase 7 implements service-owned rental policies, standalone agreements, captured deposits, explicit checkout/return/extensions, derived overdue checks, deterministic late fees, explicit post-return additional charges and standalone rental V1 serialization.
- **Planning:** Phase 8 implements caller-owned demand forecasts and separate supply/capacity plans across bookings, sessions, participants, billable time, usage meters and rental periods, with deterministic period evaluation.
- **Financial modelling:** Phase 9 implements period revenue/cost projections, profitability, utilization, break-even and named scenario overlays from explicit caller-supplied inputs.
- **Protocol:** Phase 10 implements the versioned MajikService V1 envelope and parser alongside the existing independent booking V1 and rental agreement V1 protocols.

Applications own persistence, transactions, distributed locking, payment settlement, notifications, event history, audit storage and external resource/customer directories.

## Phase 5 standalone bookings

A booking is a separate operational record, not an embedded service history. The caller supplies a branded booking ID and explicit timestamps. Participant and resource identifiers are opaque references; the SDK does not create customer or resource directory records.

~~~ts
import {
  assertServiceBookingId,
  assertServiceId,
  createService,
  parseServiceBooking,
  serializeServiceBooking
} from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("workshop"),
  name: "Security Workshop",
  category: "Events",
  type: "event",
  bookingPolicy: {
    maximumParticipants: 40,
    allowCancellation: true,
    cancellationNoticeMinutes: 60
  }
});

const booking = service.createBooking({
  id: assertServiceBookingId("workshop-booking-001"),
  schedule: {
    startAt: "2027-01-05T02:00:00.000Z",
    endAt: "2027-01-05T04:00:00.000Z",
    timeZone: "Asia/Manila"
  },
  participantCount: 2,
  participants: [
    { reference: "customer-001", role: "organizer" },
    { reference: "customer-002", role: "attendee" }
  ],
  createdAt: "2026-12-27T00:00:00.000Z"
});

booking.confirm("2026-12-27T00:01:00.000Z");
const wire = serializeServiceBooking(booking);
const restored = parseServiceBooking(wire);
~~~

When a service has availability or capacity configured, createBooking requires an explicit occupancy/resource snapshot and evaluates the relevant Phase 4 rules. This also enforces capacity-only services that do not define an operating calendar. This is not a transactional reservation or lock. The application must enforce the decision atomically at its persistence boundary. Bookings capture their policy and optional MajikMoney quote; later service edits do not rewrite those snapshots.



## Phase 6 usage and quotas

Usage is configured on the service as a bounded policy. The service owns meter definitions, units, quota period boundaries, included allowances, optional soft/hard limits, rollover caps and optional overage rates. It does not retain an event history.

```ts
import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceId,
  assertServiceUsageEventId,
  assertServiceUsageMeterId,
  createService,
  createServiceUsageEvent,
  evaluateServiceUsageQuota,
  resolveServiceUsageWindow
} from "@thezelijah/majik-service";

const meterId = assertServiceUsageMeterId("api-requests");
const service = createService({
  id: assertServiceId("api-access"),
  name: "API Access",
  category: "Digital Services",
  type: "usage-based",
  usagePolicy: {
    meters: [{ id: meterId, name: "API requests", unit: "request" }],
    quotas: [{
      id: "monthly-requests",
      meterId,
      period: { unit: "month", timeZone: "Asia/Manila" },
      includedUnits: 100_000,
      softLimitUnits: 120_000,
      hardLimitUnits: 150_000,
      rollover: { maximumCarryoverUnits: 10_000 },
      overagePricing: {
        unitPrice: MajikMoney.fromMajor(0.05, "PHP"),
        billingIncrement: 100,
        rounding: "ceil"
      }
    }]
  }
});

const window = resolveServiceUsageWindow(
  { unit: "month", timeZone: "Asia/Manila" },
  "2026-12-10T10:00:00+08:00"
);
const events = [createServiceUsageEvent({
  id: assertServiceUsageEventId("usage-batch-0001"),
  meterId,
  quantity: 12_000,
  occurredAt: "2026-12-10T10:00:00+08:00"
})];
const decision = evaluateServiceUsageQuota(
  service.metadata.usagePolicy!,
  "monthly-requests",
  { window, events }
);

console.log(decision.usedUnits, decision.overageAmount?.toMinorString(), decision.allowed);
```

Events are validated immutable inputs supplied by the application. Aggregation uses a half-open window and rejects duplicate IDs by default; `ignore-identical` may be selected for identical retries within the supplied batch, while conflicting payloads always fail. Quota evaluation is deterministic over the caller's event and previous-carryover snapshots. It is not a persistent ledger, exactly-once ingest service, concurrent reservation or payment collection system.

## Compatibility and release

MajikService 2.0 is a breaking rewrite. The 1.x class, API and serialized representation are not compatibility targets. There is no legacy parser or compatibility façade.

Do not publish or tag the intermediate 2.0 implementation. See [MASTERPLAN.md](./MASTERPLAN.md), [ROADMAP.md](./ROADMAP.md), [Architecture](./docs/ARCHITECTURE.md), [API Reference](./docs/API_REFERENCE.md) and [Protocol](./docs/PROTOCOL.md).

## License

Apache-2.0.
