# MajikService

**MajikService 2.0 is under active implementation.** Phase 1 establishes the MajikSKU-backed service foundation. Phase 2 adds optional composable price plans and deterministic quotes. Phase 3 adds optional service-owned costing, aggregate cost estimates and unit-economics analysis, all using MajikMoney. Phase 4 adds time-zone-aware availability and caller-supplied capacity evaluation.

MajikService is a service-centric TypeScript SDK for defining and managing service offerings across industries. It extends [MajikSKU](https://github.com/jedlsf/majik-sku) and uses [MajikMoney](https://github.com/jedlsf/majik-money) for every monetary value and calculation.

> **Implementation status:** Phases 0–3 are merged. Phase 4 availability and capacity are implemented on the current feature branch; run `npm run check` before treating Phase 4 as verified. Do not publish the intermediate 2.0 package until the complete roadmap and release gate are satisfied. The published 1.x release remains a separate breaking-change predecessor.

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

## Planned domains

- **Pricing:** implemented in Phase 2; optional composable plans, tiers, add-ons, adjustments, deposits and quote breakdowns.
- **Costing:** implemented in Phase 3; optional cost plans, driver-based estimates, profitability and break-even.
- **Availability and capacity:** implemented in Phase 4; IANA-zone schedules, date overrides, blackouts, duration rules and snapshot-based resource capacity evaluation.
- **Bookings:** standalone booking records and lifecycle transitions.
- **Usage and quotas:** meter definitions, allowance, limits and deterministic overage calculations.
- **Rentals:** rental policies and standalone rental agreements.
- **Planning and finance:** demand forecasts, supply plans and financial projections.
- **Protocol:** explicit versioned service and operational-record serialization.

Applications own persistence, transactions, distributed locking, payment settlement, notifications, event history, audit storage and external resource/customer directories.

## Compatibility and release

MajikService 2.0 is a breaking rewrite. The 1.x class, API and serialized representation are not compatibility targets. There is no legacy parser or compatibility façade.

Do not publish or tag the intermediate 2.0 implementation. See [MASTERPLAN.md](./MASTERPLAN.md), [ROADMAP.md](./ROADMAP.md), [Architecture](./docs/ARCHITECTURE.md), [API Reference](./docs/API_REFERENCE.md) and [Protocol](./docs/PROTOCOL.md).

## License

Apache-2.0.
