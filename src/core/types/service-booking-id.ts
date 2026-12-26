import { isWithinCharacterLimit, MAJIK_SKU_SECURITY_LIMITS } from "@thezelijah/majik-sku";
import type { Brand } from "@thezelijah/majik-sku/majik-sku";

/** Branded caller-owned booking identifier. MajikService never generates IDs. */
export type ServiceBookingId = Brand<string, "MajikServiceBookingId">;

/** Check whether a value is a valid caller-supplied booking identifier. */
export function isServiceBookingId(value: unknown): value is ServiceBookingId {
  return typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    isWithinCharacterLimit(value, MAJIK_SKU_SECURITY_LIMITS.idLength);
}

/** Validate and brand a caller-supplied booking identifier. */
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
