import { MAJIK_SKU_BASE_SCHEMA_VERSION } from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_PROTOCOL_LIMITS, MAJIK_SERVICE_SCHEMA_VERSION } from "../constants/service-protocol.js";
import type { MajikServiceInit, ServiceMetadata, ServiceSettings } from "../contracts/service-domain.js";
import type { MajikServiceJSON } from "../contracts/service-protocol.js";
import type { ServiceAttributes } from "../types/service-attributes.js";
import type { ServiceId } from "../types/service-id.js";
import { assertServiceId } from "../types/service-id.js";
import { cloneServiceData } from "../utils/service-data.js";
import { restoreServiceMoneyDTO } from "../serialization/service-money-serialization.js";
import { parseStrictJson } from "../serialization/strict-json.js";
import { MajikService } from "../majik-service.js";
import type { ServiceType } from "../constants/service.js";

type UnknownRecord = Record<string, unknown>;

function fail(field: string, message: string): never {
  throw new TypeError(field + " " + message);
}

/** Count UTF-8 bytes without requiring Node or browser globals. */
function utf8ByteLength(value: string, maximumBytes: number): number {
  let bytes = 0;
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);
    if (codeUnit <= 0x7f) {
      bytes += 1;
    } else if (codeUnit <= 0x7ff) {
      bytes += 2;
    } else if (
      codeUnit >= 0xd800 &&
      codeUnit <= 0xdbff &&
      index + 1 < value.length
    ) {
      const nextCodeUnit = value.charCodeAt(index + 1);
      if (nextCodeUnit >= 0xdc00 && nextCodeUnit <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
    if (bytes > maximumBytes) return bytes;
  }
  return bytes;
}

function readRecord(
  value: unknown,
  field: string,
  allowed: readonly string[],
  required: readonly string[]
): UnknownRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(field, "must be a plain object.");
  }

  const record = value as UnknownRecord;
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(record);
  } catch {
    fail(field, "contains unreadable properties.");
  }

  const supported = new Set(allowed);
  for (const key of keys) {
    if (typeof key !== "string" || !supported.has(key)) {
      fail(field, "contains an unsupported field: " + String(key) + ".");
    }
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (
      descriptor === undefined ||
      !descriptor.enumerable ||
      !("value" in descriptor)
    ) {
      fail(field + "." + key, "must be an enumerable own data property.");
    }
  }
  for (const key of required) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) {
      fail(field + "." + key, "is required.");
    }
  }
  return record;
}

function assertString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string") fail(field, "must be a string.");
}

function readFreeformRecord(value: unknown, field: string): UnknownRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(field, "must be a plain object.");
  }
  const record = value as UnknownRecord;
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(record);
  } catch {
    fail(field, "contains unreadable properties.");
  }
  for (const key of keys) {
    if (typeof key !== "string") fail(field, "cannot contain symbol keys.");
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (
      descriptor === undefined ||
      !descriptor.enumerable ||
      !("value" in descriptor)
    ) {
      fail(field + "." + key, "must be an enumerable own data property.");
    }
  }
  return record;
}

function restoreMoneyOnKnownField(record: Record<string, unknown>, key: string, field: string): void {
  const value = record[key];
  if (value !== undefined && value !== null) {
    record[key] = restoreServiceMoneyDTO(value, field);
  }
}

function restorePricingMoney(value: unknown): void {
  if (value === undefined) return;
  if (typeof value !== "object" || value === null || Array.isArray(value)) return;
  const pricing = value as Record<string, unknown>;
  if (!Array.isArray(pricing.components)) return;
  const components = pricing.components as unknown[];
  for (let index = 0; index < components.length; index += 1) {
    const candidate = components[index];
    if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) continue;
    const component = candidate as Record<string, unknown>;
    const field = "service.metadata.pricing.components[" + index + "]";
    switch (component.kind) {
      case "fixed":
      case "deposit":
        restoreMoneyOnKnownField(component, "amount", field + ".amount");
        break;
      case "time":
      case "quantity":
      case "session":
      case "booking":
      case "project":
      case "usage":
      case "rental":
      case "recurring":
        restoreMoneyOnKnownField(component, "unitPrice", field + ".unitPrice");
        break;
      case "tiered": {
        if (component.mode === "volume") {
          restoreMoneyOnKnownField(component, "baseUnitPrice", field + ".baseUnitPrice");
        }
        const tiers = Array.isArray(component.tiers) ? component.tiers as unknown[] : [];
        for (let tierIndex = 0; tierIndex < tiers.length; tierIndex += 1) {
          const tier = tiers[tierIndex];
          if (typeof tier !== "object" || tier === null || Array.isArray(tier)) continue;
          restoreMoneyOnKnownField(
            tier as Record<string, unknown>,
            "unitPrice",
            field + ".tiers[" + tierIndex + "].unitPrice"
          );
        }
        break;
      }
      case "extension":
        // Extension configuration is arbitrary user JSON, not a Money schema.
        break;
      default:
        break;
    }
  }

  for (const collectionKey of ["modules", "addOns"] as const) {
    const candidateOptions = pricing[collectionKey];
    const options = Array.isArray(candidateOptions) ? candidateOptions as unknown[] : [];
    for (let index = 0; index < options.length; index += 1) {
        const option = options[index];
        if (typeof option !== "object" || option === null || Array.isArray(option)) continue;
        restoreMoneyOnKnownField(
          option as Record<string, unknown>,
          "unitPrice",
          "service.metadata.pricing." + collectionKey + "[" + index + "].unitPrice"
        );
    }
  }

  const candidateAdjustments = pricing.adjustments;
  const adjustments = Array.isArray(candidateAdjustments) ? candidateAdjustments as unknown[] : [];
  for (let index = 0; index < adjustments.length; index += 1) {
      const adjustment = adjustments[index];
      if (
        typeof adjustment === "object" &&
        adjustment !== null &&
        !Array.isArray(adjustment) &&
        (adjustment as Record<string, unknown>).kind === "fixed"
      ) {
        restoreMoneyOnKnownField(
          adjustment as Record<string, unknown>,
          "amount",
          "service.metadata.pricing.adjustments[" + index + "].amount"
        );
      }
  }
}

