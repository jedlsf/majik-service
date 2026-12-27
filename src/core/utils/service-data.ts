import {
  MAJIK_SKU_SECURITY_LIMITS,
  assertSafeDataGraph,
  isPlainRecord
} from "@thezelijah/majik-sku";
import { MAJIK_SERVICE_DATA_SECURITY_LIMITS } from "../constants/service.js";

/** Mutable per-operation counters used to enforce aggregate service-data graph and string limits. */
export interface ServiceDataBudget { nodes: number; stringCharacters: number; }

/** Create a fresh aggregate budget for one service-data clone or parse operation. */
export function createServiceDataBudget(): ServiceDataBudget {
  return { nodes: 0, stringCharacters: 0 };
}

/** Add one visited value to the aggregate node budget and reject the operation when its limit is exceeded. */
export function accountServiceDataNode(budget: ServiceDataBudget, value: unknown, fieldName: string): void {
  budget.nodes += 1;
  if (budget.nodes > MAJIK_SERVICE_DATA_SECURITY_LIMITS.totalNodes) {
    throw new RangeError(fieldName + " exceeds the maximum input graph node count of " + MAJIK_SERVICE_DATA_SECURITY_LIMITS.totalNodes + ".");
  }
  if (typeof value === "string") {
    budget.stringCharacters += value.length;
    if (budget.stringCharacters > MAJIK_SERVICE_DATA_SECURITY_LIMITS.totalStringCharacters) {
      throw new RangeError(fieldName + " exceeds the aggregate string character limit of " + MAJIK_SERVICE_DATA_SECURITY_LIMITS.totalStringCharacters + ".");
    }
  }
}

/** Add an object key's characters to the aggregate string budget and reject an over-budget operation. */
export function accountServiceDataKey(budget: ServiceDataBudget, key: string, fieldName: string): void {
  budget.stringCharacters += key.length;
  if (budget.stringCharacters > MAJIK_SERVICE_DATA_SECURITY_LIMITS.totalStringCharacters) {
    throw new RangeError(fieldName + " exceeds the aggregate string character limit of " + MAJIK_SERVICE_DATA_SECURITY_LIMITS.totalStringCharacters + ".");
  }
}

function fail(fieldName: string, reason: string): never {
  throw new TypeError(fieldName + " " + reason);
}

function cloneValue(
  value: unknown,
  fieldName: string,
  ancestors: WeakSet<object>,
  depth: number,
  budget: ServiceDataBudget
): unknown {
  accountServiceDataNode(budget, value, fieldName);
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) fail(fieldName, "must contain only finite numbers.");
    return value;
  }
  if (typeof value !== "object") fail(fieldName, "contains an unsupported value.");
  if (depth > MAJIK_SKU_SECURITY_LIMITS.objectNesting) {
    fail(fieldName, "exceeds the maximum object nesting depth of " + MAJIK_SKU_SECURITY_LIMITS.objectNesting + ".");
  }
  if (ancestors.has(value)) fail(fieldName, "contains a circular reference.");
  ancestors.add(value);
  try {
    let isArray = false;
    try { isArray = Array.isArray(value); }
    catch { fail(fieldName, "cannot be inspected safely."); }
    let keys: PropertyKey[];
    try { keys = Reflect.ownKeys(value); }
    catch { fail(fieldName, "contains unreadable properties."); }

    if (isArray) {
      const lengthDescriptor = Object.getOwnPropertyDescriptor(value, "length");
      const length: unknown = lengthDescriptor?.value;
      if (typeof length !== "number" || !Number.isSafeInteger(length) || length < 0 ||
        length > MAJIK_SKU_SECURITY_LIMITS.objectProperties) {
        fail(fieldName, "exceeds the maximum supported array length.");
      }
      if (keys.length !== length + 1) fail(fieldName, "must be a dense array without additional properties.");
      const output: unknown[] = [];
      for (let index = 0; index < length; index += 1) {
        const propertyKey = String(index);
        accountServiceDataKey(budget, propertyKey, fieldName);
        let descriptor: PropertyDescriptor | undefined;
        try { descriptor = Object.getOwnPropertyDescriptor(value, propertyKey); }
        catch { fail(fieldName + "[" + index + "]", "cannot be inspected safely."); }
        if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
          fail(fieldName + "[" + index + "]", "must be an enumerable own data property.");
        }
        output.push(cloneValue(descriptor.value, fieldName + "[" + index + "]", ancestors, depth + 1, budget));
      }
      for (const key of keys) {
        if (key === "length") continue;
        if (typeof key !== "string" || !/^(0|[1-9][0-9]*)$/.test(key)) fail(fieldName, "contains an unsupported array property.");
        const index = Number(key);
        if (!Number.isSafeInteger(index) || index < 0 || index >= length) fail(fieldName, "contains an unsupported array property.");
      }
      return output;
    }

    let plain = false;
    try { plain = isPlainRecord(value); }
    catch { fail(fieldName, "cannot be inspected safely."); }
    if (!plain) fail(fieldName, "must contain only plain objects, arrays and JSON primitives.");
    if (keys.length > MAJIK_SKU_SECURITY_LIMITS.objectProperties) {
      fail(fieldName, "exceeds the maximum object property count of " + MAJIK_SKU_SECURITY_LIMITS.objectProperties + ".");
    }
    const output: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    for (const key of keys) {
      if (typeof key !== "string" || key === "toJSON") fail(fieldName, "cannot contain symbol keys or custom toJSON properties.");
      accountServiceDataKey(budget, key, fieldName);
      let descriptor: PropertyDescriptor | undefined;
      try { descriptor = Object.getOwnPropertyDescriptor(value, key); }
      catch { fail(fieldName + "." + key, "cannot be inspected safely."); }
      if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
        fail(fieldName + "." + key, "must be an enumerable own data property.");
      }
      Object.defineProperty(output, key, {
        value: cloneValue(descriptor.value, fieldName + "." + key, ancestors, depth + 1, budget),
        enumerable: true, configurable: true, writable: true
      });
    }
    return output;
  } finally {
    ancestors.delete(value);
  }
}

/**
 * Clone bounded JSON data through own data descriptors only. Accessors,
 * cycles, symbols, sparse arrays, exotic prototypes and over-budget graphs
 * reject. Proxy traps may run during introspection; transparent proxies
 * cannot be reliably detected in the same realm and are not sandboxed here.
 */
export function cloneServiceData<T>(value: T, fieldName = "service data"): T {
  const cloned = cloneValue(value, fieldName, new WeakSet<object>(), 1, createServiceDataBudget());
  assertSafeDataGraph(cloned, fieldName);
  return cloned as T;
}
