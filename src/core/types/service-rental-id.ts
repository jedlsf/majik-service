import { isWithinCharacterLimit, MAJIK_SKU_SECURITY_LIMITS } from "@thezelijah/majik-sku";
import type { Brand } from "@thezelijah/majik-sku/majik-sku";

/** Branded caller-owned rental agreement identifier. The SDK never generates IDs. */
export type ServiceRentalAgreementId = Brand<string, "MajikServiceRentalAgreementId">;

/** Check whether a value is a valid caller-supplied rental agreement identifier. */
export function isServiceRentalAgreementId(value: unknown): value is ServiceRentalAgreementId {
  return typeof value === "string" &&
    value.length > 0 &&
    value.trim() === value &&
    isWithinCharacterLimit(value, MAJIK_SKU_SECURITY_LIMITS.idLength);
}

/** Validate and brand a caller-supplied rental agreement identifier. */
export function assertServiceRentalAgreementId(value: unknown): ServiceRentalAgreementId {
  if (!isServiceRentalAgreementId(value)) {
    throw new TypeError(
      "rental agreement id must be a non-empty, trimmed string no longer than " +
        MAJIK_SKU_SECURITY_LIMITS.idLength +
        " characters."
    );
  }
  return value;
}