function restoreCostingMoney(value: unknown): void {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return;
  const costing = value as Record<string, unknown>;
  if (!Array.isArray(costing.components)) return;
  const components = costing.components as unknown[];
  for (let index = 0; index < components.length; index += 1) {
    const candidate = components[index];
    if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) continue;
    const component = candidate as Record<string, unknown>;
    const field = "service.metadata.costing.components[" + index + "]";
    if (component.kind === "fixed") {
      restoreMoneyOnKnownField(component, "amount", field + ".amount");
    } else {
      restoreMoneyOnKnownField(component, "unitCost", field + ".unitCost");
    }
  }
}

function restoreUsageMoney(value: unknown): void {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return;
  const policy = value as Record<string, unknown>;
  if (!Array.isArray(policy.quotas)) return;
  const quotas = policy.quotas as unknown[];
  for (let index = 0; index < quotas.length; index += 1) {
    const quota = quotas[index];
    if (typeof quota !== "object" || quota === null || Array.isArray(quota)) continue;
    const overage = (quota as Record<string, unknown>).overagePricing as Record<string, unknown> | undefined;
    if (typeof overage === "object" && overage !== null && !Array.isArray(overage)) {
      restoreMoneyOnKnownField(
        overage,
        "unitPrice",
        "service.metadata.usagePolicy.quotas[" + index + "].overagePricing.unitPrice"
      );
    }
  }
}

function restoreRentalMoney(value: unknown): void {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return;
  const policy = value as Record<string, unknown>;
  const candidateDeposit = policy.deposit;
  const deposit = typeof candidateDeposit === "object" && candidateDeposit !== null && !Array.isArray(candidateDeposit)
    ? candidateDeposit as Record<string, unknown>
    : undefined;
  if (deposit !== undefined) {
    restoreMoneyOnKnownField(deposit, "amount", "service.metadata.rentalPolicy.deposit.amount");
  }
  const candidateLateFee = policy.lateFee;
  const lateFee = typeof candidateLateFee === "object" && candidateLateFee !== null && !Array.isArray(candidateLateFee)
    ? candidateLateFee as Record<string, unknown>
    : undefined;
  if (lateFee !== undefined) {
    restoreMoneyOnKnownField(lateFee, "unitPrice", "service.metadata.rentalPolicy.lateFee.unitPrice");
  }
}

function restoreMetadataMoney(metadata: UnknownRecord): ServiceMetadata {
  restorePricingMoney(metadata.pricing);
  restoreCostingMoney(metadata.costing);
  restoreUsageMoney(metadata.usagePolicy);
  restoreRentalMoney(metadata.rentalPolicy);
  return metadata as unknown as ServiceMetadata;
}

/**
 * Return the canonical, detached service V1 envelope.
 * Capabilities and derived domain outputs are not present in this projection.
 */
export function serializeMajikService<
  TType extends string,
  TId extends ServiceId,
  TAttributes extends ServiceAttributes
