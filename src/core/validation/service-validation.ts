import { isPlainRecord } from "@thezelijah/majik-sku";
import { MajikSKUValidationResult } from "@thezelijah/majik-sku/majik-sku";
import { ServiceStatus, ServiceVisibility } from "../constants/service.js";
import { cloneServiceData } from "../utils/service-data.js";
import { normalizeServicePricing } from "../pricing/service-pricing.js";
import { normalizeServiceCosting } from "../costing/service-costing.js";
import { normalizeServiceAvailability } from "../availability/service-availability.js";
import { normalizeServiceCapacity } from "../capacity/service-capacity.js";
import { normalizeServiceBookingPolicy } from "../booking/booking-policy.js";
import { normalizeServiceUsagePolicy } from "../usage/service-usage-policy.js";
import { normalizeServiceRentalPolicy } from "../rental/rental-policy.js";

/** Stable service-domain validation issue codes. */
/** Frozen set of stable machine-readable validation issue codes for service-owned fields. */
export const MAJIK_SERVICE_VALIDATION_CODES = Object.freeze({
  metadataInvalid: "majik-service.metadata.invalid",
  attributesInvalid: "majik-service.metadata.attributes.invalid",
  settingsInvalid: "majik-service.settings.invalid",
  statusInvalid: "majik-service.settings.status.invalid",
  visibilityInvalid: "majik-service.settings.visibility.invalid",
  pricingInvalid: "majik-service.pricing.invalid",
  costingInvalid: "majik-service.costing.invalid",
  availabilityInvalid: "majik-service.availability.invalid",
  capacityInvalid: "majik-service.capacity.invalid",
  bookingPolicyInvalid: "majik-service.booking-policy.invalid",
  usagePolicyInvalid: "majik-service.usage-policy.invalid",
  rentalPolicyInvalid: "majik-service.rental-policy.invalid"
} as const);

/** Union of stable service-domain validation issue codes. */
/** Union of all service-specific validation issue code values. */
export type MajikServiceValidationCode =
  (typeof MAJIK_SERVICE_VALIDATION_CODES)[keyof typeof MAJIK_SERVICE_VALIDATION_CODES];

interface IssueInput {
  readonly code: MajikServiceValidationCode;
  readonly field: string;
  readonly message: string;
}

function readOwnValue(record: object, key: string): unknown {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (descriptor === undefined || !("value" in descriptor)) return undefined;
    return descriptor.value;
  } catch {
    return undefined;
  }
}

function hasOnlySupportedFields(
  record: object,
  supportedFields: ReadonlySet<string>
): boolean {
  let keys: PropertyKey[];
  try {
    keys = Reflect.ownKeys(record);
  } catch {
    return false;
  }
  for (const key of keys) {
    if (typeof key !== "string" || !supportedFields.has(key)) return false;
    let descriptor: PropertyDescriptor | undefined;
    try {
      descriptor = Object.getOwnPropertyDescriptor(record, key);
    } catch {
      return false;
    }
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      return false;
    }
  }
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  try {
    return isPlainRecord(value);
  } catch {
    return false;
  }
}

