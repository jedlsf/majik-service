import type { MajikMoney } from "@thezelijah/majik-money";
import { MAJIK_SKU_BASE_SCHEMA_VERSION } from "@thezelijah/majik-sku";
import type { ServiceStatus, ServiceType } from "../constants/service.js";
import { MAJIK_SERVICE_SCHEMA_VERSION } from "../constants/service-protocol.js";
import type { ServiceAttributes } from "../types/service-attributes.js";
import type { ServiceId } from "../types/service-id.js";
import type { ServiceMetadata, ServiceSettings } from "./service-domain.js";

/** Canonical JSON representation of one MajikMoney value. */
/**
 * Canonical wire representation of a MajikMoney amount in minor currency units.
 */
export interface ServiceMoneyDTO {
  readonly __type: "MajikMoney";
  /** Canonical integer string in minor currency units. */
  readonly amount: string;
  readonly currency: string;
}

/** Recursively projects live MajikMoney instances to their canonical DTO shape. */
/**
 * JSON-compatible protocol value accepted by the service serialization boundary.
 */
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
export interface MajikServiceJSON<
  TType extends string = ServiceType,
  TId extends ServiceId = ServiceId,
  TAttributes extends ServiceAttributes = ServiceAttributes
> {
  readonly schemaVersion: typeof MAJIK_SERVICE_SCHEMA_VERSION;
  readonly baseSchemaVersion: typeof MAJIK_SKU_BASE_SCHEMA_VERSION;
  readonly __type: "MajikService";
  readonly __object: "json";
  readonly id: TId;
  readonly slug: string;
  readonly name: string;
  readonly category: string;
  readonly type: TType;
  readonly status: ServiceStatus;
  readonly timestamp: string;
  readonly last_update: string;
  readonly metadata: ServiceProtocolValue<ServiceMetadata<TType, TAttributes>>;
  readonly settings: ServiceSettings;
}
