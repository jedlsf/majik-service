import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));

function sourcePath(relativePath: string): string {
  return path.join(repositoryRoot, relativePath);
}

describe("MajikService v1 retirement", () => {
  it("removes obsolete standalone v1 source modules", () => {
    for (const relativePath of [
      "src/enums.ts",
      "src/types.ts",
      "src/utils.ts"
    ]) {
      expect(existsSync(sourcePath(relativePath)), relativePath).toBe(false);
    }
  });

  it("keeps the public source facades pointed at the new core barrel", () => {
    const rootFacade = readFileSync(sourcePath("src/index.ts"), "utf8");
    const focusedFacade = readFileSync(
      sourcePath("src/majik-service.ts"),
      "utf8"
    );

    expect(rootFacade).toContain('export * from "./majik-service.js";');
    expect(focusedFacade).toContain('export * from "./core/index.js";');
    expect(focusedFacade).not.toMatch(/export\s+class\s+MajikService/);
    expect(focusedFacade).not.toMatch(/static\s+initialize/);
    expect(focusedFacade).not.toMatch(/parseFromJSON|toJSON/);
    expect(focusedFacade).not.toMatch(/financeDirty|capacityPlan|MonthlyCapacity/);
  });

  it("establishes the internal core and public utility barrels", () => {
    const coreBarrel = readFileSync(sourcePath("src/core/index.ts"), "utf8");
    const utilityBarrel = readFileSync(
      sourcePath("src/core/utils/index.ts"),
      "utf8"
    );

    expect(coreBarrel).toContain("export {};");
    expect(utilityBarrel).toContain("export {};");
  });
});
