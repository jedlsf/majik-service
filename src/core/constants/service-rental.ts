/** Stable protocol version for standalone ServiceRentalAgreement envelopes. */
/**
 * Current schema version for the standalone ServiceRentalAgreement JSON envelope.
 */
export const MAJIK_SERVICE_RENTAL_SCHEMA_VERSION = 1 as const;

/** Rental agreement lifecycle values. Overdue is derived from an explicit asOf instant. */
/**
 * Frozen set of lifecycle states for standalone service rental agreements.
 */
export const ServiceRentalStatus = Object.freeze({
  RESERVED: "reserved",
  CHECKED_OUT: "checked-out",
  RETURNED: "returned",
  CANCELLED: "cancelled"
} as const);

/** Bounds applied to rental policies, agreements, asset references and wire payloads. */
/**
 * Bounds for standalone rental agreements, captured policy and charge histories.
 */
export const MAJIK_SERVICE_RENTAL_LIMITS = Object.freeze({
  assetReferences: 100,
  assetReferenceLength: 128,
  assetQuantity: 10_000,
  timeZoneLength: 128,
  cancellationReasonLength: 256,
  maximumDurationMinutes: 525_600,
  maximumExtensions: 20,
  lateFeeIntervalMinutes: 525_600,
  maximumLateFeeIntervals: 1_000_000,
  additionalCharges: 100,
  additionalChargeIdLength: 128,
  additionalChargeDescriptionLength: 256,
  moneyAmountDigits: 128,
  protocolBytes: 1_048_576
} as const);

/**
 * Frozen set of lifecycle states for standalone service rental agreements.
 */
export type ServiceRentalStatus =
  (typeof ServiceRentalStatus)[keyof typeof ServiceRentalStatus];
