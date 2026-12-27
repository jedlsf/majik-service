import { describe, expect, it } from "vitest";
import { assertServiceId, cloneServiceData, isServiceId } from "../../../src/index.js";
import { MAJIK_SERVICE_DATA_SECURITY_LIMITS } from "../../../src/core/constants/service.js";

describe("MajikService data and identity boundaries", () => {
  it("clones bounded JSON-compatible records and arrays", () => {
    const source = { title: "Consultation", nested: { active: true, tags: ["remote", "professional"], metadata: null } };
    const cloned = cloneServiceData(source);
    expect(cloned).toEqual(source);
    expect(cloned).not.toBe(source);
    expect(cloned.nested).not.toBe(source.nested);
    expect(cloned.nested.tags).not.toBe(source.nested.tags);
  });

  it("rejects undefined and unsupported values instead of silently dropping them", () => {
    expect(() => cloneServiceData({ optional: undefined })).toThrow();
    expect(() => cloneServiceData({ amount: Number.NaN })).toThrow();
    expect(() => cloneServiceData({ amount: Number.POSITIVE_INFINITY })).toThrow();
    expect(() => cloneServiceData({ value: new Date() })).toThrow();
    expect(() => cloneServiceData({ value: () => "not data" })).toThrow();
    expect(() => cloneServiceData({ value: Symbol("not data") })).toThrow();
    expect(() => cloneServiceData({ value: 1n })).toThrow();
  });

  it("rejects accessor properties without invoking their getters", () => {
    let getterCalls = 0;
    const input = Object.defineProperty({}, "secret", {
      enumerable: true,
      get() { getterCalls += 1; return "must not be read"; }
    });
    expect(() => cloneServiceData(input)).toThrow();
    expect(getterCalls).toBe(0);
  });

  it("converts throwing proxy traps into controlled validation failures", () => {
    let trapCalls = 0;
    const proxy = new Proxy({}, {
      ownKeys() {
        trapCalls += 1;
        throw new Error("proxy inspection denied");
      }
    });

    expect(() => cloneServiceData(proxy)).toThrow();
    expect(trapCalls).toBe(1);
  });

  it("rejects cycles, sparse arrays, symbol keys and extra array properties", () => {
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;
    const sparse = new Array(2);
    const symbolKeyed = { value: "safe", [Symbol("hidden")]: "not safe" };
    const extraArrayProperty = Object.assign(["a"], { label: "not a JSON array" });
    expect(() => cloneServiceData(cyclic)).toThrow();
    expect(() => cloneServiceData(sparse)).toThrow();
    expect(() => cloneServiceData(symbolKeyed)).toThrow();
    expect(() => cloneServiceData(extraArrayProperty)).toThrow();
  });

  it("rejects non-plain nested objects and non-enumerable hidden data", () => {
    const hidden = Object.defineProperty({}, "invisible", { value: "hidden", enumerable: false });
    expect(() => cloneServiceData({ nested: new Map() })).toThrow();
    expect(() => cloneServiceData(hidden)).toThrow();
  });

  it("rejects object graphs that exceed shared SKU depth and collection limits", () => {
    let nested: Record<string, unknown> = {};
    for (let index = 0; index < 40; index += 1) nested = { child: nested };
    expect(() => cloneServiceData(nested)).toThrow();
    expect(() => cloneServiceData(Object.fromEntries(
      Array.from({ length: 513 }, (_, index) => ["field-" + index, index])
    ))).toThrow();
  });

  it("rejects aggregate graph-node and string budgets", () => {
    const wide: Record<string, readonly number[]> = Object.fromEntries(
      Array.from({ length: 512 }, (_, index) => [
        "field-" + index,
        Array.from({ length: 100 }, (_, value) => value)
      ])
    );
    expect(() => cloneServiceData(wide)).toThrow(/maximum input graph node count/i);
    expect(() => cloneServiceData("x".repeat(MAJIK_SERVICE_DATA_SECURITY_LIMITS.totalStringCharacters + 1)))
      .toThrow(/aggregate string character limit/i);
  });

  it("keeps prototype-pollution-shaped keys inert", () => {
    const payload = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}') as unknown;
    const cloned = cloneServiceData(payload) as Record<string, unknown>;
    expect(Object.getPrototypeOf(cloned)).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(cloned, "__proto__")).toBe(true);
    expect(Object.prototype.hasOwnProperty.call(cloned, "constructor")).toBe(true);
    expect(Object.getOwnPropertyDescriptor(Object.prototype, "polluted")).toBeUndefined();
  });

  it("does not read proxy properties through the get trap", () => {
    let calls = 0;
    const proxy = new Proxy({ value: "safe" }, {
      get() { calls += 1; throw new Error("unexpected read"); }
    });
    expect(cloneServiceData(proxy)).toEqual({ value: "safe" });
    expect(calls).toBe(0);
  });

  it("validates and brands caller-supplied service identifiers", () => {
    const serviceId = assertServiceId("consultation-001");
    expect(serviceId).toBe("consultation-001");
    expect(isServiceId(serviceId)).toBe(true);
    expect(isServiceId("")).toBe(false);
    expect(isServiceId(" padded ")).toBe(false);
    expect(() => assertServiceId("")).toThrow();
    expect(() => assertServiceId(" padded ")).toThrow();
    expect(() => assertServiceId("x".repeat(257))).toThrow();
  });
});
