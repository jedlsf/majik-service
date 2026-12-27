# MajikService 2.0 — API Reference

## Package imports

The supported package entry points are:

- `@thezelijah/majik-service` — curated MajikService public API.
- `@thezelijah/majik-service/majik-service` — focused service facade.
- `@thezelijah/majik-service/utils` — supported pure service helpers.

Internal `src/core/**` paths and direct `dist/core/**` paths are not supported package imports. The package export map is the authoritative allowlist; the packed-package runtime and declaration consumers verify that these deep imports are rejected.

## Service foundation

### `MajikService<TType, TId, TAttributes, TCapability>`

`MajikService` directly extends:

```ts
MajikSKU<ServiceMetadata<TType, TAttributes>, ServiceSettings, TId>
```

MajikSKU owns shared identity, name, slug, category, SKU, description, photos, timestamps, status, visibility, restrictions, validated updates, validation composition and the base JSON projection.

MajikService adds service-specific metadata, optional declarative price, cost, availability, capacity, booking, usage and rental policies, validated updates, deterministic quote/cost/usage calculations, standalone booking/rental creation, planning and financial projection operations, and a runtime capability registry. It does not own booking records, usage event history, rental agreements, demand forecasts, supply plans, persisted financial projections or cached calculations.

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

MajikService adds its own versioned V1 JSON envelope while retaining the independent MajikSKU base schema version. See the Protocols section below.

### Utility subpath

The `/utils` entry point exports:

- `cloneServiceData(value, fieldName?)` — clone bounded JSON data using own data descriptors.
- `assertServiceId(value)` and `isServiceId(value)`.
- The `ServiceId` type.

## Composable pricing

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

## Service costing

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

## Availability and capacity

### Availability policy

ServiceMetadata optionally accepts availability: ServiceAvailability. A policy declares an IANA time zone and weekly local windows using ISO weekdays (Monday = 1, Sunday = 7) and 24-hour HH:mm times. An end time earlier than its start time crosses midnight; equal times are invalid.

Date overrides are keyed by local YYYY-MM-DD dates and either close that date or replace its weekly windows. Blackouts use absolute ISO-8601 timestamps with an explicit UTC offset. Optional duration rules cover minimum, maximum and default elapsed minutes, duration increments, local start-time increments, minimum notice, maximum advance days, and pre/post buffers.

DST wall-clock resolution is deterministic. Repeated fall-back openings resolve to the earlier instant and closings to the later instant. Nonexistent spring-forward boundaries shift forward by the size of the gap. Candidate duration is measured using elapsed instant minutes. maximumAdvanceDays is an elapsed 24-hour horizon from the explicit asOf input. Candidate starts earlier than asOf are unavailable.

### Capacity policy

ServiceMetadata optionally accepts capacity: ServiceCapacityPlan. It can constrain minimum/maximum units per booking, concurrent booking records, concurrent service units and abstract resource-class requirements. A resource requirement has a caller-defined key and integer unitsPerBooking; it does not identify an actual room, worker, device or asset.

The capacity evaluator uses half-open intervals [start, end). It counts only caller-supplied overlapping occupancy records and applies pre/post buffers explicitly. Resource requirements need a capacity snapshot for each configured key. Every overlapping occupancy must provide usage for every configured resource class; missing snapshots are rejected rather than treated as zero.

### Evaluation inputs and results

Availability evaluation requires an explicit startAt, endAt, asOf, positive units and occupancies array. Pass occupancies: [] when no current bookings or holds exist. When the capacity plan has resource requirements, also pass resourceCapacities. The combined result exposes schedule issues, capacity issues, concurrent counts, remaining capacity and per-resource demand/occupancy.

| API | Behavior |
| --- | --- |
| setAvailability(availability) | Validate and atomically replace the service operating policy. |
| setCapacity(capacity) | Validate and atomically replace the service capacity policy. |
| evaluateAvailability(input) | Evaluate the current schedule and capacity against explicit snapshots. |
| normalizeServiceAvailability(value) | Validate and detach an availability policy. |
| evaluateServiceAvailability(availability, capacity, input) | Pure combined schedule and capacity evaluation. |
| normalizeServiceCapacity(value) | Validate and detach a capacity plan. |
| evaluateServiceCapacity(capacity, input) | Pure service/resource capacity evaluation. |

