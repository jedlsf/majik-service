/** Bounded inputs for deterministic service-level financial projections. */
/**
 * Bounds for financial projection periods, pricing/costing inputs and scenario adjustments.
 */
export const MAJIK_SERVICE_FINANCIAL_LIMITS = Object.freeze({
  periods: 1_000,
  scenarios: 50,
  adjustmentsPerScenario: 500,
  idLength: 128,
  nameLength: 200,
  maximumAggregateQuantity: 500_000_000_000,
  maximumMinorDigits: 40
} as const);
