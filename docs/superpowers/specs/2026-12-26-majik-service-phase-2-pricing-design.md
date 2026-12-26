# MajikService 2.0 — Phase 2 Pricing Design

**Status:** Proposed for implementation review  
**Target:** Phase 2 of the approved MajikService 2.0 roadmap  
**Base:** Phase 1 merge commit `3ce927f968a66c93f6f2bda08295a44045b98964`

## Intent

Implement the complete pricing domain for MajikService 2.0. A service offering may carry an optional declarative price plan. Consumers can quote that plan using explicit quantities and selections, receiving a deterministic breakdown in `MajikMoney`.

The pricing domain is intended for professional services, appointments, events, digital/usage services, recurring services, rentals, and other service offerings. It must support combinations such as a fixed setup fee plus hourly work, per-session charges, add-ons, discounts, a refundable deposit, and an explicitly supplied tax amount.

A service without a price plan remains valid. This supports draft, custom-quoted, complimentary, and externally priced services. Asking for a quote from a service without a price plan fails explicitly.

## Goals

- Add typed, composable price components and adjustments.
- Support fixed/base, time, quantity, session, booking, project, recurring, usage, rental, and tiered charges.
- Distinguish volume tiers from graduated tiers.
- Support separately selected modules and add-ons.
- Represent refundable and non-refundable deposits separately from service charges.
- Produce deterministic quotes with line-item and total breakdowns.
- Use `MajikMoney` for every live monetary value and calculation.
- Keep persisted pricing configuration declarative and safe; custom runtime behavior is supplied separately.
- Preserve existing Phase 1 service behavior when no pricing plan is supplied.

## Non-goals

- Costing, margins, break-even, or financial projections (Phase 3 and Phase 9).
- Availability, resource scheduling, booking records, usage ledgers, or rental agreements.
- Payment collection, invoices, refunds, or settlement.
- Tax-rate inference, tax-law decisions, automatic fees, FX rates, or currency conversion.
- A service-owned protocol or Money JSON serialization contract (Phase 10).
- Serialized functions, callbacks, expressions, or arbitrary executable rules.
- 1.x compatibility or data migration.

## Approaches considered

1. **Single rate union — rejected.** A mutually exclusive fixed/time/usage rate cannot naturally compose base fees, hourly work, selected add-ons, deposits, and explicit adjustments.
2. **Composable declarative price plan — selected.** A bounded discriminated union of price components and adjustments is portable, inspectable, typed, and testable. The quote engine is a pure calculation over the plan and caller-supplied input.
3. **Serialized pricing callbacks — rejected.** Executable code is neither portable configuration nor safe to parse. Custom behavior is represented by a stable extension key plus JSON configuration; the caller supplies a runtime extension registry when quoting.

## Architecture and boundaries

- `ServiceMetadata` gains an optional `pricing?: ServicePricing`. Pricing is owned by the service definition; quotes are derived outputs and are never stored in mutable metadata.
- `ServicePricing` declares one ISO currency code and bounded collections of components, modules, add-ons, and adjustments.
- Live price amounts are `MajikMoney` instances. All Money values in one plan and quote must use the plan currency. Unsupported currency codes, invalid Money instances, negative price inputs, and mixed currencies are rejected.
- The service's existing `cloneServiceData` remains a JSON-only helper for service attributes. A separate Money-aware safe-data boundary must project live `MajikMoney` values to plain DTO-shaped data for inherited MajikSKU graph validation while preserving the live Money instances in the service's actual metadata.
- Constructor, factory, update, `validateSelf`, and quote boundaries must validate the complete service state. Failed updates must restore name, slug, metadata, settings, and timestamps.
- Pricing arrays and nested configuration are bounded using service-owned limits. Input inspection uses own data descriptors and must not invoke getters. Proxy traps may run during JavaScript structural inspection; callers must provide ordinary objects and arrays.
- The quote engine is synchronous and deterministic for identical inputs and extension implementations. It performs no I/O and does not persist or cache results.

