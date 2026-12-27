import type { MajikMoney } from "@thezelijah/majik-money";
import type { ServicePriceQuote, ServicePriceQuoteLine } from "./service-pricing.js";
import type { ServiceAttributes } from "../types/service-attributes.js";
import type { ServiceBookingId } from "../types/service-booking-id.js";
import type { ServiceId } from "../types/service-id.js";
import type { ServiceBookingStatus } from "../constants/service-booking.js";

/** Absolute schedule for one booking, expressed as offset-aware instants. */
/**
 * Absolute start and end instants for a booking, with its IANA time zone.
 */
export interface ServiceBookingSchedule {
  readonly startAt: string;
  readonly endAt: string;
  readonly timeZone: string;
}

/** Opaque participant reference; identity and contact data remain application-owned. */
/**
 * Opaque participant reference and optional role or bounded attributes.
 */
export interface ServiceBookingParticipant {
  readonly reference: string;
  readonly role?: string;
  readonly attributes?: ServiceAttributes;
}

/** Opaque allocation reference into an application-owned resource directory. */
/**
 * Opaque resource allocation reference, resource class and allocated unit count.
 */
export interface ServiceBookingResource {
  readonly reference: string;
  readonly classKey: string;
  readonly units: number;
}

/** Policy captured when a booking is created; later service edits do not rewrite it. */
/**
 * Rules controlling holds, participant counts, cancellation and rescheduling.
 */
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
/**
 * Validated booking policy with all supported defaults resolved.
 */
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

/**
 * Booking action whose request is checked against the captured policy.
 */
export type ServiceBookingPolicyAction = "cancel" | "reschedule";

/**
 * Explicit timing and action details used to evaluate a booking policy request.
 */
export interface ServiceBookingPolicyEvaluationInput {
  readonly action: ServiceBookingPolicyAction;
  readonly schedule: ServiceBookingSchedule;
  readonly asOf: string;
}

/**
 * One reason a cancellation or rescheduling request violates the captured policy.
 */
export interface ServiceBookingPolicyIssue {
  readonly code:
    | "cancellation-disabled"
    | "cancellation-window-closed"
    | "rescheduling-disabled"
    | "rescheduling-window-closed";
  readonly message: string;
}

/**
 * Policy decision and issues for a proposed booking action.
 */
export interface ServiceBookingPolicyEvaluation {
  readonly allowed: boolean;
  readonly action: ServiceBookingPolicyAction;
  readonly issues: readonly ServiceBookingPolicyIssue[];
}

/** Immutable live quote captured at booking time. Money remains MajikMoney. */
/**
 * Detached quote snapshot retained with a booking; its live money values remain MajikMoney.
 */
export type ServiceBookingPriceSnapshot = ServicePriceQuote;

/** Canonical wire representation for one MajikMoney value. */
/**
 * Canonical wire representation of a MajikMoney amount in minor currency units.
 */
export interface ServiceMoneyDTO {
  readonly __type: "MajikMoney";
  /** Canonical integer string in minor currency units. */
  readonly amount: string;
  readonly currency: string;
}

/**
 * Serialized quote-line representation used by the booking protocol.
 */
export type ServicePriceQuoteLineDTO =
  Omit<ServicePriceQuoteLine, "amount" | "unitPrice"> & {
    readonly amount: ServiceMoneyDTO;
    readonly unitPrice?: ServiceMoneyDTO;
  };

/**
 * Serialized quote snapshot containing canonical money DTOs and reconciled totals.
 */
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
/**
 * Complete input for constructing a standalone ServiceBooking record.
 */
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
/**
 * Input accepted by MajikService.createBooking before the service ID and policy snapshot are attached.
 */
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
/**
 * Versioned plain-data representation of a standalone booking.
 */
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
/**
 * Live MajikMoney value used in booking quote snapshots.
 */
export type ServiceBookingMoney = MajikMoney;
