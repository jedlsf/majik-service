import { MajikSKU } from "@thezelijah/majik-sku/majik-sku";
import type { MajikSKUCapability } from "@thezelijah/majik-sku/capabilities";
import { describe, expect, it } from "vitest";
import {
  MAJIK_SERVICE_VALIDATION_CODES, MajikService, ServiceStatus, ServiceType,
  ServiceVisibility, assertServiceId, createService
} from "../../../src/index.js";
import type { MajikServiceInit, ServiceAttributes, ServiceMetadata, ServiceSettings } from "../../../src/index.js";

interface SchedulingCapability extends MajikSKUCapability<
  { readonly calendarId: string }, "majik.service.scheduling"
> { readonly resourceCount: number; }

function createServiceInit(overrides: Partial<MajikServiceInit> = {}): MajikServiceInit {
  const init: MajikServiceInit = {
    id: assertServiceId("consulting-001"),
    name: "Professional Consultation",
    timestamp: "2020-01-01T00:00:00.000Z",
    metadata: {
      category: "Professional Services",
      type: ServiceType.APPOINTMENT,
      description: { text: "One-on-one advisory session." },
      attributes: { durationMinutes: 60, delivery: { remote: true } }
    },
    settings: { status: ServiceStatus.ACTIVE, visibility: ServiceVisibility.PUBLIC }
  };
  return { ...init, ...overrides };
}

