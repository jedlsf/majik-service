import {
  isNonEmptyString,
  isPlainRecord,
  isWithinCharacterLimit,
  MAJIK_SKU_SECURITY_LIMITS,
  slugify
} from "@thezelijah/majik-sku";
import {
  MajikSKU,
  MajikSKUValidationResult
} from "@thezelijah/majik-sku/majik-sku";
import type {
  MajikSKUInit,
  MajikSKUBaseJSON
} from "@thezelijah/majik-sku/majik-sku";
import {
  MajikSKUCapabilityRegistry
} from "@thezelijah/majik-sku/capabilities";
import type {
  MajikSKUCapability
} from "@thezelijah/majik-sku/capabilities";
import type { ServiceType } from "./constants/service.js";
import { MAJIK_SERVICE_SCHEMA_VERSION } from "./constants/service-protocol.js";
import {
  MAJIK_SERVICE_LIMITS
} from "./constants/service.js";
import type {
  MajikServiceInit,
  MajikServiceUpdate,
  ServiceMetadata,
  ServiceSettings
} from "./contracts/service-domain.js";
import type { ServiceAttributes } from "./types/service-attributes.js";
import type { ServiceId } from "./types/service-id.js";
import { assertServiceId } from "./types/service-id.js";
import { cloneServiceData } from "./utils/service-data.js";
import {
  cloneServiceMoneyData,
  createServiceMoneyProjection
} from "./utils/service-money-data.js";
import { normalizeServicePricing, quoteServicePricing } from "./pricing/index.js";
import type {
  ServicePriceQuote,
  ServicePriceQuoteInput,
  ServicePricing,
  ServicePricingExtensionRegistry
} from "./contracts/service-pricing.js";
import { validateMajikService } from "./validation/service-validation.js";
import {
  normalizeServiceCosting,
  estimateServiceCosting,
  calculateServiceUnitEconomics
} from "./costing/index.js";
import type {
  ServiceCosting,
  ServiceCostEstimate,
  ServiceCostEstimateInput,
  ServiceUnitEconomics,
  ServiceUnitEconomicsInput
} from "./contracts/service-costing.js";
import { normalizeServiceAvailability, evaluateServiceAvailability } from "./availability/index.js";
import { normalizeServiceCapacity, evaluateServiceCapacity } from "./capacity/index.js";
import type {
  ServiceAvailability,
  ServiceAvailabilityEvaluation,
  ServiceAvailabilityEvaluationInput
} from "./contracts/service-availability.js";
import type { ServiceCapacityPlan } from "./contracts/service-capacity.js";
import type { ServiceBookingPolicy, CreateServiceBookingInput } from "./contracts/service-booking.js";
import { createServiceBooking } from "./booking/service-booking.js";
import type { ServiceBooking } from "./booking/service-booking.js";
import { normalizeServiceBookingPolicy } from "./booking/booking-policy.js";
import type { ServiceUsagePolicy } from "./contracts/service-usage.js";
import { normalizeServiceUsagePolicy } from "./usage/service-usage-policy.js";
import type { ServiceRentalPolicy, CreateServiceRentalAgreementInput } from "./contracts/service-rental.js";
import { normalizeServiceRentalPolicy } from "./rental/rental-policy.js";
import { createServiceRentalAgreement } from "./rental/service-rental-agreement.js";
import type { ServiceRentalAgreement } from "./rental/service-rental-agreement.js";
import {
  createStandaloneServiceDemandForecast,
  createStandaloneServiceSupplyPlan,
  evaluateServicePlanning
} from "./planning/index.js";
import type {
  ServiceDemandForecast,
  ServiceDemandForecastInput,
  ServicePlanningEvaluation,
  ServiceSupplyPlan,
  ServiceSupplyPlanInput
} from "./contracts/service-planning.js";
import { projectServiceFinancials } from "./finance/service-financial-projection.js";
import type {
  ServiceFinancialProjection,
  ServiceFinancialProjectionInput
} from "./contracts/service-financial.js";

const INIT_FIELDS = new Set([
  "id",
  "name",
  "slug",
  "timestamp",
  "last_update",
  "metadata",
  "settings",
  "capabilities"
]);

interface ServiceInitSnapshot<
  TType extends string,
  TId extends ServiceId,
  TAttributes extends ServiceAttributes
