# MajikService 2.0 — API Reference

> **Implementation status:** Phase 1 service foundation is implemented on the current service-foundation branch and is awaiting runtime/type verification and review. Later domain APIs below are targets, not implemented APIs.

## Package imports

The supported package entry points are:

- `@thezelijah/majik-service` — curated MajikService public API.
- `@thezelijah/majik-service/majik-service` — focused service facade.
- `@thezelijah/majik-service/utils` — supported pure service helpers.

Internal `src/core/**` paths are not supported package imports.

## Phase 1 — service foundation

### `MajikService<TType, TId, TAttributes, TCapability>`

`MajikService` directly extends:

```ts
MajikSKU<ServiceMetadata<TType, TAttributes>, ServiceSettings, TId>
```

MajikSKU owns shared identity, name, slug, category, SKU, description, photos, timestamps, status, visibility, restrictions, validated updates, validation composition and the base JSON projection.

MajikService adds service-specific metadata and a runtime capability registry. It does not own bookings, usage history, rental agreements, pricing calculations or financial caches.

### Classifications and settings

- `ServiceType`: `appointment`, `project`, `usage-based`, `rental`, `recurring`, `event`, `digital`, `other`.
- `ServiceStatus`: `draft`, `active`, `archived`, `discontinued`.
- `ServiceVisibility`: `private`, `public`, `unlisted`.

`TType extends string` allows consumers to define custom classifications. Service classification does not constrain which future service capabilities may be composed.

### Identity

`ServiceId` is a branded string. Use `assertServiceId(value)` to validate and brand a caller-supplied identifier, or `isServiceId(value)` to test it. Identifiers must be non-empty, trimmed and within the shared MajikSKU identifier limit. MajikService does not allocate or generate IDs.

### Metadata and attributes

`ServiceMetadata<TType, TAttributes>` extends `MajikSKUBaseMetadata<TType>` with:

- `attributes: TAttributes` — a typed, bounded JSON-compatible record.

Supported attribute values are strings, finite numbers, booleans, null, dense arrays and plain nested records. Accessors, cycles, sparse arrays, symbol keys, undefined, non-finite numbers, custom `toJSON` values and class instances are rejected. Attribute snapshots are detached from caller-owned objects.

Pass ordinary objects and arrays, not JavaScript `Proxy` instances. Proxy traps may execute during structural introspection; traps that throw become validation failures, but JavaScript does not provide a trap-free way to identify all proxies.

`ServiceSettings` extends `MajikSKUSettings<ServiceStatus, ServiceVisibility>`, preserving the shared restriction settings.

### Construction

Direct construction accepts `MajikServiceInit<TType, TId, TAttributes, TCapability>`, including caller-supplied ID, name, complete service metadata/settings and optional runtime capabilities.

The recommended factory is `createService(input)`; `createMajikService(input)` is its explicit-name equivalent. The factory:

- requires a caller-supplied valid ID;
- defaults description text to the service name;
- defaults attributes to `{}`;
- defaults status to `draft`;
- defaults visibility to `private`;
- preserves custom type and attribute generic inference;
- validates/snapshots factory input without invoking getters.

### Updates and validation

MajikService inherits the MajikSKU update API and lifecycle methods. The service override snapshots update input before delegating to MajikSKU. The inherited update path validates the complete candidate and restores the previous name, slug, metadata, settings and timestamp when validation fails.

`validateSelf()` combines MajikSKU validation with service-owned validation. Stable service-specific issue codes are exported as `MAJIK_SERVICE_VALIDATION_CODES`. `setAttributes(attributes)` replaces the typed service attribute record through the validated update path.

### Runtime capabilities and JSON

The `capabilities` property is a `MajikSKUCapabilityRegistry<TCapability>`. Its keys must be unique. Capability instances are runtime-only and are not included in service metadata, `toBaseJSON()` or `toJSON()`.

Phase 1 returns the inherited MajikSKU base JSON envelope. It does not yet add a service-specific schema version or parser; those belong to the protocol phase.

### Utility subpath

The `/utils` entry point exports:

- `cloneServiceData(value, fieldName?)` — clone bounded JSON data using own data descriptors.
- `assertServiceId(value)` and `isServiceId(value)`.
- The `ServiceId` type.

## Planned APIs — later phases

The following areas remain roadmap targets and must not be treated as available in Phase 1:

- **Pricing:** `ServicePricing`, `ServicePriceComponent`, `ServicePriceTier`, modules/add-ons, adjustments, quote lines and pure quote functions.
- **Costing:** `ServiceCostComponent`, cost drivers, derived unit costs, profit, margin and markup.
- **Availability/capacity:** `ServiceSchedule`, blackouts, resource requirements, capacity plans and availability queries.
- **Booking:** standalone `ServiceBooking` identity, participants, resource references, quote snapshots and lifecycle.
- **Usage/quotas:** meters, usage-event aggregation, quota windows, limits and overage calculations.
- **Rental:** rental configuration and standalone `ServiceRentalAgreement` lifecycle.
- **Planning/finance:** demand forecasts, supply plans and financial projections.
- **Protocol:** service, booking and rental schema versions, parsing and serialization.

The application owns persistence, transactions, access control, payment collection, notifications, distributed locking, exactly-once event deduplication, audit storage and external directories. MajikService does not claim to provide these systems.
