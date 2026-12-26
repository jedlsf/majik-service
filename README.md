# MajikService

**MajikService 2.0 is under active implementation.** Phase 1 establishes the MajikSKU-backed service foundation. Phase 2 adds optional composable price plans and deterministic quotes. Phase 3 adds optional service-owned costing, aggregate cost estimates and unit-economics analysis, all using MajikMoney.

MajikService is a service-centric TypeScript SDK for defining and managing service offerings across industries. It extends [MajikSKU](https://github.com/jedlsf/majik-sku) and uses [MajikMoney](https://github.com/jedlsf/majik-money) for every monetary value and calculation.

> **Implementation status:** Phases 0–2 are merged. Phase 3 costing is implemented on the current feature branch; run `npm run check` before treating it as verified. Do not publish the intermediate 2.0 package until the complete roadmap and release gate are satisfied. The published 1.x release remains a separate breaking-change predecessor.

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

## Planned domains

- **Pricing:** implemented in Phase 2; optional composable plans, tiers, add-ons, adjustments, deposits and quote breakdowns.
- **Costing:** implemented in Phase 3; optional cost plans, driver-based estimates, profitability and break-even.
- **Availability and capacity:** time-zone-aware operating windows, blackouts and capacity evaluation.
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