MAJIK_SERVICE_AVAILABILITY_LIMITS and MAJIK_SERVICE_CAPACITY_LIMITS expose the bounded policy and input limits.

A successful evaluation is not a reservation or lock. The SDK does not create bookings, store holds, own resource directories or prevent concurrent requests from claiming the same remaining capacity. The application must re-check and enforce the result at its transaction/persistence boundary.

## Standalone booking

### Identity and status

ServiceBookingId is a branded caller-supplied ID. Use assertServiceBookingId(value) to validate and brand it, or isServiceBookingId(value) to test it. The SDK never generates booking identifiers.

ServiceBookingStatus exposes held, pending, confirmed, completed, cancelled and expired. Booking status is independent of the service catalogue lifecycle. Booking schema version and bounded input limits are exported as MAJIK_SERVICE_BOOKING_SCHEMA_VERSION and MAJIK_SERVICE_BOOKING_LIMITS.

### Booking policy

ServiceMetadata.bookingPolicy and the service factory accept an optional ServiceBookingPolicy. normalizeServiceBookingPolicy(value?) validates and resolves defaults; evaluateServiceBookingPolicy(policy, input) evaluates cancellation or rescheduling using explicit schedule and asOf inputs.

The default policy disables temporary holds, allows cancellation and rescheduling, sets participant bounds to 1–10,000 and uses zero notice. Configure hold duration, participant bounds and notice periods explicitly for production behavior. The service policy is captured by each new booking; changing it later does not rewrite an existing record.

### Standalone record and lifecycle

ServiceBookingInit accepts a branded booking ID, branded service ID, schedule, participant count, participant references, opaque resource allocations, optional MajikMoney quote snapshot, optional policy snapshot, initial status and explicit lifecycle timestamps. createServiceBooking(init) creates a standalone record.

The schedule has offset-aware startAt and endAt instants and an explicit IANA time zone. Participants have unique opaque references with optional roles and bounded JSON attributes. Resource allocations have unique opaque references, abstract resource-class keys and positive integer units. The participant count is the number of service capacity units consumed by the booking.

ServiceBooking exposes detached schedule, participant, resource, policy and quote snapshot views. Its explicit transitions are:

| Method | Valid transition |
| --- | --- |
| confirm(asOf) | pending or unexpired held → confirmed |
| cancel({ asOf, reason? }) | held, pending or confirmed → cancelled when captured policy permits |
| reschedule({ schedule, asOf }) | held, pending or confirmed → same active state with a future schedule when policy permits |
| expire(asOf) | held → expired at/after the deadline |
| complete(asOf) | confirmed → completed at/after scheduled end |

All transition times are explicit offset-aware instants and cannot move the update time backwards. The class does not consult the system clock or perform background hold expiration.

### MajikService integration

- setBookingPolicy(policy) validates and atomically replaces the policy for subsequently created bookings.
- createBooking(input) binds the current service ID and captures the configured policy.
- If service availability or capacity is configured, createBooking requires availabilitySnapshot.occupancies and any configured resourceCapacities, then evaluates the proposed booking with the availability evaluator before returning it. Capacity-only services are checked without a weekly operating calendar.
- The method rejects unsupported input fields and callers cannot override the service ID or captured service policy.

A successful availability evaluation is not a reservation. The consuming application must enforce the result within its own transaction/locking boundary.

### Quote snapshots and booking protocol

A booking may retain a ServicePriceQuote as its pricing snapshot. The snapshot uses MajikMoney in memory and is not re-quoted after service plan changes. serializeServiceBooking(booking) returns the V1 standalone envelope and projects all Money values to canonical DTOs. parseServiceBooking(value) accepts JSON text or a plain object, rejects unsupported versions/fields and reconstructs MajikMoney values. normalizeServiceBookingPriceSnapshot(value) validates and detaches a live quote snapshot.

### Public booking functions

