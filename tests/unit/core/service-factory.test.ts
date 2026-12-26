import { describe, expect, it } from "vitest";
import {
  ServiceStatus, ServiceType, ServiceVisibility, assertServiceId,
  createMajikService, createService
} from "../../../src/index.js";

describe("MajikService factory", () => {
  it("creates a service with conservative defaults and caller-owned identity", () => {
    const service = createService({
      id: assertServiceId("remote-consultation"),
      name: "Remote Consultation",
      category: "Professional Services",
      type: ServiceType.APPOINTMENT
    });
    expect(service.id).toBe("remote-consultation");
    expect(service.metadata.description.text).toBe("Remote Consultation");
    expect(service.metadata.attributes).toEqual({});
    expect(service.status).toBe(ServiceStatus.DRAFT);
    expect(service.visibility).toBe(ServiceVisibility.PRIVATE);
  });

  it("preserves explicit metadata, settings and custom type", () => {
    const service = createMajikService({
      id: assertServiceId("seminar-service"),
      name: "Security Seminar",
      category: "Education",
      type: "seminar",
      description: { text: "A practical workshop.", seo: "Security engineering seminar" },
      attributes: { seats: 60, online: true },
      status: ServiceStatus.ACTIVE,
      visibility: ServiceVisibility.PUBLIC,
      slug: "security-seminar"
    });
    expect(service.type).toBe("seminar");
    expect(service.metadata.description).toEqual({
      text: "A practical workshop.", seo: "Security engineering seminar"
    });
    expect(service.metadata.attributes).toEqual({ seats: 60, online: true });
    expect(service.status).toBe(ServiceStatus.ACTIVE);
    expect(service.visibility).toBe(ServiceVisibility.PUBLIC);
    expect(service.slug).toBe("security-seminar");
  });


  it("registers optional capabilities supplied to the factory", () => {
    const capability = {
      key: "majik.service.scheduling",
      config: { calendarId: "calendar-factory" }
    };
    const service = createService({
      id: assertServiceId("factory-capability"),
      name: "Bookable Consultation",
      category: "Professional Services",
      type: "appointment",
      capabilities: [capability]
    });

    expect(service.capabilities.get("majik.service.scheduling")).toBe(capability);
  });

  it("rejects an invalid caller-supplied ID instead of generating a replacement", () => {
    expect(() => createService({
      id: "" as never, name: "Invalid ID Service", category: "Examples", type: ServiceType.OTHER
    })).toThrow();
  });

  it("rejects accessor-backed factory input without invoking getters", () => {
    let getterCalls = 0;
    const input = {
      id: assertServiceId("factory-getter"), name: "Getter Service",
      category: "Examples", type: ServiceType.OTHER
    };
    Object.defineProperty(input, "attributes", {
      enumerable: true,
      get() { getterCalls += 1; return { unsafe: true }; }
    });
    expect(() => createService(input as never)).toThrow();
    expect(getterCalls).toBe(0);
  });

  it("rejects unknown factory fields and unsafe attributes", () => {
    const input = {
      id: assertServiceId("factory-unknown"), name: "Unknown Field Service",
      category: "Examples", type: ServiceType.OTHER, internalOption: true
    };
    expect(() => createService(input as never)).toThrow();
    expect(() => createService({
      id: assertServiceId("factory-undefined"), name: "Undefined Attributes",
      category: "Examples", type: ServiceType.OTHER,
      attributes: { unsupported: undefined } as never
    })).toThrow();
  });
});
