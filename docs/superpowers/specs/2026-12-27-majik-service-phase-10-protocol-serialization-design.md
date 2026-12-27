# Phase 10 — MajikService Protocol and Serialization Design

**Status:** Implementation design for the consolidated Phase 10 PR  
**Date:** 27 December 2026

## Goal

Complete the portable service-definition boundary by adding a versioned MajikService JSON envelope and a strict parser. Reuse MajikSKU's public base projection and version constant; do not fork or duplicate SKU serialization behavior.

## Version ownership

The wire envelope carries two independent versions:

- schemaVersion is owned by MajikService and is currently V1 (MAJIK_SERVICE_SCHEMA_VERSION).
- baseSchemaVersion is owned by MajikSKU and must equal the public MAJIK_SKU_BASE_SCHEMA_VERSION.

Never infer one version from the other. Booking V1 and rental agreement V1 remain standalone record protocols and do not inherit either service version.

## Wire envelope

MajikService V1 extends the MajikSKU base JSON projection with the service-owned schema version and service discriminator. It preserves the base fields: ID, slug, name, root category/type/status projections, timestamps, metadata and settings. Root category/type/status must match metadata.category, metadata.type and settings.status.

Required service metadata includes category, type, description and attributes. Optional policy fields are pricing, costing, availability, capacity, bookingPolicy, usagePolicy and rentalPolicy. The envelope has caller-owned identity and does not generate service IDs.

## Money representation

Every schema-defined live MajikMoney field in the service configuration is projected to the canonical DTO:

~~~json
{ "__type": "MajikMoney", "amount": "150000", "currency": "PHP" }
~~~

The amount is a canonical integer string in minor currency units. Parsing must use MajikMoney.fromMinor; never use floating-point conversion.

The serializer's public mapped type (ServiceProtocolValue<T>) projects live Money leaves to ServiceMoneyDTO. Runtime reconstruction must be schema-aware, not a recursive marker search: user attributes and pricing extension configuration may legitimately contain ordinary JSON objects that happen to use a __type: "MajikMoney" property. Only actual Money positions are restored:
- pricing components, tiers, modules, add-ons and fixed adjustments;
- costing components;
- usage quota overage pricing;
- rental deposit and late-fee policy.

All unrelated JSON fields remain unchanged.

## Exclusions

Do not serialize:
- runtime capability registry entries or executable pricing extension callbacks;
- quote/cost calculations, financial projections, scenario overlays or any derived caches;
- standalone booking/rental histories, usage event logs, forecasts or supply plans;
- database handles, locks, application service objects or other infrastructure state.

Booking and rental records continue to use their own independent protocols. Demand/supply planning and financial projections remain caller-owned in-memory values without wire protocols.

## Parser contract

parseMajikService(value) accepts JSON text or a plain bounded data object. It must:
1. enforce the 2 MiB payload bound and the shared bounded graph/depth/property/array rules;
2. reject accessors, symbols, cycles, sparse arrays, unsupported prototypes/values and unknown envelope/metadata/settings/description fields;
3. validate the service and MajikSKU versions independently and validate the type/object markers;
4. verify duplicated root category/type/status fields against metadata/settings;
5. restore only schema-defined Money DTO leaves and reject non-canonical integer amounts, unsupported currencies and unknown DTO fields;
6. construct a MajikService through the public domain implementation and run full validation before returning it;
7. reject 1.x data (it lacks the V1 MajikService envelope contract) rather than silently guessing/migrating it.

The protocol Money string bound is 128 digits. The input object path uses the same own-data clone boundary as existing service APIs; JavaScript proxies are not promised to be trap-free.

## Public API

- MAJIK_SERVICE_SCHEMA_VERSION and MAJIK_SERVICE_PROTOCOL_LIMITS.
- MajikServiceJSON<TType, TId, TAttributes> and ServiceMoneyDTO.
- serializeMajikService(service) and parseMajikService(value).
- MajikService.toJSON() emits the versioned envelope; inherited service.serialize() emits the same envelope as JSON text.
- Existing toBaseJSON() continues to expose the inherited MajikSKU base projection.

## Verification requirements

Runtime and type tests cover all policy families, all Money fields, root/version consistency, canonical DTOs, unknown fields, malformed markers, non-canonical amounts, unsupported currencies, byte/graph limits, cycles, accessors, sparse arrays, symbols, custom JSON containing Money-like marker objects, custom service type inference, and package-root/focused facade consumption from the packed tarball.
