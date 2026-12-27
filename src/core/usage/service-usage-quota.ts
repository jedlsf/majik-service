import { isPlainRecord } from "@thezelijah/majik-sku";
import { MajikMoney } from "@thezelijah/majik-money";
import { MAJIK_SERVICE_USAGE_LIMITS } from "../constants/service-usage.js";
import type {
  ServiceUsagePolicy, ServiceUsageQuotaEvaluation, ServiceUsageQuotaEvaluationInput,
  ServiceUsageQuotaLimitStatus, ServiceUsageQuotaPeriod, ServiceUsageDuplicatePolicy
} from "../contracts/service-usage.js";
import { cloneServiceData } from "../utils/service-data.js";
import { aggregateServiceUsageEvents } from "./service-usage-aggregation.js";
import { normalizeServiceUsagePolicy } from "./service-usage-policy.js";
import { normalizeServiceUsageWindow, resolveServiceUsageWindow } from "./service-usage-period.js";

function readInput(value: unknown): {
  readonly window: unknown;
  readonly events: unknown;
  readonly previousCarryoverUnits: unknown;
  readonly duplicatePolicy: ServiceUsageDuplicatePolicy;
} {
  const snapshot = cloneServiceData(value, "usage quota evaluation input");
  let plain = false;
  try { plain = isPlainRecord(snapshot); } catch { throw new TypeError("usage quota evaluation input cannot be inspected safely."); }
  if (!plain) throw new TypeError("usage quota evaluation input must be a plain object.");
  const record = snapshot as Record<string, unknown>;
  const allowed = new Set(["window", "events", "previousCarryoverUnits", "duplicatePolicy"]);
  for (const key of Reflect.ownKeys(record)) {
    if (typeof key !== "string" || !allowed.has(key)) {
      throw new TypeError("usage quota evaluation input contains an unsupported field: " + String(key) + ".");
    }
    const descriptor = Object.getOwnPropertyDescriptor(record, key);
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      throw new TypeError("usage quota evaluation input." + String(key) + " must be an enumerable own data property.");
    }
  }
  if (!Object.prototype.hasOwnProperty.call(record, "window")) throw new TypeError("usage quota evaluation input.window is required.");
  if (!Object.prototype.hasOwnProperty.call(record, "events")) throw new TypeError("usage quota evaluation input.events is required.");
  const duplicatePolicy = record.duplicatePolicy === undefined ? "reject" : record.duplicatePolicy;
  if (duplicatePolicy !== "reject" && duplicatePolicy !== "ignore-identical") {
    throw new TypeError("usage quota evaluation input.duplicatePolicy must be reject or ignore-identical.");
  }
  return {
    window: record.window,
    events: record.events,
    previousCarryoverUnits: record.previousCarryoverUnits,
    duplicatePolicy
  };
}

function assertNonNegativeUnits(value: unknown, field: string): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAJIK_SERVICE_USAGE_LIMITS.maximumCarryoverUnits
  ) throw new RangeError(field + " must be a non-negative bounded safe integer.");
  return value;
}

