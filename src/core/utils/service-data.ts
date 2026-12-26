import {
  MAJIK_SKU_SECURITY_LIMITS,
  assertSafeDataGraph,
  isPlainRecord
} from "@thezelijah/majik-sku";

function fail(fieldName: string, reason: string): never {
  throw new TypeError(fieldName + " " + reason);
}

function cloneValue(
  value: unknown,
  fieldName: string,
  ancestors: WeakSet<object>,
  depth: number
): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) fail(fieldName, "must contain only finite numbers.");
    return value;
  }
  if (typeof value !== "object") {
    fail(fieldName, "contains an unsupported value.");
  }
  if (depth > MAJIK_SKU_SECURITY_LIMITS.objectNesting) {
    fail(
      fieldName,
      "exceeds the maximum object nesting depth of " +
        MAJIK_SKU_SECURITY_LIMITS.objectNesting +
        "."
    );
  }
  if (ancestors.has(value)) fail(fieldName, "contains a circular reference.");

  ancestors.add(value);
  try {
    let isArray = false;
    try {
      isArray = Array.isArray(value);
    } catch {
      fail(fieldName, "cannot be inspected safely.");
    }

    let keys: PropertyKey[];
    try {
      keys = Reflect.ownKeys(value);
    } catch {
      fail(fieldName, "contains unreadable properties.");
    }

    if (isArray) {
      const lengthDescriptor = Object.getOwnPropertyDescriptor(value, "length");
      const length: unknown = lengthDescriptor?.value;
      if (
        typeof length !== "number" ||
        !Number.isSafeInteger(length) ||
        length < 0 ||
        length > MAJIK_SKU_SECURITY_LIMITS.objectProperties
      ) {
        fail(fieldName, "exceeds the maximum supported array length.");
      }
      if (keys.length !== length + 1) {
        fail(fieldName, "must be a dense array without additional properties.");
      }

      const output: unknown[] = [];
      for (let index = 0; index < length; index += 1) {
        let descriptor: PropertyDescriptor | undefined;
        try {
          descriptor = Object.getOwnPropertyDescriptor(value, String(index));
        } catch {
          fail(fieldName + "[" + index + "]", "cannot be inspected safely.");
        }
        if (
          descriptor === undefined ||
          !descriptor.enumerable ||
          !("value" in descriptor)
        ) {
          fail(
            fieldName + "[" + index + "]",
            "must be an enumerable own data property."
          );
        }
        output.push(
          cloneValue(
            descriptor.value,
            fieldName + "[" + index + "]",
            ancestors,
            depth + 1
          )
        );
      }

      for (const key of keys) {
        if (key === "length") continue;
        if (typeof key !== "string" || !/^(0|[1-9][0-9]*)$/.test(key)) {
          fail(fieldName, "contains an unsupported array property.");
        }
        const index = Number(key);
        if (!Number.isSafeInteger(index) || index < 0 || index >= length) {
          fail(fieldName, "contains an unsupported array property.");
        }
      }
      return output;
    }

    let plain = false;
    try {
      plain = isPlainRecord(value);
    } catch {
      fail(fieldName, "cannot be inspected safely.");
    }
    if (!plain) fail(fieldName, "must contain only plain objects, arrays and JSON primitives.");
    if (keys.length > MAJIK_SKU_SECURITY_LIMITS.objectProperties) {
      fail(
        fieldName,
        "exceeds the maximum object property count of " +
          MAJIK_SKU_SECURITY_LIMITS.objectProperties +
          "."
      );
    }

    const output: Record<string, unknown> = Object.create(null) as Record<
      string,
      unknown
    >;
    for (const key of keys) {
      if (typeof key !== "string" || key === "toJSON") {
        fail(fieldName, "cannot contain symbol keys or custom toJSON properties.");
      }
      let descriptor: PropertyDescriptor | undefined;
      try {
        descriptor = Object.getOwnPropertyDescriptor(value, key);
      } catch {
        fail(fieldName + "." + key, "cannot be inspected safely.");
      }
      if (
        descriptor === undefined ||
        !descriptor.enumerable ||
        !("value" in descriptor)
      ) {
        fail(
          fieldName + "." + key,
          "must be an enumerable own data property."
        );
      }
      Object.defineProperty(output, key, {
        value: cloneValue(
          descriptor.value,
          fieldName + "." + key,
          ancestors,
          depth + 1
        ),
        enumerable: true,
        configurable: true,
        writable: true
      });
    }
    return output;
  } finally {
    ancestors.delete(value);
  }
}

/**
 * Deep-clone a bounded JSON value using own data descriptors only.
 * Undefined values, accessors, sparse arrays, symbols, cycles and class
 * instances are rejected rather than coerced or silently removed.
 */
export function cloneServiceData<T>(
  value: T,
  fieldName = "service data"
): T {
  const cloned = cloneValue(value, fieldName, new WeakSet<object>(), 1);
  assertSafeDataGraph(cloned, fieldName);
  return cloned as T;
}
