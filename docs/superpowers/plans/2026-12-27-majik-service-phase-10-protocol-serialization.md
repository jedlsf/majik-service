# Phase 10 — MajikService Protocol and Serialization Implementation Plan

**Date:** 27 December 2026  
**Branch:** feat/majik-service-phase-10-service-protocol

## Scope

Deliver the complete MajikService V1 service-definition envelope and parser in one consolidated change. Keep MajikSKU responsible for its shared base projection and base schema version. Preserve independent ServiceBooking V1 and ServiceRentalAgreement V1 protocols.

## Implementation tasks

- [x] Define the independent MajikService schema version and protocol byte/Money limits.
- [x] Define MajikServiceJSON, ServiceMoneyDTO and mapped ServiceProtocolValue<T> wire types.
- [x] Add a service protocol serializer/parser with independent service/base version validation.
- [x] Add schema-directed Money restoration using MajikMoney.fromMinor.
- [x] Add the MajikService schema version to MajikService.toJSON() while retaining MajikSKU's base projection.
- [x] Export the new constants, contracts and protocol functions through curated root/focused facades.
- [x] Add runtime round-trip and adversarial tests.
- [x] Add public TypeScript consumer type tests.
- [x] Extend packed-package runtime and type-consumer checks.
- [x] Synchronize API, architecture, protocol, security, maintainer, README, roadmap, checklist and project-structure docs.
- [x] Add this design specification and implementation plan.

## Runtime validation checklist

- [x] Round-trip metadata, settings, all service policy families and Money fields.
- [x] Keep attributes and extension configuration JSON values intact even when they look like Money DTOs.
- [x] Reject unsupported service and MajikSKU versions independently.
- [x] Reject unknown envelope, metadata and settings fields and root projection mismatches.
- [x] Reject malformed Money DTO shape, non-canonical integer amounts, oversized amount strings and unsupported currencies.
- [x] Reject accessors, cycles, sparse arrays, symbol keys and oversized JSON text without invoking getters.
- [x] Exclude runtime capabilities and derived operational/financial data.
- [x] Reject unsupported subclass instances from the strict service serializer.

## Final repository verification

- [ ] Run npm ci (only if dependency state changed; this phase adds no dependencies or lockfile edits).
- [ ] Run npm run check (typecheck, Vitest, build, packed-package runtime/type checks and documentation links).
- [ ] Review the final diff and verify no dependency, lockfile, CI, version, publish, tag or release changes slipped into scope.
- [ ] Complete independent whole-branch review.

Full command execution is intentionally left to the repository maintainer's local environment; no test success is claimed by this plan.
