import {
  MAJIK_SKU_SECURITY_LIMITS,
  isWithinCharacterLimit
} from "@thezelijah/majik-sku";
import type { Brand } from "@thezelijah/majik-sku/majik-sku";

/** Branded service identifier. MajikService never allocates identifiers. */
export type ServiceId = Brand<string, "MajikServiceId">;

/** Check whether a value is a canonical caller-supplied service identifier. */
export function isServiceId(value: unknown): value is ServiceId {
  return typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    isWithinCharacterLimit(value, MAJIK_SKU_SECURITY_LIMITS.idLength);
}

/** Validate and brand a caller-supplied service identifier. */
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
