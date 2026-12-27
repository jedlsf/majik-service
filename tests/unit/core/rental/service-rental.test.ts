import { MajikMoney } from "@thezelijah/majik-money";
import { describe, expect, it } from "vitest";
import {
  MAJIK_SERVICE_RENTAL_SCHEMA_VERSION,
  ServiceRentalStatus,
  assertServiceRentalAgreementId,
  assertServiceId,
  calculateServiceRentalLateCharge,
  createService,
  createStandaloneServiceRentalAgreement,
  normalizeServiceRentalPolicy,
  parseServiceRentalAgreement,
  serializeServiceRentalAgreement
} from "../../../../src/index.js";
import type {
  ServiceRentalAgreementInit,
  ServiceRentalPolicy
} from "../../../../src/index.js";

const createdAt = "2026-12-27T00:00:00.000Z";
const period = {
  startAt: "2026-12-28T00:00:00.000Z",
  expectedReturnAt: "2026-12-28T02:00:00.000Z",
  timeZone: "Asia/Manila"
} as const;

const policy: ServiceRentalPolicy = {
  minimumDurationMinutes: 60,
  maximumDurationMinutes: 600,
  allowExtensions: true,
  maximumExtensions: 3,
  allowCancellation: true,
  deposit: {
    amount: MajikMoney.fromMajor(500, "PHP"),
    refundable: true
  },
  lateFee: {
    intervalMinutes: 60,
    unitPrice: MajikMoney.fromMajor(50, "PHP"),
    maximumIntervals: 2
  }
};

function createServiceWithRentalPolicy() {
  return createService({
    id: assertServiceId("rental-service-001"),
    name: "Studio Equipment Rental",
    category: "Equipment",
    type: "rental",
    rentalPolicy: policy
  });
}

function createAgreement(overrides: Partial<ServiceRentalAgreementInit> = {}) {
  return createStandaloneServiceRentalAgreement({
    id: assertServiceRentalAgreementId("rental-001"),
    serviceId: assertServiceId("rental-service-001"),
    period,
    assets: [{ reference: "camera-001", quantity: 1 }],
    policySnapshot: {
      minimumDurationMinutes: 60,
      maximumDurationMinutes: 600,
      allowExtensions: true,
      maximumExtensions: 3,
      allowCancellation: true,
      lateFee: {
        intervalMinutes: 60,
        unitPrice: MajikMoney.fromMajor(50, "PHP"),
        maximumIntervals: 2
      }
    },
    depositSnapshot: {
      amount: MajikMoney.fromMajor(500, "PHP"),
      refundable: true
    },
    createdAt,
    ...overrides
  });
}

