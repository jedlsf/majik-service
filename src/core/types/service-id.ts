import {
  MAJIK_SKU_SECURITY_LIMITS,
  isWithinCharacterLimit
} from "@thezelijah/majik-sku";
import type { Brand } from "@thezelijah/majik-sku/majik-sku";

/** Branded service identifier. MajikService never allocates identifiers. */
/**
 * Branded string identifier for one MajikService record.
 */
export type ServiceId = Brand<string, "MajikServiceId">;

/** Check whether a value is a canonical caller-supplied service identifier. */
/**
 * Checks whether an unknown value satisfies the ServiceId runtime rules.
 * @param value - Value to inspect.
 * @returns True when value is a valid service identifier.
 */
export function isServiceId(value: unknown): value is ServiceId {
  return typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    isWithinCharacterLimit(value, MAJIK_SKU_SECURITY_LIMITS.idLength);
}

/** Validate and brand a caller-supplied service identifier. */
/**
 * Validates and brands a caller-supplied service identifier.
 * @param value - Candidate identifier to validate.
 * @returns The same string typed as ServiceId.
 * @throws {TypeError} If the identifier is empty, untrimmed or outside the supported length.
 */
export function assertServiceId(value: unknown): ServiceId {
  if (!isServiceId(value)) {
    throw new TypeError(
      "service id must be a non-empty, trimmed string no longer than " +
        MAJIK_SKU_SECURITY_LIMITS.idLength +
        " characters."
    );
  }
  return value;
}
