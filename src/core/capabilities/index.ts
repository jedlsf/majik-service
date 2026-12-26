/**
 * MajikService composes the capability contracts and registry from MajikSKU.
 * Runtime capabilities are attached to a service instance and are not
 * persisted in service metadata or included in its base JSON projection.
 */
export { MajikSKUCapabilityRegistry } from "@thezelijah/majik-sku/capabilities";
export type {
  MajikSKUCapability,
  MajikSKUCapabilityForKey
} from "@thezelijah/majik-sku/capabilities";
