import { MAJIK_SERVICE_PLANNING_LIMITS } from "../constants/service-planning.js";

declare const demandForecastIdBrand: unique symbol;
declare const supplyPlanIdBrand: unique symbol;

/** Caller-assigned stable identity for one standalone demand forecast. */
/**
 * Branded string identifier for one standalone service demand forecast.
 */
export type ServiceDemandForecastId = string & {
  readonly [demandForecastIdBrand]: "ServiceDemandForecastId";
};

/** Caller-assigned stable identity for one standalone supply/capacity plan. */
/**
 * Branded string identifier for one standalone service supply plan.
 */
export type ServiceSupplyPlanId = string & {
  readonly [supplyPlanIdBrand]: "ServiceSupplyPlanId";
};

const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/;

function isPlanningId(value: unknown): value is string {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAJIK_SERVICE_PLANNING_LIMITS.idLength &&
    value.trim() === value &&
    ID_PATTERN.test(value);
}

/**
 * Validates and brands a caller-supplied demand forecast identifier.
 * @param value - Candidate identifier to validate.
 * @returns The same string typed as ServiceDemandForecastId.
 * @throws {TypeError} If the identifier is invalid.
 */
export function assertServiceDemandForecastId(value: unknown): ServiceDemandForecastId {
  if (!isPlanningId(value)) {
    throw new TypeError("demand forecast ID must be a non-empty bounded identifier using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value as ServiceDemandForecastId;
}

/**
 * Checks whether an unknown value satisfies the ServiceDemandForecastId runtime rules.
 * @param value - Value to inspect.
 * @returns True when value is a valid demand forecast identifier.
 */
export function isServiceDemandForecastId(value: unknown): value is ServiceDemandForecastId {
  return isPlanningId(value);
}

/**
 * Validates and brands a caller-supplied supply plan identifier.
 * @param value - Candidate identifier to validate.
 * @returns The same string typed as ServiceSupplyPlanId.
 * @throws {TypeError} If the identifier is invalid.
 */
export function assertServiceSupplyPlanId(value: unknown): ServiceSupplyPlanId {
  if (!isPlanningId(value)) {
    throw new TypeError("supply plan ID must be a non-empty bounded identifier using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value as ServiceSupplyPlanId;
}

/**
 * Checks whether an unknown value satisfies the ServiceSupplyPlanId runtime rules.
 * @param value - Value to inspect.
 * @returns True when value is a valid supply plan identifier.
 */
export function isServiceSupplyPlanId(value: unknown): value is ServiceSupplyPlanId {
  return isPlanningId(value);
}
