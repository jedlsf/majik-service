import { isPlainRecord } from "@thezelijah/majik-sku";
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
import { validateMajikService } from "./validation/service-validation.js";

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

  const skuInit: MajikSKUInit<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  > = {
    id: assertServiceId(id.value) as TId,
    name: name.value as string,
    metadata: cloneServiceData(
      metadata.value,
      "init.metadata"
    ) as ServiceMetadata<TType, TAttributes>,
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
    const snapshot = snapshotServiceInit(init);
    super(snapshot.skuInit);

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

    const snapshot = cloneServiceData(update, "service update");
    return super.update(snapshot as MajikServiceUpdate<TType, TAttributes>);
  }

  /** Compose common MajikSKU validation with service-owned metadata and settings. */
  override validateSelf(): MajikSKUValidationResult {
    return MajikSKUValidationResult.combine(
      super.validateSelf(),
      validateMajikService(this.metadata, this.settings)
    );
  }

  /** Replace typed JSON attributes with a detached, validated snapshot. */
  setAttributes(attributes: TAttributes): this {
    const snapshot = cloneServiceData(attributes, "metadata.attributes");
    return this.updateMetadata({
      attributes: snapshot
    } as Partial<ServiceMetadata<TType, TAttributes>>);
  }

  /** Validate the complete service before returning the inherited base JSON shape. */
  override toBaseJSON(): MajikSKUBaseJSON<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  > {
    this.assertValid();
    return super.toBaseJSON();
  }

  /** Validate the complete service before returning its base SKU JSON projection. */
  override toJSON(): MajikSKUBaseJSON<
    ServiceMetadata<TType, TAttributes>,
    ServiceSettings,
    TId
  > {
    this.assertValid();
    return super.toJSON();
  }
}

Object.freeze(MajikService.prototype);
Object.freeze(MajikService);