## Public contracts

### Price plan

The intended public contracts are exported from the root and focused MajikService entry points:

- `ServicePricing`: `currency`, `components`, optional `modules`, optional `addOns`, optional `adjustments`.
- `ServicePriceComponent`: discriminated union of fixed, time, per-unit, recurring, tiered, deposit, and extension components.
- Each component has a caller-supplied unique `id` and non-empty `name`.
- Monetary component values are non-negative `MajikMoney` values in `ServicePricing.currency`.
- `ServicePricingOption`: caller-identified module or add-on with name, unit price, and optional maximum quantity.
- `ServicePriceAdjustment`: fixed or percentage discount/surcharge. Percentage rates are fractions in the inclusive range 0 through 1 (for example, `0.10` means 10%).
- Persisted IDs must be unique across components, modules, add-ons, and plan adjustments.

### Component kinds

- `fixed`: one fixed amount charged once.
- `time`: a unit rate for minute, hour, day, week, or month. Configuration specifies a positive billing increment, rounding mode (`ceil`, `floor`, or `nearest`), and optional minimum/maximum billable units.
- `quantity`, `session`, `booking`, `project`, `usage`, `rental`: unit-price components with a caller-visible unit label. Quantity is supplied per component in the quote input.
- `recurring`: a unit price per billing period, with interval day, week, month, or year. The quote input supplies a positive integer number of periods.
- `tiered`: a unit-price schedule in either `volume` or `graduated` mode. Volume pricing selects the highest minimum-quantity threshold not greater than the requested quantity and applies that rate to every unit; it has a base rate for quantities below the first tier. Graduated pricing charges each band only for the units inside that band; upper bounds are ascending and the final tier is unbounded.
- `deposit`: a fixed deposit amount with an explicit `refundable` boolean. Deposit totals are shown separately from service charges.
- `extension`: stable `extensionKey` plus bounded JSON-compatible `configuration`. It requires a matching runtime extension when quoted and a positive quantity input. No function or executable field is stored in the plan.

### Quote input

`ServicePriceQuoteInput` contains:

- `quantities`: a record keyed by variable component ID. Time, per-unit, recurring, tiered, and extension components require an explicit positive finite quantity within the configured maximum. Recurring quantities must be positive safe integers. Time quantity is measured in the component's configured unit before increment rounding.
- `selectedModules`: optional unique module IDs. A selected module is included once.
- `addOns`: optional unique add-on selections, each with a positive safe-integer quantity.
- `taxes`: optional caller-supplied tax lines with caller-supplied ID, name, and non-negative `MajikMoney` amount in the plan currency. The SDK does not calculate tax rates or determine legal tax treatment.

Unknown component, module, or add-on IDs; missing required quantities; duplicate selections; unsafe quantities; and invalid taxes are rejected. Omitted modules and add-ons are not charged.

### Time billing

Given a raw duration q, increment i, and rounding mode, compute r = q / i, round r using the selected mode, then multiply by i. Apply `minimumBillableUnits` as a floor after increment rounding. If the resulting billable quantity exceeds `maximumBillableUnits`, reject the quote rather than silently truncating it. The quote line reports both the raw requested quantity and the billable quantity.

### Tiers

- Volume tiers contain positive, unique `minimumQuantity` thresholds and `unitPrice`. The base rate applies below the first threshold. The highest matching tier applies to the full quantity.
- Graduated tiers contain positive, ascending `upToQuantity` bounds and `unitPrice`. Each tier's rate applies only to the units after the previous bound through its own inclusive bound. The final tier must have `upToQuantity: null`; earlier tiers must be finite. A quote may return multiple line items for the different graduated bands.

### Adjustments and total semantics

