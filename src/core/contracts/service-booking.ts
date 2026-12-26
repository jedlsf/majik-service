import type { MajikMoney } from "@thezelijah/majik-money";
import type { ServicePriceQuote, ServicePriceQuoteLine } from "./service-pricing.js";
import type { ServiceAttributes } from "../types/service-attributes.js";
import type { ServiceBookingId } from "../types/service-booking-id.js";
import type { ServiceId } from "../types/service-id.js";
import type { ServiceBookingStatus } from "../constants/service-booking.js";

/** Absolute schedule for one booking, expressed as offset-aware instants. */
export interface ServiceBookingSchedule {
  readonly startAt: string;
  readonly endAt: string;
  readonly timeZone: string;
}

/** Opaque participant reference; identity and contact data remain application-owned. */
export interface ServiceBookingParticipant {
  readonly reference: string;
  readonly role?: string;
  readonly attributes?: ServiceAttributes;
}

/** Opaque allocation reference into an application-owned resource directory. */
export interface ServiceBookingResource {
  readonly reference: string;
  readonly classKey: string;
  readonly units: number;
}

/** Policy captured when a booking is created; later service edits do not rewrite it. */
export interface ServiceBookingPolicy {
  readonly allowHolds?: boolean;
  readonly holdDurationMinutes?: number;
  readonly minimumParticipants?: number;
  readonly maximumParticipants?: number;
  readonly allowCancellation?: boolean;
  readonly cancellationNoticeMinutes?: number;
  readonly allowRescheduling?: boolean;
  readonly rescheduleNoticeMinutes?: number;
}

/** Canonical booking policy with conservative defaults resolved. */
export interface NormalizedServiceBookingPolicy {
  readonly allowHolds: boolean;
  readonly holdDurationMinutes: number;
  readonly minimumParticipants: number;
  readonly maximumParticipants: number;
  readonly allowCancellation: boolean;
  readonly cancellationNoticeMinutes: number;
  readonly allowRescheduling: boolean;
  readonly rescheduleNoticeMinutes: number;
}

export type ServiceBookingPolicyAction = "cancel" | "reschedule";

export interface ServiceBookingPolicyEvaluationInput {
  readonly action: ServiceBookingPolicyAction;
  readonly schedule: ServiceBookingSchedule;
  readonly asOf: string;
}

export interface ServiceBookingPolicyIssue {
  readonly code:
    | "cancellation-disabled"
    | "cancellation-window-closed"
    | "rescheduling-disabled"
    | "rescheduling-window-closed";
  readonly message: string;
}

export interface ServiceBookingPolicyEvaluation {
  readonly allowed: boolean;
  readonly action: ServiceBookingPolicyAction;
  readonly issues: readonly ServiceBookingPolicyIssue[];
}

/** Immutable live quote captured at booking time. Money remains MajikMoney. */
export type ServiceBookingPriceSnapshot = ServicePriceQuote;

/** Canonical wire representation for one MajikMoney value. */
export interface ServiceMoneyDTO {
  readonly __type: "MajikMoney";
  /** Canonical integer string in minor currency units. */
  readonly amount: string;
  readonly currency: string;
}

export type ServicePriceQuoteLineDTO =
  Omit<ServicePriceQuoteLine, "amount" | "unitPrice"> & {
    readonly amount: ServiceMoneyDTO;
    readonly unitPrice?: ServiceMoneyDTO;
  };

export type ServicePriceQuoteDTO =
  Omit<
    ServicePriceQuote,
    | "lines"
    | "serviceSubtotal"
    | "discountTotal"
    | "surchargeTotal"
    | "serviceTotal"
    | "taxTotal"
    | "depositTotal"
    | "refundableDepositTotal"
    | "nonRefundableDepositTotal"
    | "total"
  > & {
    readonly lines: readonly ServicePriceQuoteLineDTO[];
    readonly serviceSubtotal: ServiceMoneyDTO;
    readonly discountTotal: ServiceMoneyDTO;
    readonly surchargeTotal: ServiceMoneyDTO;
    readonly serviceTotal: ServiceMoneyDTO;
    readonly taxTotal: ServiceMoneyDTO;
    readonly depositTotal: ServiceMoneyDTO;
    readonly refundableDepositTotal: ServiceMoneyDTO;
    readonly nonRefundableDepositTotal: ServiceMoneyDTO;
    readonly total: ServiceMoneyDTO;
  };

/** Complete input for a standalone booking record. All timestamps are explicit. */
export interface ServiceBookingInit {
  readonly id: ServiceBookingId;
  readonly serviceId: ServiceId;
  readonly schedule: ServiceBookingSchedule;
  readonly participantCount?: number;
  readonly participants?: readonly ServiceBookingParticipant[];
  readonly resources?: readonly ServiceBookingResource[];
  readonly pricingSnapshot?: ServiceBookingPriceSnapshot;
  readonly policySnapshot?: ServiceBookingPolicy;
  readonly status?: ServiceBookingStatus;
  readonly createdAt: string;
  readonly updatedAt?: string;
  readonly holdExpiresAt?: string;
  readonly confirmedAt?: string;
  readonly cancelledAt?: string;
  readonly completedAt?: string;
  readonly expiredAt?: string;
  readonly cancellationReason?: string;
}

/** Input for a booking created through its owning MajikService. */
export interface CreateServiceBookingInput extends Omit<
  ServiceBookingInit,
  "serviceId" | "policySnapshot"
> {
  /** Existing booking/hold snapshot used when the service has availability configured. */
  readonly availabilitySnapshot?: {
    readonly occupancies: readonly {
      readonly reference?: string;
      readonly startAt: string;
      readonly endAt: string;
      readonly units: number;
      readonly resources?: readonly { readonly key: string; readonly units: number }[];
    }[];
    readonly resourceCapacities?: readonly {
      readonly key: string;
      readonly capacity: number;
    }[];
  };
}

/** Versioned standalone booking envelope. It is not a MajikSKU envelope. */
export interface ServiceBookingJSON {
  readonly schemaVersion: 1;
  readonly __type: "ServiceBooking";
  readonly __object: "json";
  readonly id: string;
  readonly serviceId: string;
  readonly status: ServiceBookingStatus;
  readonly schedule: ServiceBookingSchedule;
  readonly participantCount: number;
  readonly participants: readonly ServiceBookingParticipant[];
  readonly resources: readonly ServiceBookingResource[];
  readonly policySnapshot: NormalizedServiceBookingPolicy;
  readonly pricingSnapshot: ServicePriceQuoteDTO | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly holdExpiresAt: string | null;
  readonly confirmedAt: string | null;
  readonly cancelledAt: string | null;
  readonly completedAt: string | null;
  readonly expiredAt: string | null;
  readonly cancellationReason: string | null;
}

/** Keep the imported MajikMoney type visible to downstream declaration consumers. */
export type ServiceBookingMoney = MajikMoney;
