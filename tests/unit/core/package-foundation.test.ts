import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

interface PackageManifest {
  name: string;
  version: string;
  license: string;
  type: string;
  sideEffects: boolean;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  exports: Record<string, Record<string, string>>;
  files: string[];
  scripts: Record<string, string>;
  main: string;
  module: string;
  types: string;
  repository: { type: string; url: string };
  homepage: string;
  bugs: { url: string };
  funding: { type: string; url: string };
  keywords: string[];
}

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));
const manifest = JSON.parse(
  readFileSync(path.join(repositoryRoot, "package.json"), "utf8"),
) as PackageManifest;

describe("MajikService package foundation", () => {
  it("declares the breaking 2.0 package identity and dependency ownership", () => {
    expect(manifest.name).toBe("@thezelijah/majik-service");
    expect(manifest.version).toBe("2.0.0");
    expect(manifest.license).toBe("Apache-2.0");
    expect(manifest.type).toBe("module");
    expect(manifest.sideEffects).toBe(false);

    expect(manifest.dependencies).toEqual({
      "@thezelijah/majik-sku": "^0.1.0",
      "@thezelijah/majik-money": "^2.2.0",
    });
    expect(manifest.dependencies).not.toHaveProperty("nanoid");
    expect(manifest.devDependencies).toEqual({
      "@types/node": "^26.6.12",
      typescript: "^7.1.2",
      vitest: "^5.1.2",
    });
  });

  it("exposes only the supported root, focused and utility package paths", () => {
    expect(manifest.exports).toEqual({
      ".": {
        types: "./dist/index.d.ts",
        import: "./dist/index.js",
        default: "./dist/index.js",
      },
      "./majik-service": {
        types: "./dist/majik-service.d.ts",
        import: "./dist/majik-service.js",
        default: "./dist/majik-service.js",
      },
      "./utils": {
        types: "./dist/core/utils/index.d.ts",
        import: "./dist/core/utils/index.js",
        default: "./dist/core/utils/index.js",
      },
    });
  });

  it("defines the complete build, test and package verification lifecycle", () => {
    expect(manifest.scripts).toMatchObject({
      build: "tsc -p tsconfig.build.json",
      typecheck: "tsc --noEmit -p tsconfig.json",
      test: "vitest run",
      "test:watch": "vitest",
      check:
        "npm run typecheck && npm test && npm run build && npm run test:package && npm run check:docs",
      prepublishOnly: "npm run check",
      "test:package": "node scripts/test-package.mjs",
      "check:docs": "node scripts/check-doc-links.mjs",
    });
  });

  it("keeps legacy root metadata aligned with the root export", () => {
    expect(manifest.main).toBe(manifest.exports["."]!.import);
    expect(manifest.module).toBe(manifest.exports["."]!.import);
    expect(manifest.types).toBe(manifest.exports["."]!.types);
  });

  it("declares complete repository and package discovery metadata", () => {
    expect(manifest.repository).toEqual({
      type: "git",
      url: "git+https://github.com/jedlsf/majik-service.git"
    });
    expect(manifest.homepage).toBe("https://github.com/jedlsf/majik-service#readme");
    expect(manifest.bugs.url).toBe("https://github.com/jedlsf/majik-service/issues");
    expect(manifest.funding).toEqual({
      type: "github",
      url: "https://github.com/sponsors/jedlsf"
    });
    expect(manifest.keywords.length).toBeGreaterThan(0);
    expect(new Set(manifest.keywords).size).toBe(manifest.keywords.length);
    for (const keyword of [
      "service-domain-sdk",
      "service-booking",
      "service-rental",
      "demand-forecasting",
      "financial-projections"
    ]) {
      expect(manifest.keywords).toContain(keyword);
    }
  });

  it("includes the consumer and legal documentation in the package allowlist", () => {
    for (const file of [
      "dist",
      "README.md",
      "MASTERPLAN.md",
      "ROADMAP.md",
      "CHECKLIST.md",
      "LICENSE",
      "SECURITY.md",
      "docs",
    ]) {
      expect(manifest.files).toContain(file);
    }
  });

  it("keeps the repository license explicit", () => {
    expect(existsSync(path.join(repositoryRoot, "LICENSE"))).toBe(true);
    expect(
      readFileSync(path.join(repositoryRoot, "LICENSE"), "utf8"),
    ).toContain("Apache License");
  });
});
