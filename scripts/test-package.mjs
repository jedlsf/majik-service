import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const manifest = JSON.parse(
  readFileSync(path.join(repositoryRoot, "package.json"), "utf8")
);
const isWindows = process.platform === "win32";
const temporaryRoot = path.join(
  os.tmpdir(),
  "majik-service-package-smoke-" + process.pid + "-" + Date.now()
);

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    stdio: "pipe",
    ...options
  });
}

function normalizePackPath(value) {
  return value
    .replaceAll("\\", "/")
    .replace(/^package\//, "")
    .replace(/^\.\//, "");
}

try {
  const requiredBuildFiles = [
    "dist/index.js",
    "dist/index.d.ts",
    "dist/majik-service.js",
    "dist/majik-service.d.ts",
    "dist/core/index.js",
    "dist/core/index.d.ts",
    "dist/core/utils/index.js",
    "dist/core/utils/index.d.ts"
  ];

  for (const requiredFile of requiredBuildFiles) {
    assert.ok(
      existsSync(path.join(repositoryRoot, requiredFile)),
      "Build output is missing " +
        requiredFile +
        ". Run npm run build before the package smoke test."
    );
  }

  mkdirSync(temporaryRoot, { recursive: true });
  const packOutput = run(
    isWindows ? "npm.cmd" : "npm",
    ["pack", "--json", "--pack-destination", temporaryRoot],
    { shell: isWindows }
  );
  const parsedPackOutput = JSON.parse(packOutput);
  assert.ok(
    Array.isArray(parsedPackOutput) && parsedPackOutput.length === 1,
    "npm pack did not return exactly one package result."
  );

  const packResult = parsedPackOutput[0];
  assert.ok(
    packResult !== null &&
      typeof packResult === "object" &&
      Array.isArray(packResult.files) &&
      typeof packResult.filename === "string",
    "npm pack returned an invalid package result."
  );

  const packedFiles = new Set(
    packResult.files.map((entry) => normalizePackPath(entry.path))
  );
  const expectedFiles = [
    "package.json",
    "README.md",
    "MASTERPLAN.md",
    "ROADMAP.md",
    "CHECKLIST.md",
    "LICENSE",
    "SECURITY.md",
    "docs/README.md",
    "docs/ARCHITECTURE.md",
    "docs/API_REFERENCE.md",
    "docs/PROTOCOL.md",
    "docs/superpowers/specs/2026-12-26-majik-service-v2-design.md",
    "docs/superpowers/plans/2026-12-26-majik-service-v2-phase-0-foundation.md",
    "docs/superpowers/plans/2026-12-26-majik-service-phase-1-service-foundation.md",
    ...requiredBuildFiles
  ];

  for (const expectedFile of expectedFiles) {
    assert.ok(
      packedFiles.has(expectedFile),
      "Tarball is missing " + expectedFile + "."
    );
  }

  const forbiddenFiles = [...packedFiles].filter(
    (file) =>
      /^(src|tests|scripts|\.github)\//.test(file) ||
      [
        "AGENTS.md",
        "package-lock.json",
        "tsconfig.json",
        "tsconfig.build.json",
        "vitest.config.ts"
      ].includes(file)
  );
  assert.deepEqual(
    forbiddenFiles,
    [],
    "Tarball contains development-only files."
  );

  for (const [subpath, conditions] of Object.entries(manifest.exports)) {
    for (const condition of ["types", "import", "default"]) {
      const target = conditions[condition];
      assert.equal(
        typeof target,
        "string",
        "Export " + subpath + " is missing " + condition + "."
      );
      assert.ok(
        packedFiles.has(normalizePackPath(target)),
        "Tarball is missing export target " + target + "."
      );
    }
  }

  const extractionRoot = path.join(temporaryRoot, "extracted");
  const consumerRoot = path.join(temporaryRoot, "consumer");
  mkdirSync(extractionRoot, { recursive: true });
  mkdirSync(consumerRoot, { recursive: true });

  const tarballPath = path.join(temporaryRoot, packResult.filename);
  run("tar", ["-xzf", tarballPath, "-C", extractionRoot]);

  const extractedPackage = path.join(extractionRoot, "package");
  const consumerNodeModules = path.join(consumerRoot, "node_modules");

  // Make the package's installed runtime dependencies available to the
  // isolated consumer without resolving the source checkout as the package.
  for (const dependencyName of Object.keys(manifest.dependencies ?? {})) {
    const installedDependency = path.join(
      repositoryRoot,
      "node_modules",
      ...dependencyName.split("/")
    );
    assert.ok(
      existsSync(installedDependency),
      "Dependency " + dependencyName + " is not installed in the repository."
    );
    const consumerDependency = path.join(
      consumerNodeModules,
      ...dependencyName.split("/")
    );
    mkdirSync(path.dirname(consumerDependency), { recursive: true });
    if (!existsSync(consumerDependency)) {
      symlinkSync(
        installedDependency,
        consumerDependency,
        isWindows ? "junction" : "dir"
      );
    }
  }

  const scopedModules = path.join(
    consumerNodeModules,
    "@thezelijah"
  );
  const consumerPackage = path.join(scopedModules, "majik-service");
  mkdirSync(scopedModules, { recursive: true });
  symlinkSync(
    extractedPackage,
    consumerPackage,
    isWindows ? "junction" : "dir"
  );

  const consumerModule = path.join(consumerRoot, "consumer.mjs");
  writeFileSync(
    consumerModule,
    [
      'import assert from "node:assert/strict";',
      'import * as root from "@thezelijah/majik-service";',
      'import * as focused from "@thezelijah/majik-service/majik-service";',
      'import * as utilities from "@thezelijah/majik-service/utils";',
      "",
      "assert.equal(root.MajikService, focused.MajikService);",
      "assert.equal(root.createService, focused.createService);",
      'assert.equal(root.ServiceType.OTHER, "other");',
      "",
      "const service = root.createService({",
      '  id: root.assertServiceId("package-tarball-smoke"),',
      '  name: "Package Tarball Smoke Test",',
      '  category: "Package Verification",',
      "  type: root.ServiceType.OTHER,",
      "  attributes: { smoke: true, revision: 2 }",
      "});",
      "",
      "assert.ok(service instanceof root.MajikService);",
      'assert.equal(service.id, "package-tarball-smoke");',
      'assert.equal(service.status, "draft");',
      "assert.equal(service.metadata.attributes.smoke, true);",
      "assert.equal(utilities.isServiceId(service.id), true);",
      "",
      'console.log("Packed MajikService factory, root/focused facades and utility entry point passed.");'
    ].join("\n"),
    "utf8"
  );

  execFileSync(process.execPath, [consumerModule], {
    cwd: consumerRoot,
    stdio: "inherit"
  });

  console.log("Packed file allowlist and all declared export targets verified.");
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
