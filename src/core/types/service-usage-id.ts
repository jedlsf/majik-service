import { MAJIK_SERVICE_USAGE_LIMITS } from "../constants/service-usage.js";

declare const serviceUsageMeterIdBrand: unique symbol;
declare const serviceUsageEventIdBrand: unique symbol;

/** Stable caller-assigned identity for a meter in a service usage policy. */
export type ServiceUsageMeterId = string & {
  readonly [serviceUsageMeterIdBrand]: "ServiceUsageMeterId";
};

/** Stable caller-assigned identity for an immutable usage event. */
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

export function assertServiceUsageMeterId(value: unknown): ServiceUsageMeterId {
  if (!isUsageId(value)) {
    throw new TypeError("usage meter ID must be a non-empty bounded identifier using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value as ServiceUsageMeterId;
}

export function isServiceUsageMeterId(value: unknown): value is ServiceUsageMeterId {
  return isUsageId(value);
}

export function assertServiceUsageEventId(value: unknown): ServiceUsageEventId {
  if (!isUsageId(value)) {
    throw new TypeError("usage event ID must be a non-empty bounded identifier using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value as ServiceUsageEventId;
}

export function isServiceUsageEventId(value: unknown): value is ServiceUsageEventId {
  return isUsageId(value);
}