- createServiceBooking(init), normalizeServiceBookingPriceSnapshot(value)
- normalizeServiceBookingPolicy(value?), evaluateServiceBookingPolicy(policy, input)
- serializeServiceBooking(booking), parseServiceBooking(value)


## Usage and quotas

### Service usage policy

`ServiceMetadata.usagePolicy` and `createService({ usagePolicy })` accept an optional declarative `ServiceUsagePolicy`. A policy defines bounded meters and quotas. Meter IDs are stable branded caller-assigned identifiers, each with a name and unit. Quotas reference one configured meter and define one day/week/month/year calendar period in an IANA time zone, included units, optional soft/hard thresholds, optional rollover cap and optional overage pricing. Thresholds are independent of the included allowance; when both thresholds are set, the hard threshold cannot be lower than the soft threshold. Only one quota may be defined per meter in a policy.

Use `assertServiceUsageMeterId(value)` / `isServiceUsageMeterId(value)` and `assertServiceUsageEventId(value)` / `isServiceUsageEventId(value)` for stable identity. `normalizeServiceUsagePolicy(value)` validates and detaches a complete policy. `MAJIK_SERVICE_USAGE_LIMITS` exposes the documented bounds.

### Events and calendar windows

`createServiceUsageEvent(input)` validates a caller-supplied branded event ID, branded meter ID, positive bounded integer quantity and offset-aware timestamp. It returns a frozen detached event with its timestamp normalized to UTC. The SDK does not generate event IDs or store an event log.

`resolveServiceUsageWindow(period, at)` resolves the local calendar day, week, month or year containing an explicit offset-aware instant. Windows use IANA time-zone boundaries; weekly windows may select an ISO weekday start (Monday = 1, Sunday = 7; default Monday). `normalizeServiceUsageWindow(value)` validates a supplied window.

### Aggregation and duplicate identity

`aggregateServiceUsageEvents(meter, window, events, options?)` aggregates a bounded array of events for exactly one meter and one half-open interval `[startAt, endAt)`. Event IDs must be unique by default. The explicit `duplicatePolicy: "ignore-identical"` option ignores only repeated IDs with the exact same normalized meter, quantity and occurredAt values; conflicting payloads always reject. The result reports total units, unique event count and identical retries ignored.

### Quota evaluation and overage

`evaluateServiceUsageQuota(policy, quotaId, input)` checks that the supplied window matches the configured calendar reset boundaries, aggregates the supplied events, applies a caller-supplied previous carryover balance, and returns the effective allowance, used/remaining/overage units, optional billable overage and optional `MajikMoney` charge, soft/hard status, allowed decision and next-period rollover amount.

Overage rounds billable units to the configured increment using `ceil`, `floor` or `nearest`, then multiplies the canonical MajikMoney unit price. Soft limits are advisory and may be below the included allowance. Hard limits are independent of the included allowance; when both thresholds are configured, the hard limit must be at least the soft limit. Exceeding a hard limit returns `allowed: false`; this result is a calculation, not a transactional reservation or globally authoritative enforcement decision. A carryover balance must be supplied explicitly and is accepted only when rollover is configured and it is within the cap.

### MajikService integration

- `setUsagePolicy(policy)` normalizes and atomically replaces the complete usage policy.
- `metadata.usagePolicy` exposes the current declarative policy.
- Public standalone helpers are `normalizeServiceUsageMeter`, `normalizeServiceUsagePeriod`, `normalizeServiceUsagePolicy`, `createServiceUsageEvent`, `resolveServiceUsageWindow`, `normalizeServiceUsageWindow`, `aggregateServiceUsageEvents` and `evaluateServiceUsageQuota`.

Usage event persistence, authorization, cross-request deduplication, carryover ledger writes, concurrent hard-limit enforcement and payment collection remain application-owned.

## Rental policies and agreements

### Service rental policy

ServiceMetadata.rentalPolicy and createService({ rentalPolicy }) accept an optional ServiceRentalPolicy. normalizeServiceRentalPolicy(value) validates the minimum/maximum duration, extension toggle/count, cancellation permission, optional deposit and optional late-fee policy. Durations are elapsed minutes; the defaults are a one-minute minimum and one-year maximum. Extensions default to disabled. When enabled, the default maximum count is one.

