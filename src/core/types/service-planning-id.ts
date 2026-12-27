import { MAJIK_SERVICE_PLANNING_LIMITS } from "../constants/service-planning.js";

declare const demandForecastIdBrand: unique symbol;
declare const supplyPlanIdBrand: unique symbol;

/** Caller-assigned stable identity for one standalone demand forecast. */
export type ServiceDemandForecastId = string & {
  readonly [demandForecastIdBrand]: "ServiceDemandForecastId";
};

/** Caller-assigned stable identity for one standalone supply/capacity plan. */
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

export function assertServiceDemandForecastId(value: unknown): ServiceDemandForecastId {
  if (!isPlanningId(value)) {
    throw new TypeError("demand forecast ID must be a non-empty bounded identifier using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value as ServiceDemandForecastId;
}

export function isServiceDemandForecastId(value: unknown): value is ServiceDemandForecastId {
  return isPlanningId(value);
}

export function assertServiceSupplyPlanId(value: unknown): ServiceSupplyPlanId {
  if (!isPlanningId(value)) {
    throw new TypeError("supply plan ID must be a non-empty bounded identifier using letters, digits, dot, underscore, colon or hyphen.");
  }
  return value as ServiceSupplyPlanId;
}

export function isServiceSupplyPlanId(value: unknown): value is ServiceSupplyPlanId {
  return isPlanningId(value);
}
