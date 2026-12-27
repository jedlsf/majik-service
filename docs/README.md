# MajikService Documentation

This documentation describes the approved MajikService 2.0 architecture and implementation progress. The v2 implementation is under active development; the current published package remains the existing 1.x release until the 2.0 implementation is complete and separately released. Phases 0–11 are merged; Phase 12 security-hardening work is on one consolidated draft branch, with local verification pending.

- [Project Structure](./PROJECT_STRUCTURE.md) — complete repository tree and implemented Phase 1–10 domain modules.
- [Architecture](./ARCHITECTURE.md) — domain boundaries, dependency ownership and implemented Phase 1–10 domains.
- [API Reference](./API_REFERENCE.md) — implemented service, pricing, costing, availability, capacity, booking, usage/quota, rental, planning, financial projection and Phase 10 protocol APIs.
- [Protocol](./PROTOCOL.md) — implemented MajikService V1, standalone booking V1 and rental V1 protocols, plus planning and financial projection persistence boundaries.
- [Superpowers design specification](./superpowers/specs/2026-12-26-majik-service-v2-design.md) — approved architecture and domain boundaries.
- [Phase 0 implementation plan](./superpowers/plans/2026-12-26-majik-service-v2-phase-0-foundation.md) — package foundation and legacy retirement.
- [Phase 1 implementation plan](./superpowers/plans/2026-12-26-majik-service-phase-1-service-foundation.md) — MajikSKU-backed service model, factory, validation and capabilities.
- [Phase 4 design specification](./superpowers/specs/2026-12-27-majik-service-phase-4-availability-capacity-design.md) — IANA-zone schedules, explicit occupancy snapshots and capacity evaluation boundaries.
- [Phase 4 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-4-availability-capacity.md) — consolidated availability and capacity implementation tasks and verification criteria.
- [Phase 5 design specification](./superpowers/specs/2026-12-27-majik-service-phase-5-booking-design.md) — standalone booking contracts, lifecycle, policy snapshots and protocol boundaries.
- [Phase 5 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-5-booking.md) — consolidated booking tasks, integration, tests and exit criteria.
- [Phase 6 design specification](./superpowers/specs/2026-12-27-majik-service-phase-6-usage-quotas-design.md) — caller-owned usage event model, meter identity, calendar windows, allowance and quota semantics, rollover and overage boundaries.
- [Phase 6 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-6-usage-quotas.md) — consolidated usage/quota implementation tasks, tests, package coverage and exit criteria.
- [Phase 7 design specification](./superpowers/specs/2026-12-27-majik-service-phase-7-rental-design.md) — rental policy, agreement lifecycle, deposit, late-fee and additional-charge boundaries.
- [Phase 7 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-7-rental.md) — consolidated rental implementation tasks, protocol, tests and verification criteria.
- [Phase 8 design specification](./superpowers/specs/2026-12-27-majik-service-phase-8-planning-design.md) — standalone forecasts, supply plans, canonical periods, measure/unit invariants and evaluation boundaries.
- [Phase 8 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-8-planning.md) — consolidated planning implementation, tests, package coverage and verification criteria.
- [Phase 9 design specification](./superpowers/specs/2026-12-27-majik-service-phase-9-financial-modelling-design.md) — explicit period-level financial projections, revenue/cost semantics, scenario overlays and non-ledger boundaries.
- [Phase 9 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-9-financial-modelling.md) — consolidated financial engine, public API, tests, package coverage and verification criteria.
- [Phase 10 design specification](./superpowers/specs/2026-12-27-majik-service-phase-10-protocol-serialization-design.md) — service envelope, independent schema versioning, schema-directed Money DTOs and strict parser invariants.
- [Phase 10 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-10-protocol-serialization.md) — consolidated protocol implementation, exports, tests, packed-package coverage and verification criteria.
- [Phase 11 design specification](./superpowers/specs/2026-12-27-majik-service-phase-11-public-api-package-readiness-design.md) — supported package entry points, private implementation boundaries, declaration distribution and tarball contract.
- [Phase 11 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-11-public-api-package-readiness.md) — package metadata, facade, export-boundary, external declaration and packed-consumer checks.
- [Phase 12 design specification](./superpowers/specs/2026-12-27-majik-service-phase-12-security-hardening-design.md) — threat model, aggregate budgets, strict JSON scanning, anti-hijack boundaries and explicit non-goals.
- [Phase 12 implementation plan](./superpowers/plans/2026-12-27-majik-service-phase-12-security-hardening.md) — consolidated code, adversarial tests, documentation and verification tasks.
- [Security Policy](../SECURITY.md) — supported security boundaries, limitations and vulnerability reporting.
- [Masterplan](../MASTERPLAN.md) — mission, scope and acceptance criteria.
- [Roadmap](../ROADMAP.md) — phased delivery outline and current status.
- [Checklist](../CHECKLIST.md) — implementation and release checklist.
