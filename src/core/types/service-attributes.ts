/** JSON-compatible values allowed in service-specific attributes. */
/**
 * A JSON-compatible value allowed inside service attributes.
 */
export type ServiceAttributeValue =
  | string
  | number
  | boolean
  | null
  | readonly ServiceAttributeValue[]
  | { readonly [key: string]: ServiceAttributeValue };

/** Readonly, typed attribute object whose values are bounded JSON data. */
/**
 * Readonly string-keyed record of JSON-compatible service attributes.
 */
export type ServiceAttributes = Readonly<Record<string, ServiceAttributeValue>>;
