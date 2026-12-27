import { describe, expect, it } from "vitest";
import { MAJIK_SERVICE_DATA_SECURITY_LIMITS } from "../../../src/core/constants/service.js";
import { parseStrictJson } from "../../../src/core/serialization/strict-json.js";
import { cloneServiceData } from "../../../src/index.js";

describe("strict bounded JSON parser", () => {
  it("accepts valid JSON values", () => {
    expect(parseStrictJson('{"name":"service","items":[1,true,null]}', 1_024, "test"))
      .toEqual({ name: "service", items: [1, true, null] });
  });

  it("rejects duplicate root, nested and escaped-equivalent keys", () => {
    expect(() => parseStrictJson('{"schemaVersion":1,"schemaVersion":2}', 1_024, "test"))
      .toThrow(/duplicate object key/i);
    expect(() => parseStrictJson('{"metadata":{"type":"safe","type":"attacker"}}', 1_024, "test"))
      .toThrow(/duplicate object key/i);
    expect(() => parseStrictJson('{"name":"safe","\\u006eame":"attacker"}', 1_024, "test"))
      .toThrow(/duplicate object key/i);
  });

  it("rejects malformed JSON grammar", () => {
    for (const source of ["{", "[1,]", '{"x":01}', '{"x":"unterminated}']) {
      expect(() => parseStrictJson(source, 1_024, "test")).toThrow(/malformed/i);
    }
  });

  it("enforces byte, depth, container and aggregate budgets", () => {
    expect(() => parseStrictJson('"12345"', 4, "test")).toThrow(/protocol byte limit/i);
    expect(() => parseStrictJson("[".repeat(40) + "0" + "]".repeat(40), 1_024, "test"))
      .toThrow(/nesting depth/i);
    expect(() => parseStrictJson("[" + Array.from({ length: 513 }, () => "0").join(",") + "]", 4_096, "test"))
      .toThrow(/array length/i);

    const broad = "{" + Array.from({ length: 512 }, (_, index) =>
      JSON.stringify("field-" + index) + ":[" + Array.from({ length: 100 }, () => "0").join(",") + "]"
    ).join(",") + "}";
    expect(() => parseStrictJson(broad, 256_000, "test")).toThrow(/node count/i);

    expect(() => parseStrictJson(
      JSON.stringify("x".repeat(MAJIK_SERVICE_DATA_SECURITY_LIMITS.totalStringCharacters + 1)),
      1_100_000,
      "test"
    )).toThrow(/aggregate string character limit/i);
  });

  it("keeps prototype-pollution-shaped names as inert data", () => {
    const parsed = parseStrictJson(
      '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}',
      1_024,
      "test"
    );
    const cloned = cloneServiceData(parsed) as Record<string, unknown>;
    expect(Object.getPrototypeOf(cloned)).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(cloned, "__proto__")).toBe(true);
    expect(Object.getOwnPropertyDescriptor(Object.prototype, "polluted")).toBeUndefined();
  });
});
