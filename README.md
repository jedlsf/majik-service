# MajikService

**MajikService 2.0 is in design.** This document describes the proposed 2.0 architecture; it is not a statement that the new API is already implemented or published.

MajikService is planned as a service-centric TypeScript domain SDK for service management, composable pricing, costing, availability, bookings, usage quotas, rentals, capacity planning and financial modelling.

It is designed to extend [MajikSKU](https://github.com/jedlsf/majik-sku) and use [MajikMoney](https://github.com/jedlsf/majik-money) for all monetary values and calculations.

## Planned architecture

- **Service definition:** identity, metadata, price plans, costs, availability, capacity and optional service policies.
- **Bookings:** standalone booking records with their own lifecycle and pricing snapshots.
- **Usage:** meter definitions, quota policies and deterministic usage/overage calculations over caller-supplied usage events.
- **Rentals:** service rental configuration and standalone rental agreements.
- **Planning and finance:** demand forecasts, supply/capacity plans and derived service-level financial projections.

The service definition does not contain unbounded collections of bookings, rentals or usage events. Applications own persistence, payments, notifications, distributed locking, idempotency and audit history.

## Planned pricing support

The pricing engine is intended to support fixed/base pricing, hourly and daily rates, other time units, sessions, projects, quantities, modules, add-ons, volume tiers, graduated tiers, recurring charges, usage/quota overages, rental duration, deposits, discounts, surcharges and explicit adjustments.

Pricing plans will be composable and declarative. Custom strategies may use typed runtime extension points, while serialized configuration remains bounded data and never contains executable callbacks.

## Example target API (illustrative, not yet implemented)

```ts
import {
  MajikService,
  ServiceType,
  createService
} from "@thezelijah/majik-service";
import { MajikMoney } from "@thezelijah/majik-money";

// Target API sketch only. Names and exact signatures remain subject
// to the approved design and implementation review.
const service = createService({
  id: "studio-hourly",
  name: "Studio Rental",
  category: "Facilities",
  type: ServiceType.RENTAL,
  pricing: {
    components: [
      {
        id: "hourly-rate",
        kind: "time",
        unit: "hour",
        unitPrice: MajikMoney.fromMajor(1500, "PHP")
      }
    ]
  }
});
```

## Design and implementation status

- [x] Initial repository inspection and architecture direction.
- [x] Hybrid service/booking/rental model selected for design.
- [ ] Architecture design review.
- [ ] Implementation plan approval.
- [ ] 2.0.0 foundation and domain implementation.
- [ ] Security, package and release verification.

See [MASTERPLAN.md](./MASTERPLAN.md), [ROADMAP.md](./ROADMAP.md), [Architecture](./docs/ARCHITECTURE.md), [API Reference](./docs/API_REFERENCE.md) and [Protocol](./docs/PROTOCOL.md).

## Compatibility

The intended 2.0.0 release is a breaking rewrite. The current 1.x API and JSON representation are not compatibility targets. There will be no implicit legacy parser or compatibility façade.

## License

The current repository license is ISC. This design does not propose a license change.
