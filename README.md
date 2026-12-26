# MajikService

**MajikService 2.0 is under active implementation.** Phase 1 introduces the MajikSKU-backed service foundation: a typed service model, caller-supplied identity, bounded JSON attributes, safe validation and a factory. The pricing, costing, availability, booking, usage, rental and planning domains are delivered in later phases.

MajikService is a service-centric TypeScript SDK for defining and managing service offerings across industries. It extends [MajikSKU](https://github.com/jedlsf/majik-sku) and uses [MajikMoney](https://github.com/jedlsf/majik-money) for every monetary value and calculation.

> **Implementation status:** The Phase 1 implementation is under review in the service-foundation PR. The intermediate 2.0 package must not be published until the roadmap, package checks and release criteria are complete. The published 1.x release remains a separate breaking-change predecessor.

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

## Planned domains

- **Pricing:** composable fixed, time, session, project, quantity, recurring, tiered, module, add-on, usage and rental pricing.
- **Costing:** cost components and driver-based unit economics.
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