> {
  readonly skuInit: MajikSKUInit<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  >;
  readonly metadata: ServiceMetadata<TType, TAttributes>;
  readonly capabilities: unknown;
}

function isPlainInputRecord(value: unknown): value is Record<string, unknown> {
  try {
    return isPlainRecord(value);
  } catch {
    return false;
  }
}

function readOwnDataProperty(
  record: object,
  key: string
): { readonly present: boolean; readonly value: unknown } {
  let descriptor: PropertyDescriptor | undefined;
  try {
    descriptor = Object.getOwnPropertyDescriptor(record, key);
  } catch {
    throw new TypeError("init." + key + " cannot be inspected safely.");
  }
  if (descriptor === undefined) return { present: false, value: undefined };
  if (!descriptor.enumerable || !("value" in descriptor)) {
    throw new TypeError("init." + key + " must be an enumerable own data property.");
  }
  return { present: true, value: descriptor.value };
}

function snapshotServiceInit<
  TType extends string,
  TId extends ServiceId,
  TAttributes extends ServiceAttributes,
  TCapability extends MajikSKUCapability
>(
  init: MajikServiceInit<TType, TId, TAttributes, TCapability>
): ServiceInitSnapshot<TType, TId, TAttributes> {
  if (!isPlainInputRecord(init)) {
    throw new TypeError("MajikService init must be a plain object.");
  }

  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(init);
  } catch {
    throw new TypeError("MajikService init contains unreadable properties.");
  }

  for (const key of keys) {
    if (typeof key !== "string" || !INIT_FIELDS.has(key)) {
      throw new TypeError("MajikService init contains an unsupported field: " + String(key) + ".");
    }
  }

  const id = readOwnDataProperty(init, "id");
  const name = readOwnDataProperty(init, "name");
  const metadata = readOwnDataProperty(init, "metadata");
  const settings = readOwnDataProperty(init, "settings");
  if (!id.present || !name.present || !metadata.present || !settings.present) {
    throw new TypeError("MajikService init requires id, name, metadata and settings.");
  }

  const slug = readOwnDataProperty(init, "slug");
  const timestamp = readOwnDataProperty(init, "timestamp");
  const lastUpdate = readOwnDataProperty(init, "last_update");
  const capabilities = readOwnDataProperty(init, "capabilities");

  const metadataSnapshot = cloneServiceMoneyData(
    metadata.value,
    "init.metadata"
  ) as ServiceMetadata<TType, TAttributes>;
  const metadataProjection = createServiceMoneyProjection(
    metadataSnapshot,
    "init.metadata"
  ) as ServiceMetadata<TType, TAttributes>;

  const skuInit: MajikSKUInit<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  > = {
    id: assertServiceId(id.value) as TId,
    name: name.value as string,
    metadata: metadataProjection,
    settings: cloneServiceData(
      settings.value,
      "init.settings"
    ) as ServiceSettings,
    ...(slug.present ? { slug: cloneServiceData(slug.value, "init.slug") as string } : {}),
    ...(timestamp.present ? { timestamp: cloneServiceData(timestamp.value, "init.timestamp") as string } : {}),
    ...(lastUpdate.present ? { last_update: cloneServiceData(lastUpdate.value, "init.last_update") as string } : {})
  };

  return {
    skuInit,
    metadata: metadataSnapshot,
    capabilities: capabilities.value
  };
}

