/** Built-in service classifications. Custom string-literal types remain supported. */
export const ServiceType = Object.freeze({
  APPOINTMENT: "appointment",
  PROJECT: "project",
  USAGE_BASED: "usage-based",
  RENTAL: "rental",
  RECURRING: "recurring",
  EVENT: "event",
  DIGITAL: "digital",
  OTHER: "other"
} as const);

/** Union of built-in service classifications. */
export type ServiceType = (typeof ServiceType)[keyof typeof ServiceType];

/** Service lifecycle states. Booking/capacity state is modeled separately. */
export const ServiceStatus = Object.freeze({
  DRAFT: "draft",
  ACTIVE: "active",
  ARCHIVED: "archived",
  DISCONTINUED: "discontinued"
} as const);

/** Union of built-in service lifecycle states. */
export type ServiceStatus = (typeof ServiceStatus)[keyof typeof ServiceStatus];

/** Service catalogue visibility states. */
export const ServiceVisibility = Object.freeze({
  PRIVATE: "private",
  PUBLIC: "public",
  UNLISTED: "unlisted"
} as const);

/** Union of built-in service visibility states. */
export type ServiceVisibility =
  (typeof ServiceVisibility)[keyof typeof ServiceVisibility];

import { MAJIK_SKU_SECURITY_LIMITS } from "@thezelijah/majik-sku";

/** Service-owned bounds aligned with the shared MajikSKU capability registry. */
export const MAJIK_SERVICE_LIMITS = Object.freeze({
  capabilities: MAJIK_SKU_SECURITY_LIMITS.capabilityRegistrations
} as const);


/** Bounded declarative pricing limits; values are shared by validation and quoting. */
export const MAJIK_SERVICE_PRICING_LIMITS = Object.freeze({
  components: 250,
  options: 100,
  adjustments: 100,
  tiersPerComponent: 250,
  quoteTaxes: 100,
  idLength: 128,
  nameLength: 200,
  unitLength: 64,
  extensionKeyLength: 128,
  maximumQuantity: 1_000_000_000,
  maximumIncrement: 1_000_000
} as const);


/** Bounded declarative costing limits shared by normalization and estimation. */
export const MAJIK_SERVICE_COSTING_LIMITS = Object.freeze({
  components: 250,
  idLength: 128,
  nameLength: 200,
  categoryLength: 128,
  unitLength: 64,
  maximumQuantity: 1_000_000_000,
  maximumIncrement: 1_000_000
} as const);

/** Bounded schedule and time-zone evaluation limits for Phase 4. */
export const MAJIK_SERVICE_AVAILABILITY_LIMITS = Object.freeze({
  windows: 112,
  dateOverrides: 366,
  blackouts: 512,
  idLength: 128,
  reasonLength: 256,
  timeZoneLength: 128,
  maximumDurationMinutes: 44_640,
  maximumNoticeMinutes: 525_600,
  maximumAdvanceDays: 366,
  maximumBufferMinutes: 10_080,
  maximumCapacity: 1_000_000,
  evaluationLocalDays: 40
} as const);

/** Bounded service and resource capacity limits for Phase 4. */
export const MAJIK_SERVICE_CAPACITY_LIMITS = Object.freeze({
  resourceRequirements: 100,
  resourceKeyLength: 128,
  referenceLength: 128,
  occupancies: 10_000,
  maximumCapacity: 1_000_000,
  maximumBufferMinutes: 10_080
} as const);


/** Aggregate input limits applied before service data is cloned or parsed. */
export const MAJIK_SERVICE_DATA_SECURITY_LIMITS = Object.freeze({
  totalNodes: 50_000,
  totalStringCharacters: 1_048_576
} as const);
