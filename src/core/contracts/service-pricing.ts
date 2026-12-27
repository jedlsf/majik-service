import type { MajikMoney } from "@thezelijah/majik-money";
import type { ServiceAttributeValue } from "../types/service-attributes.js";

/**
 * Time units accepted by time-based service price components.
 */
export type ServicePricingTimeUnit = "minute" | "hour" | "day" | "week" | "month";
/**
 * Rounding rules for converting measured time into billable increments.
 */
export type ServicePricingTimeRounding = "ceil" | "floor" | "nearest";
/**
 * Calendar intervals accepted by recurring price components.
 */
export type ServicePricingRecurringInterval = "day" | "week" | "month" | "year";
/**
 * Whether a pricing adjustment reduces or increases the service subtotal.
 */
export type ServicePricingAdjustmentDirection = "discount" | "surcharge";

/**
 * Fields shared by every service price component.
 */
export interface ServicePriceComponentBase {
  readonly id: string;
  readonly name: string;
}

/**
 * A fixed charge applied once when the service is quoted.
 */
export interface ServiceFixedPriceComponent extends ServicePriceComponentBase {
  readonly kind: "fixed";
  readonly amount: MajikMoney;
}

/**
 * A duration-based charge with an explicit unit, increment and rounding rule.
 */
export interface ServiceTimePriceComponent extends ServicePriceComponentBase {
  readonly kind: "time";
  readonly unitPrice: MajikMoney;
  readonly unit: ServicePricingTimeUnit;
  readonly increment: number;
  readonly rounding: ServicePricingTimeRounding;
  readonly minimumBillableUnits?: number;
  readonly maximumBillableUnits?: number;
}

/**
 * Kinds of quantity-based service charges that use a unit price.
 */
export type ServiceUnitPriceComponentKind =
  | "quantity"
  | "session"
  | "booking"
  | "project"
  | "usage"
  | "rental";

/**
 * A charge calculated by multiplying a unit price by a supplied quantity.
 */
export interface ServiceUnitPriceComponent extends ServicePriceComponentBase {
  readonly kind: ServiceUnitPriceComponentKind;
  readonly unitPrice: MajikMoney;
  readonly unit: string;
}

/**
 * A recurring charge calculated for a positive number of billing periods.
 */
export interface ServiceRecurringPriceComponent extends ServicePriceComponentBase {
  readonly kind: "recurring";
  readonly unitPrice: MajikMoney;
  readonly interval: ServicePricingRecurringInterval;
}

/**
 * One threshold and unit rate in a volume-pricing schedule.
 */
export interface ServiceVolumePriceTier {
  readonly minimumQuantity: number;
  readonly unitPrice: MajikMoney;
}

/**
 * One quantity band and unit rate in a graduated-pricing schedule.
 */
export interface ServiceGraduatedPriceTier {
  readonly upToQuantity: number | null;
  readonly unitPrice: MajikMoney;
}

/**
 * A tiered component that applies the highest matching rate to all units.
 */
export interface ServiceVolumeTieredPriceComponent extends ServicePriceComponentBase {
  readonly kind: "tiered";
  readonly mode: "volume";
  readonly unit: string;
  readonly baseUnitPrice: MajikMoney;
  readonly tiers: readonly ServiceVolumePriceTier[];
}

/**
 * A tiered component that applies each rate only to units inside its band.
 */
export interface ServiceGraduatedTieredPriceComponent extends ServicePriceComponentBase {
  readonly kind: "tiered";
  readonly mode: "graduated";
  readonly unit: string;
  readonly tiers: readonly ServiceGraduatedPriceTier[];
}

/**
 * Union of the supported volume and graduated tier-pricing components.
 */
export type ServiceTieredPriceComponent =
  | ServiceVolumeTieredPriceComponent
  | ServiceGraduatedTieredPriceComponent;

/**
 * A fixed deposit reported separately from service charges and taxes.
 */
export interface ServiceDepositPriceComponent extends ServicePriceComponentBase {
  readonly kind: "deposit";
  readonly amount: MajikMoney;
  readonly refundable: boolean;
}

/**
 * A declarative extension charge whose calculation callback is supplied at quote time.
 */
export interface ServiceExtensionPriceComponent extends ServicePriceComponentBase {
  readonly kind: "extension";
  readonly extensionKey: string;
  readonly configuration: Readonly<Record<string, ServiceAttributeValue>>;
}

/**
 * Discriminated union of the supported fixed, time, unit, recurring, tiered, deposit and extension charges.
 */
export type ServicePriceComponent =
  | ServiceFixedPriceComponent
  | ServiceTimePriceComponent
  | ServiceUnitPriceComponent
  | ServiceRecurringPriceComponent
  | ServiceTieredPriceComponent
  | ServiceDepositPriceComponent
  | ServiceExtensionPriceComponent;

