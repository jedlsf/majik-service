# MajikService

**MajikService 2.0 is under active implementation.** The architecture and implementation plan are approved. The Phase 0 branch establishes the new package foundation and retires the 1.x source, while the usable service-domain API is introduced in Phase 1.

MajikService is a service-centric TypeScript domain SDK for service management, composable pricing, costing, availability, bookings, usage quotas, rentals, capacity planning and financial modelling.

It is designed to extend [MajikSKU](https://github.com/jedlsf/majik-sku) and use [MajikMoney](https://github.com/jedlsf/majik-money) for all monetary values and calculations.

> **Implementation status:** The Phase 0 scaffold is not a release-ready SDK. Its root, focused and utility entry points intentionally expose no service-domain API yet. Do not publish or deploy this intermediate state. The existing published 1.x release remains separate from this breaking 2.0 rewrite.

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
- [x] Hybrid service/booking/rental model selected and approved.
- [x] Architecture design reviewed and approved.
- [x] Phase 0 implementation plan approved.
- [x] Phase 0 package/source scaffold opened for review.
- [ ] Regenerate the npm lockfile and complete Phase 0 verification.
- [ ] Implement the MajikSKU-backed service foundation.
- [ ] Implement pricing, costing, availability, booking, usage and rental domains.
- [ ] Complete security, package and release verification.

See [MASTERPLAN.md](./MASTERPLAN.md), [ROADMAP.md](./ROADMAP.md), [Architecture](./docs/ARCHITECTURE.md), [API Reference](./docs/API_REFERENCE.md) and [Protocol](./docs/PROTOCOL.md).

## Compatibility

The intended 2.0.0 release is a breaking rewrite. The current 1.x API and JSON representation are not compatibility targets. There will be no implicit legacy parser or compatibility façade.

## License

ISC.
