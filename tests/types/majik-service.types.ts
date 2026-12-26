import { MajikSKU } from "@thezelijah/majik-sku/majik-sku";
import type { MajikSKUCapability } from "@thezelijah/majik-sku/capabilities";
import { assertServiceId, createService, ServiceType } from "../../src/index.js";
import type {
  MajikService, ServiceAttributes, ServiceId, ServiceMetadata, ServiceSettings
} from "../../src/index.js";

type SchedulingCapability = MajikSKUCapability<
  { readonly calendarId: string }, "majik.service.scheduling"
> & { readonly resourceCount: number };

const serviceId: ServiceId = assertServiceId("seminar-001");
const service = createService({
  id: serviceId,
  name: "Security Engineering Seminar",
  category: "Education",
  type: "seminar",
  attributes: {
    seats: 80,
    venue: { room: "Auditorium", accessible: true },
    tags: ["security", "engineering"]
  },
  capabilities: [{
    key: "majik.service.scheduling",
    config: { calendarId: "calendar-001" },
    resourceCount: 2
  } satisfies SchedulingCapability]
});

const customType: "seminar" = service.type;
const customSeats: number = service.metadata.attributes.seats;
const capability: SchedulingCapability | undefined =
  service.capabilities.get("majik.service.scheduling");
const inheritedSKU: MajikSKU<
  ServiceMetadata<"seminar", typeof service.metadata.attributes>,
  ServiceSettings,
  ServiceId
> = service;
const explicitService: MajikService<
  "seminar", ServiceId, typeof service.metadata.attributes, SchedulingCapability
> = service;
const acceptedAttributes: ServiceAttributes = {
  nested: [null, true, 10, "value", { enabled: false }]
};

service.setType("seminar");

// @ts-expect-error ServiceId must be branded by assertServiceId.
const unbrandedServiceId: ServiceId = "unbranded-service";

// @ts-expect-error The factory accepts only branded caller-supplied ServiceId values.
createService({ id: "unbranded-service", name: "Unbranded", category: "Examples", type: "other" });

// @ts-expect-error Built-in ServiceType contains only the exported classifications.
const unknownBuiltInType: ServiceType = "unregistered-type";

// @ts-expect-error JSON attributes cannot contain undefined.
const invalidAttributes: ServiceAttributes = { value: undefined };

// @ts-expect-error The inferred custom service type remains narrowed.
service.setType("conference");

// @ts-expect-error A closed capability registry rejects unregistered keys.
service.capabilities.get("majik.service.inventory");

void customType;
void customSeats;
void capability;
void inheritedSKU;
void explicitService;
void acceptedAttributes;
void unbrandedServiceId;
void unknownBuiltInType;
void invalidAttributes;
