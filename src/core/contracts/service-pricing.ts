import type { MajikMoney } from "@thezelijah/majik-money";
import type { ServiceAttributeValue } from "../types/service-attributes.js";

export type ServicePricingTimeUnit = "minute" | "hour" | "day" | "week" | "month";
export type ServicePricingTimeRounding = "ceil" | "floor" | "nearest";
export type ServicePricingRecurringInterval = "day" | "week" | "month" | "year";
export type ServicePricingAdjustmentDirection = "discount" | "surcharge";

export interface ServicePriceComponentBase {
  readonly id: string;
  readonly name: string;
}

export interface ServiceFixedPriceComponent extends ServicePriceComponentBase {
  readonly kind: "fixed";
  readonly amount: MajikMoney;
}

export interface ServiceTimePriceComponent extends ServicePriceComponentBase {
  readonly kind: "time";
  readonly unitPrice: MajikMoney;
  readonly unit: ServicePricingTimeUnit;
  readonly increment: number;
  readonly rounding: ServicePricingTimeRounding;
  readonly minimumBillableUnits?: number;
  readonly maximumBillableUnits?: number;
}

export type ServiceUnitPriceComponentKind =
  | "quantity"
  | "session"
  | "booking"
  | "project"
  | "usage"
  | "rental";

export interface ServiceUnitPriceComponent extends ServicePriceComponentBase {
  readonly kind: ServiceUnitPriceComponentKind;
  readonly unitPrice: MajikMoney;
  readonly unit: string;
}

export interface ServiceRecurringPriceComponent extends ServicePriceComponentBase {
  readonly kind: "recurring";
  readonly unitPrice: MajikMoney;
  readonly interval: ServicePricingRecurringInterval;
}

export interface ServiceVolumePriceTier {
  readonly minimumQuantity: number;
  readonly unitPrice: MajikMoney;
}

export interface ServiceGraduatedPriceTier {
  readonly upToQuantity: number | null;
  readonly unitPrice: MajikMoney;
}

export interface ServiceVolumeTieredPriceComponent extends ServicePriceComponentBase {
  readonly kind: "tiered";
  readonly mode: "volume";
  readonly unit: string;
  readonly baseUnitPrice: MajikMoney;
  readonly tiers: readonly ServiceVolumePriceTier[];
}

export interface ServiceGraduatedTieredPriceComponent extends ServicePriceComponentBase {
  readonly kind: "tiered";
  readonly mode: "graduated";
  readonly unit: string;
  readonly tiers: readonly ServiceGraduatedPriceTier[];
}

export type ServiceTieredPriceComponent =
  | ServiceVolumeTieredPriceComponent
  | ServiceGraduatedTieredPriceComponent;

export interface ServiceDepositPriceComponent extends ServicePriceComponentBase {
  readonly kind: "deposit";
  readonly amount: MajikMoney;
  readonly refundable: boolean;
}

export interface ServiceExtensionPriceComponent extends ServicePriceComponentBase {
  readonly kind: "extension";
  readonly extensionKey: string;
  readonly configuration: Readonly<Record<string, ServiceAttributeValue>>;
}

export type ServicePriceComponent =
  | ServiceFixedPriceComponent
  | ServiceTimePriceComponent
  | ServiceUnitPriceComponent
  | ServiceRecurringPriceComponent
  | ServiceTieredPriceComponent
  | ServiceDepositPriceComponent
  | ServiceExtensionPriceComponent;

export interface ServicePricingOption {
  readonly id: string;
  readonly name: string;
  readonly unitPrice: MajikMoney;
  readonly maxQuantity?: number;
}

export interface ServiceFixedPriceAdjustment {
  readonly id: string;
  readonly name: string;
  readonly kind: "fixed";
  readonly direction: ServicePricingAdjustmentDirection;
  readonly amount: MajikMoney;
}

export interface ServicePercentagePriceAdjustment {
  readonly id: string;
  readonly name: string;
  readonly kind: "percentage";
  readonly direction: ServicePricingAdjustmentDirection;
  /** Decimal fraction: 0.10 means ten percent. */
  readonly rate: number;
}

export type ServicePriceAdjustment =
  | ServiceFixedPriceAdjustment
  | ServicePercentagePriceAdjustment;

export interface ServicePricing {
  /** Supported MajikMoney currency code for every amount in this plan. */
  readonly currency: string;
  readonly components: readonly ServicePriceComponent[];
  readonly modules?: readonly ServicePricingOption[];
  readonly addOns?: readonly ServicePricingOption[];
  readonly adjustments?: readonly ServicePriceAdjustment[];
}

export interface ServicePriceAddOnSelection {
  readonly id: string;
  readonly quantity: number;
}

export interface ServicePriceTaxInput {
  readonly id: string;
  readonly name: string;
  /** Explicit tax amount supplied by the application; no tax is inferred. */
  readonly amount: MajikMoney;
}

export interface ServicePriceQuoteInput {
  /** Quantities keyed by variable component ID. */
  readonly quantities?: Readonly<Record<string, number>>;
  readonly selectedModules?: readonly string[];
  readonly addOns?: readonly ServicePriceAddOnSelection[];
  readonly taxes?: readonly ServicePriceTaxInput[];
}

export type ServicePriceLineSource =
  | "component"
  | "module"
  | "add-on"
  | "adjustment"
  | "tax"
  | "deposit";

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

export interface ServicePricingExtensionContext {
  readonly componentId: string;
  readonly quantity: number;
  readonly currency: string;
  readonly configuration: Readonly<Record<string, ServiceAttributeValue>>;
}

export type ServicePricingExtension = (
  context: ServicePricingExtensionContext
) => MajikMoney;

export type ServicePricingExtensionRegistry =
  | ReadonlyMap<string, ServicePricingExtension>
  | Readonly<Record<string, ServicePricingExtension>>;
