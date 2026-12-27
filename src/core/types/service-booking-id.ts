import { isWithinCharacterLimit, MAJIK_SKU_SECURITY_LIMITS } from "@thezelijah/majik-sku";
import type { Brand } from "@thezelijah/majik-sku/majik-sku";

/** Branded caller-owned booking identifier. MajikService never generates IDs. */
/**
 * Branded string identifier for one standalone ServiceBooking record.
 */
export type ServiceBookingId = Brand<string, "MajikServiceBookingId">;

/** Check whether a value is a valid caller-supplied booking identifier. */
/**
 * Checks whether an unknown value satisfies the ServiceBookingId runtime rules.
 * @param value - Value to inspect.
 * @returns True when value is a valid booking identifier.
 */
export function isServiceBookingId(value: unknown): value is ServiceBookingId {
  return typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    isWithinCharacterLimit(value, MAJIK_SKU_SECURITY_LIMITS.idLength);
}

/** Validate and brand a caller-supplied booking identifier. */
/**
 * Validates and brands a caller-supplied booking identifier.
 * @param value - Candidate identifier to validate.
 * @returns The same string typed as ServiceBookingId.
 * @throws {TypeError} If the identifier is invalid.
 */
export function assertServiceBookingId(value: unknown): ServiceBookingId {
  if (!isServiceBookingId(value)) {
    throw new TypeError(
      "booking id must be a non-empty, trimmed string no longer than " +
        MAJIK_SKU_SECURITY_LIMITS.idLength +
        " characters."
    );
  }
  return value;
}
