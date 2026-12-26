import {
  assertServiceId,
  createService,
  evaluateServiceAvailability,
  evaluateServiceCapacity,
  normalizeServiceAvailability,
  normalizeServiceCapacity
} from "../../src/index.js";
import type {
  ServiceAvailability,
  ServiceAvailabilityEvaluation,
  ServiceAvailabilityEvaluationInput,
  ServiceCapacityEvaluation,
  ServiceCapacityEvaluationInput,
  ServiceCapacityPlan,
  ServiceResourceRequirement
} from "../../src/index.js";

const availability: ServiceAvailability = {
  timeZone: "Asia/Manila",
  weeklyWindows: [
    { id: "weekday", weekday: 1, startTime: "09:00", endTime: "17:00" }
  ],
  dateOverrides: [{ date: "2027-01-01", mode: "closed" }],
  duration: {
    minimumDurationMinutes: 30,
    maximumDurationMinutes: 240,
    durationIncrementMinutes: 30,
    startTimeIncrementMinutes: 15
  }
};
const capacity: ServiceCapacityPlan = {
  minimumUnitsPerBooking: 1,
  maximumUnitsPerBooking: 8,
  maximumConcurrentBookings: 4,
  maximumConcurrentUnits: 24,
  resourceRequirements: [{ key: "room", unitsPerBooking: 1 }]
};

const availabilityInput: ServiceAvailabilityEvaluationInput = {
  startAt: "2026-12-28T01:00:00Z",
  endAt: "2026-12-28T02:00:00Z",
  asOf: "2026-12-27T00:00:00Z",
  units: 2,
  occupancies: [],
  resourceCapacities: [{ key: "room", capacity: 8 }]
};
const capacityInput: ServiceCapacityEvaluationInput = {
  startAt: availabilityInput.startAt,
  endAt: availabilityInput.endAt,
  units: 2,
  occupancies: [],
  resourceCapacities: [{ key: "room", capacity: 8 }]
};

const normalizedAvailability = normalizeServiceAvailability(availability);
const normalizedCapacity = normalizeServiceCapacity(capacity);
const availabilityResult: ServiceAvailabilityEvaluation =
  evaluateServiceAvailability(normalizedAvailability, normalizedCapacity, availabilityInput);
const capacityResult: ServiceCapacityEvaluation =
  evaluateServiceCapacity(normalizedCapacity, capacityInput);

const service = createService({
  id: assertServiceId("availability-type-contract"),
  name: "Availability Type Contract",
  category: "Appointments",
  type: "appointment",
  availability,
  capacity
});
const serviceEvaluation: ServiceAvailabilityEvaluation =
  service.evaluateAvailability(availabilityInput);
service.setAvailability(availability);
service.setCapacity(capacity);

const resource: ServiceResourceRequirement = {
  key: "technician",
  unitsPerBooking: 1
};

// @ts-expect-error Time-zone schedules require an explicit IANA zone.
const invalidAvailability: ServiceAvailability = { weeklyWindows: [] };

// @ts-expect-error Weekdays use ISO 1–7 values and do not accept arbitrary numbers.
const invalidWeekday: ServiceAvailability = { timeZone: "Asia/Manila", weeklyWindows: [{ id: "bad", weekday: 8, startTime: "09:00", endTime: "10:00" }] };

// @ts-expect-error Capacity requirements use integer unit counts.
const invalidResource: ServiceResourceRequirement = { key: "room", unitsPerBooking: 1.5 };

// @ts-expect-error Occupancy inputs must explicitly provide a snapshot array.
const invalidCapacityInput: ServiceCapacityEvaluationInput = {
  startAt: "2026-12-28T01:00:00Z",
  endAt: "2026-12-28T02:00:00Z",
  units: 1
};

void service;
void resource;
void availabilityResult;
void capacityResult;
void serviceEvaluation;
void invalidAvailability;
void invalidWeekday;
void invalidResource;
void invalidCapacityInput;
