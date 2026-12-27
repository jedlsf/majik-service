import {
  assertServiceDemandForecastId,
  assertServiceId,
  assertServiceSupplyPlanId,
  assertServiceUsageMeterId,
  createService,
  createStandaloneServiceDemandForecast,
  createStandaloneServiceSupplyPlan,
  evaluateServicePlanning,
  normalizeServiceDemandForecast
} from "../../src/index.js";
import type {
  ServiceDemandForecast,
  ServiceDemandForecastId,
  ServicePlanningBasis,
  ServicePlanningEvaluation,
  ServicePlanningPeriod,
  ServiceSupplyPlan,
  ServiceSupplyPlanId
} from "../../src/index.js";

const serviceId = assertServiceId("planning-types-service");
const forecastId: ServiceDemandForecastId = assertServiceDemandForecastId("monthly-demand");
const supplyId: ServiceSupplyPlanId = assertServiceSupplyPlanId("monthly-supply");
const period = {
  startAt: "2027-01-01T00:00:00Z",
  endAt: "2027-02-01T00:00:00Z"
};
const bookingsBasis: ServicePlanningBasis = { kind: "bookings", unit: "booking" };
const forecast: ServiceDemandForecast = createStandaloneServiceDemandForecast({
  id: forecastId,
  serviceId,
  basis: bookingsBasis,
  periods: [{ period, expectedQuantity: 100, minimumQuantity: 80, maximumQuantity: 120 }]
});
const supply: ServiceSupplyPlan = createStandaloneServiceSupplyPlan({
  id: supplyId,
  serviceId,
  basis: bookingsBasis,
  periods: [{ period, capacityQuantity: 110, committedQuantity: 60 }]
});
const result: ServicePlanningEvaluation = evaluateServicePlanning(forecast, supply);
const canonicalPeriod: ServicePlanningPeriod = forecast.periods[0]!.period;
const service = createService({
  id: serviceId,
  name: "Planning service",
  category: "Tests",
  type: "event"
});
const serviceForecast: ServiceDemandForecast = service.createDemandForecast({
  id: forecastId,
  basis: { kind: "participants", unit: "participant" },
  periods: [{ period, expectedQuantity: 48 }]
});
const serviceSupply: ServiceSupplyPlan = service.createSupplyPlan({
  id: supplyId,
  basis: { kind: "participants", unit: "participant" },
  periods: [{ period, capacityQuantity: 60, committedQuantity: 12 }]
});
const serviceResult: ServicePlanningEvaluation = service.evaluatePlanning(serviceForecast, serviceSupply);
const normalized: ServiceDemandForecast = normalizeServiceDemandForecast(forecast);

void result;
void canonicalPeriod;
void serviceResult;
void normalized;

// @ts-expect-error Demand forecast IDs must be branded and caller-assigned.
const invalidForecastId: ServiceDemandForecastId = "raw-forecast";

// @ts-expect-error Supply plan IDs must be branded and caller-assigned.
const invalidSupplyId: ServiceSupplyPlanId = "raw-supply";

// @ts-expect-error The measure and unit must remain a valid discriminated pair.
const invalidBasis: ServicePlanningBasis = { kind: "participants", unit: "booking" };

// @ts-expect-error Bookings are a discrete integer measure at runtime and a branded plan ID at compile time.
service.createDemandForecast({ id: "unbranded", basis: bookingsBasis, periods: [{ period, expectedQuantity: 2 }] });

void invalidForecastId;
void invalidSupplyId;
void invalidBasis;
