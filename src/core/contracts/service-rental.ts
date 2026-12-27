import type { MajikMoney } from "@thezelijah/majik-money";
import type { ServiceBookingId } from "../types/service-booking-id.js";
import type { ServiceId } from "../types/service-id.js";
import type { ServiceRentalAgreementId } from "../types/service-rental-id.js";
import type { ServiceRentalStatus } from "../constants/service-rental.js";

/** Rental configuration attached to one service definition. */
export interface ServiceRentalPolicy {
  readonly minimumDurationMinutes?: number;
  readonly maximumDurationMinutes?: number;
  readonly allowExtensions?: boolean;
  readonly maximumExtensions?: number;
  readonly allowCancellation?: boolean;
  readonly deposit?: ServiceRentalDeposit;
  readonly lateFee?: ServiceRentalLateFee;
}

/** Canonical, validated rental policy with defaults resolved. */
export interface NormalizedServiceRentalPolicy {
  readonly minimumDurationMinutes: number;
  readonly maximumDurationMinutes: number;
  readonly allowExtensions: boolean;
  readonly maximumExtensions: number;
  readonly allowCancellation: boolean;
  readonly deposit?: ServiceRentalDeposit;
  readonly lateFee?: ServiceRentalLateFee;
}

/** A refundable security deposit is a liability snapshot, not earned revenue or payment proof. */
export interface ServiceRentalDeposit {
  readonly amount: MajikMoney;
  readonly refundable: boolean;
}

/** Price per started late interval. The maximum is an optional cap on billable intervals. */
export interface ServiceRentalLateFee {
  readonly intervalMinutes: number;
  readonly unitPrice: MajikMoney;
  readonly maximumIntervals?: number;
}

/** Policy rules captured by an agreement; the deposit amount is captured separately. */
export type ServiceRentalPolicySnapshot = Omit<NormalizedServiceRentalPolicy, "deposit">;

/** Planned rental period; all timestamps are explicit offset-aware instants. */
export interface ServiceRentalPeriod {
  readonly startAt: string;
  readonly expectedReturnAt: string;
  readonly timeZone: string;
}

/** Opaque reference into an application-owned asset or inventory directory. */
export interface ServiceRentalAsset {
  readonly reference: string;
  readonly quantity: number;
}

/** A successful extension is an immutable history entry. */
export interface ServiceRentalExtension {
  readonly previousExpectedReturnAt: string;
  readonly newExpectedReturnAt: string;
  readonly extendedAt: string;
}

/** Explicit caller-assessed post-return charge; it is not a damage finding or payment record. */
export interface ServiceRentalAdditionalCharge {
  readonly id: string;
  readonly description: string;
  readonly amount: MajikMoney;
  readonly recordedAt: string;
}

/** Complete initialization for one standalone rental agreement. */
export interface ServiceRentalAgreementInit {
  readonly id: ServiceRentalAgreementId;
  readonly serviceId: ServiceId;
  readonly bookingId?: ServiceBookingId;
  readonly period: ServiceRentalPeriod;
  readonly assets?: readonly ServiceRentalAsset[];
  readonly policySnapshot?: ServiceRentalPolicySnapshot;
  readonly depositSnapshot?: ServiceRentalDeposit;
  readonly status?: ServiceRentalStatus;
  readonly createdAt: string;
  readonly updatedAt?: string;
  readonly checkedOutAt?: string;
  readonly returnedAt?: string;
  readonly cancelledAt?: string;
  readonly cancellationReason?: string;
  readonly extensions?: readonly ServiceRentalExtension[];
  readonly lateCharge?: MajikMoney;
  readonly additionalCharges?: readonly ServiceRentalAdditionalCharge[];
}

/** Input for creating an agreement through a service with an active rental policy. */
export interface CreateServiceRentalAgreementInput {
  readonly id: ServiceRentalAgreementId;
  readonly bookingId?: ServiceBookingId;
  readonly period: ServiceRentalPeriod;
  readonly assets?: readonly ServiceRentalAsset[];
  readonly createdAt: string;
}

/** Canonical wire representation of a MajikMoney value. */
export interface ServiceRentalMoneyDTO {
  readonly __type: "MajikMoney";
  readonly amount: string;
  readonly currency: string;
}

export interface ServiceRentalDepositDTO {
  readonly amount: ServiceRentalMoneyDTO;
  readonly refundable: boolean;
}

export interface ServiceRentalLateFeeDTO {
  readonly intervalMinutes: number;
  readonly unitPrice: ServiceRentalMoneyDTO;
  readonly maximumIntervals?: number;
}

export interface ServiceRentalAdditionalChargeDTO {
  readonly id: string;
  readonly description: string;
  readonly amount: ServiceRentalMoneyDTO;
  readonly recordedAt: string;
}

export interface ServiceRentalPolicySnapshotDTO {
  readonly minimumDurationMinutes: number;
  readonly maximumDurationMinutes: number;
  readonly allowExtensions: boolean;
  readonly maximumExtensions: number;
  readonly allowCancellation: boolean;
  readonly lateFee: ServiceRentalLateFeeDTO | null;
}

/** Versioned standalone agreement envelope. It is not a MajikSKU or booking envelope. */
export interface ServiceRentalAgreementJSON {
  readonly schemaVersion: 1;
  readonly __type: "ServiceRentalAgreement";
  readonly __object: "json";
  readonly id: string;
  readonly serviceId: string;
  readonly bookingId: string | null;
  readonly status: ServiceRentalStatus;
  readonly period: ServiceRentalPeriod;
  readonly assets: readonly ServiceRentalAsset[];
  readonly policySnapshot: ServiceRentalPolicySnapshotDTO;
  readonly depositSnapshot: ServiceRentalDepositDTO | null;
  readonly extensions: readonly ServiceRentalExtension[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly checkedOutAt: string | null;
  readonly returnedAt: string | null;
  readonly cancelledAt: string | null;
  readonly cancellationReason: string | null;
  readonly lateCharge: ServiceRentalMoneyDTO | null;
  readonly additionalCharges: readonly ServiceRentalAdditionalChargeDTO[];
}

/** Input to the explicit, clock-free overdue check. */
export interface ServiceRentalOverdueInput {
  readonly asOf: string;
}

/** Calculated late charge; no payment or settlement is performed. */
export interface ServiceRentalLateChargeResult {
  readonly overdueMinutes: number;
  readonly billableIntervals: number;
  readonly amount: MajikMoney;
}