A deposit contains a MajikMoney amount and a refundable flag. The late-fee policy contains intervalMinutes, unitPrice and an optional maximumIntervals cap. Deposit and late-fee amounts must use the same currency. The deposit is stored as a separate snapshot and is not revenue, a payment or a refund instruction. Use MAJIK_SERVICE_RENTAL_LIMITS for the public bounds and MAJIK_SERVICE_RENTAL_SCHEMA_VERSION for the standalone protocol version.

### Standalone agreements and lifecycle

Use assertServiceRentalAgreementId(value) / isServiceRentalAgreementId(value) for caller-assigned branded agreement identity. createServiceRentalAgreement(service, input) creates a standalone agreement from a service with a rental policy; createStandaloneServiceRentalAgreement(init) supports explicit construction/import. A service also exposes setRentalPolicy(policy) for atomic complete-policy replacement and createRentalAgreement(input) to bind its own service ID and capture current terms.

An agreement captures the service ID, optional booking ID, offset-aware period, validated IANA time-zone label, bounded opaque asset references, policy snapshot and separate deposit snapshot. It is not embedded in service metadata. The time-zone label gives locality context; elapsed duration is calculated from explicit instants.

Supported lifecycle methods are checkout(asOf), extend({ expectedReturnAt, asOf }), returnRental(asOf), and cancel({ asOf, reason? }). isOverdue(asOf) derives the overdue result without reading a system clock. Checkout is available only for reserved agreements at/after start and before expected return. Extensions are available only when enabled, before the current deadline and within captured count/duration caps. Return requires checked-out status and cannot precede checkout. Cancellation is available only for reserved agreements before their planned start when the captured policy permits it. All transitions reject time moving backwards.

### Late fees and additional charges

calculateServiceRentalLateCharge(policySnapshot, expectedReturnAt, returnedAt) calculates a charge for each started late interval, rounds up, applies the explicit/global interval cap and multiplies through MajikMoney. The agreement records this result on return when late-fee policy exists. It does not charge a payment method or consume a deposit.

addAdditionalCharge({ id, description, amount, asOf }) records an explicit positive MajikMoney charge only after the agreement is returned. IDs and descriptions are bounded and unique within the agreement. Additional charges are not inferred from damage, missing assets, cleaning or inspection outcomes. Applications own evidence, approval, taxes, invoicing, collection and accounting.

### Rental protocol

serializeServiceRentalAgreement(agreement) returns the detached V1 ServiceRentalAgreement envelope. parseServiceRentalAgreement(value) accepts JSON text or a plain data object up to the configured protocol limit, rejects unsupported versions/unknown fields/invalid history and reconstructs each Money DTO as MajikMoney. The envelope includes period, assets, policy/deposit snapshot, extension history, lifecycle timestamps, late-charge snapshot and explicit additional charges.

### Public rental functions

- normalizeServiceRentalPolicy(value?), normalizeServiceRentalDeposit(value), normalizeServiceRentalPolicySnapshot(value?)
- createServiceRentalAgreement(service, input), createStandaloneServiceRentalAgreement(init)
- calculateServiceRentalLateCharge(policySnapshot, expectedReturnAt, returnedAt)
- serializeServiceRentalAgreement(agreement), parseServiceRentalAgreement(value)

Inventory, custody, physical inspections, damage adjudication, deposit collection/refunds/forfeiture, payment settlement and accounting recognition remain application-owned.

## Planning

Planning records are standalone caller-owned values. They are not fields on ServiceMetadata and do not create or persist bookings, usage events, rental agreements, reservations or financial entries.

### Measures and units

A plan contains one discriminated ServicePlanningBasis:

- bookings / booking;
- sessions / session;
- participants / participant;
- billable-time / minute, hour or day;
- usage / a configured ServiceUsageMeterId and its exact meter unit;
- rental-periods / rental-period.

The measure/unit pair is validated at both type and runtime boundaries. Count, usage and rental-period quantities must be safe non-negative integers. Billable-time quantities may use up to four decimal places. Usage plans require the associated service usage policy so meter identity and unit can be checked.

### Periods and demand forecasts

