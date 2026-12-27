/**
 * Curated public surface for the MajikService domain.
 * Internal src/core implementation paths remain unsupported package imports.
 */
export * from "./constants/index.js";
export * from "./contracts/index.js";
export * from "./types/index.js";
export * from "./validation/index.js";
export * from "./capabilities/index.js";
export * from "./factory/index.js";
export * from "./pricing/index.js";
export * from "./costing/index.js";
export * from "./availability/index.js";
export * from "./capacity/index.js";
export * from "./booking/index.js";
export * from "./usage/index.js";
export * from "./rental/index.js";
export * from "./planning/index.js";
export * from "./finance/index.js";
export * from "./majik-service.js";
export { cloneServiceData } from "./utils/service-data.js";
export * from "./protocol/index.js";
