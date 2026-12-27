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

assert.equal(manifest.name, "@thezelijah/majik-service");
assert.equal(manifest.version, "2.0.0");
assert.equal(manifest.type, "module");
assert.equal(manifest.sideEffects, false);
assert.equal(manifest.license, "Apache-2.0");
assert.deepEqual(Object.keys(manifest.exports), [
  ".",
  "./majik-service",
  "./utils"
]);
assert.deepEqual(Object.keys(manifest.dependencies).sort(), [
  "@thezelijah/majik-money",
  "@thezelijah/majik-sku"
]);
assert.equal(manifest.main, manifest.exports["."].import);
assert.equal(manifest.module, manifest.exports["."].import);
assert.equal(manifest.types, manifest.exports["."].types);
assert.equal(manifest.repository.url, "git+https://github.com/jedlsf/majik-service.git");
assert.ok(manifest.description.length > 0);
assert.ok(manifest.keywords.length > 0);
assert.equal(new Set(manifest.keywords).size, manifest.keywords.length);
for (const requiredFile of ["dist", "README.md", "LICENSE", "SECURITY.md", "docs"]) {
  assert.ok(manifest.files.includes(requiredFile), "Package files allowlist is missing " + requiredFile + ".");
}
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
    "dist/core/booking/index.js",
    "dist/core/booking/index.d.ts",
    "dist/core/booking/booking-policy.js",
    "dist/core/booking/booking-policy.d.ts",
    "dist/core/booking/booking-protocol.js",
    "dist/core/booking/booking-protocol.d.ts",
    "dist/core/booking/service-booking.js",
    "dist/core/booking/service-booking.d.ts",
    "dist/core/rental/index.js",
    "dist/core/rental/index.d.ts",
    "dist/core/rental/rental-policy.js",
    "dist/core/rental/rental-policy.d.ts",
    "dist/core/rental/service-rental-agreement.js",
    "dist/core/rental/service-rental-agreement.d.ts",
    "dist/core/rental/rental-protocol.js",
    "dist/core/rental/rental-protocol.d.ts",
    "dist/core/contracts/service-rental.d.ts",
    "dist/core/constants/service-rental.js",
    "dist/core/constants/service-rental.d.ts",
    "dist/core/types/service-rental-id.js",
    "dist/core/types/service-rental-id.d.ts",
    "dist/core/planning/index.js",
    "dist/core/planning/index.d.ts",
    "dist/core/planning/service-planning.js",
    "dist/core/planning/service-planning.d.ts",
    "dist/core/contracts/service-planning.d.ts",
    "dist/core/constants/service-planning.js",
    "dist/core/constants/service-planning.d.ts",
    "dist/core/types/service-planning-id.js",
    "dist/core/types/service-planning-id.d.ts",
    "dist/core/usage/index.js",
    "dist/core/usage/index.d.ts",
    "dist/core/usage/service-usage-policy.js",
    "dist/core/usage/service-usage-policy.d.ts",
    "dist/core/usage/service-usage-event.js",
    "dist/core/usage/service-usage-event.d.ts",
    "dist/core/usage/service-usage-period.js",
    "dist/core/usage/service-usage-period.d.ts",
    "dist/core/usage/service-usage-aggregation.js",
    "dist/core/usage/service-usage-aggregation.d.ts",
    "dist/core/usage/service-usage-quota.js",
    "dist/core/usage/service-usage-quota.d.ts",
    "dist/core/contracts/service-usage.d.ts",
    "dist/core/constants/service-usage.js",
    "dist/core/constants/service-usage.d.ts",
    "dist/core/types/service-usage-id.js",
    "dist/core/types/service-usage-id.d.ts",
    "dist/core/majik-service.d.ts",
    "dist/core/serialization/strict-json.js",
    "dist/core/serialization/strict-json.d.ts",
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

  // npm 11 emits an array, while npm 12 emits an object keyed by package
  // name. Normalize both formats before validating the single-package pack.
  const packResults = Array.isArray(parsedPackOutput)
    ? parsedPackOutput
    : parsedPackOutput !== null && typeof parsedPackOutput === "object"
      ? Object.values(parsedPackOutput)
      : [];

  assert.ok(
    packResults.length === 1,
    "npm pack did not return exactly one package result. Received " +
      packResults.length +
      " result(s) from a " +
      (Array.isArray(parsedPackOutput) ? "array" : typeof parsedPackOutput) +
      " JSON response."
  );

  const packResult = packResults[0];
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
    "docs/PROJECT_STRUCTURE.md",
    "docs/API_REFERENCE.md",
    "docs/PROTOCOL.md",
    "docs/superpowers/specs/2026-12-26-majik-service-v2-design.md",
    "docs/superpowers/plans/2026-12-26-majik-service-v2-phase-0-foundation.md",
    "docs/superpowers/plans/2026-12-26-majik-service-phase-1-service-foundation.md",
    "docs/superpowers/specs/2026-12-26-majik-service-phase-2-pricing-design.md",
    "docs/superpowers/plans/2026-12-26-majik-service-phase-2-pricing.md",
    "docs/superpowers/specs/2026-12-26-majik-service-phase-3-costing-design.md",
    "docs/superpowers/plans/2026-12-26-majik-service-phase-3-costing.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-4-availability-capacity-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-4-availability-capacity.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-5-booking-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-5-booking.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-6-usage-quotas-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-6-usage-quotas.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-7-rental-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-7-rental.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-8-planning-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-8-planning.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-9-financial-modelling-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-9-financial-modelling.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-10-protocol-serialization-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-10-protocol-serialization.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-11-public-api-package-readiness-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-11-public-api-package-readiness.md",
    "docs/superpowers/specs/2026-12-27-majik-service-phase-12-security-hardening-design.md",
    "docs/superpowers/plans/2026-12-27-majik-service-phase-12-security-hardening.md",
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

  assert.deepEqual(Object.keys(manifest.exports), [
    ".",
    "./majik-service",
    "./utils"
  ]);
  for (const [subpath, conditions] of Object.entries(manifest.exports)) {
    assert.deepEqual(
      Object.keys(conditions),
      ["types", "import", "default"],
      "Export " + subpath + " must expose only its declared ESM/declaration conditions."
    );
    for (const condition of ["types", "import", "default"]) {
      const target = conditions[condition];
      assert.equal(
        typeof target,
        "string",
        "Export " + subpath + " is missing " + condition + "."
      );
      assert.ok(
        target.startsWith("./dist/") && !target.includes(".."),
        "Export " + subpath + " must resolve to an internal build artifact."
      );
      assert.ok(
        packedFiles.has(normalizePackPath(target)),
        "Tarball is missing export target " + target + "."
      );
    }
  }

  const consumerRoot = path.join(temporaryRoot, "consumer");
  const consumerNodeModules = path.join(consumerRoot, "node_modules");
  mkdirSync(consumerRoot, { recursive: true });

  const tarballPath = path.join(temporaryRoot, packResult.filename);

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

  const scopedModules = path.join(consumerNodeModules, "@thezelijah");
  const consumerPackage = path.join(scopedModules, "majik-service");
  mkdirSync(consumerPackage, { recursive: true });
  run("tar", [
    "-xzf",
    tarballPath,
    "-C",
    consumerPackage,
    "--strip-components=1"
  ]);

  const consumerModule = path.join(consumerRoot, "consumer.mjs");
  writeFileSync(
    consumerModule,
    [
      'import assert from "node:assert/strict";',
      'import { MajikMoney } from "@thezelijah/majik-money";',
      'import * as root from "@thezelijah/majik-service";',
      'import * as focused from "@thezelijah/majik-service/majik-service";',
      'import * as utilities from "@thezelijah/majik-service/utils";',
      "",
      "assert.equal(root.MajikService, focused.MajikService);",
      "assert.equal(root.createService, focused.createService);",
      "assert.deepEqual(Object.keys(root).sort(), Object.keys(focused).sort());",
      "assert.equal(root.assertServiceId, utilities.assertServiceId);",
      "assert.equal(\"MajikService\" in utilities, false);",
      "assert.equal(\"createService\" in utilities, false);",
      "for (const internalPath of [\"core\", \"core/index.js\", \"core/contracts/service-domain.js\", \"dist/core/index.js\"]) {",
      "  await assert.rejects(import(\"@thezelijah/majik-service/\" + internalPath), (error) => error !== null && typeof error === \"object\" && \"code\" in error && error.code === \"ERR_PACKAGE_PATH_NOT_EXPORTED\");",
      "}",
      'assert.equal(root.ServiceType.OTHER, "other");',
      'assert.equal(typeof root.normalizeServicePricing, "function");',
      'assert.equal(typeof root.quoteServicePricing, "function");',
      'assert.equal(typeof root.normalizeServiceCosting, "function");',
      'assert.equal(typeof root.estimateServiceCosting, "function");',
      'assert.equal(typeof root.calculateServiceUnitEconomics, "function");',
      'assert.equal(typeof root.normalizeServiceAvailability, "function");',
      'assert.equal(typeof root.evaluateServiceAvailability, "function");',
      'assert.equal(typeof root.normalizeServiceCapacity, "function");',
      'assert.equal(typeof root.evaluateServiceCapacity, "function");',
      'assert.equal(typeof root.normalizeServiceUsagePolicy, "function");',
      'assert.equal(typeof root.createServiceUsageEvent, "function");',
      'assert.equal(typeof root.resolveServiceUsageWindow, "function");',
      'assert.equal(typeof root.aggregateServiceUsageEvents, "function");',
      'assert.equal(typeof root.evaluateServiceUsageQuota, "function");',
      'assert.equal(typeof root.normalizeServiceRentalPolicy, "function");',
      'assert.equal(typeof root.createServiceRentalAgreement, "function");',
      'assert.equal(typeof root.serializeServiceRentalAgreement, "function");',
      'assert.equal(typeof root.parseServiceRentalAgreement, "function");',
      'assert.equal(typeof root.calculateServiceRentalLateCharge, "function");',
      "assert.equal(typeof root.serializeMajikService, \"function\");",
      "assert.equal(typeof root.parseMajikService, \"function\");",
      'assert.equal(root.ServiceRentalStatus.RESERVED, "reserved");',
      "",
      "const service = root.createService({",
      '  id: root.assertServiceId("package-tarball-smoke"),',
      '  name: "Package Tarball Smoke Test",',
      '  category: "Package Verification",',
      "  type: root.ServiceType.OTHER,",
      "  attributes: { smoke: true, revision: 2 },",
      "  pricing: {",
      '    currency: "PHP",',
      "    components: [",
      '      { id: "base", name: "Base fee", kind: "fixed", amount: MajikMoney.fromMajor(100, "PHP") },',
      '      { id: "units", name: "Units", kind: "quantity", unit: "unit", unitPrice: MajikMoney.fromMajor(25, "PHP") }',
      "    ]",
      "  }",
      "});",
      "",
      "assert.ok(service instanceof root.MajikService);",
      'assert.equal(service.id, "package-tarball-smoke");',
      'assert.equal(service.status, "draft");',
      "assert.equal(service.metadata.attributes.smoke, true);",
      'assert.equal(service.getPriceQuote({ quantities: { units: 2 } }).total.toMinorString(), "15000");',
      "",
      "const costedService = root.createService({",
      '  id: root.assertServiceId("package-costing-smoke"),',
      '  name: "Package Costing Smoke Test",',
      '  category: "Package Verification",',
      '  type: root.ServiceType.OTHER,',
      "  costing: {",
      '    currency: "PHP",',
      '    components: [{ id: "materials", name: "Materials", kind: "variable", classification: "direct", driver: "quantity", unit: "unit", unitCost: MajikMoney.fromMajor(10, "PHP") }]',
      "  }",
      "});",
      'assert.equal(costedService.getCostEstimate({ quantities: { materials: 3 } }).totalCost.toMinorString(), "3000");',
      'assert.equal(costedService.getUnitEconomics({ revenue: MajikMoney.fromMajor(100, "PHP"), units: 3, costInput: { quantities: { materials: 3 } } }).estimatedProfit.toMinorString(), "7000");',
      "",
      "const availableService = root.createService({",
      '  id: root.assertServiceId("package-availability-smoke"),',
      '  name: "Package Availability Smoke Test",',
      '  category: "Package Verification",',
      '  type: root.ServiceType.APPOINTMENT,',
      "  availability: { timeZone: \"Asia/Manila\", weeklyWindows: [{ id: \"weekday\", weekday: 1, startTime: \"09:00\", endTime: \"17:00\" }] },",
      "  capacity: { maximumConcurrentBookings: 1, resourceRequirements: [{ key: \"room\", unitsPerBooking: 1 }] }",
      "});",
      "const availabilityResult = availableService.evaluateAvailability({",
      '  startAt: "2026-12-28T01:00:00Z",',
      '  endAt: "2026-12-28T02:00:00Z",',
      '  asOf: "2026-12-27T00:00:00Z",',
      "  units: 1,",
      "  occupancies: [],",
      '  resourceCapacities: [{ key: "room", capacity: 1 }]',
      "});",
      "assert.equal(availabilityResult.available, true);",
      "assert.equal(availabilityResult.capacity.resources[0]?.remaining, 1);",
      "",
      "const booking = root.createServiceBooking({",
      '  id: root.assertServiceBookingId("package-booking-smoke"),',
      '  serviceId: service.id,',
      '  schedule: { startAt: "2027-01-05T02:00:00.000Z", endAt: "2027-01-05T03:00:00.000Z", timeZone: "Asia/Manila" },',
      '  createdAt: "2026-12-27T00:00:00.000Z"',
      "});",
      "assert.equal(booking.status, root.ServiceBookingStatus.PENDING);",
      "const bookingWire = root.serializeServiceBooking(booking);",
      "assert.equal(root.parseServiceBooking(bookingWire).id, booking.id);",
      "",
      "const usageMeterId = root.assertServiceUsageMeterId(\"package-requests\");",
      "const usagePolicy = {",
      "  meters: [{ id: usageMeterId, name: \"API requests\", unit: \"request\" }],",
      "  quotas: [{ id: \"monthly-requests\", meterId: usageMeterId, period: { unit: \"month\", timeZone: \"Asia/Manila\" }, includedUnits: 2, overagePricing: { unitPrice: MajikMoney.fromMajor(0.5, \"PHP\"), billingIncrement: 1, rounding: \"ceil\" } }]",
      "};",
      "const usageService = root.createService({ id: root.assertServiceId(\"package-usage-smoke\"), name: \"Usage Smoke Test\", category: \"Package Verification\", type: \"usage-based\", usagePolicy });",
      "usageService.setUsagePolicy(usagePolicy);",
      "const usageWindow = root.resolveServiceUsageWindow({ unit: \"month\", timeZone: \"Asia/Manila\" }, \"2026-12-10T10:00:00+08:00\");",
      "const usageEvent = root.createServiceUsageEvent({ id: root.assertServiceUsageEventId(\"package-usage-event\"), meterId: usageMeterId, quantity: 3, occurredAt: \"2026-12-10T10:00:00+08:00\" });",
      "const usageDecision = root.evaluateServiceUsageQuota(usageService.metadata.usagePolicy, \"monthly-requests\", { window: usageWindow, events: [usageEvent] });",
      "assert.equal(usageDecision.overageUnits, 1);",
      "assert.equal(usageDecision.overageAmount?.toMinorString(), \"50\");",
      "",
      "const rentalService = root.createService({",
      '  id: root.assertServiceId("package-rental-smoke"),',
      '  name: "Package Rental Smoke Test",',
      '  category: "Package Verification",',
      '  type: "rental",',
      "  rentalPolicy: {",
      "    minimumDurationMinutes: 60,",
      "    maximumDurationMinutes: 600,",
      "    deposit: { amount: MajikMoney.fromMajor(100, \"PHP\"), refundable: true },",
      "    lateFee: { intervalMinutes: 60, unitPrice: MajikMoney.fromMajor(50, \"PHP\") }",
      "  }",
      "});",
      "const rentalAgreement = rentalService.createRentalAgreement({",
      '  id: root.assertServiceRentalAgreementId("package-rental-agreement"),',
      '  period: { startAt: "2026-12-28T00:00:00.000Z", expectedReturnAt: "2026-12-28T01:00:00.000Z", timeZone: "Asia/Manila" },',
      '  createdAt: "2026-12-27T00:00:00.000Z"',
      "});",
      'rentalAgreement.checkout("2026-12-28T00:00:00.000Z");',
      'rentalAgreement.returnRental("2026-12-28T02:01:00.000Z");',
      'rentalAgreement.addAdditionalCharge({ id: "cleaning", description: "Cleaning", amount: MajikMoney.fromMajor(20, "PHP"), asOf: "2026-12-28T02:02:00.000Z" });',
      'assert.equal(rentalAgreement.lateCharge?.toMinorString(), "10000");',
      "const rentalWire = root.serializeServiceRentalAgreement(rentalAgreement);",
      "const parsedRentalAgreement = root.parseServiceRentalAgreement(rentalWire);",
      'assert.equal(parsedRentalAgreement.status, root.ServiceRentalStatus.RETURNED);',
      'assert.equal(parsedRentalAgreement.additionalCharges.length, 1);',
      "",
      "const planningService = root.createService({ id: root.assertServiceId(\"package-planning-smoke\"), name: \"Planning Smoke Test\", category: \"Package Verification\", type: \"event\" });",
      "const planningPeriod = { startAt: \"2027-01-01T00:00:00Z\", endAt: \"2027-02-01T00:00:00Z\" };",
      "const planningForecast = planningService.createDemandForecast({ id: root.assertServiceDemandForecastId(\"package-demand\"), basis: { kind: \"bookings\", unit: \"booking\" }, periods: [{ period: planningPeriod, expectedQuantity: 80, minimumQuantity: 70, maximumQuantity: 90 }] });",
      "const planningSupply = planningService.createSupplyPlan({ id: root.assertServiceSupplyPlanId(\"package-supply\"), basis: { kind: \"bookings\", unit: \"booking\" }, periods: [{ period: planningPeriod, capacityQuantity: 100, committedQuantity: 60 }] });",
      "const planningResult = planningService.evaluatePlanning(planningForecast, planningSupply);",
      "assert.equal(planningResult.headroom, 20);",
      "assert.equal(planningResult.utilization, 0.8);",
      "",
      "const financialService = root.createService({",
      '  id: root.assertServiceId("package-financial-smoke"),',
      '  name: "Financial Projection Smoke Test",',
      '  category: "Package Verification",',
      '  type: "project",',
      "  pricing: { currency: \"PHP\", components: [{ id: \"units\", name: \"Units\", kind: \"quantity\", unit: \"unit\", unitPrice: MajikMoney.fromMajor(100, \"PHP\") }] },",
      "  costing: { currency: \"PHP\", components: [{ id: \"setup\", name: \"Setup\", kind: \"fixed\", classification: \"indirect\", amount: MajikMoney.fromMajor(50, \"PHP\") }, { id: \"delivery\", name: \"Delivery\", kind: \"variable\", classification: \"direct\", driver: \"quantity\", unit: \"unit\", unitCost: MajikMoney.fromMajor(20, \"PHP\") }] }",
      "});",
      "const financialPeriod = { startAt: \"2027-03-01T00:00:00Z\", endAt: \"2027-04-01T00:00:00Z\" };",
      "const financialForecast = financialService.createDemandForecast({ id: root.assertServiceDemandForecastId(\"package-financial-demand\"), basis: { kind: \"bookings\", unit: \"booking\" }, periods: [{ period: financialPeriod, expectedQuantity: 5 }] });",
      "const financialSupply = financialService.createSupplyPlan({ id: root.assertServiceSupplyPlanId(\"package-financial-supply\"), basis: { kind: \"bookings\", unit: \"booking\" }, periods: [{ period: financialPeriod, capacityQuantity: 5, committedQuantity: 3 }] });",
      "const financialInputs = { demandForecast: financialForecast, supplyPlan: financialSupply, periods: [{ periodId: financialForecast.periods[0].period.id, pricing: { quantities: { units: 5 } }, costing: { quantities: { delivery: 5 } } }] };",
      "const financialProjection = financialService.projectFinancials(financialInputs);",
      "assert.equal(financialProjection.serviceRevenueTotal.toMinorString(), \"50000\");",
      "assert.equal(financialProjection.totalCost.toMinorString(), \"15000\");",
      "assert.equal(financialProjection.estimatedProfit.toMinorString(), \"35000\");",
      "const independentFinancialProjection = root.projectServiceFinancials(financialService.metadata.pricing, financialService.metadata.costing, financialInputs);",
      "assert.equal(independentFinancialProjection.estimatedProfit.toMinorString(), \"35000\");",
      "",
      "const protocolService = root.createService({",
      "  id: root.assertServiceId(\"package-service-protocol\"),",
      "  name: \"Service Protocol Smoke Test\",",
      "  category: \"Package Verification\",",
      "  type: \"project\",",
      "  pricing: { currency: \"PHP\", components: [{ id: \"base\", name: \"Base\", kind: \"fixed\", amount: MajikMoney.fromMajor(750, \"PHP\") }] }",
      "});",
      "const serviceEnvelope = root.serializeMajikService(protocolService);",
      "assert.equal(serviceEnvelope.schemaVersion, root.MAJIK_SERVICE_SCHEMA_VERSION);",
      "assert.equal(serviceEnvelope.baseSchemaVersion, 1);",
      "const parsedProtocolService = root.parseMajikService(JSON.stringify(serviceEnvelope));",
      "assert.equal(parsedProtocolService.metadata.pricing.components[0].amount.toMinorString(), \"75000\");",
      "assert.deepEqual(root.serializeMajikService(parsedProtocolService), serviceEnvelope);",
      "",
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

  const consumerTypes = path.join(consumerRoot, "consumer.mts");
  writeFileSync(
    consumerTypes,
    [
      'import { MajikMoney } from "@thezelijah/majik-money";',
      'import { assertServiceId, assertServiceBookingId, assertServiceRentalAgreementId, assertServiceDemandForecastId, assertServiceSupplyPlanId, createService, createServiceBooking, parseServiceBooking, serializeServiceBooking, ServiceType, quoteServicePricing, normalizeServiceCosting, estimateServiceCosting, calculateServiceUnitEconomics, normalizeServiceAvailability, normalizeServiceCapacity, evaluateServiceAvailability, evaluateServiceCapacity, assertServiceUsageMeterId, assertServiceUsageEventId, normalizeServiceUsagePolicy, createServiceUsageEvent, resolveServiceUsageWindow, aggregateServiceUsageEvents, evaluateServiceUsageQuota, normalizeServiceRentalPolicy, parseServiceRentalAgreement, serializeServiceRentalAgreement, ServiceRentalStatus, evaluateServicePlanning, createStandaloneServiceDemandForecast, createStandaloneServiceSupplyPlan, projectServiceFinancials, parseMajikService, serializeMajikService } from "@thezelijah/majik-service";',
      'import type { ServiceAttributes, ServiceId, ServiceBookingId, ServiceBooking, ServiceBookingPolicy, ServiceBookingJSON, ServiceBookingSchedule, ServicePricing, ServicePriceQuote, ServiceCosting, ServiceCostEstimate, ServiceUnitEconomics, ServiceAvailability, ServiceAvailabilityEvaluationInput, ServiceCapacityPlan, ServiceCapacityEvaluationInput, ServiceAvailabilityEvaluation, ServiceCapacityEvaluation, ServiceUsageMeter, ServiceUsagePolicy, ServiceUsageEvent, ServiceUsageWindow, ServiceUsageAggregate, ServiceUsageQuotaEvaluation, ServiceUsageQuotaPeriod, ServiceRentalPolicy, ServiceRentalAgreement, ServiceRentalAgreementJSON, ServiceRentalPeriod, ServiceDemandForecastId, ServiceSupplyPlanId, ServiceDemandForecast, ServiceSupplyPlan, ServicePlanningBasis, ServicePlanningPeriod, ServicePlanningEvaluation, ServiceFinancialProjection, ServiceFinancialProjectionInput, ServiceFinancialScenarioInput, MajikServiceJSON, ServiceMoneyDTO } from "@thezelijah/majik-service";',
      'import { assertServiceId as assertUtilityServiceId } from "@thezelijah/majik-service/utils";',
      'import type { ServiceId as UtilityServiceId } from "@thezelijah/majik-service/utils";',
      'import { assertServiceId as assertFocusedServiceId, createService as createFocusedService, ServiceType as FocusedServiceType, serializeMajikService as serializeFocusedMajikService } from "@thezelijah/majik-service/majik-service";',
      'import type { MajikServiceJSON as FocusedMajikServiceJSON, ServiceId as FocusedServiceId } from "@thezelijah/majik-service/majik-service";',
      "",
      "// @ts-expect-error Internal core contracts are not public package subpaths.",
      'import type { ServiceMetadata as InternalServiceMetadata } from "@thezelijah/majik-service/core/contracts/service-domain";',
      "// @ts-expect-error Built implementation files are not public package subpaths.",
      'import type { MajikService as InternalBuiltService } from "@thezelijah/majik-service/dist/core/majik-service";',
      "",
      "const id: ServiceId = assertServiceId(\"consumer-type-smoke\");",
      "const bookingId: ServiceBookingId = assertServiceBookingId(\"consumer-booking-type-smoke\");",
      "const bookingSchedule: ServiceBookingSchedule = { startAt: \"2027-01-05T02:00:00.000Z\", endAt: \"2027-01-05T03:00:00.000Z\", timeZone: \"Asia/Manila\" };",
      "const bookingPolicy: ServiceBookingPolicy = { allowHolds: false, maximumParticipants: 8 };",
      "const typedBooking: ServiceBooking = createServiceBooking({ id: bookingId, serviceId: id, schedule: bookingSchedule, policySnapshot: bookingPolicy, createdAt: \"2026-12-27T00:00:00.000Z\" });",
      "const bookingEnvelope: ServiceBookingJSON = serializeServiceBooking(typedBooking);",
      "const parsedBooking: ServiceBooking = parseServiceBooking(bookingEnvelope);",
      "const utilityId: UtilityServiceId = assertUtilityServiceId(\"utility-type-smoke\");",
      "const focusedId: FocusedServiceId = assertFocusedServiceId(\"focused-type-smoke\");",
      'const focusedService = createFocusedService({ id: focusedId, name: "Focused Type Consumer", category: "Package Verification", type: FocusedServiceType.OTHER, attributes: { facade: "focused" } });',
      "const focusedEnvelope: FocusedMajikServiceJSON<typeof FocusedServiceType.OTHER> = serializeFocusedMajikService(focusedService);",
      "const service = createService({",
      "  id,",
      '  name: "External Type Consumer",',
      '  category: "Package Verification",',
      '  type: "seminar",',
      "  attributes: { seats: 48, accessible: true }",
      "});",
      "",
      'const narrowedType: "seminar" = service.type;',
      "const seatCount: number = service.metadata.attributes.seats;",
      "const attributes: ServiceAttributes = { enabled: true, count: 2 };",
      "const builtInType: ServiceType = ServiceType.EVENT;",
      "",
      "const pricing: ServicePricing = {",
      '  currency: "PHP",',
      '  components: [{ id: "seat", name: "Seat", kind: "quantity", unit: "seat", unitPrice: MajikMoney.fromMajor(50, "PHP") }]',
      "};",
      "const pricedService = createService({ id, name: \"Seat Service\", category: \"Events\", type: ServiceType.EVENT, pricing });",
      "const priceQuote: ServicePriceQuote = pricedService.getPriceQuote({ quantities: { seat: 3 } });",
      "const typedProtocolEnvelope: MajikServiceJSON<\"event\"> = serializeMajikService(pricedService);",
      "const typedParsedProtocolService = parseMajikService<\"event\">(typedProtocolEnvelope);",
      "const protocolPriceDTO: ServiceMoneyDTO = (typedProtocolEnvelope.metadata.pricing!.components[0] as unknown as { unitPrice: ServiceMoneyDTO }).unitPrice;",
      "const protocolPrice: MajikMoney = (typedParsedProtocolService.metadata.pricing!.components[0] as unknown as { unitPrice: MajikMoney }).unitPrice;",
      "void protocolPriceDTO;",
      "void protocolPrice;",
      "const independentQuote: ServicePriceQuote = quoteServicePricing(pricing, { quantities: { seat: 3 } });",
      "",
      "const costing: ServiceCosting = {",
      '  currency: "PHP",',
      '  components: [{ id: "labor", name: "Labor", kind: "labor", classification: "direct", unit: "hour", unitCost: MajikMoney.fromMajor(100, "PHP"), increment: 0.5, rounding: "ceil" }]',
      "};",
      "const normalizedCosting = normalizeServiceCosting(costing);",
      "const costEstimate: ServiceCostEstimate = estimateServiceCosting(normalizedCosting, { quantities: { labor: 1.25 } });",
      'const unitEconomics: ServiceUnitEconomics = calculateServiceUnitEconomics(costEstimate, MajikMoney.fromMajor(500, "PHP"), 2);',
      "",
      "const availability: ServiceAvailability = { timeZone: \"Asia/Manila\", weeklyWindows: [{ id: \"weekday\", weekday: 1, startTime: \"09:00\", endTime: \"17:00\" }] };",
      "const capacity: ServiceCapacityPlan = { maximumConcurrentBookings: 2 };",
      "const availabilityInput: ServiceAvailabilityEvaluationInput = { startAt: \"2026-12-28T01:00:00Z\", endAt: \"2026-12-28T02:00:00Z\", asOf: \"2026-12-27T00:00:00Z\", units: 1, occupancies: [] };",
      "const capacityInput: ServiceCapacityEvaluationInput = { startAt: availabilityInput.startAt, endAt: availabilityInput.endAt, units: 1, occupancies: [] };",
      "const normalizedAvailability: ServiceAvailability = normalizeServiceAvailability(availability);",
      "const normalizedCapacity: ServiceCapacityPlan = normalizeServiceCapacity(capacity);",
      "const availabilityResult: ServiceAvailabilityEvaluation = evaluateServiceAvailability(normalizedAvailability, normalizedCapacity, availabilityInput);",
      "const capacityResult: ServiceCapacityEvaluation = evaluateServiceCapacity(normalizedCapacity, capacityInput);",
      "const serviceWithAvailability = createService({ id, name: \"Availability Consumer\", category: \"Tests\", type: ServiceType.APPOINTMENT, availability, capacity });",
      "const serviceAvailabilityResult: ServiceAvailabilityEvaluation = serviceWithAvailability.evaluateAvailability(availabilityInput);",
      "const usageMeterId = assertServiceUsageMeterId(\"consumer-api-meter\");",
      "const usageMeter: ServiceUsageMeter = { id: usageMeterId, name: \"API requests\", unit: \"request\" };",
      "const usagePeriod: ServiceUsageQuotaPeriod = { unit: \"month\", timeZone: \"Asia/Manila\" };",
      "const usagePolicy: ServiceUsagePolicy = normalizeServiceUsagePolicy({ meters: [usageMeter], quotas: [{ id: \"monthly-api\", meterId: usageMeterId, period: usagePeriod, includedUnits: 10, overagePricing: { unitPrice: MajikMoney.fromMajor(1, \"PHP\"), billingIncrement: 1, rounding: \"ceil\" } }] });",
      "const usageWindow: ServiceUsageWindow = resolveServiceUsageWindow(usagePeriod, \"2026-12-10T10:00:00+08:00\");",
      "const usageEvent: ServiceUsageEvent = createServiceUsageEvent({ id: assertServiceUsageEventId(\"consumer-usage-event\"), meterId: usageMeterId, quantity: 12, occurredAt: \"2026-12-10T10:00:00+08:00\" });",
      "const usageAggregate: ServiceUsageAggregate = aggregateServiceUsageEvents(usageMeter, usageWindow, [usageEvent]);",
      "const usageQuota: ServiceUsageQuotaEvaluation = evaluateServiceUsageQuota(usagePolicy, \"monthly-api\", { window: usageWindow, events: [usageEvent] });",
      "const serviceWithUsage = createService({ id, name: \"Usage Consumer\", category: \"Tests\", type: \"usage-based\", usagePolicy });",
      "serviceWithUsage.setUsagePolicy(usagePolicy);",
      "const rentalPolicy: ServiceRentalPolicy = { minimumDurationMinutes: 30, maximumDurationMinutes: 480, allowExtensions: true, maximumExtensions: 2, deposit: { amount: MajikMoney.fromMajor(50, \"PHP\"), refundable: true } };",
      "const normalizedRentalPolicy: ServiceRentalPolicy = normalizeServiceRentalPolicy(rentalPolicy);",
      "const serviceWithRental = createService({ id, name: \"Rental Consumer\", category: \"Tests\", type: \"rental\", rentalPolicy });",
      "const rentalPeriod: ServiceRentalPeriod = { startAt: \"2027-01-05T02:00:00.000Z\", expectedReturnAt: \"2027-01-05T04:00:00.000Z\", timeZone: \"Asia/Manila\" };",
      "const rentalAgreement: ServiceRentalAgreement = serviceWithRental.createRentalAgreement({ id: assertServiceRentalAgreementId(\"consumer-rental-agreement\"), period: rentalPeriod, createdAt: \"2027-01-04T00:00:00.000Z\" });",
      "rentalAgreement.checkout(rentalPeriod.startAt);",
      "rentalAgreement.returnRental(rentalPeriod.expectedReturnAt);",
      "const rentalEnvelope: ServiceRentalAgreementJSON = serializeServiceRentalAgreement(rentalAgreement);",
      "const parsedRental: ServiceRentalAgreement = parseServiceRentalAgreement(rentalEnvelope);",
      "const rentalStatus: ServiceRentalAgreement[\"status\"] = parsedRental.status;",
      "if (parsedRental.status === ServiceRentalStatus.RETURNED) {",
      "  const returnedStatus: typeof ServiceRentalStatus.RETURNED = parsedRental.status;",
      "  void returnedStatus;",
      "}",
      "void rentalEnvelope;",
      "void rentalStatus;",
      "void normalizedRentalPolicy;",
      "void rentalAgreement;",
      "void rentalPolicy;",
      "void serviceWithRental;",
      "const demandId: ServiceDemandForecastId = assertServiceDemandForecastId(\"consumer-demand\");",
      "const supplyId: ServiceSupplyPlanId = assertServiceSupplyPlanId(\"consumer-supply\");",
      "const planningBasis: ServicePlanningBasis = { kind: \"participants\", unit: \"participant\" };",
      "const demandForecast: ServiceDemandForecast = service.createDemandForecast({ id: demandId, basis: planningBasis, periods: [{ period: { startAt: \"2027-01-01T00:00:00Z\", endAt: \"2027-02-01T00:00:00Z\" }, expectedQuantity: 50 }] });",
      "const supplyPlan: ServiceSupplyPlan = service.createSupplyPlan({ id: supplyId, basis: planningBasis, periods: [{ period: { startAt: \"2027-01-01T00:00:00Z\", endAt: \"2027-02-01T00:00:00Z\" }, capacityQuantity: 60, committedQuantity: 20 }] });",
      "const planningEvaluation: ServicePlanningEvaluation = service.evaluatePlanning(demandForecast, supplyPlan);",
      "const planningPeriod: ServicePlanningPeriod = demandForecast.periods[0]!.period;",
      "const independentDemand = createStandaloneServiceDemandForecast({ id: demandId, serviceId: id, basis: planningBasis, periods: [{ period: planningPeriod, expectedQuantity: 50 }] });",
      "const independentSupply = createStandaloneServiceSupplyPlan({ id: supplyId, serviceId: id, basis: planningBasis, periods: [{ period: planningPeriod, capacityQuantity: 60, committedQuantity: 20 }] });",
      "const independentPlanning: ServicePlanningEvaluation = evaluateServicePlanning(independentDemand, independentSupply);",
      "const financialInput: ServiceFinancialProjectionInput = { demandForecast, supplyPlan, periods: [{ periodId: planningPeriod.id, pricing: { quantities: { seat: 50 } }, costing: { quantities: { labor: 50 } } }] };",
      "const typedFinancialProjection: ServiceFinancialProjection = service.projectFinancials(financialInput);",
      "const independentFinancial: ServiceFinancialProjection = projectServiceFinancials(pricing, costing, financialInput);",
      "const financialScenario: ServiceFinancialScenarioInput = { id: \"type-scenario\", name: \"Type scenario\", adjustments: [{ id: \"rent\", name: \"Additional rent\", periodId: planningPeriod.id, kind: \"other-expense\", amount: MajikMoney.fromMajor(10, \"PHP\") }] };",
      "const scenarioProjection: ServiceFinancialProjection = service.projectFinancials({ ...financialInput, scenarios: [financialScenario] });",
      "void planningEvaluation;",
      "void independentPlanning;",
      "void typedFinancialProjection;",
      "void independentFinancial;",
      "void scenarioProjection;",
      "void usageAggregate;",
      "void usageQuota;",
      "void serviceWithUsage;",
      "void usagePolicy;",
      "void availabilityResult;",
      "void capacityResult;",
      "void serviceAvailabilityResult;",
      "",
      "// @ts-expect-error The published factory requires a branded ServiceId.",
      'createService({ id: "unbranded-id", name: "Invalid", category: "Tests", type: "other" });',
      "",
      "// @ts-expect-error Rental agreements require a branded caller-owned identifier.",
      'serviceWithRental.createRentalAgreement({ id: "unbranded-rental", period: rentalPeriod, createdAt: "2027-01-04T00:00:00.000Z" });',
      "",
      "// @ts-expect-error Published service attributes must remain JSON-compatible.",
      "const invalidAttributes: ServiceAttributes = { value: undefined };",
      "",
      "void utilityId;",
      "void focusedEnvelope;",
      "void focusedService;",
      "void parsedBooking;",
      "void narrowedType;",
      "void seatCount;",
      "void attributes;",
      "void builtInType;",
      "void priceQuote;",
      "void independentQuote;",
      "void normalizedCosting;",
      "void unitEconomics;",
      "void availability;",
      "void capacity;",
      "void availabilityInput;",
      "void capacityInput;",
      "void normalizedAvailability;",
      "void normalizedCapacity;",
      "void serviceWithAvailability;",
      "void invalidAttributes;"
    ].join("\n"),
    "utf8"
  );

  const compilerPath = path.join(
    repositoryRoot,
    "node_modules",
    "typescript",
    "bin",
    "tsc"
  );
  execFileSync(process.execPath, [
    compilerPath,
    consumerTypes,
    "--noEmit",
    "--strict",
    "--exactOptionalPropertyTypes",
    "--noUncheckedIndexedAccess",
    "--skipLibCheck",
    "--target",
    "ES2022",
    "--module",
    "NodeNext",
    "--moduleResolution",
    "NodeNext"
  ], {
    cwd: consumerRoot,
    stdio: "inherit"
  });

  console.log("Packed runtime entry points, public declarations and export targets verified.");
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