ServicePlanningPeriodInput contains startAt and endAt offset-aware instants. The normalizer converts both to canonical UTC ISO strings and derives period.id as startAt + "/" + endAt. Intervals are half-open [startAt, endAt), must have positive duration, and are sorted chronologically. Duplicate or overlapping periods are rejected; adjacent intervals are allowed.

ServiceDemandForecastInput has a caller-assigned branded id, serviceId, one basis and one or more periods. Each period provides expectedQuantity and optional minimumQuantity / maximumQuantity. Missing bounds default to the expected quantity. The invariant is minimumQuantity <= expectedQuantity <= maximumQuantity.

### Supply plans and evaluation

ServiceSupplyPlanInput is a separate record with its own branded id, serviceId and the same basis. Each period supplies capacityQuantity and an explicit committedQuantity snapshot. Committed values may exceed capacity; the evaluator reports the resulting shortfall instead of silently clamping the input.

evaluateServicePlanning(forecast, supplyPlan, usagePolicy?) requires the same service, basis, unit and exact canonical period set. Expected demand is the forecast total, including already committed demand. Projected demand is max(expected demand, committed quantity), so commitments are a floor rather than an extra amount added to forecast. Headroom is capacity - projected demand; per-period uncoveredDemand is max(0, -headroom). Aggregate uncovered demand sums each period's shortfall so unused capacity in one interval cannot offset unmet demand in another. Utilization is projectedDemand / capacity, or null when capacity is zero. Utilization can exceed 1 when projected demand exceeds capacity.

### MajikService methods and public functions

- createDemandForecast(input) binds the current service ID and validates usage measures against the service's current usage policy.
- createSupplyPlan(input) does the same for a standalone supply/capacity plan.
- evaluatePlanning(forecast, supplyPlan) verifies both records belong to the current service and returns the deterministic comparison.
- createStandaloneServiceDemandForecast(input, usagePolicy?) and createStandaloneServiceSupplyPlan(input, usagePolicy?) support explicit standalone creation.
- normalizeServiceDemandForecast(value, usagePolicy?) and normalizeServiceSupplyPlan(value, usagePolicy?) return detached normalized plans.
- evaluateServicePlanning(forecast, supplyPlan, usagePolicy?) compares normalized plans.
- isServicePlanningPeriod(value) checks canonical period shape without invoking accessors.

Use assertServiceDemandForecastId / isServiceDemandForecastId and assertServiceSupplyPlanId / isServiceSupplyPlanId for caller-assigned branded IDs. Public contracts include ServicePlanningBasis, ServicePlanningPeriod, ServiceDemandForecast, ServiceSupplyPlan, ServicePlanningPeriodEvaluation and ServicePlanningEvaluation.

Planning inputs are bounded by MAJIK_SERVICE_PLANNING_LIMITS. The SDK does not generate plan IDs, infer a forecast algorithm, convert units, reserve capacity, persist plans, or determine which current bookings are included in a commitment snapshot. That reconciliation remains application-owned.

## Financial modelling

Financial modelling combines a matching ServiceDemandForecast and ServiceSupplyPlan with explicit per-period quote and cost-estimate inputs. Each input uses the canonical period ID produced by the planning evaluator. Every planning period must have exactly one financial input record.

### Public contracts and functions

- `ServiceFinancialProjectionInput` — matching demand/supply plans, period inputs and optional scenarios.
- `ServiceFinancialPeriodInput` — canonical `periodId`, optional `pricing` input and required `costing` input.
- `ServiceFinancialProjection` — period and aggregate outputs, separate tax/deposit totals, profitability, utilization and break-even.
- `ServiceFinancialScenarioInput` — a named scenario with explicit `other-income` and `other-expense` adjustments tied to projection periods.
- `projectServiceFinancials(pricing, costing, input, usagePolicy?, extensions?)` — pure projection function.
- `MajikService.projectFinancials(input, extensions?)` — service-bound convenience method requiring configured pricing and costing plans and plans owned by that service.