function readBoundedCapabilities<TCapability extends MajikSKUCapability>(
  value: unknown
): readonly TCapability[] {
  let array = false;
  try {
    array = Array.isArray(value);
  } catch {
    throw new TypeError("init.capabilities cannot be inspected safely.");
  }
  if (!array) throw new TypeError("init.capabilities must be an array.");
  const capabilityArray = value as unknown[];

  let keys: PropertyKey[];
  let lengthDescriptor: PropertyDescriptor | undefined;
  try {
    keys = Reflect.ownKeys(capabilityArray);
    lengthDescriptor = Object.getOwnPropertyDescriptor(capabilityArray, "length");
  } catch {
    throw new TypeError("init.capabilities contains unreadable properties.");
  }

  const length: unknown = lengthDescriptor?.value;
  if (
    typeof length !== "number" ||
    !Number.isSafeInteger(length) ||
    length < 0 ||
    length > MAJIK_SERVICE_LIMITS.capabilities
  ) {
    throw new RangeError(
      "init.capabilities must not contain more than " +
        MAJIK_SERVICE_LIMITS.capabilities +
        " entries."
    );
  }
  if (keys.length !== length + 1) {
    throw new TypeError("init.capabilities must be a dense array without extra properties.");
  }

  const entries: TCapability[] = [];
  for (let index = 0; index < length; index += 1) {
    let descriptor: PropertyDescriptor | undefined;
    try {
      descriptor = Object.getOwnPropertyDescriptor(capabilityArray, String(index));
    } catch {
      throw new TypeError("init.capabilities[" + index + "] cannot be inspected safely.");
    }
    if (
      descriptor === undefined ||
      !descriptor.enumerable ||
      !("value" in descriptor)
    ) {
      throw new TypeError(
        "init.capabilities[" + index + "] must be an enumerable own data property."
      );
    }
    entries.push(descriptor.value as TCapability);
  }

  return entries;
}

function mergeServiceData<TRecord extends object>(
  current: TRecord,
  patch: unknown,
  field: string
): TRecord {
  if (!isPlainInputRecord(current) || !isPlainInputRecord(patch)) {
    throw new TypeError(field + " must be a plain object.");
  }
  const merged: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  const copy = (source: object): void => {
    let keys: PropertyKey[];
    try {
      keys = Reflect.ownKeys(source);
    } catch {
      throw new TypeError(field + " contains unreadable properties.");
    }
    if (keys.length > MAJIK_SKU_SECURITY_LIMITS.objectProperties) {
      throw new TypeError(field + " exceeds the maximum property count.");
    }
    for (const key of keys) {
      if (typeof key !== "string") throw new TypeError(field + " cannot contain symbol properties.");
      const descriptor = Object.getOwnPropertyDescriptor(source, key);
      if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
        throw new TypeError(field + "." + key + " must be an enumerable own data property.");
      }
      Object.defineProperty(merged, key, {
        value: descriptor.value,
        enumerable: true,
        configurable: true,
        writable: true
      });
    }
  };
  copy(current);
  copy(patch);
  return merged as TRecord;
}

function protectImmutableInstanceField(instance: object, key: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(instance, key);
  if (descriptor === undefined || !("value" in descriptor)) {
    throw new TypeError(key + " must be initialized as an own data property.");
  }
  Object.defineProperty(instance, key, {
    value: descriptor.value,
    enumerable: descriptor.enumerable ?? false,
    configurable: false,
    writable: false
  });
}

/**
 * Service-domain extension of MajikSKU.
 *
 * MajikSKU owns common identity, catalogue metadata, lifecycle, restrictions,
 * validated updates and the base JSON envelope. MajikService adds extensible
 * service classification, typed JSON attributes and runtime-only capabilities.
 */
export class MajikService<
  TType extends string = ServiceType,
  TId extends ServiceId = ServiceId,
  TAttributes extends ServiceAttributes = ServiceAttributes,
  TCapability extends MajikSKUCapability = MajikSKUCapability
