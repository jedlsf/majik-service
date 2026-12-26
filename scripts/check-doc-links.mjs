import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const ignoredDirectories = new Set([
  ".git",
  "node_modules",
  "dist",
  "coverage"
]);
const markdownFiles = [];

function collectMarkdown(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        collectMarkdown(path.join(directory, entry.name));
      }
    } else if (
      entry.isFile() &&
      entry.name.toLowerCase().endsWith(".md")
    ) {
      markdownFiles.push(path.join(directory, entry.name));
    }
  }
}

function resolveLocalLink(sourceFile, destination) {
  const value =
    destination.startsWith("<") && destination.endsWith(">")
      ? destination.slice(1, -1)
      : destination;

  if (
    value.length === 0 ||
    value.startsWith("#") ||
    /^[a-z][a-z0-9+.-]*:/i.test(value) ||
    value.startsWith("//")
  ) {
    return undefined;
  }

  const withoutQueryOrFragment = value.split(/[?#]/, 1)[0] ?? "";
  if (withoutQueryOrFragment.length === 0) {
    return undefined;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(withoutQueryOrFragment);
  } catch {
    throw new Error(
      sourceFile +
        " contains an invalid percent-encoded link: " +
        destination
    );
  }

  return path.resolve(
    path.dirname(sourceFile),
    decodedPath.startsWith("/") ? "." + decodedPath : decodedPath
  );
}

collectMarkdown(repositoryRoot);
const linkPattern = /!?\[[^\]]*\]\((<[^>]+>|[^)\s]+)(?:\s+[^)]*)?\)/g;
const failures = [];
let checkedLinks = 0;

for (const sourceFile of markdownFiles) {
  const contents = readFileSync(sourceFile, "utf8");

  for (const match of contents.matchAll(linkPattern)) {
    const destination = match[1];
    if (destination === undefined) {
      continue;
    }

    let target;
    try {
      target = resolveLocalLink(sourceFile, destination);
    } catch (error) {
      failures.push(
        error instanceof Error ? error.message : String(error)
      );
      continue;
    }

    if (target === undefined) {
      continue;
    }

    checkedLinks += 1;
    if (
      !target.startsWith(repositoryRoot + path.sep) &&
      target !== repositoryRoot
    ) {
      failures.push(
        path.relative(repositoryRoot, sourceFile) +
          " links outside the repository: " +
          destination
      );
    } else if (!existsSync(target)) {
      failures.push(
        path.relative(repositoryRoot, sourceFile) +
          " links to a missing path: " +
          destination
      );
    }
  }
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(
    "Verified " +
      checkedLinks +
      " local Markdown links across " +
      markdownFiles.length +
      " files."
  );
}

assert.ok(
  markdownFiles.length > 0,
  "No Markdown documentation files were found."
);