Delivered service units equal projected demand capped by capacity. The caller supplies driver quantities for each price and cost component because a planning basis does not automatically map to all component drivers. Price quote `serviceTotal` is service revenue; explicit taxes and deposits are surfaced separately. Each period is a distinct estimate scope, so fixed costs apply once per interval. Scenario adjustments do not mutate base estimates or become service revenue.

Ratios with zero denominators and per-unit metrics with zero delivered units are null. Break-even is based on fixed cost and blended contribution per delivered unit and is unavailable when no units are delivered or contribution is non-positive. All currency values use MajikMoney and one currency.

These outputs are estimates, not ledger entries, financial statements, tax calculations, cash-flow statements or company-wide runway. The SDK does not persist them or define a financial wire protocol.

## Service protocol and serialization

MajikService has a service-owned JSON envelope version independent of the inherited MajikSKU base-envelope version. The current service schema is V1; the current base schema is separately read from `MAJIK_SKU_BASE_SCHEMA_VERSION`.

### Envelope and Money boundary

- `MajikServiceJSON<TType, TId, TAttributes>` is the canonical readonly wire contract. It includes `schemaVersion`, `baseSchemaVersion`, the MajikService type/object markers, MajikSKU catalogue projections, service metadata and settings.
- `ServiceMoneyDTO` represents Money as `{ __type: "MajikMoney", amount: string, currency: string }`, where `amount` is a canonical integer string in minor units.
- `ServiceProtocolValue<T>` maps live `MajikMoney` leaves to `ServiceMoneyDTO` without changing ordinary JSON-shaped objects in attributes or extension configuration.
- `serializeMajikService(service)` returns the detached canonical envelope and rejects unsupported service subclasses.
- `parseMajikService(value)` accepts bounded JSON text or a plain data object, validates service/base versions independently, rejects unknown envelope fields and inconsistent duplicated projections, reconstructs schema-defined Money values through `MajikMoney.fromMinor`, and validates the complete service before returning it.
- `MajikService.toJSON()` / inherited `service.serialize()` emit the MajikService V1 envelope; `toBaseJSON()` continues to provide the base MajikSKU projection.

The protocol limit is 2 MiB and canonical Money amounts are limited to 128 digits. All nested price, cost, usage and rental policy validation remains delegated to the existing domain normalizers. Service capabilities, executable callbacks, quote/cost/finance results, demand/supply plans and operational histories are excluded. Booking V1 and rental agreement V1 keep independent standalone envelopes. There is no planning or financial-projection wire protocol in this phase.

The application owns persistence, transactions, access control, payment collection, notifications, distributed locking, exactly-once event deduplication, audit storage and external directories. MajikService does not claim to provide these systems.


## Protocols

> **Implementation status:** MajikService V1, standalone ServiceBooking V1 and standalone ServiceRentalAgreement V1 envelopes are implemented as independent V1 envelopes. The input-hardening work adds aggregate input budgets and duplicate-key-aware text parsing across all three V1 protocols; local verification remains pending. Usage events, demand/supply plans and financial projections remain caller-owned values without separate SDK ledger/wire protocols.

### Version ownership

MajikService serialization contains two independent versions:

- `schemaVersion` belongs to MajikService.
- `baseSchemaVersion` belongs to MajikSKU.

They must be validated independently. A MajikService record is built on MajikSKU; ServiceBooking and ServiceRentalAgreement are standalone records and do not carry the MajikSKU base version.

The version ownership is:

- `MAJIK_SERVICE_SCHEMA_VERSION` — implemented as V1.
- `MAJIK_SERVICE_BOOKING_SCHEMA_VERSION` — implemented as V1.
- `MAJIK_SERVICE_RENTAL_SCHEMA_VERSION` — implemented as V1.

The service, booking and rental parsers reject any schema version other than their current V1. MajikService additionally checks `baseSchemaVersion` against the independently maintained `MAJIK_SKU_BASE_SCHEMA_VERSION`.

