/** Independent version of the MajikService service-definition JSON envelope. */
/**
 * Current schema version for the MajikService JSON envelope.
 */
export const MAJIK_SERVICE_SCHEMA_VERSION = 1 as const;

/** Bounds applied to the complete MajikService service-definition protocol. */
/**
 * Payload and parser limits for the MajikService V1 protocol.
 */
export const MAJIK_SERVICE_PROTOCOL_LIMITS = Object.freeze({
  protocolBytes: 2_097_152,
  moneyAmountDigits: 128
} as const);
