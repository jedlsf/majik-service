/** Bounds for caller-owned demand forecasts, supply plans and deterministic comparisons. */
export const MAJIK_SERVICE_PLANNING_LIMITS = Object.freeze({
  planPeriods: 1_000,
  idLength: 128,
  unitLength: 64,
  maximumQuantity: 1_000_000_000,
  maximumAggregateQuantity: 500_000_000_000,
  decimalPlaces: 4
} as const);
