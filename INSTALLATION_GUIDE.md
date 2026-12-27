# Installation Guide

This guide takes you from an empty Node.js project to a working MajikService instance. The examples use TypeScript and JavaScript modules.

## 1. Requirements

You need:

- Node.js and npm.
- A project that supports JavaScript ES modules.
- TypeScript if you want compile-time checking and editor hints.
- Access to the npm packages.

MajikService uses MajikSKU for common service identity and catalogue fields, and MajikMoney for monetary values. npm installs MajikSKU as a dependency of MajikService. Install MajikMoney explicitly because your application creates the money values passed into the SDK.

## 2. Install the packages

From your project folder, run:

~~~bash
npm install @thezelijah/majik-service @thezelijah/majik-money
~~~

For a TypeScript project, a minimal package configuration is:

~~~json
{
  "type": "module",
  "scripts": {
    "start": "node dist/index.js",
    "build": "tsc"
  },
  "dependencies": {
    "@thezelijah/majik-money": "^2.2.0",
    "@thezelijah/majik-service": "^2.0.0"
  },
  "devDependencies": {
    "typescript": "^7.1.2"
  }
}
~~~

Use a strict TypeScript configuration with Node's module rules:

~~~json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "exactOptionalPropertyTypes": true,
    "noUncheckedIndexedAccess": true,
    "outDir": "dist"
  },
  "include": ["src/**/*.ts"]
}
~~~

## 3. Create your first service

A service is one offering that your application wants to describe, quote or schedule. Give it a stable ID from your own application. The ID can be a database ID, a slug or another unique string that follows the identifier rules.

Create src/index.ts:

~~~ts
import {
  assertServiceId,
  createService,
  ServiceType
} from "@thezelijah/majik-service";

const pricedConsultation = createService({
  id: assertServiceId("consultation-hourly"),
  name: "Professional Consultation",
  category: "Professional Services",
  type: ServiceType.APPOINTMENT,
  attributes: {
    delivery: "remote",
    durationMinutes: 60
  }
});

console.log(consultation.id);
console.log(consultation.name);
console.log(consultation.status); // draft
~~~

The factory creates a valid service with sensible defaults: the description uses the service name, attributes are empty when omitted, status is draft and visibility is private. The attributes object is for your own application-specific details; keep it as ordinary JSON data.

## 4. Add pricing and calculate a quote

Prices use MajikMoney. This avoids doing currency arithmetic with ordinary JavaScript decimal numbers.

Add MajikMoney to the import at the top of your file:

~~~ts
import { MajikMoney } from "@thezelijah/majik-money";
~~~

Create a priced service:

~~~ts
const pricedConsultation = createService({
  id: assertServiceId("consultation-session"),
  name: "Professional Consultation",
  category: "Professional Services",
  type: ServiceType.APPOINTMENT,
  pricing: {
    currency: "PHP",
    components: [
      {
        id: "base",
        name: "Session fee",
        kind: "fixed",
        amount: MajikMoney.fromMajor("500.00", "PHP")
      },
      {
        id: "hourly",
        name: "Consultation time",
        kind: "time",
        unitPrice: MajikMoney.fromMajor("1200.00", "PHP"),
        unit: "hour",
        increment: 0.5,
        rounding: "ceil"
      }
    ]
  }
});

const quote = pricedConsultation.getPriceQuote({
  quantities: { hourly: 1.25 }
});

console.log(quote.serviceSubtotal.format());
console.log(quote.total.format());
~~~

This plan adds the fixed session fee and bills 1.25 hours at the configured rate. With 30-minute increments and ceil rounding, the billable duration is 1.5 hours. Tax is not guessed by the SDK: pass explicit tax amounts to the quote when your application has calculated them.

## 5. Add a cost plan

Pricing answers “what do we charge?” Costing answers “what does it cost us to deliver?” Keep the two plans separate.

