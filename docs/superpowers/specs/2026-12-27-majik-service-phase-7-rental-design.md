# Phase 7 — Rental domain design

## Status and intent

Phase 7 adds rental policy to a service definition and models each rental as a standalone ServiceRentalAgreement. An agreement captures the policy terms relevant to that rental so later service-policy edits do not silently rewrite an existing agreement.

The domain includes caller-assigned agreement identity, optional booking linkage, scheduled rental periods, opaque asset references, separate deposit snapshots, checkout, return, extensions, explicit overdue evaluation, cancellation, deterministic late fees, explicit post-return additional charges and a versioned V1 agreement envelope.

The SDK remains a deterministic domain library. It does not own inventory, inspection evidence, damage decisions, payment collection, deposit settlement/refunds, accounting recognition or legal agreement execution.

## Domain model

### ServiceRentalPolicy

A bounded service-owned policy declares:
- minimum and maximum rental duration in elapsed minutes;
- whether extensions are permitted and their maximum count;
- whether cancellation before the planned start is permitted;
- an optional deposit (MajikMoney amount plus refundable flag);
- an optional late-fee interval, MajikMoney price per started interval, and optional maximum interval count.

Defaults are conservative: one-minute minimum, one-year maximum, cancellation enabled and extensions disabled. When extensions are enabled, the default maximum extension count is one. A configured extension count must agree with the extension toggle.

Deposit and late-fee currency must match. All monetary input is a validated, non-negative MajikMoney instance. The deposit is captured separately from the policy snapshot. It is not included in earned revenue, settled, refunded or recognized by this SDK.

### ServiceRentalAgreement

An agreement is a separate identity-bearing record, not a SKU or a service metadata collection. It contains:
- caller-assigned branded ServiceRentalAgreementId;
- the owning ServiceId and optional caller-owned ServiceBookingId;
- period start, expected return and IANA time-zone label;
- bounded opaque asset references and positive integer quantities;
- a captured policy snapshot excluding its separately captured deposit;
- explicit lifecycle timestamps, bounded extension history, optional calculated late-charge snapshot, and bounded additional-charge records.

Asset references are not inventory records. Their meaning, ownership, availability, reservation and physical state remain application-owned.

### Period semantics

The period stores offset-aware ISO-8601 instants. The time-zone identifier provides the agreed locality context and is validated as an IANA time zone; it does not reinterpret or resolve wall-clock input. Duration and late fees use elapsed instant time, not fixed local-day approximations.

The period end is exclusive for checkout. A checkout may occur at or after startAt and strictly before the current expectedReturnAt. Extensions must be requested before the current deadline and move that deadline strictly forward. The total extended duration remains within the captured maximum.

## Lifecycle and policy snapshots

The supported states are reserved, checked-out, returned and cancelled. Overdue is derived from isOverdue(asOf) and is not stored as a state; this avoids a clock or background job inside the SDK.

- Checkout: reserved only, at/after the planned start and before the current return deadline.
- Extension: reserved or checked-out only, if enabled in the captured policy, before the current deadline, below the captured count and duration caps.
- Return: checked-out only, not before checkout. The SDK records the return instant and the late-fee result, if configured.
- Cancellation: reserved only, before the planned start and when allowed by the captured policy.
- Additional charge: only after return. The caller supplies a unique bounded charge ID, description, positive same-currency MajikMoney amount and explicit record time.

All transitions take an explicit offset-aware asOf time. A transition cannot precede agreement creation or move behind the previous updatedAt. The SDK never reads the machine clock.

An agreement retains its captured policy and deposit snapshot even when the service policy changes. Extensions are immutable history entries containing the previous deadline, new deadline and extension instant. The current period stores the final deadline; parsing verifies the extension chain connects the original and final boundaries.

## Deposits, late fees and additional charges

A deposit is a separate snapshot with an explicit refundable flag. It is not silently merged into service revenue, used to pay a late fee, automatically forfeited, refunded or settled. Applications own payment, custody, refund, forfeiture and accounting treatment.

A late fee is derived only when the rental is returned. The amount is the captured MajikMoney unit price multiplied by the number of started late intervals, rounded upward and bounded by the configured per-agreement cap or the SDK global cap. No native floating-point currency arithmetic is used. Returning at or before the expected deadline yields zero late intervals.

Additional charges are not inferred from asset loss, cleaning needs or damage. They are explicit positive Money records supplied by the application after return. They are bounded, unique within the agreement and use the same currency as the agreement's deposit or late-fee policy when either establishes a currency; otherwise all additional charges in the agreement must agree on one currency. No payment or tax treatment is performed.

## Protocol

ServiceRentalAgreement has an independent MAJIK_SERVICE_RENTAL_SCHEMA_VERSION of V1. The envelope serializes all supported lifecycle state, period, assets, captured policy/deposit, extension history, late charge and explicit additional charges. Money values use canonical MajikMoney DTOs with a type marker, integer string in minor units and currency code, and are reconstructed through MajikMoney.

The parser accepts a plain data object or JSON text up to the rental protocol byte limit. It rejects unknown fields, unsupported versions, malformed Money, unsafe or oversized graphs and contradictory state. The serializer produces a detached V1 envelope and never serializes runtime capabilities or application infrastructure.

## Bounds and input safety

Rental limits cap asset references, asset quantities, time-zone strings, duration, extension count, additional-charge count and labels, Money amount digits, late-fee intervals and protocol bytes. Public constructors and normalizers reject unknown fields, getters/accessors, unsupported prototypes, symbols, duplicate IDs, invalid timestamps, inconsistent lifecycle history and mixed currencies. Inputs are detached before they are retained.

## Explicit non-goals

- Inventory database, availability reservations, custody tracking or asset movement.
- Barcode/RFID scanning, physical checklists, photo evidence or inspection workflow.
- Damage adjudication, depreciation, replacement value or insurance claims.
- Automatic loss, cleaning, repair, tax or damage-fee inference.
- Deposit collection, escrow, refund, forfeiture, payout or settlement.
- Payment processing, invoicing, receipts, accounting recognition or legal signatures.
- Booking persistence, concurrency locks, transactional resource allocation or background jobs.
- Legal agreement authoring, jurisdiction-specific consumer law or enforceability determinations.

The application remains authoritative for all real-world inventory, payment, legal, inspection and accounting decisions.
