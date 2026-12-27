/** Bounds for declarative usage meters, event batches, quota windows and overage calculations. */
/**
 * Bounds for usage meters, quota windows, event batches and aggregate quantities.
 */
export const MAJIK_SERVICE_USAGE_LIMITS = Object.freeze({
  meters: 100,
  quotas: 100,
  eventsPerBatch: 10_000,
  idLength: 128,
  nameLength: 200,
  unitLength: 64,
  timeZoneLength: 128,
  windowIdLength: 256,
  maximumEventQuantity: 1_000_000_000,
  maximumTotalQuantity: 1_000_000_000_000,
  maximumCarryoverUnits: 1_000_000_000,
  maximumBillingIncrement: 1_000_000
} as const);