/** Validate service-owned metadata and settings without invoking getters. */
/** Validate service metadata and settings and return structured service-owned validation issues. */
export function validateMajikService(
  metadataValue: unknown,
  settingsValue: unknown
): MajikSKUValidationResult {
  const issues: IssueInput[] = [];

  if (!isRecord(metadataValue)) {
    issues.push({
      code: MAJIK_SERVICE_VALIDATION_CODES.metadataInvalid,
      field: "metadata",
      message: "must be a plain object."
    });
    return new MajikSKUValidationResult(issues);
  }

  if (!hasOnlySupportedFields(
    metadataValue,
    new Set(["sku", "category", "type", "description", "photos", "attributes", "pricing", "costing", "availability", "capacity", "bookingPolicy", "usagePolicy", "rentalPolicy"])
  )) {
    issues.push({
      code: MAJIK_SERVICE_VALIDATION_CODES.metadataInvalid,
      field: "metadata",
      message: "must contain only supported own data fields."
    });
  }

  if (Object.prototype.hasOwnProperty.call(metadataValue, "pricing")) {
    const pricing = readOwnValue(metadataValue, "pricing");
    try {
      normalizeServicePricing(pricing);
    } catch (error) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.pricingInvalid,
        field: "metadata.pricing",
        message: error instanceof Error
          ? error.message
          : "must be a valid declarative service price plan."
      });
    }
  }

  if (Object.prototype.hasOwnProperty.call(metadataValue, "costing")) {
    const costing = readOwnValue(metadataValue, "costing");
    try {
      normalizeServiceCosting(costing);
    } catch (error) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.costingInvalid,
        field: "metadata.costing",
        message: error instanceof Error
          ? error.message
          : "must be a valid declarative service cost plan."
      });
    }
  }

  if (Object.prototype.hasOwnProperty.call(metadataValue, "availability")) {
    const availability = readOwnValue(metadataValue, "availability");
    try {
      normalizeServiceAvailability(availability);
    } catch (error) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.availabilityInvalid,
        field: "metadata.availability",
        message: error instanceof Error
          ? error.message
          : "must be a valid time-zone-aware service availability policy."
      });
    }
  }

  if (Object.prototype.hasOwnProperty.call(metadataValue, "capacity")) {
    const capacity = readOwnValue(metadataValue, "capacity");
    try {
      normalizeServiceCapacity(capacity);
    } catch (error) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.capacityInvalid,
        field: "metadata.capacity",
        message: error instanceof Error
          ? error.message
          : "must be a valid service capacity plan."
      });
    }
  }

  if (Object.prototype.hasOwnProperty.call(metadataValue, "bookingPolicy")) {
    const bookingPolicy = readOwnValue(metadataValue, "bookingPolicy");
    try {
      normalizeServiceBookingPolicy(bookingPolicy);
    } catch (error) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.bookingPolicyInvalid,
        field: "metadata.bookingPolicy",
        message: error instanceof Error
          ? error.message
          : "must be a valid service booking policy."
      });
    }
  }

  if (Object.prototype.hasOwnProperty.call(metadataValue, "usagePolicy")) {
    const usagePolicy = readOwnValue(metadataValue, "usagePolicy");
    try {
      normalizeServiceUsagePolicy(usagePolicy);
    } catch (error) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.usagePolicyInvalid,
        field: "metadata.usagePolicy",
        message: error instanceof Error
          ? error.message
          : "must be a valid service usage and quota policy."
      });
    }
  }

  if (Object.prototype.hasOwnProperty.call(metadataValue, "rentalPolicy")) {
    const rentalPolicy = readOwnValue(metadataValue, "rentalPolicy");
    try {
      normalizeServiceRentalPolicy(rentalPolicy);
    } catch (error) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.rentalPolicyInvalid,
        field: "metadata.rentalPolicy",
        message: error instanceof Error
          ? error.message
          : "must be a valid service rental policy."
      });
    }
  }

  const attributes = readOwnValue(metadataValue, "attributes");
  if (!isRecord(attributes)) {
    issues.push({
      code: MAJIK_SERVICE_VALIDATION_CODES.attributesInvalid,
      field: "metadata.attributes",
      message: "must be a plain object containing bounded JSON-compatible values."
    });
  } else {
    try {
      cloneServiceData(attributes, "metadata.attributes");
    } catch (error) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.attributesInvalid,
        field: "metadata.attributes",
        message: error instanceof Error
          ? error.message
          : "must contain only bounded JSON-compatible values."
      });
    }
  }

  if (!isRecord(settingsValue)) {
    issues.push({
      code: MAJIK_SERVICE_VALIDATION_CODES.settingsInvalid,
      field: "settings",
      message: "must be a plain object."
    });
  } else {
    if (!hasOnlySupportedFields(
      settingsValue,
      new Set(["status", "visibility", "system"])
    )) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.settingsInvalid,
        field: "settings",
        message: "must contain only supported own data fields."
      });
    }

    const status = readOwnValue(settingsValue, "status");
    if (!Object.values(ServiceStatus).some((supported) => supported === status)) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.statusInvalid,
        field: "settings.status",
        message: "must be a supported service status."
      });
    }

    const visibility = readOwnValue(settingsValue, "visibility");
    if (!Object.values(ServiceVisibility).some((supported) => supported === visibility)) {
      issues.push({
        code: MAJIK_SERVICE_VALIDATION_CODES.visibilityInvalid,
        field: "settings.visibility",
        message: "must be a supported service visibility."
      });
    }
  }

  return new MajikSKUValidationResult(issues);
}
