# MajikService 2.0 — API Reference

> **Implementation status:** Phases 1–2 are merged. Phase 3 costing is implemented on the current feature branch; run the full package check before treating the branch as verified. Later operational domains remain roadmap targets.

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

MajikService adds service-specific metadata, optional declarative price and cost plans, validated updates, deterministic quote/cost calculations and a runtime capability registry. It does not own bookings, usage history, rental agreements or cached financial projections.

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
- `pricing?: ServicePricing` — an optional composable price plan. Services without a plan remain valid for custom quotes, complimentary offerings or external pricing.
- `costing?: ServiceCosting` — an optional service-owned cost plan. Services without a plan remain valid when costs are estimated externally or are not applicable.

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

MajikService preserves MajikSKU's shallow update contract. Its update boundary snapshots ordinary data and live MajikMoney values, validates the complete candidate state, and restores the prior name, slug, metadata, settings and timestamp when validation fails. The Money-aware projection is internal and does not add a public serialization protocol.

`validateSelf()` combines MajikSKU validation with service-owned validation. Stable service-specific issue codes are exported as `MAJIK_SERVICE_VALIDATION_CODES`. `setAttributes(attributes)` replaces the typed service attribute record through the validated update path.

### Runtime capabilities and JSON

The `capabilities` property is a `MajikSKUCapabilityRegistry<TCapability>`. Its keys must be unique. Capability instances are runtime-only and are not included in service metadata, `toBaseJSON()` or `toJSON()`.

Phase 1 returns the inherited MajikSKU base JSON envelope. It does not yet add a service-specific schema version or parser; those belong to the protocol phase.

### Utility subpath

The `/utils` entry point exports:

- `cloneServiceData(value, fieldName?)` — clone bounded JSON data using own data descriptors.
- `assertServiceId(value)` and `isServiceId(value)`.
- The `ServiceId` type.

## Phase 2 — composable pricing

### Price plan

`ServicePricing` is optional service metadata with one currency and bounded collections of components, modules, add-ons and adjustments.

```ts
import { MajikMoney } from "@thezelijah/majik-money";
import { assertServiceId, createService } from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("consultation"),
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
        rounding: "ceil",
        minimumBillableUnits: 1
      }
    ],
    modules: [
      { id: "report", name: "Written report", unitPrice: MajikMoney.fromMajor(300, "PHP") }
    ]
  }
});

const quote = service.getPriceQuote({
  quantities: { hourly: 1.2 },
  selectedModules: ["report"]
});
```

A missing price plan does not imply a zero-priced service. `getPriceQuote(input, extensions?)` throws a `RangeError` when no plan is configured.

### Component kinds

| Kind | Configuration and quote behavior |
| --- | --- |
| `fixed` | One fixed/base amount charged once. |
| `time` | Unit rate for minute, hour, day, week or month; explicit increment, ceil/floor/nearest rounding and optional minimum/maximum billable units. |
| `quantity`, `session`, `booking`, `project`, `usage`, `rental` | Unit price and unit label; quote input supplies a positive finite quantity. |
| `recurring` | Unit price per day, week, month or year; quote input supplies positive integer periods. |
| `tiered` volume | Highest matching minimum-quantity tier applies to all units; base unit price applies below the first threshold. |
| `tiered` graduated | Each tier's rate applies only to its band; the final tier is unbounded. |
| `deposit` | Fixed amount with explicit `refundable` flag, reported separately from service charges. |
| `extension` | Stable extension key and bounded JSON configuration; the quote caller provides the runtime function separately. |

Every component has a caller-supplied unique ID and non-empty name. IDs are unique across components, modules, add-ons and plan adjustments.

Time rounding uses positive-quantity `Math.ceil`, `Math.floor` or `Math.round` semantics; for `nearest`, exact half-increment values round upward.

`MAJIK_SERVICE_PRICING_LIMITS` exports the bounded public limits used by pricing validation: 250 components, 100 modules or add-ons per collection, 100 plan adjustments, 250 tiers per component, 100 quote tax lines, 128-character IDs/extension keys, 200-character names, 64-character unit labels, a maximum quantity of 1,000,000,000 and a maximum time increment of 1,000,000.

### Modules, add-ons and adjustments

Modules are selected by unique ID and included once. Add-ons are selected by ID and positive safe-integer quantity, subject to an optional maximum quantity.

Adjustments are fixed or percentage discounts/surcharges. Percentage rates are decimal fractions from 0 through 1; for example, `0.10` means ten percent. Every percentage adjustment is calculated independently from the same pre-adjustment service subtotal. Aggregate discounts cannot exceed that subtotal.

### Quote input and result

`ServicePriceQuoteInput` accepts:

- `quantities`: component ID to positive finite quantity; recurring components require a positive safe integer.
- `selectedModules`: unique module IDs.
- `addOns`: unique `{ id, quantity }` selections.
- `taxes`: optional explicit `{ id, name, amount }` MajikMoney amounts supplied by the application.

Unknown IDs, duplicate selections, missing required quantities, unsupported quantity keys, mixed currencies and invalid Money values are rejected.

`ServicePriceQuote` returns ordered lines plus:

