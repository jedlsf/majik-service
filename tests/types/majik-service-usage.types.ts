import { MajikMoney } from "@thezelijah/majik-money";
import {
  aggregateServiceUsageEvents,
  assertServiceId,
  assertServiceUsageEventId,
  assertServiceUsageMeterId,
  createService,
  createServiceUsageEvent,
  evaluateServiceUsageQuota,
  normalizeServiceUsagePolicy,
  resolveServiceUsageWindow
} from "../../src/index.js";
import type {
  ServiceUsageAggregate,
  ServiceUsageEvent,
  ServiceUsageEventId,
  ServiceUsageMeter,
  ServiceUsageMeterId,
  ServiceUsagePolicy,
  ServiceUsageQuotaEvaluation,
  ServiceUsageQuotaPeriod,
  ServiceUsageWindow
} from "../../src/index.js";

const meterId: ServiceUsageMeterId = assertServiceUsageMeterId("api-requests");
const eventId: ServiceUsageEventId = assertServiceUsageEventId("event-001");
const meter: ServiceUsageMeter = {
  id: meterId,
  name: "API Requests",
  unit: "request",
  maximumEventQuantity: 10_000
};
const period: ServiceUsageQuotaPeriod = {
  unit: "month",
  timeZone: "Asia/Manila"
};
const policy: ServiceUsagePolicy = normalizeServiceUsagePolicy({
  meters: [meter],
  quotas: [{
    id: "monthly-api",
    meterId,
    period,
    includedUnits: 100,
    softLimitUnits: 120,
    hardLimitUnits: 150,
    rollover: { maximumCarryoverUnits: 20 },
    overagePricing: {
      unitPrice: MajikMoney.fromMajor(0.5, "PHP"),
      billingIncrement: 10,
      rounding: "ceil"
    }
  }]
});
const window: ServiceUsageWindow = resolveServiceUsageWindow(
  period,
  "2026-12-10T10:00:00+08:00"
);
const usageEvent: ServiceUsageEvent = createServiceUsageEvent({
  id: eventId,
  meterId,
  quantity: 125,
  occurredAt: "2026-12-10T10:00:00+08:00"
});
const aggregate: ServiceUsageAggregate = aggregateServiceUsageEvents(
  meter,
  window,
  [usageEvent],
  { duplicatePolicy: "ignore-identical" }
);
const quota: ServiceUsageQuotaEvaluation = evaluateServiceUsageQuota(
  policy,
  "monthly-api",
  { window, events: [usageEvent], previousCarryoverUnits: 5 }
);
const service = createService({
  id: assertServiceId("typed-usage-service"),
  name: "Typed Usage Service",
  category: "Digital",
  type: "usage-based",
  usagePolicy: policy
});
service.setUsagePolicy(policy);

// @ts-expect-error Usage meter IDs must be caller-validated branded identifiers.
const invalidMeter: ServiceUsageMeter = { id: "raw-meter", name: "Requests", unit: "request" };

// @ts-expect-error Usage event IDs must be caller-validated branded identifiers.
createServiceUsageEvent({ id: "raw-event", meterId, quantity: 1, occurredAt: "2026-12-10T10:00:00Z" });

// @ts-expect-error Usage event quantities are required.
const invalidEvent: ServiceUsageEvent = { id: eventId, meterId, occurredAt: "2026-12-10T10:00:00Z" };

void aggregate;
void quota;
void invalidMeter;
void invalidEvent;