/**
 * A selectable pricing module or add-on with a stable identifier and unit price.
 */
export interface ServicePricingOption {
  readonly id: string;
  readonly name: string;
  readonly unitPrice: MajikMoney;
  readonly maxQuantity?: number;
}

/**
 * A fixed-amount discount or surcharge applied to a quote.
 */
export interface ServiceFixedPriceAdjustment {
  readonly id: string;
  readonly name: string;
  readonly kind: "fixed";
  readonly direction: ServicePricingAdjustmentDirection;
  readonly amount: MajikMoney;
}

/**
 * A percentage discount or surcharge applied to the pre-adjustment subtotal.
 */
export interface ServicePercentagePriceAdjustment {
  readonly id: string;
  readonly name: string;
  readonly kind: "percentage";
  readonly direction: ServicePricingAdjustmentDirection;
  /** Decimal fraction: 0.10 means ten percent. */
  readonly rate: number;
}

/**
 * Union of fixed and percentage pricing adjustments.
 */
export type ServicePriceAdjustment =
  | ServiceFixedPriceAdjustment
  | ServicePercentagePriceAdjustment;

/**
 * Complete declarative price plan for one service, expressed in a single currency.
 */
export interface ServicePricing {
  /** Supported MajikMoney currency code for every amount in this plan. */
  readonly currency: string;
  readonly components: readonly ServicePriceComponent[];
  readonly modules?: readonly ServicePricingOption[];
  readonly addOns?: readonly ServicePricingOption[];
  readonly adjustments?: readonly ServicePriceAdjustment[];
}

/**
 * A selected add-on and its requested quantity for one quote.
 */
export interface ServicePriceAddOnSelection {
  readonly id: string;
  readonly quantity: number;
}

/**
 * An explicit tax amount supplied by the calling application for a quote.
 */
export interface ServicePriceTaxInput {
  readonly id: string;
  readonly name: string;
  /** Explicit tax amount supplied by the application; no tax is inferred. */
  readonly amount: MajikMoney;
}

/**
 * Quantities, selections and explicit tax amounts used to calculate a service quote.
 */
export interface ServicePriceQuoteInput {
  /** Quantities keyed by variable component ID. */
  readonly quantities?: Readonly<Record<string, number>>;
  readonly selectedModules?: readonly string[];
  readonly addOns?: readonly ServicePriceAddOnSelection[];
  readonly taxes?: readonly ServicePriceTaxInput[];
}

/**
 * Origin category for a calculated quote line.
 */
export type ServicePriceLineSource =
  | "component"
  | "module"
  | "add-on"
  | "adjustment"
  | "tax"
  | "deposit";

/**
 * One detached line in a calculated service quote.
 */
export interface ServicePriceQuoteLine {
  readonly id: string;
  readonly name: string;
  readonly source: ServicePriceLineSource;
  readonly kind: string;
  readonly quantity?: number;
  readonly billableQuantity?: number;
  readonly unit?: string;
  readonly unitPrice?: MajikMoney;
  readonly amount: MajikMoney;
  readonly direction?: ServicePricingAdjustmentDirection;
  readonly refundable?: boolean;
}

/**
 * Calculated service quote with ordered lines and reconciled subtotal, adjustment, tax and deposit totals.
 */
export interface ServicePriceQuote {
  readonly currency: string;
  readonly lines: readonly ServicePriceQuoteLine[];
  readonly serviceSubtotal: MajikMoney;
  readonly discountTotal: MajikMoney;
  readonly surchargeTotal: MajikMoney;
  readonly serviceTotal: MajikMoney;
  readonly taxTotal: MajikMoney;
  readonly depositTotal: MajikMoney;
  readonly refundableDepositTotal: MajikMoney;
  readonly nonRefundableDepositTotal: MajikMoney;
  readonly total: MajikMoney;
}

/**
 * Read-only values passed to a custom pricing extension when its component is quoted.
 */
export interface ServicePricingExtensionContext {
  readonly componentId: string;
  readonly quantity: number;
  readonly currency: string;
  readonly configuration: Readonly<Record<string, ServiceAttributeValue>>;
}

/**
 * Runtime callback that calculates a non-negative MajikMoney amount for an extension component.
 */
export type ServicePricingExtension = (
  context: ServicePricingExtensionContext
) => MajikMoney;

/**
 * Map or record of runtime pricing callbacks keyed by extension identifier.
 */
export type ServicePricingExtensionRegistry =
  | ReadonlyMap<string, ServicePricingExtension>
  | Readonly<Record<string, ServicePricingExtension>>;