describe("MajikService Phase 7 rental domain", () => {
  it("normalizes bounded policies and captures defaults", () => {
    expect(normalizeServiceRentalPolicy()).toEqual({
      minimumDurationMinutes: 1,
      maximumDurationMinutes: 525_600,
      allowExtensions: false,
      maximumExtensions: 0,
      allowCancellation: true
    });
    expect(normalizeServiceRentalPolicy({ allowExtensions: true }).maximumExtensions).toBe(1);
    expect(() => normalizeServiceRentalPolicy({
      minimumDurationMinutes: 120,
      maximumDurationMinutes: 60
    })).toThrow(/cannot exceed/i);
    expect(() => normalizeServiceRentalPolicy({
      allowExtensions: false,
      maximumExtensions: 1
    })).toThrow(/must be 0/i);
    expect(() => normalizeServiceRentalPolicy({
      allowExtensions: true,
      maximumExtensions: 0
    })).toThrow(/at least 1/i);
    expect(() => normalizeServiceRentalPolicy({
      unknown: true
    } as unknown as ServiceRentalPolicy)).toThrow(/unsupported field/i);
  });

  it("rejects invalid deposits, late fees, mixed currencies and accessors", () => {
    expect(() => normalizeServiceRentalPolicy({
      deposit: { amount: MajikMoney.fromMajor(-1, "PHP"), refundable: true }
    })).toThrow(/non-negative/i);
    expect(() => normalizeServiceRentalPolicy({
      lateFee: {
        intervalMinutes: 0,
        unitPrice: MajikMoney.fromMajor(10, "PHP")
      }
    })).toThrow(/safe integer/i);
    expect(() => normalizeServiceRentalPolicy({
      deposit: { amount: MajikMoney.fromMajor(10, "PHP"), refundable: true },
      lateFee: { intervalMinutes: 60, unitPrice: MajikMoney.fromMajor(1, "USD") }
    })).toThrow(/same currency/i);

    const accessor = Object.defineProperty({}, "allowExtensions", {
      enumerable: true,
      get: () => true
    });
    expect(() => normalizeServiceRentalPolicy(accessor)).toThrow(/own data property/i);
  });

  it("integrates rental policy into service creation and atomic replacement", () => {
    const service = createServiceWithRentalPolicy();
    expect(service.metadata.rentalPolicy?.maximumExtensions).toBe(3);
    const originalAgreement = service.createRentalAgreement({
      id: assertServiceRentalAgreementId("snapshot-rental-001"),
      period: {
        startAt: "2026-12-28T00:00:00.000Z",
        expectedReturnAt: "2026-12-28T01:00:00.000Z",
        timeZone: "Asia/Manila"
      },
      createdAt
    });
    const before = service.metadata;
    const serviceJSON = service.toJSON();
    const serializedMetadata = serviceJSON.metadata as unknown as {
      rentalPolicy?: {
        deposit?: {
          amount: { __type: string; amount: string; currency: string };
        };
      };
    };
    expect(serializedMetadata.rentalPolicy?.deposit?.amount).toEqual({
      __type: "MajikMoney",
      amount: "50000",
      currency: "PHP"
    });
    expect(service.metadata.rentalPolicy?.deposit?.amount).toBeInstanceOf(MajikMoney);
    const serializedText = service.serialize();
    expect(JSON.parse(serializedText).metadata.rentalPolicy.deposit.amount).toEqual({
      __type: "MajikMoney",
      amount: "50000",
      currency: "PHP"
    });
    const updatedAt = serviceJSON.last_update;
    expect(() => service.setRentalPolicy({
      minimumDurationMinutes: 90,
      maximumDurationMinutes: 30
    })).toThrow(/cannot exceed/i);
    expect(service.metadata).toBe(before);
    expect(service.toJSON().last_update).toBe(updatedAt);

    service.setRentalPolicy({ minimumDurationMinutes: 30, maximumDurationMinutes: 180 });
    expect(service.metadata.rentalPolicy?.minimumDurationMinutes).toBe(30);
    expect(originalAgreement.policySnapshot.minimumDurationMinutes).toBe(60);
    expect(originalAgreement.depositSnapshot?.amount.toMinorString()).toBe("50000");
    expect(service.createRentalAgreement({
      id: assertServiceRentalAgreementId("service-created-rental-001"),
      period: {
        startAt: "2026-12-28T00:00:00.000Z",
        expectedReturnAt: "2026-12-28T01:00:00.000Z",
        timeZone: "Asia/Manila"
      },
      createdAt
    }).serviceId).toBe(service.id);
  });

  it("creates standalone agreements with detached asset and deposit snapshots", () => {
    const assets = [{ reference: "tripod-001", quantity: 2 }];
    const agreement = createAgreement({ assets });
    assets[0]!.quantity = 9;
    expect(agreement.status).toBe(ServiceRentalStatus.RESERVED);
    expect(Reflect.ownKeys(agreement)).not.toContain("state");
    expect(Reflect.ownKeys(agreement)).not.toContain("assetRecords");
    expect(agreement.assets[0]?.quantity).toBe(2);
    expect(agreement.depositSnapshot?.amount.toMinorString()).toBe("50000");
    expect(agreement.depositSnapshot?.refundable).toBe(true);
  });

  it("validates rental period, IANA time zone and unique bounded asset references", () => {
    expect(() => createAgreement({
      period: { ...period, expectedReturnAt: period.startAt }
    })).toThrow(/must be later/i);
    expect(() => createAgreement({
      period: { ...period, timeZone: "Not/A_Zone" }
    })).toThrow(/IANA time-zone/i);
    expect(() => createAgreement({
      assets: [
        { reference: "same-asset", quantity: 1 },
        { reference: "same-asset", quantity: 2 }
      ]
    })).toThrow(/duplicate/i);
    expect(() => createAgreement({
      assets: [{ reference: "asset-1", quantity: 10_001 }]
    })).toThrow(/positive safe integer/i);
    expect(() => createAgreement({
      period: { ...period, expectedReturnAt: "2026-12-28T00:30:00.000Z" }
    })).toThrow(/outside the captured rental policy/i);
  });

  it("enforces checkout boundaries and derives overdue status from explicit time", () => {
    const agreement = createAgreement();
    expect(() => agreement.checkout("2026-12-27T23:59:59.999Z")).toThrow(/before its planned start/i);
    agreement.checkout(period.startAt);
    expect(agreement.status).toBe(ServiceRentalStatus.CHECKED_OUT);
    expect(agreement.isOverdue(period.expectedReturnAt)).toBe(false);
    expect(agreement.isOverdue("2026-12-28T02:00:00.001Z")).toBe(true);
    expect(() => agreement.checkout("2026-12-28T00:01:00.000Z")).toThrow(/Only reserved/i);
  });

  it("extends before the deadline, records extension history and charges capped late fees", () => {
    const agreement = createAgreement();
    agreement.checkout(period.startAt);
    expect(() => agreement.extend({
      expectedReturnAt: "2026-12-28T03:00:00.000Z",
      asOf: "2026-12-28T02:00:00.000Z"
    })).toThrow(/before the current return deadline/i);

    agreement.extend({
      expectedReturnAt: "2026-12-28T04:00:00.000Z",
      asOf: "2026-12-28T01:30:00.000Z"
    });
    expect(agreement.period.expectedReturnAt).toBe("2026-12-28T04:00:00.000Z");
    expect(agreement.extensions).toHaveLength(1);
    agreement.returnRental("2026-12-28T07:00:00.000Z");
    expect(agreement.status).toBe(ServiceRentalStatus.RETURNED);
    expect(agreement.lateCharge?.toMinorString()).toBe("10000");
  });

  it("rejects extension policy violations, stale transitions and return before checkout", () => {
    const agreement = createAgreement({
      policySnapshot: {
        minimumDurationMinutes: 60,
        maximumDurationMinutes: 600,
        allowExtensions: false,
        maximumExtensions: 0,
        allowCancellation: true
      },
    });
    expect(() => agreement.extend({
      expectedReturnAt: "2026-12-28T03:00:00.000Z",
      asOf: "2026-12-28T01:00:00.000Z"
    })).toThrow(/disabled/i);
    expect(() => agreement.returnRental("2026-12-28T01:00:00.000Z")).toThrow(/Only checked-out/i);
    agreement.checkout(period.startAt);
    expect(() => agreement.extend({
      expectedReturnAt: "2026-12-28T03:00:00.000Z",
      asOf: "2026-12-28T01:00:00.000Z"
    })).toThrow(/disabled/i);
    const stale = createAgreement({
      status: ServiceRentalStatus.CHECKED_OUT,
      checkedOutAt: period.startAt,
      updatedAt: "2026-12-28T01:00:00.000Z"
    });
    expect(() => stale.returnRental("2026-12-28T00:59:59.000Z")).toThrow(/move time backwards/i);
  });

  it("cancels only reserved rentals before their start when policy allows it", () => {
    const agreement = createAgreement();
    agreement.cancel({ asOf: "2026-12-27T12:00:00.000Z", reason: "Customer requested cancellation" });
    expect(agreement.status).toBe(ServiceRentalStatus.CANCELLED);
    expect(agreement.cancellationReason).toBe("Customer requested cancellation");

    const disallowed = createAgreement({
      policySnapshot: {
        minimumDurationMinutes: 1,
        maximumDurationMinutes: 600,
        allowExtensions: false,
        maximumExtensions: 0,
        allowCancellation: false
      },
    });
    expect(() => disallowed.cancel({ asOf: "2026-12-27T12:00:00.000Z" })).toThrow(/disabled/i);
  });

  it("calculates started late intervals with an explicit cap using MajikMoney", () => {
    const result = calculateServiceRentalLateCharge({
      minimumDurationMinutes: 1,
      maximumDurationMinutes: 600,
      allowExtensions: false,
      maximumExtensions: 0,
      allowCancellation: true,
      lateFee: {
        intervalMinutes: 60,
        unitPrice: MajikMoney.fromMajor(50, "PHP"),
        maximumIntervals: 2
      }
    }, period.expectedReturnAt, "2026-12-28T05:01:00.000Z");
    expect(result?.overdueMinutes).toBe(181);
    expect(result?.billableIntervals).toBe(2);
    expect(result?.amount.toMinorString()).toBe("10000");
  });

  it("round-trips the V1 standalone rental protocol with deposits, extensions and charges", () => {
    const agreement = createAgreement();
    agreement.checkout(period.startAt);
    agreement.extend({
      expectedReturnAt: "2026-12-28T04:00:00.000Z",
      asOf: "2026-12-28T01:00:00.000Z"
    });
    agreement.returnRental("2026-12-28T05:01:00.000Z");
    agreement.addAdditionalCharge({
      id: "cleaning-001",
      description: "Post-return cleaning",
      amount: MajikMoney.fromMajor(20, "PHP"),
      asOf: "2026-12-28T05:02:00.000Z"
    });
    expect(agreement.additionalCharges).toHaveLength(1);
    expect(agreement.additionalCharges[0]?.amount.toMinorString()).toBe("2000");
    const wire = serializeServiceRentalAgreement(agreement);
    expect(wire.schemaVersion).toBe(MAJIK_SERVICE_RENTAL_SCHEMA_VERSION);
    expect(wire.__type).toBe("ServiceRentalAgreement");
    expect(wire.depositSnapshot?.amount).toEqual({
      __type: "MajikMoney", amount: "50000", currency: "PHP"
    });
    expect(wire.lateCharge).toEqual({
      __type: "MajikMoney", amount: "10000", currency: "PHP"
    });
    expect(wire.additionalCharges[0]?.amount).toEqual({
      __type: "MajikMoney", amount: "2000", currency: "PHP"
    });
    const restored = parseServiceRentalAgreement(JSON.stringify(wire));
    expect(restored.toJSON()).toEqual(wire);
    expect(() => parseServiceRentalAgreement({
      ...wire,
      extensions: [{
        ...wire.extensions[0]!,
        newExpectedReturnAt: "2026-12-28T03:30:00.000Z"
      }]
    })).toThrow(/final extension boundary/i);
    expect(() => parseServiceRentalAgreement({
      ...wire,
      lateCharge: { __type: "MajikMoney", amount: "1", currency: "PHP" }
    })).toThrow(/does not match the captured late-fee policy/i);
    expect(restored.depositSnapshot?.amount).toBeInstanceOf(MajikMoney);
    expect(restored.lateCharge?.toMinorString()).toBe("10000");
    expect(restored.additionalCharges[0]?.amount.toMinorString()).toBe("2000");
  });

  it("records explicit post-return additional charges and enforces amount/currency/identity bounds", () => {
    const agreement = createAgreement();
    expect(() => agreement.addAdditionalCharge({
      id: "cleaning",
      description: "Cleaning",
      amount: MajikMoney.fromMajor(10, "PHP"),
      asOf: "2026-12-27T12:00:00.000Z"
    })).toThrow(/only after a rental is returned/i);
    agreement.checkout(period.startAt);
    agreement.returnRental("2026-12-28T02:00:00.000Z");
    agreement.addAdditionalCharge({
      id: "cleaning",
      description: "Cleaning",
      amount: MajikMoney.fromMajor(10, "PHP"),
      asOf: "2026-12-28T02:01:00.000Z"
    });
    expect(() => agreement.addAdditionalCharge({
      id: "cleaning",
      description: "Duplicate ID",
      amount: MajikMoney.fromMajor(5, "PHP"),
      asOf: "2026-12-28T02:02:00.000Z"
    })).toThrow(/duplicate charge ID/i);
    expect(() => agreement.addAdditionalCharge({
      id: "inspection",
      description: "Inspection",
      amount: MajikMoney.fromMajor(5, "USD"),
      asOf: "2026-12-28T02:02:00.000Z"
    })).toThrow(/agreement currency/i);
  });

  it("rejects duplicate JSON keys in the standalone rental envelope", () => {
    const dto = createAgreement().toJSON();
    const text = JSON.stringify(dto).replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1');
    expect(() => parseServiceRentalAgreement(text)).toThrow(/duplicate object key/i);
  });

  it("rejects unknown fields, future versions, invalid Money and oversized protocols", () => {
    const wire = createAgreement().toJSON();
    expect(() => parseServiceRentalAgreement({ ...wire, extra: true })).toThrow(/unsupported field/i);
    expect(() => parseServiceRentalAgreement({ ...wire, schemaVersion: 2 })).toThrow(/Unsupported ServiceRentalAgreement schema/i);
    expect(() => parseServiceRentalAgreement({
      ...wire,
      depositSnapshot: {
        amount: { __type: "MajikMoney", amount: "1.5", currency: "PHP" },
        refundable: true
      }
    })).toThrow(/canonical integer string/i);
    expect(() => parseServiceRentalAgreement(" ".repeat(1_048_577))).toThrow(/protocol byte limit/i);
    expect(() => parseServiceRentalAgreement("{")).toThrow(/malformed/i);
  });

  it("rejects contradictory imported rental lifecycle histories", () => {
    expect(() => createAgreement({
      status: ServiceRentalStatus.RETURNED
    })).toThrow(/returned agreement requires checkout and return timestamps/i);
    expect(() => createAgreement({
      updatedAt: "2026-12-26T23:59:59.000Z"
    })).toThrow(/cannot precede createdAt/i);
    expect(() => createAgreement({
      cancellationReason: "not cancelled"
    })).toThrow(/only valid for a cancelled agreement/i);
    expect(() => createAgreement({
      status: ServiceRentalStatus.CHECKED_OUT,
      checkedOutAt: "2026-12-28T02:00:00.000Z",
      updatedAt: "2026-12-28T02:00:00.000Z"
    })).toThrow(/before expectedReturnAt/i);
  });
});