### Service envelope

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
  "metadata": {
    "category": "Facilities",
    "type": "rental",
    "description": { "text": "Studio Rental" },
    "attributes": {}
  },
  "settings": {
    "status": "draft",
    "visibility": "private"
  }
}
```

The root category, type and status values must match their corresponding metadata/settings values.

`serializeMajikService(service)` returns a detached `MajikServiceJSON` envelope. `parseMajikService(value)` accepts bounded JSON text or a plain data object, checks both versions, rebuilds schema-defined Money DTOs with `MajikMoney.fromMinor`, constructs the service and runs full validation before returning it. The inherited `service.serialize()` method also emits the same MajikService envelope as JSON text. The public `MajikServiceJSON` type projects live `MajikMoney` values to `ServiceMoneyDTO` at the wire boundary.

The service parser rejects unknown root, metadata, settings and description fields; unknown fields within each policy are rejected by that domain's normalizer. It also rejects malformed type/object markers, root/metadata mismatches, accessors, symbol keys, cycles, sparse arrays, non-plain objects and unsupported values. The entire payload is bounded by `MAJIK_SERVICE_PROTOCOL_LIMITS.protocolBytes` (2 MiB), and canonical Money amount strings are bounded to 128 digits. The independent `MAJIK_SKU_BASE_SCHEMA_VERSION` is not inferred from or substituted for the service schema version.

### Standalone booking envelope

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

### Standalone rental envelope

A rental agreement is not a SKU. Its standalone V1 envelope has an independent schema version and includes the full supported lifecycle, captured terms and charge state:

~~~json
{
  "schemaVersion": 1,
  "__type": "ServiceRentalAgreement",
  "__object": "json",
  "id": "rental-2027-0001",
  "serviceId": "camera-rental",
  "bookingId": null,
  "status": "reserved",
  "period": {
    "startAt": "2027-01-05T02:00:00.000Z",
    "expectedReturnAt": "2027-01-05T06:00:00.000Z",
    "timeZone": "Asia/Manila"
  },
  "assets": [
    { "reference": "camera-body-001", "quantity": 1 }
  ],
  "policySnapshot": {
    "minimumDurationMinutes": 60,
    "maximumDurationMinutes": 720,
    "allowExtensions": true,
    "maximumExtensions": 2,
    "allowCancellation": true,
    "lateFee": {
      "intervalMinutes": 60,
      "unitPrice": { "__type": "MajikMoney", "amount": "5000", "currency": "PHP" },
      "maximumIntervals": 6
    }
  },
  "depositSnapshot": {
    "amount": { "__type": "MajikMoney", "amount": "50000", "currency": "PHP" },
    "refundable": true
  },
  "extensions": [],
  "createdAt": "2027-01-04T00:00:00.000Z",
  "updatedAt": "2027-01-04T00:00:00.000Z",
  "checkedOutAt": null,
  "returnedAt": null,
  "cancelledAt": null,
  "cancellationReason": null,
  "lateCharge": null,
  "additionalCharges": []
}
~~~

The rental parser accepts a bounded plain data object or JSON text, rejects unknown fields and unsupported versions, validates all nested records and Money DTOs, and verifies extension history against the final expected-return boundary. Its text limit is 1 MiB. Optional booking identity is serialized as a string or null; optional lifecycle timestamps, cancellation reason, late charge and deposit snapshot use explicit nulls. Extension and additional-charge collections are always arrays.

The period uses offset-aware instants; the time-zone value records locality context and is validated as an IANA identifier. It does not resolve wall-clock values. Deposits are a separate snapshot and are not settlement instructions. Late fees are captured calculations. Additional charges are explicit caller-supplied post-return records, not damage findings or proof of payment.

### Usage configuration and event boundaries

The usage domain adds `ServiceUsagePolicy` to service-owned declarative metadata. It can describe meter IDs/units, IANA quota periods, allowances, thresholds, rollover caps and MajikMoney overage rates. The policy is carried in the MajikService V1 envelope; Usage events do not define a separate schema version.

A `ServiceUsageEvent` is a bounded caller-supplied input record with a stable caller-assigned ID, meter ID, integer quantity and offset-aware occurredAt instant. Applications persist and transport these records. The SDK creates a validated immutable event value and consumes supplied event batches in deterministic aggregation/quota functions, but does not serialize an event log, persist ingestion checkpoints or guarantee exactly-once processing. Cross-request idempotency and authoritative quota state remain application responsibilities.

### Planning records and persistence boundary

The planning domain defines bounded ServiceDemandForecast and ServiceSupplyPlan values, but does not introduce a planning wire protocol or embed plans in the MajikService JSON envelope. Each plan remains a standalone caller-owned record with a branded caller-assigned ID, service reference, discriminated measure/unit basis and explicit canonical periods. Applications decide how to persist, version, authorize and transport these values.

Period IDs are derived from normalized UTC interval boundaries. The evaluator consumes matching forecast and supply snapshots and returns a derived result; that result is not persisted as mutable plan state. No booking, usage-event or rental-agreement history is serialized as part of a planning record. Any future portable storage format must define explicit version ownership and bounded parsing before it is treated as a supported protocol.
### Financial projection boundary

Financial projections are derived, in-memory results and do not have a wire envelope or schema version. A projection combines caller-owned planning snapshots with explicit pricing and costing inputs; its calculated Money values remain live MajikMoney instances in the runtime result. Applications that need to persist a projection must define their own bounded, versioned representation and retain the exact source input snapshots needed to explain the estimate.

A financial projection is not part of the MajikService envelope and does not serialize demand forecasts, supply plans, quote/cost caches, scenarios, transactions, ledger entries or accounting history. Service revenue is derived from the quote service total; explicit taxes and deposits are separate informational fields. Scenario adjustments are caller assumptions, not postings. The SDK does not claim revenue recognition, tax compliance, cash-flow completeness or financial-statement correctness.

### Money representation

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

### Serialized and runtime-only data

The implemented protocols are MajikService V1, standalone booking V1 and standalone rental agreement V1. Demand forecasts and supply plans are not part of a versioned wire envelope.

The protocol must not serialize:
- live runtime capability or extension instances;
- executable callbacks, closures or functions;
- derived finance caches or quote calculation caches;
- unbounded booking, rental or usage history collections embedded in a service definition;
- database handles, locks or application infrastructure state.

### Parsing requirements

Parsers accept JSON text or bounded plain data objects. They must:

1. enforce payload, nesting, collection and property limits;
2. reject cycles, accessors, symbol keys, sparse arrays, unsupported values and unknown fields;
3. validate the type marker and the correct schema version(s);
4. validate every known nested domain object;
5. reconstruct all MajikMoney fields through MajikMoney;
6. normalize data deterministically and validate complete state before construction;
7. reject unsupported future versions and malformed records.

A live MajikMoney instance is not a substitute for a serialized Money DTO in a protocol object.

### Strict parsing and tamper boundaries

All three V1 text parsers first run a bounded JSON scanner before materializing the value. The scanner enforces the supplied protocol's UTF-8 byte ceiling, MajikSKU nesting and per-container limits, and service-wide aggregate limits of 50,000 graph nodes and 1,048,576 string characters. It rejects duplicate object keys after JSON escape decoding, rather than accepting ambiguous last-key-wins objects.

Plain object inputs do not pass through the text scanner. They are copied through the own-descriptor graph validator, which rejects accessors, unsupported prototypes, symbols, sparse arrays, cycles and values outside the JSON/Money-aware data model. Null-prototype copies keep keys such as __proto__ as inert data. Money reconstruction stays schema-directed and booking Money amount strings are capped at 128 digits.

Serializers use the canonical class implementation and reject unsupported subclass dispatch. Service protocol serialization rejects instances that shadow validation or base-projection methods. ServiceBooking protects lifecycle and captured snapshot state with ECMAScript private fields, prevents instance extension and freezes its prototype/class.

These controls detect malformed or structurally inconsistent data; they do not authenticate its author or detect replacement with a different but valid envelope. No digital signature, MAC, authenticated encryption, freshness, replay, authorization, tenant isolation or trusted storage guarantee is implied. Applications requiring tamper evidence must cryptographically bind the exact serialized bytes and enforce key trust and replay policy at their own boundary.

### Compatibility

The former MajikService 1.x API and serialized representation are not supported by the 2.0 rewrite. No automatic 1.x parser, alias layer or heuristic migration is planned.

Applications holding 1.x data must implement and test an explicit migration before passing data to a 2.0 parser.
