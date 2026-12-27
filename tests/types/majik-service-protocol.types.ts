import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceId,
  createService,
  parseMajikService,
  serializeMajikService
} from "../../src/index.js";
import type {
  MajikServiceJSON,
  ServiceMoneyDTO
} from "../../src/index.js";

const service = createService({
  id: assertServiceId("typed-protocol-service"),
  name: "Typed Protocol Service",
  category: "Tests",
  type: "custom-project",
  pricing: {
    currency: "PHP",
    components: [{
      id: "base",
      name: "Base",
      kind: "fixed",
      amount: MajikMoney.fromMajor(250, "PHP")
    }]
  }
});

const envelope: MajikServiceJSON<"custom-project"> = serializeMajikService(service);
const instanceJSON = service.toJSON();
const serviceVersion: 1 = instanceJSON.schemaVersion;
const baseVersion: 1 = instanceJSON.baseSchemaVersion;
const money: ServiceMoneyDTO = (envelope.metadata.pricing!.components[0] as unknown as { amount: ServiceMoneyDTO }).amount;
const parsed = parseMajikService<"custom-project">(envelope);
const parsedPricingAmount: MajikMoney = (parsed.metadata.pricing!.components[0] as unknown as { amount: MajikMoney }).amount;
const reserialized: MajikServiceJSON<"custom-project"> = serializeMajikService(parsed);

void money;
void serviceVersion;
void baseVersion;
void parsedPricingAmount;
void reserialized;

// @ts-expect-error Service money DTO amounts are canonical integer strings, not numbers.
const invalidDTO: ServiceMoneyDTO = { __type: "MajikMoney", amount: 250, currency: "PHP" };

// @ts-expect-error The wire envelope's schema version is fixed to the implemented protocol.
const invalidVersion: MajikServiceJSON = { ...envelope, schemaVersion: 2 };

void invalidDTO;
void invalidVersion;