>(
  service: MajikService<TType, TId, TAttributes>
): MajikServiceJSON<TType, TId, TAttributes> {
  if (
    !(service instanceof MajikService) ||
    Object.getPrototypeOf(service) !== MajikService.prototype
  ) {
    throw new TypeError("service must be a direct MajikService instance.");
  }

  for (const method of ["assertValid", "validateSelf", "validateBase", "toBaseJSON"] as const) {
    if (Object.getOwnPropertyDescriptor(service, method) !== undefined) {
      throw new TypeError("service cannot shadow validation or projection methods.");
    }
  }

  const envelope = Reflect.apply(MajikService.prototype.toJSON, service, []) as MajikServiceJSON<
    TType,
    TId,
    TAttributes
  >;
  let text: string | undefined;
  try {
    text = JSON.stringify(envelope);
  } catch {
    throw new TypeError("service JSON projection could not be encoded.");
  }
  if (typeof text !== "string") {
    throw new TypeError("service JSON projection could not be encoded.");
  }
  if (
    utf8ByteLength(text, MAJIK_SERVICE_PROTOCOL_LIMITS.protocolBytes) >
    MAJIK_SERVICE_PROTOCOL_LIMITS.protocolBytes
  ) {
    throw new RangeError("service JSON exceeds the configured protocol byte limit.");
  }
  // Return the JSON-normalized object rather than the live projection. This
  // strips non-JSON array properties and guarantees the returned value can be
  // passed directly to parseMajikService as a plain protocol object.
  return JSON.parse(text) as MajikServiceJSON<TType, TId, TAttributes>;
}

/**
 * Parse a bounded MajikService V1 envelope from JSON text or a plain object.
 * Service and MajikSKU base versions are checked independently; Money DTOs
 * are reconstructed through MajikMoney before the complete service is built.
 */
export function parseMajikService<
  TType extends string = ServiceType,
  TId extends ServiceId = ServiceId,
  TAttributes extends ServiceAttributes = ServiceAttributes
>(value: unknown): MajikService<TType, TId, TAttributes> {
  const input = typeof value === "string"
    ? parseStrictJson(value, MAJIK_SERVICE_PROTOCOL_LIMITS.protocolBytes, "service")
    : value;
  const snapshot = cloneServiceData(input, "service protocol input");
  const envelope = readRecord(
    snapshot,
    "service",
    [
      "schemaVersion",
      "baseSchemaVersion",
      "__type",
      "__object",
      "id",
      "slug",
      "name",
      "category",
      "type",
      "status",
      "timestamp",
      "last_update",
      "metadata",
      "settings"
    ],
    [
      "schemaVersion",
      "baseSchemaVersion",
      "__type",
      "__object",
      "id",
      "slug",
      "name",
      "category",
      "type",
      "status",
      "timestamp",
      "last_update",
      "metadata",
      "settings"
    ]
  );

  if (envelope.schemaVersion !== MAJIK_SERVICE_SCHEMA_VERSION) {
    throw new RangeError("Unsupported MajikService schema version.");
  }
  if (envelope.baseSchemaVersion !== MAJIK_SKU_BASE_SCHEMA_VERSION) {
    throw new RangeError("Unsupported MajikSKU base schema version.");
  }
  if (envelope.__type !== "MajikService" || envelope.__object !== "json") {
    fail("service", "has an unsupported type or object marker.");
  }

  for (const key of ["id", "slug", "name", "category", "type", "status", "timestamp", "last_update"]) {
    assertString(envelope[key], "service." + key);
  }

  const metadata = readRecord(
    envelope.metadata,
    "service.metadata",
    [
      "sku",
      "category",
      "type",
      "description",
      "photos",
      "attributes",
      "pricing",
      "costing",
      "availability",
      "capacity",
      "bookingPolicy",
      "usagePolicy",
      "rentalPolicy"
    ],
    ["category", "type", "description", "attributes"]
  );
  const settings = readRecord(
    envelope.settings,
    "service.settings",
    ["status", "visibility", "system"],
    ["status", "visibility"]
  );

  assertString(metadata.category, "service.metadata.category");
  assertString(metadata.type, "service.metadata.type");
  assertString(settings.status, "service.settings.status");
  assertString(settings.visibility, "service.settings.visibility");

  if (
    metadata.category !== envelope.category ||
    metadata.type !== envelope.type ||
    settings.status !== envelope.status
  ) {
    fail("service", "root category, type and status must match metadata/settings projections.");
  }

  if (metadata.sku !== undefined) {
    assertString(metadata.sku, "service.metadata.sku");
  }
  readRecord(
    metadata.description,
    "service.metadata.description",
    ["text", "html", "seo"],
    ["text"]
  );
  readFreeformRecord(metadata.attributes, "service.metadata.attributes");
  if (metadata.photos !== undefined && !Array.isArray(metadata.photos)) {
    fail("service.metadata.photos", "must be an array when present.");
  }

  if (settings.system !== undefined) {
    readRecord(
      settings.system,
      "service.settings.system",
      ["isRestricted", "restrictedUntil"],
      ["isRestricted"]
    );
  }

  const restoredMetadata = restoreMetadataMoney(metadata);
  const init: MajikServiceInit<TType, TId, TAttributes> = {
    id: assertServiceId(envelope.id) as TId,
    name: envelope.name as string,
    slug: envelope.slug as string,
    timestamp: envelope.timestamp as string,
    last_update: envelope.last_update as string,
    metadata: restoredMetadata as unknown as ServiceMetadata<TType, TAttributes>,
    settings: settings as unknown as ServiceSettings
  };

  const service = new MajikService<TType, TId, TAttributes>(init);
  service.assertValid();
  return service;
}
