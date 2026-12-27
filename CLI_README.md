# CLI Guide

## Does the package include a command-line program?

No. MajikService is a JavaScript/TypeScript SDK. The npm package does not currently install a majik-service command or expose a package executable.

You can still use the SDK from a terminal by writing a small Node.js script. This is useful for validating a service JSON file, inspecting a service definition or converting data as part of your own scripts.

## Install

~~~bash
npm install @thezelijah/majik-service @thezelijah/majik-money
~~~

## Validate and inspect a service JSON file

Create a file named inspect-service.mjs:

~~~js
import { readFile } from "node:fs/promises";
import { parseMajikService } from "@thezelijah/majik-service";

const filePath = process.argv[2];

if (!filePath) {
  console.error("Usage: node inspect-service.mjs <service.json>");
  process.exitCode = 1;
} else {
  try {
    const json = await readFile(filePath, "utf8");
    const service = parseMajikService(json);

    console.log(JSON.stringify({
      id: service.id,
      name: service.name,
      category: service.category,
      type: service.type,
      status: service.status,
      visibility: service.settings.visibility
    }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
~~~

Run it with:

~~~bash
node inspect-service.mjs ./service.json
~~~

The parser checks the supported MajikService V1 envelope and rejects unsupported or malformed input. It does not check who created the file or whether the file is authorized for your application.

## Serialize a service from a script

In your own Node.js script, call the service's serialize method and write the returned JSON text:

~~~js
import { writeFile } from "node:fs/promises";
import {
  assertServiceId,
  createService
} from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("studio-session"),
  name: "Studio Session",
  category: "Creative Services",
  type: "project"
});

await writeFile("./service.json", service.serialize(), "utf8");
~~~

## Build your own CLI

You can wrap these SDK calls with your preferred command-line argument parser and expose a command from your own application. Keep file access, command options, user permissions and persistence in your application layer.

For available functions and exact data shapes, see the [API Reference](./API_REFERENCE.md).