/** Evaluate one configured usage quota from a validated event batch, an explicit calendar window and optional prior-period carryover. */
export function evaluateServiceUsageQuota(
  policyValue: ServiceUsagePolicy,
  quotaId: string,
  inputValue: ServiceUsageQuotaEvaluationInput
): ServiceUsageQuotaEvaluation {
  const policy = normalizeServiceUsagePolicy(policyValue);
  if (typeof quotaId !== "string" || quotaId.length === 0 || quotaId.trim() !== quotaId || quotaId.length > MAJIK_SERVICE_USAGE_LIMITS.idLength) throw new TypeError("quotaId must be a non-empty bounded quota identifier.");
  const quota = policy.quotas.find((candidate) => candidate.id === quotaId);
  if (quota === undefined) throw new RangeError("Unknown usage quota ID: " + quotaId + ".");
  const meter = policy.meters.find((candidate) => candidate.id === quota.meterId);
  if (meter === undefined) throw new RangeError("Usage quota references a missing meter: " + quota.meterId + ".");

  const input = readInput(inputValue);
  const window = normalizeServiceUsageWindow(input.window);
  const expected = resolveServiceUsageWindow(quota.period as ServiceUsageQuotaPeriod, window.startAt);
  if (
    expected.id !== window.id ||
    expected.startAt !== window.startAt ||
    expected.endAt !== window.endAt ||
    expected.unit !== window.unit ||
    expected.timeZone !== window.timeZone ||
    expected.weekStartsOn !== window.weekStartsOn
  ) throw new RangeError("usage window does not match the configured quota period boundaries.");

  const aggregate = aggregateServiceUsageEvents(
    meter,
    window,
    input.events as ServiceUsageQuotaEvaluationInput["events"],
    { duplicatePolicy: input.duplicatePolicy }
  );
  const previousCarryoverUnits = input.previousCarryoverUnits === undefined
    ? 0
    : assertNonNegativeUnits(input.previousCarryoverUnits, "previousCarryoverUnits");
  if (quota.rollover === undefined && previousCarryoverUnits !== 0) {
    throw new RangeError("previousCarryoverUnits requires a configured rollover policy.");
  }
  const maximumCarryover = quota.rollover?.maximumCarryoverUnits ?? 0;
  if (previousCarryoverUnits > maximumCarryover) throw new RangeError("previousCarryoverUnits exceeds the configured rollover maximum.");
  const effectiveIncludedUnits = quota.includedUnits + previousCarryoverUnits;
  if (!Number.isSafeInteger(effectiveIncludedUnits) || effectiveIncludedUnits > MAJIK_SERVICE_USAGE_LIMITS.maximumTotalQuantity) {
    throw new RangeError("effective included usage allowance exceeds the aggregate quantity maximum.");
  }
  const usedUnits = aggregate.totalUnits;
  const remainingIncludedUnits = Math.max(0, effectiveIncludedUnits - usedUnits);
  const overageUnits = Math.max(0, usedUnits - effectiveIncludedUnits);
  const softLimitExceeded = quota.softLimitUnits !== undefined && usedUnits > quota.softLimitUnits;
  const hardLimitExceeded = quota.hardLimitUnits !== undefined && usedUnits > quota.hardLimitUnits;
  const limitStatus: ServiceUsageQuotaLimitStatus = hardLimitExceeded
    ? "hard-limit-exceeded"
    : softLimitExceeded
      ? "soft-limit-exceeded"
      : "within-limits";

  let billableOverageUnits: number | undefined;
  let overageAmount: MajikMoney | undefined;
  if (quota.overagePricing !== undefined) {
    const increment = quota.overagePricing.billingIncrement;
    const wholeIncrements = Math.floor(overageUnits / increment);
    const remainder = overageUnits % increment;
    const roundedIncrements = quota.overagePricing.rounding === "ceil"
      ? wholeIncrements + (remainder === 0 ? 0 : 1)
      : quota.overagePricing.rounding === "floor"
        ? wholeIncrements
        : wholeIncrements + (remainder * 2 >= increment ? 1 : 0);
    billableOverageUnits = roundedIncrements * increment;
    if (!Number.isSafeInteger(billableOverageUnits) || billableOverageUnits > MAJIK_SERVICE_USAGE_LIMITS.maximumTotalQuantity) {
      throw new RangeError("billable overage exceeds the configured aggregate quantity maximum.");
    }
    overageAmount = quota.overagePricing.unitPrice.multiply(billableOverageUnits);
  }

  const rolloverToNextPeriod = hardLimitExceeded ? 0 : Math.min(maximumCarryover, remainingIncludedUnits);
  return {
    quotaId: quota.id,
    meterId: quota.meterId,
    window,
    aggregate,
    includedUnits: quota.includedUnits,
    previousCarryoverUnits,
    effectiveIncludedUnits,
    usedUnits,
    remainingIncludedUnits,
    overageUnits,
    ...(billableOverageUnits === undefined ? {} : { billableOverageUnits }),
    ...(overageAmount === undefined ? {} : { overageAmount }),
    softLimitExceeded,
    hardLimitExceeded,
    limitStatus,
    allowed: !hardLimitExceeded,
    rolloverToNextPeriod
  };
}
