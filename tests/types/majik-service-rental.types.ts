import { MajikMoney } from "@thezelijah/majik-money";
import {
  ServiceRentalStatus,
  assertServiceId,
  assertServiceRentalAgreementId,
  createService,
  createStandaloneServiceRentalAgreement,
  normalizeServiceRentalPolicy,
  parseServiceRentalAgreement,
  serializeServiceRentalAgreement
} from "../../src/index.js";
import type {
  ServiceRentalAgreement,
  ServiceRentalAgreementInit,
  ServiceRentalAgreementJSON,
  ServiceRentalPolicy,
  ServiceRentalPeriod
} from "../../src/index.js";

const policy: ServiceRentalPolicy = {
  minimumDurationMinutes: 30,
  maximumDurationMinutes: 720,
  allowExtensions: true,
  maximumExtensions: 3,
  allowCancellation: true,
  deposit: { amount: MajikMoney.fromMajor(250, "PHP"), refundable: true },
  lateFee: { intervalMinutes: 60, unitPrice: MajikMoney.fromMajor(25, "PHP") }
};
const period: ServiceRentalPeriod = {
  startAt: "2027-01-05T02:00:00.000Z",
  expectedReturnAt: "2027-01-05T06:00:00.000Z",
  timeZone: "Asia/Manila"
};
const service = createService({
  id: assertServiceId("typed-rental-service"),
  name: "Typed Rental",
  category: "Tests",
  type: "rental",
  rentalPolicy: policy
});
service.setRentalPolicy(policy);
const agreement: ServiceRentalAgreement = service.createRentalAgreement({
  id: assertServiceRentalAgreementId("typed-rental-agreement"),
  period,
  createdAt: "2027-01-04T00:00:00.000Z"
});
agreement.checkout(period.startAt);
agreement.extend({
  expectedReturnAt: "2027-01-05T07:00:00.000Z",
  asOf: "2027-01-05T05:00:00.000Z"
});
agreement.returnRental("2027-01-05T07:01:00.000Z");
agreement.addAdditionalCharge({
  id: "typed-cleaning",
  description: "Cleaning",
  amount: MajikMoney.fromMajor(50, "PHP"),
  asOf: "2027-01-05T07:02:00.000Z"
});
const wire: ServiceRentalAgreementJSON = serializeServiceRentalAgreement(agreement);
const restored: ServiceRentalAgreement = parseServiceRentalAgreement(wire);
const status: (typeof ServiceRentalStatus)[keyof typeof ServiceRentalStatus] = ServiceRentalStatus.CHECKED_OUT;
const normalized = normalizeServiceRentalPolicy(policy);

const standaloneInit: ServiceRentalAgreementInit = {
  id: assertServiceRentalAgreementId("typed-standalone-rental"),
  serviceId: service.id,
  period,
  policySnapshot: {
    minimumDurationMinutes: 30,
    maximumDurationMinutes: 720,
    allowExtensions: false,
    maximumExtensions: 0,
    allowCancellation: true
  },
  createdAt: "2027-01-04T00:00:00.000Z"
};
const standalone = createStandaloneServiceRentalAgreement(standaloneInit);

// @ts-expect-error Rental agreement IDs must be branded caller-provided identifiers.
service.createRentalAgreement({ id: "raw-id", period, createdAt: "2027-01-04T00:00:00.000Z" });

// @ts-expect-error Rental period timestamps and zone are all required.
const invalidPeriod: ServiceRentalPeriod = { startAt: period.startAt, expectedReturnAt: period.expectedReturnAt };

// @ts-expect-error Deposits use MajikMoney, not primitive numbers.
const invalidPolicy: ServiceRentalPolicy = { deposit: { amount: 250, refundable: true } };

const invalidBookingLink: ServiceRentalAgreementInit = {
  ...standaloneInit,
  // @ts-expect-error Booking identity is a separate branded identifier.
  bookingId: "unbranded-booking"
};

void restored;
void wire;
void status;
void normalized;
void standalone;
void invalidPeriod;
void invalidPolicy;
void invalidBookingLink;