> extends MajikSKU<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  > {
  /** Runtime discriminator identifying this instance as a MajikService. */
  override readonly __type = "MajikService" as const;

  /** Runtime-only capability registry; never included in serialized service data. */
  declare readonly capabilities: MajikSKUCapabilityRegistry<TCapability>;

  /**
   * Create a service from complete service metadata and settings.
   * IDs and capability keys are supplied by the caller.
   */
  constructor(
    init: MajikServiceInit<TType, TId, TAttributes, TCapability>
  ) {
    if (new.target !== MajikService) {
      throw new TypeError("MajikService does not support subclassing.");
    }
    const snapshot = snapshotServiceInit(init);
    super(snapshot.skuInit);
    this.metadata = snapshot.metadata;

    const registry = new MajikSKUCapabilityRegistry<TCapability>();
    Object.defineProperty(this, "capabilities", {
      value: registry,
      enumerable: true,
      configurable: false,
      writable: false
    });

    for (const field of ["id", "timestamp", "__type", "__object"] as const) {
      protectImmutableInstanceField(this, field);
    }

    if (snapshot.capabilities !== undefined) {
      const capabilities = readBoundedCapabilities<TCapability>(snapshot.capabilities);
      for (const capability of capabilities) registry.register(capability);
    }

    this.assertValid();
    Object.preventExtensions(this);
  }

  /**
   * Preserve the inherited shallow-merge contract while detaching candidate
   * data before MajikSKU performs complete validation and atomic rollback.
   */
  override update(
    update: MajikServiceUpdate<TType, TAttributes>
  ): this {
    if (!isPlainInputRecord(update)) {
      throw new TypeError("update must be a plain object.");
    }

    let keys: PropertyKey[];
    try {
      keys = Reflect.ownKeys(update);
    } catch {
      throw new TypeError("update contains unreadable properties.");
    }
    const allowed = new Set(["name", "slug", "metadata", "settings"]);
    for (const key of keys) {
      if (typeof key !== "string" || !allowed.has(key)) {
        throw new TypeError("update contains an unsupported field: " + String(key) + ".");
      }
      const descriptor = Object.getOwnPropertyDescriptor(update, key);
      if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
        throw new TypeError("update." + key + " must be an enumerable own data property.");
      }
    }
    if (keys.length === 0) return this;

    const snapshot = cloneServiceMoneyData(update, "service update");
    const hasName = Object.prototype.hasOwnProperty.call(snapshot, "name");
    const hasSlug = Object.prototype.hasOwnProperty.call(snapshot, "slug");
    const hasMetadata = Object.prototype.hasOwnProperty.call(snapshot, "metadata");
    const hasSettings = Object.prototype.hasOwnProperty.call(snapshot, "settings");

    const nameValue: unknown = hasName ? snapshot.name : this.name;
    if (
      typeof nameValue !== "string" ||
      !isNonEmptyString(nameValue) ||
      !isWithinCharacterLimit(nameValue, MAJIK_SKU_SECURITY_LIMITS.nameLength)
    ) {
      throw new TypeError("name must be a non-empty string within the configured length limit.");
    }
    const nextName = nameValue.trim();

    const slugValue: unknown = hasSlug ? snapshot.slug : this.slug;
    if (
      hasSlug &&
      (
        typeof slugValue !== "string" ||
        !isNonEmptyString(slugValue) ||
        !isWithinCharacterLimit(slugValue, MAJIK_SKU_SECURITY_LIMITS.slugLength)
      )
    ) {
      throw new TypeError("slug must be a non-empty string within the configured length limit.");
    }
    const nextSlug = hasSlug
      ? (slugValue as string).trim()
      : hasName
        ? slugify(nextName)
        : this.slug;

    const nextMetadata = hasMetadata
      ? mergeServiceData(this.metadata, snapshot.metadata, "metadata")
      : this.metadata;
    const nextSettings = hasSettings
      ? mergeServiceData(this.settings, snapshot.settings, "settings")
      : this.settings;

    const previousName = this.name;
    const previousSlug = this.slug;
    const previousMetadata = this.metadata;
    const previousSettings = this.settings;

    this.name = nextName;
    this.slug = nextSlug;
    this.metadata = nextMetadata;
    this.settings = nextSettings;

    try {
      this.assertValid();
    } catch (error) {
      this.name = previousName;
      this.slug = previousSlug;
      this.metadata = previousMetadata;
      this.settings = previousSettings;
      throw error;
    }

    this.updateTimestamp();
    return this;
  }

  /** Compose inherited SKU validation against a Money DTO projection with service-specific rules. */
  override validateSelf(): MajikSKUValidationResult {
    const actualMetadata = this.metadata;
    let baseResult: MajikSKUValidationResult;
    try {
      this.metadata = createServiceMoneyProjection(
        actualMetadata,
        "MajikSKU service metadata"
      ) as ServiceMetadata<TType, TAttributes>;
      try {
        baseResult = super.validateSelf();
      } finally {
        this.metadata = actualMetadata;
      }
    } catch {
      this.metadata = actualMetadata;
      baseResult = super.validateSelf();
    }

    return MajikSKUValidationResult.combine(
      baseResult,
      validateMajikService(actualMetadata, this.settings)
    );
  }

  /** Replace typed JSON attributes with a detached, validated snapshot. */
  setAttributes(attributes: TAttributes): this {
    const snapshot = cloneServiceData(attributes, "metadata.attributes");
    return this.update({
      metadata: { attributes: snapshot } as Partial<ServiceMetadata<TType, TAttributes>>
    });
  }

  /** Replace and validate the complete declarative price plan atomically. */
  setPricing(pricing: ServicePricing): this {
    const normalized = normalizeServicePricing(pricing);
    return this.update({
      metadata: { pricing: normalized } as Partial<ServiceMetadata<TType, TAttributes>>
    });
  }

  /** Replace and validate the complete declarative cost plan atomically. */
  setCosting(costing: ServiceCosting): this {
    const normalized = normalizeServiceCosting(costing);
    return this.update({
      metadata: { costing: normalized } as Partial<ServiceMetadata<TType, TAttributes>>
    });
  }

  /** Calculate a fresh aggregate cost estimate from the current service cost plan. */
  getCostEstimate(input: ServiceCostEstimateInput): ServiceCostEstimate {
    this.assertValid();
    const costing = this.metadata.costing;
    if (costing === undefined) {
      throw new RangeError("This service does not have a configured costing plan.");
    }
    return estimateServiceCosting(costing, input);
  }

  /** Calculate cost and unit economics for the same aggregate service scope. */
  getUnitEconomics(input: ServiceUnitEconomicsInput): ServiceUnitEconomics {
    const snapshot = cloneServiceMoneyData(input, "unit economics input");
    const estimate = this.getCostEstimate(snapshot.costInput);
    return calculateServiceUnitEconomics(estimate, snapshot.revenue, snapshot.units);
  }

  /** Calculate a fresh quote from the current service price plan. */
  getPriceQuote(
    input: ServicePriceQuoteInput,
    extensions?: ServicePricingExtensionRegistry
  ): ServicePriceQuote {
    this.assertValid();
    const pricing = this.metadata.pricing;
    if (pricing === undefined) {
      throw new RangeError("This service does not have a configured price plan.");
    }
    return quoteServicePricing(pricing, input, extensions);
  }

  /** Replace and validate the complete availability policy atomically. */
  setAvailability(availability: ServiceAvailability): this {
    const normalized = normalizeServiceAvailability(availability);
    return this.update({
      metadata: { availability: normalized } as Partial<ServiceMetadata<TType, TAttributes>>
    });
  }

  /** Replace and validate the complete capacity plan atomically. */
  setCapacity(capacity: ServiceCapacityPlan): this {
    const normalized = normalizeServiceCapacity(capacity);
    return this.update({
      metadata: { capacity: normalized } as Partial<ServiceMetadata<TType, TAttributes>>
    });
  }

  /** Evaluate the current schedule and capacity against caller-supplied occupancy snapshots. */
  evaluateAvailability(
    input: ServiceAvailabilityEvaluationInput
  ): ServiceAvailabilityEvaluation {
    this.assertValid();
    const availability = this.metadata.availability;
    if (availability === undefined) {
      throw new RangeError("This service does not have a configured availability policy.");
    }
    return evaluateServiceAvailability(availability, this.metadata.capacity, input);
  }

  /** Replace the booking policy captured by subsequently created bookings. */
  setBookingPolicy(policy: ServiceBookingPolicy): this {
    const normalized = normalizeServiceBookingPolicy(policy);
    return this.update({
      metadata: { bookingPolicy: normalized } as Partial<ServiceMetadata<TType, TAttributes>>
    });
  }

  /** Replace the service usage meters and quota rules atomically. */
  setUsagePolicy(policy: ServiceUsagePolicy): this {
    const normalized = normalizeServiceUsagePolicy(policy);
    return this.update({
      metadata: { usagePolicy: normalized } as Partial<ServiceMetadata<TType, TAttributes>>
    });
  }

  /** Replace the complete rental policy captured by subsequently created agreements. */
  setRentalPolicy(policy: ServiceRentalPolicy): this {
    const normalized = normalizeServiceRentalPolicy(policy);
    return this.update({
      metadata: { rentalPolicy: normalized } as Partial<ServiceMetadata<TType, TAttributes>>
    });
  }

  /** Create a standalone rental agreement tied to this service and its current policy. */
  createRentalAgreement(input: CreateServiceRentalAgreementInput): ServiceRentalAgreement {
    return createServiceRentalAgreement(this, input);
  }

  /** Create a standalone demand forecast explicitly bound to this service. */
  createDemandForecast(
    input: Omit<ServiceDemandForecastInput, "serviceId">
  ): ServiceDemandForecast {
    this.assertValid();
    const snapshot = cloneServiceData(input, "demand forecast input") as Omit<
      ServiceDemandForecastInput,
      "serviceId"
    >;
    if (Object.prototype.hasOwnProperty.call(snapshot, "serviceId")) {
      throw new TypeError("demand forecast input must not supply serviceId.");
    }
    return createStandaloneServiceDemandForecast({
      ...snapshot,
      serviceId: this.id
    }, this.metadata.usagePolicy);
  }

  /** Create a standalone supply/capacity plan explicitly bound to this service. */
  createSupplyPlan(
    input: Omit<ServiceSupplyPlanInput, "serviceId">
  ): ServiceSupplyPlan {
    this.assertValid();
    const snapshot = cloneServiceData(input, "supply plan input") as Omit<
      ServiceSupplyPlanInput,
      "serviceId"
    >;
    if (Object.prototype.hasOwnProperty.call(snapshot, "serviceId")) {
      throw new TypeError("supply plan input must not supply serviceId.");
    }
    return createStandaloneServiceSupplyPlan({
      ...snapshot,
      serviceId: this.id
    }, this.metadata.usagePolicy);
  }

  /** Compare a forecast and supply plan owned by this service. */
  evaluatePlanning(
    forecast: ServiceDemandForecast,
    supplyPlan: ServiceSupplyPlan
  ): ServicePlanningEvaluation {
    this.assertValid();
    if (forecast.serviceId !== this.id || supplyPlan.serviceId !== this.id) {
      throw new RangeError("planning inputs must reference this service.");
    }
    return evaluateServicePlanning(forecast, supplyPlan, this.metadata.usagePolicy);
  }

  /**
   * Build an on-demand financial projection from matching demand and supply
   * plans, the current pricing/costing policies and caller-supplied period inputs.
   */
  projectFinancials(
    input: ServiceFinancialProjectionInput,
    extensions?: ServicePricingExtensionRegistry
  ): ServiceFinancialProjection {
    this.assertValid();
    const pricing = this.metadata.pricing;
    if (pricing === undefined) {
      throw new RangeError("This service does not have a configured price plan.");
    }
    const costing = this.metadata.costing;
    if (costing === undefined) {
      throw new RangeError("This service does not have a configured costing plan.");
    }
    const snapshot = cloneServiceMoneyData(input, "financial projection input");
    if (
      snapshot.demandForecast?.serviceId !== this.id ||
      snapshot.supplyPlan?.serviceId !== this.id
    ) {
      throw new RangeError("financial projection inputs must reference this service.");
    }
    return projectServiceFinancials(
      pricing,
      costing,
      snapshot,
      this.metadata.usagePolicy,
      extensions
    );
  }

  /**
   * Create a standalone booking tied to this service. When availability or
   * capacity is configured, an explicit occupancy/resource snapshot is mandatory.
   */
  createBooking(input: CreateServiceBookingInput): ServiceBooking {
    this.assertValid();
    const allowedFields = new Set([
      "id", "schedule", "participantCount", "participants", "resources",
      "pricingSnapshot", "status", "createdAt", "updatedAt", "holdExpiresAt",
      "confirmedAt", "cancelledAt", "completedAt", "expiredAt",
      "cancellationReason", "availabilitySnapshot"
    ]);
    let inputKeys: PropertyKey[];
    try {
      inputKeys = Reflect.ownKeys(input);
    } catch {
      throw new TypeError("booking input cannot be inspected safely.");
    }
    for (const key of inputKeys) {
      if (typeof key !== "string" || !allowedFields.has(key)) {
        throw new TypeError(
          "booking input contains an unsupported field: " +
            (typeof key === "string" ? key : "symbol") +
            "."
        );
      }
    }

    const requiresAvailabilitySnapshot =
      this.metadata.availability !== undefined ||
      this.metadata.capacity !== undefined;
    if (requiresAvailabilitySnapshot) {
      let availabilitySnapshotDescriptor: PropertyDescriptor | undefined;
      try {
        availabilitySnapshotDescriptor = Object.getOwnPropertyDescriptor(
          input,
          "availabilitySnapshot"
        );
      } catch {
        throw new TypeError("booking input cannot be inspected safely.");
      }
      if (
        availabilitySnapshotDescriptor === undefined ||
        ("value" in availabilitySnapshotDescriptor &&
          availabilitySnapshotDescriptor.value === undefined)
      ) {
        throw new TypeError(
          "availabilitySnapshot is required when this service has availability or capacity configured."
        );
      }
    }
    const snapshot = cloneServiceMoneyData(input, "booking input");
    for (const key of Object.keys(snapshot)) {
      if (!allowedFields.has(key)) {
        throw new TypeError("booking input contains an unsupported field: " + key + ".");
      }
    }
    const { availabilitySnapshot, ...bookingInput } = snapshot;
    const booking = createServiceBooking({
      ...bookingInput,
      serviceId: this.id,
      ...(this.metadata.bookingPolicy === undefined
        ? {}
        : { policySnapshot: this.metadata.bookingPolicy })
    });

    if (
      this.metadata.availability !== undefined ||
      this.metadata.capacity !== undefined
    ) {
      if (availabilitySnapshot === undefined) {
        throw new TypeError(
          "availabilitySnapshot is required when this service has availability or capacity configured."
        );
      }
      if (
        this.metadata.availability !== undefined &&
        booking.schedule.timeZone !== this.metadata.availability.timeZone
      ) {
        throw new RangeError("booking.schedule.timeZone must match the service availability time zone.");
      }

      const evaluationInput = {
        startAt: booking.schedule.startAt,
        endAt: booking.schedule.endAt,
        units: booking.participantCount,
        occupancies: availabilitySnapshot.occupancies,
        ...(availabilitySnapshot.resourceCapacities === undefined
          ? {}
          : { resourceCapacities: availabilitySnapshot.resourceCapacities })
      };
      const evaluation = this.metadata.availability === undefined
        ? evaluateServiceCapacity(this.metadata.capacity, evaluationInput)
        : this.evaluateAvailability({
            ...evaluationInput,
            asOf: booking.createdAt
          });

      if (!evaluation.available) {
        throw new RangeError(
          "Booking is unavailable: " +
            evaluation.issues.map((issue) => issue.message).join(" ")
        );
      }
    } else if (availabilitySnapshot !== undefined) {
      throw new TypeError("availabilitySnapshot is only accepted when service availability or capacity is configured.");
    }

    return booking;
  }

  /** Validate base SKU fields against a plain-data projection of service Money values. */
  override validateBase(): MajikSKUValidationResult {
    const actualMetadata = this.metadata;
    try {
      this.metadata = createServiceMoneyProjection(
        actualMetadata,
        "MajikSKU service metadata"
      ) as ServiceMetadata<TType, TAttributes>;
      return super.validateBase();
    } catch {
      this.metadata = actualMetadata;
      return super.validateBase();
    } finally {
      this.metadata = actualMetadata;
    }
  }

  /** Return the base JSON fields with MajikMoney values projected to canonical DTOs. */
  override toBaseJSON(): MajikSKUBaseJSON<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  > {
    this.assertValid();
    const actualMetadata = this.metadata;
    this.metadata = createServiceMoneyProjection(
      actualMetadata,
      "MajikSKU service metadata"
    ) as ServiceMetadata<TType, TAttributes>;
    try {
      return super.toBaseJSON();
    } finally {
      this.metadata = actualMetadata;
    }
  }

  /** Return the complete MajikService V1 envelope with canonical Money DTOs. */
  override toJSON(): MajikSKUBaseJSON<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  > & {
    readonly schemaVersion: typeof MAJIK_SERVICE_SCHEMA_VERSION;
  } {
    this.assertValid();
    const base = super.toJSON();
    return Object.freeze({
      schemaVersion: MAJIK_SERVICE_SCHEMA_VERSION,
      ...base
    }) as MajikSKUBaseJSON<
      ServiceMetadata<TType, TAttributes>,
      ServiceSettings,
      TId
    > & {
      readonly schemaVersion: typeof MAJIK_SERVICE_SCHEMA_VERSION;
    };
  }
}

Object.freeze(MajikService.prototype);
Object.freeze(MajikService);
