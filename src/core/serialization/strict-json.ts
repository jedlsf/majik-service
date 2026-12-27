import { MAJIK_SKU_SECURITY_LIMITS } from "@thezelijah/majik-sku";
import { accountServiceDataKey, accountServiceDataNode, createServiceDataBudget } from "../utils/service-data.js";

const NUMBER_PATTERN = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;

function utf8ByteLength(value: string, maximumBytes: number): number {
  let bytes = 0;
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);
    if (codeUnit <= 0x7f) bytes += 1;
    else if (codeUnit <= 0x7ff) bytes += 2;
    else if (codeUnit >= 0xd800 && codeUnit <= 0xdbff && index + 1 < value.length) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) { bytes += 4; index += 1; }
      else bytes += 3;
    } else bytes += 3;
    if (bytes > maximumBytes) return bytes;
  }
  return bytes;
}

/** Reject duplicate decoded object keys before JSON.parse applies last-key-wins semantics. */
/** Parse bounded JSON text after rejecting duplicate decoded object keys and structural inputs outside the configured limits. */
export function parseStrictJson(source: string, maximumBytes: number, fieldName: string): unknown {
  if (utf8ByteLength(source, maximumBytes) > maximumBytes) {
    throw new RangeError(fieldName + " JSON exceeds the configured protocol byte limit of " + maximumBytes + ".");
  }
  const budget = createServiceDataBudget();
  let cursor = 0;
  const malformed = (): never => { throw new SyntaxError(fieldName + " JSON is malformed."); };
  const skipWhitespace = (): void => {
    while (source[cursor] === " " || source[cursor] === "\t" || source[cursor] === "\r" || source[cursor] === "\n") cursor += 1;
  };
  const readString = (): string => {
    const start = cursor;
    if (source[cursor] !== "\"") malformed();
    cursor += 1;
    while (cursor < source.length) {
      const codeUnit = source.charCodeAt(cursor);
      if (codeUnit === 0x22) {
        cursor += 1;
        try { return JSON.parse(source.slice(start, cursor)) as string; }
        catch { return malformed(); }
      }
      if (codeUnit < 0x20) malformed();
      if (codeUnit === 0x5c) {
        cursor += 1;
        const escape = source[cursor];
        if (escape === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(source.slice(cursor + 1, cursor + 5))) malformed();
          cursor += 5;
        } else {
          if (escape !== "\"" && escape !== "\\" && escape !== "/" && escape !== "b" && escape !== "f" && escape !== "n" && escape !== "r" && escape !== "t") malformed();
          cursor += 1;
        }
      } else cursor += 1;
    }
    return malformed();
  };
  const isDelimiter = (character: string | undefined): boolean =>
    character === undefined || character === " " || character === "\t" || character === "\r" ||
    character === "\n" || character === "," || character === "]" || character === "}";

  const parseValue = (depth: number): void => {
    skipWhitespace();
    const character = source[cursor];
    if (character === "\"") {
      accountServiceDataNode(budget, readString(), fieldName);
      return;
    }
    if (character === "{") {
      accountServiceDataNode(budget, undefined, fieldName);
      if (depth > MAJIK_SKU_SECURITY_LIMITS.objectNesting) throw new RangeError(fieldName + " JSON exceeds the maximum nesting depth.");
      cursor += 1;
      skipWhitespace();
      if (source[cursor] === "}") { cursor += 1; return; }
      const keys = new Set<string>();
      let propertyCount = 0;
      while (true) {
        skipWhitespace();
        const key = readString();
        accountServiceDataKey(budget, key, fieldName);
        if (keys.has(key)) throw new SyntaxError(fieldName + " JSON contains a duplicate object key: " + key + ".");
        keys.add(key);
        propertyCount += 1;
        if (propertyCount > MAJIK_SKU_SECURITY_LIMITS.objectProperties) throw new RangeError(fieldName + " JSON exceeds the maximum object property count.");
        skipWhitespace();
        if (source[cursor] !== ":") malformed();
        cursor += 1;
        parseValue(depth + 1);
        skipWhitespace();
        if (source[cursor] === "}") { cursor += 1; return; }
        if (source[cursor] !== ",") malformed();
        cursor += 1;
      }
    }
    if (character === "[") {
      accountServiceDataNode(budget, undefined, fieldName);
      if (depth > MAJIK_SKU_SECURITY_LIMITS.objectNesting) throw new RangeError(fieldName + " JSON exceeds the maximum nesting depth.");
      cursor += 1;
      skipWhitespace();
      if (source[cursor] === "]") { cursor += 1; return; }
      let count = 0;
      while (true) {
        count += 1;
        if (count > MAJIK_SKU_SECURITY_LIMITS.objectProperties) throw new RangeError(fieldName + " JSON exceeds the maximum array length.");
        parseValue(depth + 1);
        skipWhitespace();
        if (source[cursor] === "]") { cursor += 1; return; }
        if (source[cursor] !== ",") malformed();
        cursor += 1;
      }
    }
    for (const literal of ["true", "false", "null"] as const) {
      if (source.startsWith(literal, cursor)) {
        cursor += literal.length;
        if (!isDelimiter(source[cursor])) malformed();
        accountServiceDataNode(budget, undefined, fieldName);
        return;
      }
    }
    NUMBER_PATTERN.lastIndex = cursor;
    const number = NUMBER_PATTERN.exec(source);
    if (number !== null) {
      cursor = NUMBER_PATTERN.lastIndex;
      if (!isDelimiter(source[cursor])) malformed();
      accountServiceDataNode(budget, undefined, fieldName);
      return;
    }
    malformed();
  };

  skipWhitespace();
  parseValue(1);
  skipWhitespace();
  if (cursor !== source.length) malformed();
  try { return JSON.parse(source) as unknown; }
  catch { return malformed(); }
}
