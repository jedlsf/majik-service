import type { MajikMoney } from "@thezelijah/majik-money";
import type { MajikSKUBaseJSON } from "@thezelijah/majik-sku/majik-sku";
import type { ServiceType } from "../constants/service.js";
import { MAJIK_SERVICE_SCHEMA_VERSION } from "../constants/service-protocol.js";
import type { ServiceAttributes } from "../types/service-attributes.js";
import type { ServiceId } from "../types/service-id.js";
import type { ServiceMetadata, ServiceSettings } from "./service-domain.js";

/** Canonical JSON representation of one MajikMoney value. */
export interface ServiceMoneyDTO {
  readonly __type: "MajikMoney";
  /** Canonical integer string in minor currency units. */
  readonly amount: string;
  readonly currency: string;
}

/** Recursively projects live MajikMoney instances to their canonical DTO shape. */
export type ServiceProtocolValue<TValue> =
  TValue extends MajikMoney
    ? ServiceMoneyDTO
    : TValue extends readonly (infer TItem)[]
      ? readonly ServiceProtocolValue<TItem>[]
      : TValue extends object
        ? { readonly [TKey in keyof TValue]: ServiceProtocolValue<TValue[TKey]> }
        : TValue;

/**
 * Complete versioned JSON envelope for a service definition.
 * The service schema version and shared MajikSKU base version are independent.
 * Runtime capabilities and derived outputs are intentionally absent.
 */
export type MajikServiceJSON<
  TType extends string = ServiceType,
  TId extends ServiceId = ServiceId,
  TAttributes extends ServiceAttributes = ServiceAttributes
> = Omit<
  MajikSKUBaseJSON<ServiceMetadata<TType, TAttributes>, ServiceSettings, TId>,
  "__type" | "metadata"
> & {
  readonly schemaVersion: typeof MAJIK_SERVICE_SCHEMA_VERSION;
  readonly __type: "MajikService";
  readonly metadata: ServiceProtocolValue<
    MajikSKUBaseJSON<ServiceMetadata<TType, TAttributes>, ServiceSettings, TId>["metadata"]
  >;
};
