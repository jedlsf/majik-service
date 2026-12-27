import type { ServicePricing } from "./service-pricing.js";
import type { ServiceCosting } from "./service-costing.js";
import type { ServiceAvailability } from "./service-availability.js";
import type { ServiceCapacityPlan } from "./service-capacity.js";
import type { ServiceBookingPolicy } from "./service-booking.js";
import type { ServiceUsagePolicy } from "./service-usage.js";
import type { ServiceRentalPolicy } from "./service-rental.js";
import type { MajikSKUCapability } from "@thezelijah/majik-sku/capabilities";
import type {
  MajikSKUBaseMetadata,
  MajikSKUDescription,
  MajikSKUInit,
  MajikSKUSettings,
  MajikSKUUpdate,
  MajikSKUSystemSettings
} from "@thezelijah/majik-sku/majik-sku";
import type {
  ServiceStatus,
  ServiceType,
  ServiceVisibility
} from "../constants/service.js";
import type { ServiceAttributes } from "../types/service-attributes.js";
import type { ServiceId } from "../types/service-id.js";

/** Service-specific metadata layered on MajikSKU's common catalogue metadata. */
/**
 * Service-owned metadata, including typed attributes and optional pricing, costing, availability and operating policies.
 */
export interface ServiceMetadata<
  TType extends string = ServiceType,
  TAttributes extends ServiceAttributes = ServiceAttributes
> extends MajikSKUBaseMetadata<TType> {
  /** Typed, bounded JSON-compatible attributes owned by the service domain. */
  readonly attributes: TAttributes;
  /** Optional declarative price plan; absent for custom-quoted or externally priced services. */
  readonly pricing?: ServicePricing;
  /** Optional declarative cost model; estimates are derived on demand. */
  readonly costing?: ServiceCosting;
  /** Optional time-zone-aware operating schedule and booking constraints. */
  readonly availability?: ServiceAvailability;
  /** Optional service and abstract resource-class capacity limits. */
  readonly capacity?: ServiceCapacityPlan;
  /** Optional policy copied into each new standalone booking. */
  readonly bookingPolicy?: ServiceBookingPolicy;
  /** Optional declarative meters, quota windows, limits and overage policy. */
  readonly usagePolicy?: ServiceUsagePolicy;
  /** Optional rental terms captured by each standalone rental agreement. */
  readonly rentalPolicy?: ServiceRentalPolicy;
}

/** Service settings retain MajikSKU lifecycle and visibility contracts. */
/**
 * Lifecycle, visibility and shared SKU settings for a service.
 */
export type ServiceSettings = MajikSKUSettings<
  ServiceStatus,
  ServiceVisibility
>;

/** Initialization contract for a concrete MajikService instance. */
/**
 * Complete constructor input for creating a validated MajikService instance.
 */
export interface MajikServiceInit<
  TType extends string = ServiceType,
  TId extends ServiceId = ServiceId,
  TAttributes extends ServiceAttributes = ServiceAttributes,
  TCapability extends MajikSKUCapability = MajikSKUCapability
> extends MajikSKUInit<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  > {
  /** Runtime capabilities; deliberately excluded from service JSON. */
  readonly capabilities?: readonly TCapability[];
}

/** Shallow update contract following MajikSKU update semantics. */
/**
 * Supported partial update fields for an existing MajikService instance.
 */
export interface MajikServiceUpdate<
  TType extends string = ServiceType,
  TAttributes extends ServiceAttributes = ServiceAttributes
> extends MajikSKUUpdate<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings
  > {}

/** Compact input accepted by the service factory. IDs remain caller-owned. */
/**
 * Convenience input accepted by the MajikService factory; shared fields receive documented defaults.
 */
export interface CreateMajikServiceInput<
  TType extends string = string,
  TId extends ServiceId = ServiceId,
  TAttributes extends ServiceAttributes = ServiceAttributes,
  TCapability extends MajikSKUCapability = MajikSKUCapability
> {
  readonly id: TId;
  readonly name: string;
  readonly category: string;
  readonly type: TType;
  readonly attributes?: TAttributes;
  readonly pricing?: ServicePricing;
  readonly costing?: ServiceCosting;
  readonly availability?: ServiceAvailability;
  readonly capacity?: ServiceCapacityPlan;
  readonly bookingPolicy?: ServiceBookingPolicy;
  readonly usagePolicy?: ServiceUsagePolicy;
  readonly rentalPolicy?: ServiceRentalPolicy;
  readonly sku?: string;
  readonly description?: string | MajikSKUDescription;
  readonly photos?: readonly string[];
  readonly status?: ServiceStatus;
  readonly visibility?: ServiceVisibility;
  readonly system?: MajikSKUSystemSettings;
  readonly slug?: string;
  readonly timestamp?: string;
  readonly last_update?: string;
  /** Runtime-only capabilities; never included in metadata or JSON. */
  readonly capabilities?: readonly TCapability[];
}
