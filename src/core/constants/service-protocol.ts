/** Independent version of the MajikService service-definition JSON envelope. */
export const MAJIK_SERVICE_SCHEMA_VERSION = 1 as const;

/** Bounds applied to the complete MajikService service-definition protocol. */
export const MAJIK_SERVICE_PROTOCOL_LIMITS = Object.freeze({
  protocolBytes: 2_097_152,
  moneyAmountDigits: 128
} as const);