~~~ts
pricedConsultation.setCosting({
  currency: "PHP",
  components: [
    {
      id: "labour",
      name: "Consultant time",
      kind: "labor",
      classification: "direct",
      unit: "hour",
      unitCost: MajikMoney.fromMajor("700.00", "PHP"),
      increment: 0.5,
      rounding: "ceil"
    },
    {
      id: "workspace",
      name: "Workspace allocation",
      kind: "fixed",
      classification: "indirect",
      amount: MajikMoney.fromMajor("150.00", "PHP")
    }
  ]
});

const estimate = pricedConsultation.getCostEstimate({
  quantities: { labour: 1.25 }
});

console.log(estimate.totalCost.format());
~~~

Every non-fixed cost component needs an explicit quantity. Use zero when that component was not used. Cost and profit outputs are estimates, not bookkeeping entries.

## 6. Check availability and create a booking

Availability describes when an offering can be scheduled. Capacity describes how many overlapping bookings or resource units can be supported. Both calculations use an explicit snapshot from your application; MajikService does not reserve a slot or lock a database record.

~~~ts
const appointmentService = createService({
  id: assertServiceId("consultation-room"),
  name: "Consultation Room",
  category: "Appointments",
  type: ServiceType.APPOINTMENT,
  availability: {
    timeZone: "Asia/Manila",
    weeklyWindows: [
      { id: "weekday", weekday: 1, startTime: "09:00", endTime: "17:00" }
    ]
  },
  capacity: {
    maximumConcurrentBookings: 4
  }
});

const availability = appointmentService.evaluateAvailability({
  startAt: "2027-01-04T01:00:00Z",
  endAt: "2027-01-04T02:00:00Z",
  asOf: "2027-01-03T00:00:00Z",
  units: 1,
  occupancies: []
});

console.log(availability.available);
~~~

When you create bookings for a service with availability or capacity configured, include an occupancy snapshot as well:

~~~ts
import { assertServiceBookingId } from "@thezelijah/majik-service";

const booking = appointmentService.createBooking({
  id: assertServiceBookingId("consultation-booking-001"),
  schedule: {
    startAt: "2027-01-04T01:00:00Z",
    endAt: "2027-01-04T02:00:00Z",
    timeZone: "Asia/Manila"
  },
  participantCount: 1,
  createdAt: "2027-01-03T00:00:00Z",
  availabilitySnapshot: {
    occupancies: []
  }
});

booking.confirm("2027-01-03T00:05:00Z");
~~~

Persist the booking and enforce the final capacity check in the same transaction as your own booking write. Re-check the snapshot immediately before committing because other requests may have changed availability.

## 7. Save and restore a service

The service serializer creates JSON text that you can store in your own database, object storage or file. The parser validates the JSON and rebuilds known money fields as MajikMoney instances.

~~~ts
import { parseMajikService } from "@thezelijah/majik-service";

const savedService = pricedConsultation.serialize();

// Store savedService using your application's persistence layer.

const restoredService = parseMajikService(savedService);

console.log(restoredService.id);
console.log(restoredService.getPriceQuote({ quantities: { hourly: 1 } }).total.format());
~~~

Do not store runtime-only capabilities or executable callback functions in JSON. They are not part of the service protocol.

## 8. Use the other service features

MajikService also includes standalone usage events and quota calculations, rental agreements, demand forecasts, supply plans and financial projections. These features accept explicit inputs and return validated values or estimates. They do not silently write to a database or call external payment, customer or resource systems.

Start with the [API Reference](./API_REFERENCE.md) for exact method signatures, required fields, defaults and limits. The [Architecture](./docs/ARCHITECTURE.md) explains the main domain boundaries.

## Application responsibilities

Your application remains responsible for:

- Saving services, bookings, usage events, rental agreements and plans.
- User accounts, access rules, organization/tenant boundaries and audit history.
- Database transactions, conflict checks, retry handling and distributed coordination.
- Payment collection, refunds, tax calculation and accounting records.
- Customer and resource directories, notifications and external integrations.

MajikService gives you validated domain objects and calculations; it does not replace those systems.
