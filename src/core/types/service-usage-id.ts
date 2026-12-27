import { MAJIK_SERVICE_USAGE_LIMITS } from "../constants/service-usage.js";

declare const serviceUsageMeterIdBrand: unique symbol;
declare const serviceUsageEventIdBrand: unique symbol;

/** Stable caller-assigned identity for a meter in a service usage policy. */
/**
 * Branded string identifier for a configured service usage meter.
 */
export type ServiceUsageMeterId = string & {
  readonly [serviceUsageMeterIdBrand]: "ServiceUsageMeterId";
};

/** Stable caller-assigned identity for an immutable usage event. */
/**
 * Branded string identifier for one caller-owned usage event.
 */
export type ServiceUsageEventId = string & {
  readonly [serviceUsageEventIdBrand]: "ServiceUsageEventId";
};

const USAGE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/;

function isUsageId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAJIK_SERVICE_USAGE_LIMITS.idLength &&
    value.trim() === value &&
    USAGE_ID_PATTERN.test(value)
  );
}

/**
 * Validates and brands a caller-supplied usage meter identifier.
 * @param value - Candidate identifier to validate.
 * @returns The same string typed as ServiceUsageMeterId.
 * @throws {TypeError} If the identifier is invalid.
 */
export function assertServiceUsageMeterId(value: unknown): ServiceUsageMeterId {
  if (!isUsageId(value)) {
    throw new TypeError("usage meter ID must be a non-empty bounded identifier using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value as ServiceUsageMeterId;
}

/**
 * Checks whether an unknown value satisfies the ServiceUsageMeterId runtime rules.
 * @param value - Value to inspect.
 * @returns True when value is a valid usage meter identifier.
 */
export function isServiceUsageMeterId(value: unknown): value is ServiceUsageMeterId {
  return isUsageId(value);
}

/**
 * Validates and brands a caller-supplied usage event identifier.
 * @param value - Candidate identifier to validate.
 * @returns The same string typed as ServiceUsageEventId.
 * @throws {TypeError} If the identifier is invalid.
 */
export function assertServiceUsageEventId(value: unknown): ServiceUsageEventId {
  if (!isUsageId(value)) {
    throw new TypeError("usage event ID must be a non-empty bounded identifier using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value as ServiceUsageEventId;
}

/**
 * Checks whether an unknown value satisfies the ServiceUsageEventId runtime rules.
 * @param value - Value to inspect.
 * @returns True when value is a valid usage event identifier.
 */
export function isServiceUsageEventId(value: unknown): value is ServiceUsageEventId {
  return isUsageId(value);
}
