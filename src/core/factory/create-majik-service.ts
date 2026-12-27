import { isPlainRecord } from "@thezelijah/majik-sku";
import type { MajikSKUCapability } from "@thezelijah/majik-sku/capabilities";
import {
  ServiceStatus,
  ServiceVisibility
} from "../constants/service.js";
import type {
  CreateMajikServiceInput,
  MajikServiceInit,
  ServiceMetadata,
  ServiceSettings
} from "../contracts/service-domain.js";
import { MajikService } from "../majik-service.js";
import { assertServiceId } from "../types/service-id.js";
import type { ServiceAttributes } from "../types/service-attributes.js";
import type { ServiceId } from "../types/service-id.js";
import { cloneServiceData } from "../utils/service-data.js";
import { cloneServiceMoneyData } from "../utils/service-money-data.js";
import { normalizeServicePricing } from "../pricing/service-pricing.js";
import { normalizeServiceCosting } from "../costing/service-costing.js";
import { normalizeServiceAvailability } from "../availability/service-availability.js";
import { normalizeServiceCapacity } from "../capacity/service-capacity.js";
import { normalizeServiceBookingPolicy } from "../booking/booking-policy.js";
import { normalizeServiceUsagePolicy } from "../usage/service-usage-policy.js";
import { normalizeServiceRentalPolicy } from "../rental/rental-policy.js";

const FACTORY_FIELDS = new Set([
  "id",
  "name",
  "category",
  "type",
  "attributes",
  "pricing",
  "costing",
  "availability",
  "capacity",
  "bookingPolicy",
  "usagePolicy",
  "rentalPolicy",
  "sku",
  "description",
  "photos",
  "status",
  "visibility",
  "system",
  "slug",
  "timestamp",
  "last_update",
  "capabilities"
]);

interface FactorySnapshot<TInput> {
  readonly input: TInput;
  readonly capabilities: unknown;
}

function isPlainInputRecord(value: unknown): value is Record<string, unknown> {
  try {
    return isPlainRecord(value);
  } catch {
    return false;
  }
}

function snapshotFactoryInput<
  TType extends string,
  TId extends ServiceId,
  TAttributes extends ServiceAttributes,
  TCapability extends MajikSKUCapability
>(
  input: CreateMajikServiceInput<TType, TId, TAttributes, TCapability>
): FactorySnapshot<
  Omit<CreateMajikServiceInput<TType, TId, TAttributes, TCapability>, "capabilities">
> {
  if (!isPlainInputRecord(input)) {
    throw new TypeError("service factory input must be a plain object.");
  }

  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(input);
  } catch {
    throw new TypeError("service factory input contains unreadable properties.");
  }

  const data: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  let capabilities: unknown;
  for (const key of keys) {
    if (typeof key !== "string" || !FACTORY_FIELDS.has(key)) {
      throw new TypeError("service factory input contains an unsupported field: " + String(key) + ".");
    }

    let descriptor: PropertyDescriptor | undefined;
    try {
      descriptor = Object.getOwnPropertyDescriptor(input, key);
    } catch {
      throw new TypeError("service factory input." + key + " cannot be inspected safely.");
    }
    if (
      descriptor === undefined ||
      !descriptor.enumerable ||
      !("value" in descriptor)
    ) {
      throw new TypeError("service factory input." + key + " must be an enumerable own data property.");
    }

    if (key === "capabilities") {
      capabilities = descriptor.value;
      continue;
    }

    Object.defineProperty(data, key, {
      value: descriptor.value,
      enumerable: true,
      configurable: true,
      writable: true
    });
  }

  const snapshot = cloneServiceMoneyData(data, "service factory input") as Omit<
    CreateMajikServiceInput<TType, TId, TAttributes, TCapability>,
    "capabilities"
  >;

  return { input: snapshot, capabilities };
}

/**
 * Create a MajikService with draft/private defaults.
 * The caller supplies the ID; this factory never generates identifiers.
 */
export function createMajikService<
  const TType extends string = string,
  TId extends ServiceId = ServiceId,
  TAttributes extends ServiceAttributes = ServiceAttributes,
  TCapability extends MajikSKUCapability = MajikSKUCapability
>(
  input: CreateMajikServiceInput<TType, TId, TAttributes, TCapability>
): MajikService<TType, TId, TAttributes, TCapability> {
  const snapshot = snapshotFactoryInput(input);
  const safeInput = snapshot.input;

  const id = assertServiceId(safeInput.id) as TId;
  const description =
    typeof safeInput.description === "string"
      ? { text: safeInput.description }
      : safeInput.description === undefined
        ? { text: safeInput.name }
        : cloneServiceData(safeInput.description, "description");

  const metadata: ServiceMetadata<TType, TAttributes> = {
    category: safeInput.category,
    type: safeInput.type,
    description,
    ...(safeInput.sku === undefined ? {} : { sku: safeInput.sku }),
    ...(safeInput.photos === undefined ? {} : { photos: safeInput.photos }),
    attributes: safeInput.attributes === undefined
      ? ({} as TAttributes)
      : cloneServiceData(safeInput.attributes, "attributes"),
    ...(safeInput.pricing === undefined
      ? {}
      : { pricing: normalizeServicePricing(safeInput.pricing) }),
    ...(safeInput.costing === undefined
      ? {}
      : { costing: normalizeServiceCosting(safeInput.costing) }),
    ...(safeInput.availability === undefined
      ? {}
      : { availability: normalizeServiceAvailability(safeInput.availability) }),
    ...(safeInput.capacity === undefined
      ? {}
      : { capacity: normalizeServiceCapacity(safeInput.capacity) }),
    ...(safeInput.bookingPolicy === undefined
      ? {}
      : { bookingPolicy: normalizeServiceBookingPolicy(safeInput.bookingPolicy) }),
    ...(safeInput.usagePolicy === undefined
      ? {}
      : { usagePolicy: normalizeServiceUsagePolicy(safeInput.usagePolicy) }),
    ...(safeInput.rentalPolicy === undefined
      ? {}
      : { rentalPolicy: normalizeServiceRentalPolicy(safeInput.rentalPolicy) })
  };

  const settings: ServiceSettings = {
    status: safeInput.status ?? ServiceStatus.DRAFT,
    visibility: safeInput.visibility ?? ServiceVisibility.PRIVATE,
    ...(safeInput.system === undefined ? {} : {
      system: cloneServiceData(safeInput.system, "system settings")
    })
  };

  const init: MajikServiceInit<TType, TId, TAttributes, TCapability> = {
    id,
    name: safeInput.name,
    metadata,
    settings,
    ...(safeInput.slug === undefined ? {} : { slug: safeInput.slug }),
    ...(safeInput.timestamp === undefined ? {} : { timestamp: safeInput.timestamp }),
    ...(safeInput.last_update === undefined ? {} : { last_update: safeInput.last_update }),
    ...(snapshot.capabilities === undefined
      ? {}
      : { capabilities: snapshot.capabilities as readonly TCapability[] })
  };

  return new MajikService(init);
}

/** Concise factory alias for MajikService. */
/** Create a validated MajikService using the same defaults and inference as createMajikService. */
export const createService = createMajikService;
