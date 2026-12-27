import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

interface ExportConditions {
  types: string;
  import: string;
  default: string;
}

interface PackageManifest {
  exports: Record<string, ExportConditions>;
}

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));
const manifest = JSON.parse(
  readFileSync(path.join(repositoryRoot, "package.json"), "utf8")
) as PackageManifest;

describe("MajikService package exports", () => {
  it("exposes only the root, focused service and utility subpaths", () => {
    expect(Object.keys(manifest.exports)).toEqual([
      ".",
      "./majik-service",
      "./utils"
    ]);
  });

  it("maps every supported condition to the intended declaration and ESM file", () => {
    expect(manifest.exports).toEqual({
      ".": {
        types: "./dist/index.d.ts",
        import: "./dist/index.js",
        default: "./dist/index.js"
      },
      "./majik-service": {
        types: "./dist/majik-service.d.ts",
        import: "./dist/majik-service.js",
        default: "./dist/majik-service.js"
      },
      "./utils": {
        types: "./dist/core/utils/index.d.ts",
        import: "./dist/core/utils/index.js",
        default: "./dist/core/utils/index.js"
      }
    });
  });

  it("does not expose internal core implementation paths", () => {
    for (const exportPath of Object.keys(manifest.exports)) {
      expect(exportPath).not.toMatch(/^\.\/core(?:\/|$)/);
      expect(exportPath).not.toMatch(/^\.\/dist(?:\/|$)/);
      expect(exportPath).not.toContain("*");
    }
  });

  it("uses complete declaration and ESM conditions with build-local targets", () => {
    for (const [subpath, conditions] of Object.entries(manifest.exports)) {
      expect(Object.keys(conditions)).toEqual(["types", "import", "default"]);
      for (const target of Object.values(conditions)) {
        expect(target).toMatch(/^\.\/dist\//);
        expect(target).not.toContain("..");
      }
      expect(subpath).toBeDefined();
    }
  });
});