- `serviceSubtotal`, `discountTotal`, `surchargeTotal` and `serviceTotal`;
- `taxTotal`;
- `depositTotal`, `refundableDepositTotal` and `nonRefundableDepositTotal`;
- `total`, including explicit taxes and configured deposits.

No tax is inferred or calculated by rate. Tax amounts are explicit inputs. Deposits are included in the payable quote total but remain separate from service charges and are not automatically recognized as earned revenue.

### Runtime pricing extensions

`ServicePricingExtensionRegistry` is either a `ReadonlyMap` or readonly record from extension key to callback. A callback receives component ID, quantity, plan currency and declarative configuration, and returns a non-negative `MajikMoney` amount in that currency. Callbacks are supplied only at quote time; they are never stored in the price plan or serialized.

### Public pricing methods and functions

| API | Behavior |
| --- | --- |
| `setPricing(pricing)` | Normalize and atomically replace the complete price plan. |
| `getPriceQuote(input, extensions?)` | Validate the service and calculate a fresh quote from its current plan. |
| `normalizeServicePricing(value)` | Validate and return a detached canonical plan with sorted tiers. |
| `quoteServicePricing(pricing, input, extensions?)` | Pure standalone deterministic quote calculator. |

All live monetary values are `MajikMoney`. A plan must use a supported MajikMoney currency, and all amounts and extension results must match it. No implicit currency conversion is performed.

## Phase 3 — service costing

### Cost plan

`ServiceCosting` is optional service metadata with one supported currency and bounded cost components. Every component has a unique ID, name and `classification: "direct" | "indirect"`; an optional category label may further group it.

| Kind | Cost behavior |
| --- | --- |
| `fixed` | One `MajikMoney` amount allocated once across the complete estimate scope. |
| `variable` | Unit cost multiplied by an explicit quantity for quantity, time, booking, session, resource, usage or period driver. |
| `labor` | Time-based unit cost for minute, hour or day, with increment, ceil/floor/nearest rounding and optional minimum/maximum billable units. |
| `resource` | Unit cost multiplied by an explicit resource, time, booking, session, usage or period quantity. |

Fixed/variable behavior is independent of direct/indirect classification. Quantities represent aggregate driver use for the complete estimate scope, not automatically one service unit. Every non-fixed component requires an explicit non-negative finite quantity; use zero when there is no usage. Unknown IDs and unsupported inputs are rejected.

### Cost estimate and unit economics

`estimateServiceCosting(costing, input)` returns ordered component lines and reconciled `fixedCostTotal`, `variableCostTotal`, `directCostTotal`, `indirectCostTotal` and `totalCost`. It does not mutate the plan or cache results.

`calculateServiceUnitEconomics(costEstimate, revenue, units)` accepts aggregate revenue as `MajikMoney` and a positive safe-integer unit count representing the same scope as the cost estimate. Revenue must use the cost currency and may be zero but not negative.

- Gross profit = revenue − direct costs; gross margin = gross profit / revenue.
- Contribution = revenue − variable costs; contribution margin = contribution / revenue.
- Estimated profit = revenue − total cost; markup = estimated profit / total cost.
- Per-unit revenue, cost, profit and contribution divide their aggregate values by the supplied unit count.
- Break-even units = ceiling(fixed cost / contribution per unit), when contribution per unit is positive. With no fixed cost and positive contribution, break-even units are zero. Non-positive contribution produces `null` break-even values.
- Ratios are finite signed numbers; zero denominators return `null` rather than throwing.

### Service methods and standalone functions

| API | Behavior |
| --- | --- |
| `setCosting(costing)` | Normalize and atomically replace the complete cost plan. |
| `getCostEstimate(input)` | Calculate a fresh aggregate cost estimate from the current plan. |
| `getUnitEconomics(input)` | Estimate costs from `input.costInput` and analyze against `input.revenue` and `input.units`. |
| `normalizeServiceCosting(value)` | Validate and return a detached canonical cost plan. |
| `estimateServiceCosting(costing, input)` | Pure deterministic cost estimate calculator. |
| `calculateServiceUnitEconomics(costEstimate, revenue, units)` | Pure unit-economics and break-even calculation. |

`MAJIK_SERVICE_COSTING_LIMITS` exports the component, identifier, name, category, unit, quantity and increment bounds. All amounts use live `MajikMoney` values in one plan currency. Costing outputs are estimates, not expense records, payroll, accounting entries or recognized profit. Revenue is supplied by the application; this API does not require a MajikService price plan.

## Later APIs — roadmap targets after Phase 3

The following areas are not implemented by Phase 3:

- **Availability/capacity:** `ServiceSchedule`, blackouts, resource requirements, capacity plans and availability queries.
- **Booking:** standalone `ServiceBooking` identity, participants, resource references, quote snapshots and lifecycle.
- **Usage/quotas:** meter definitions, usage-event aggregation, quota windows, limits and overage calculations.
- **Rental lifecycle:** standalone `ServiceRentalAgreement` records, checkout/return and extension transitions.
- **Planning/finance:** demand forecasts, supply plans and financial projections.
- **Protocol:** service, booking and rental schema versions, parsing and serialization.

The application owns persistence, transactions, access control, payment collection, notifications, distributed locking, exactly-once event deduplication, audit storage and external directories. MajikService does not claim to provide these systems.