- Fixed adjustments use a non-negative Money amount and a direction of `discount` or `surcharge`.
- Percentage adjustments use a fraction from 0 to 1 and apply to the pre-adjustment service subtotal. Each percentage adjustment is independently based on that same subtotal, so order does not change the result.
- Discounts may not exceed the service subtotal in aggregate.
- `serviceSubtotal` is the sum of fixed/time/unit/recurring/tiered/extension charges plus selected modules and add-ons.
- `serviceTotal = serviceSubtotal - discountTotal + surchargeTotal`.
- `taxTotal` is the sum of explicit quote-input tax lines.
- `depositTotal` is the sum of configured deposits. Refundable and non-refundable deposit subtotals are returned separately.
- `total = serviceTotal + taxTotal + depositTotal`.
- The output labels service charges, discounts, surcharges, taxes, and deposits separately. It is a quote calculation, not accounting recognition, a tax result, or a payment settlement.

### Custom runtime extensions

A runtime extension receives component ID, quantity, plan currency, and its declarative configuration, and synchronously returns a `MajikMoney` amount. The returned value must be non-negative and use the plan currency. The callback is supplied separately to the quote operation through a typed runtime registry; it is never part of the service metadata, cloned data, or JSON projection. Extension implementations are trusted application code and are expected to be deterministic and side-effect-free.

## Public API

The implementation will provide:

- `setPricing(pricing: ServicePricing): this` — normalize and atomically replace the price plan.
- `getPriceQuote(input: ServicePriceQuoteInput, extensions?: ServicePricingExtensionRegistry): ServicePriceQuote` — validate the service and calculate a quote from its current plan.
- `normalizeServicePricing(value: unknown): ServicePricing` — validate and canonicalize a plan.
- `quoteServicePricing(pricing: ServicePricing, input: ServicePriceQuoteInput, extensions?: ServicePricingExtensionRegistry): ServicePriceQuote` — pure standalone calculator.
- `ServicePricing`, component, option, adjustment, quote input/result, line-item, extension context and registry types.

A service without pricing has no default price or implied free quote. `getPriceQuote` throws a clear `RangeError` when `metadata.pricing` is absent.

## Validation and security

Validation must cover exact known fields, own enumerable data properties, bounded dense arrays, unique IDs, normalized tiers, non-empty bounded names/units/extension keys, supported currency codes, legitimate MajikMoney instances, non-negative minor-unit amounts, currency consistency, finite bounded quantities, valid billing increments and min/max relationships, selected IDs, adjustment rates, and explicit tax amounts.

Money-aware cloning must not treat a `MajikMoney` instance as an arbitrary plain object. Its amount and currency must be verified through safe own descriptors and the canonical currency registry. Its public methods must not be shadowed by own properties. The base MajikSKU validator receives only a safe plain-data projection; service-specific validation checks the live Money values.

No derived quote is written back to the service. No runtime extension callback is cloned, stored, serialized, or returned in quote results.

## Testing and acceptance

Runtime tests must cover:

- Every component kind and a mixed-composition quote.
- Base/fixed-only and missing-plan behavior.
- Minute/hour/day increments, each rounding mode, minimum and maximum billable units.
- Volume threshold selection at below, exact, between, and above boundaries.
- Graduated tier band allocation and the required unbounded final tier.
- Recurring periods, selected modules, add-on quantities, discounts, surcharges, taxes, and refundable/non-refundable deposits.
- Extension lookup, missing extension, invalid callback output, and callback-free plan data.
- Mixed currency, unsupported currency, negative/invalid Money, duplicate IDs, duplicate selections, unknown IDs, missing quantities, unsafe quantities, malformed object descriptors, cycles, accessors, and size/depth limits.
- Atomic service update rollback and timestamp stability with live Money values in pricing metadata.
- No pricing mutation from quote calculation.

Type tests and the packed-package consumer test must exercise the public price-plan and quote APIs. The full repository check remains `npm run check`; no CI workflow or package dependency change is in scope.

## Implementation decisions left to the builder

File decomposition, exact service-owned limit values, quote line-item field names, stable validation code names, and precise error messages may be chosen during planning. They must preserve the public contracts, invariants, and acceptance criteria above.