describe("MajikService Phase 1 foundation", () => {
  it("directly extends MajikSKU and inherits common identity and lifecycle behavior", () => {
    const service = new MajikService(createServiceInit());
    expect(service).toBeInstanceOf(MajikSKU);
    expect(service.__type).toBe("MajikService");
    expect(service.id).toBe("consulting-001");
    expect(service.name).toBe("Professional Consultation");
    expect(service.category).toBe("Professional Services");
    expect(service.type).toBe(ServiceType.APPOINTMENT);
    expect(service.status).toBe(ServiceStatus.ACTIVE);
    expect(service.visibility).toBe(ServiceVisibility.PUBLIC);
    expect(service.seo).toBe("One-on-one advisory session.");
    expect(service.isRestricted).toBe(false);
    expect(service.timestamp).toBe("2020-01-01T00:00:00.000Z");
    expect(service.last_update).toBe(service.timestamp);
  });

  it("validates caller IDs and supports custom service classifications", () => {
    expect(() => new MajikService(createServiceInit({ id: " padded " as never }))).toThrow();
    const service = createService({
      id: assertServiceId("seminar-2027"),
      name: "Security Engineering Seminar",
      category: "Education",
      type: "seminar",
      attributes: { seats: 80 }
    });
    expect(service.id).toBe("seminar-2027");
    expect(service.type).toBe("seminar");
    expect(service.metadata.attributes.seats).toBe(80);
  });

  it("detaches constructor metadata, settings and nested attributes", () => {
    const attributes = { room: { name: "Auditorium" }, tags: ["security"] };
    const metadata: ServiceMetadata = {
      category: "Education", type: ServiceType.EVENT,
      description: { text: "A public seminar." }, attributes
    };
    const settings: ServiceSettings = { status: ServiceStatus.ACTIVE, visibility: ServiceVisibility.PUBLIC };
    const service = new MajikService(createServiceInit({ metadata, settings }));
    attributes.room.name = "Mutated externally";
    attributes.tags.push("changed");
    (settings as { status: string }).status = "archived";
    (metadata.description as { text: string }).text = "Changed externally";
    expect(service.metadata.attributes).toEqual({ room: { name: "Auditorium" }, tags: ["security"] });
    expect(service.settings.status).toBe(ServiceStatus.ACTIVE);
    expect(service.metadata.description.text).toBe("A public seminar.");
  });

  it("validates service-specific lifecycle and visibility values", () => {
    const invalidStatus = createServiceInit({
      settings: { status: "fully-booked" as ServiceStatus, visibility: ServiceVisibility.PUBLIC }
    });
    const invalidVisibility = createServiceInit({
      settings: { status: ServiceStatus.ACTIVE, visibility: "secret" as ServiceVisibility }
    });
    expect(() => new MajikService(invalidStatus)).toThrow();
    expect(() => new MajikService(invalidVisibility)).toThrow();
  });

  it("composes inherited SKU validation with service attribute validation", () => {
    const service = new MajikService(createServiceInit());
    service.name = "";
    service.metadata = {
      ...service.metadata, attributes: { unsupported: undefined } as unknown as ServiceAttributes
    };

    const result = service.validateSelf();
    expect(result.valid).toBe(false);
    expect(result.issues.some(issue => issue.field === "name")).toBe(true);
    expect(result.issues.some(issue => issue.code === MAJIK_SERVICE_VALIDATION_CODES.attributesInvalid)).toBe(true);
  });

  it("rejects unsupported service metadata through the inherited shallow update API", () => {
    const service = new MajikService(createServiceInit());
    const previousMetadata = service.metadata;
    const previousSettings = service.settings;
    const previousTimestamp = service.last_update;
    expect(() => service.updateMetadata({ attributes: { invalid: undefined } as never })).toThrow();
    expect(service.metadata).toBe(previousMetadata);
    expect(service.settings).toBe(previousSettings);
    expect(service.last_update).toBe(previousTimestamp);
  });

  it("rolls back inherited settings updates when service validation rejects the candidate", () => {
    const service = new MajikService(createServiceInit());
    const previousMetadata = service.metadata;
    const previousSettings = service.settings;
    const previousTimestamp = service.last_update;
    expect(() => service.updateSettings({ status: "not-a-service-status" as ServiceStatus })).toThrow();
    expect(service.metadata).toBe(previousMetadata);
    expect(service.settings).toBe(previousSettings);
    expect(service.last_update).toBe(previousTimestamp);
  });


  it("rolls back direct combined updates when service-specific validation rejects them", () => {
    const service = new MajikService(createServiceInit());
    const previousName = service.name;
    const previousSlug = service.slug;
    const previousMetadata = service.metadata;
    const previousSettings = service.settings;
    const previousTimestamp = service.last_update;

    expect(() => service.update({
      name: "This name must not commit",
      settings: {
        status: "unsupported-status" as ServiceStatus
      }
    })).toThrow();

    expect(service.name).toBe(previousName);
    expect(service.slug).toBe(previousSlug);
    expect(service.metadata).toBe(previousMetadata);
    expect(service.settings).toBe(previousSettings);
    expect(service.last_update).toBe(previousTimestamp);
  });

  it("rejects hostile proxy updates without changing prior service state", () => {
    const service = new MajikService(createServiceInit());
    const previousName = service.name;
    const previousMetadata = service.metadata;
    const previousSettings = service.settings;
    const previousTimestamp = service.last_update;
    const hostileMetadata = new Proxy({ attributes: { changed: true } }, {
      getOwnPropertyDescriptor() {
        throw new Error("hostile descriptor trap");
      }
    });

    expect(() => service.update({ metadata: hostileMetadata as never })).toThrow();
    expect(service.name).toBe(previousName);
    expect(service.metadata).toBe(previousMetadata);
    expect(service.settings).toBe(previousSettings);
    expect(service.last_update).toBe(previousTimestamp);
  });

  it("protects immutable service identity fields from assignment and reconfiguration", () => {
    const service = new MajikService(createServiceInit());
    for (const key of ["id", "timestamp", "__type", "__object"] as const) {
      const descriptor = Object.getOwnPropertyDescriptor(service, key);
      expect(descriptor?.writable).toBe(false);
      expect(descriptor?.configurable).toBe(false);
    }
  });

  it("detaches attribute replacements and touches the update timestamp", () => {
    const service = new MajikService(createServiceInit());
    const attributes = { room: "Auditorium", seats: 80 };
    service.setAttributes(attributes);
    attributes.room = "Changed outside";
    expect(service.metadata.attributes).toEqual({ room: "Auditorium", seats: 80 });
    expect(service.last_update).not.toBe(service.timestamp);
  });

  it("rejects unsafe attributes without invoking accessors", () => {
    let getterCalls = 0;
    const attributes = Object.defineProperty({}, "unsafe", {
      enumerable: true,
      get() { getterCalls += 1; return "unsafe"; }
    });
    expect(() => new MajikService(createServiceInit({
      metadata: {
        category: "Education", type: ServiceType.EVENT,
        description: { text: "Event service." }, attributes: attributes as ServiceAttributes
      }
    }))).toThrow();
    expect(getterCalls).toBe(0);
  });

  it("registers typed runtime capabilities without including them in JSON", () => {
    const scheduling: SchedulingCapability = {
      key: "majik.service.scheduling",
      config: { calendarId: "calendar-001" }, resourceCount: 4
    };
    const service = new MajikService(createServiceInit({ capabilities: [scheduling] }));
    expect(service.capabilities.get("majik.service.scheduling")).toBe(scheduling);
    expect(service.capabilities.has("majik.service.scheduling")).toBe(true);
    expect(service.capabilities.list()).toEqual([scheduling]);
    expect(service.toBaseJSON()).not.toHaveProperty("capabilities");
    expect(service.toJSON()).not.toHaveProperty("capabilities");
    expect(JSON.stringify(service)).not.toContain("majik.service.scheduling");
  });

  it("rejects duplicate capability keys", () => {
    const capability: SchedulingCapability = {
      key: "majik.service.scheduling", config: { calendarId: "calendar-001" }, resourceCount: 1
    };
    expect(() => new MajikService(createServiceInit({ capabilities: [capability, capability] }))).toThrow(/already registered/i);
  });

  it("rejects capability accessors without invoking their getters", () => {
    let getterCalls = 0;
    const init = createServiceInit();
    Object.defineProperty(init, "capabilities", {
      enumerable: true,
      get() { getterCalls += 1; return []; }
    });
    expect(() => new MajikService(init)).toThrow();
    expect(getterCalls).toBe(0);
  });

  it("rejects capability lists above the shared registry limit", () => {
    const capabilities = Array.from(
      { length: 513 },
      (_, index): MajikSKUCapability => ({
        key: "majik.service.test-" + index
      })
    );

    expect(() => new MajikService(createServiceInit({ capabilities }))).toThrow(
      /more than 512 entries/i
    );
  });

  it("rejects a malformed capability list", () => {
    const sparse = new Array(1);
    expect(() => new MajikService(createServiceInit({
      capabilities: sparse as unknown as readonly MajikSKUCapability[]
    }))).toThrow();
  });

  it("uses the full service validator when producing base JSON", () => {
    const service = new MajikService(createServiceInit());
    service.metadata = { ...service.metadata, attributes: { nested: undefined } as never };
    expect(() => service.toBaseJSON()).toThrow();
    expect(() => service.toJSON()).toThrow();
  });

  it("inherits common name and description update behavior", () => {
    const service = new MajikService(createServiceInit());
    service.setName("Updated Consulting");
    service.setDescriptionText("Updated details.");
    expect(service.name).toBe("Updated Consulting");
    expect(service.slug).toContain("updated-consulting");
    expect(service.metadata.description.text).toBe("Updated details.");
  });
});
