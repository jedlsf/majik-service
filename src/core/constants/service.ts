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

/** Additional service-owned resource bounds; graph limits come from MajikSKU. */
export const MAJIK_SERVICE_LIMITS = Object.freeze({
  capabilities: 100
} as const);
