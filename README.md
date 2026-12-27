# MajikService

[![Developed by Zelijah](https://img.shields.io/badge/Developed%20by-Zelijah-red?logo=github&logoColor=white&style=for-the-badge)](https://thezelijah.world) ![GitHub Sponsors](https://img.shields.io/github/sponsors/jedlsf?style=for-the-badge&label=Sponsors&link=https%3A%2F%2Fgithub.com%2Fsponsors%2Fjedlsf)

![npm](https://img.shields.io/npm/v/@thezelijah/majik-service) ![npm downloads](https://img.shields.io/npm/dm/@thezelijah/majik-service) [![Socket Badge](https://badge.socket.dev/npm/package/@thezelijah/majik-service)](https://badge.socket.dev/npm/package/@thezelijah/majik-service) [![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0) ![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue)

**A service-domain SDK for building, pricing, costing, scheduling and modelling service offerings.**

MajikService is a TypeScript SDK for defining service offerings and calculating the commercial and operational values around them. It extends [MajikSKU](https://github.com/jedlsf/majik-sku) and uses [MajikMoney](https://github.com/jedlsf/majik-money) for all monetary values and calculations.

It gives your application one consistent model for a service, while leaving databases, customer accounts, payments and business workflows under your control.

## Install

~~~bash
npm install @thezelijah/majik-service @thezelijah/majik-money
~~~

MajikMoney is installed explicitly because your application creates and passes money values into pricing, costing, deposits, usage charges and financial estimates.

## Quick start

~~~ts
import { MajikMoney } from "@thezelijah/majik-money";
import {
  assertServiceId,
  createService,
  ServiceType
} from "@thezelijah/majik-service";

const service = createService({
  id: assertServiceId("consultation-hourly"),
  name: "Professional Consultation",
  category: "Professional Services",
  type: ServiceType.APPOINTMENT,
  attributes: {
    delivery: "remote",
    durationMinutes: 60
  },
  pricing: {
    currency: "PHP",
    components: [
      {
        id: "hourly",
        name: "Consultation time",
        kind: "time",
        unitPrice: MajikMoney.fromMajor(1200, "PHP"),
        unit: "hour",
        increment: 0.5,
        rounding: "ceil"
      }
    ]
  }
});

const quote = service.getPriceQuote({
  quantities: { hourly: 1.25 }
});

console.log(quote.total.format());
~~~

The application supplies the service ID. MajikService validates it but does not generate identifiers. A new service starts as a draft and private unless you provide different settings.

## What you can build

- **Service catalogue:** typed service definitions, custom attributes, lifecycle and visibility.
- **Pricing:** fixed and time-based fees, quantity charges, recurring prices, tiers, modules, add-ons, adjustments, deposits and custom extensions.
- **Costing:** fixed, variable, labour and resource costs, with profitability and break-even calculations.
- **Availability and capacity:** local schedules, time zones, date exceptions, blackouts, duration rules and capacity checks against the snapshots your application supplies.
- **Bookings:** standalone booking records, captured policy and quote details, and validated lifecycle changes.
- **Usage:** metering events, calendar quotas, rollover, limits and overage calculations.
- **Rentals:** standalone rental agreements, deposits, extensions, late charges and explicit additional charges.
- **Planning and finance:** demand forecasts, supply plans, period evaluation, financial estimates and named scenarios.
- **Data exchange:** versioned service, booking and rental JSON formats with bounded parsers and canonical money representations.

## Package imports

Use one of the supported package entry points:

| Import | Use |
| --- | --- |
| @thezelijah/majik-service | Complete public API. |
| @thezelijah/majik-service/majik-service | Focused service API; same named exports as the package root. |
| @thezelijah/majik-service/utils | Curated pure utilities and the ServiceId type. |

Do not import from internal source folders or built dist/core paths. They are implementation details and are not supported package entry points.

## Documentation

- [Installation Guide](./INSTALLATION_GUIDE.md) — step-by-step setup and copy-ready examples.
- [API Reference](./API_REFERENCE.md) — public classes, methods, types, functions, limits and JSON protocols.
- [CLI Guide](./CLI_README.md) — using the SDK from Node.js scripts; the package does not currently ship a command-line executable.
- [Contributing](./CONTRIBUTING.md) — development setup, code conventions and verification.
- [Security Policy](./SECURITY.md) — reporting issues and understanding the SDK's security boundaries.
- [Architecture](./docs/ARCHITECTURE.md) — module responsibilities and domain design.
- [MajikSKU](https://github.com/jedlsf/majik-sku) — shared catalogue and identity foundation.
- [MajikMoney](https://github.com/jedlsf/majik-money) — monetary values and currency arithmetic.

## Important boundaries

MajikService is an in-memory domain SDK. It does not provide a database, reservation lock, transaction manager, payment processor, tax engine, authentication system or customer/resource directory. Availability and capacity results are based on snapshots supplied by your application; enforce writes atomically in your own persistence layer.

Financial and costing results are estimates, not accounting entries or tax advice. Tax amounts are explicit inputs. Currency conversion is never automatic.

## Related projects

- [MajikSKU](https://github.com/jedlsf/majik-sku) — strongly typed foundation for building your own product, service, subscription, and catalog models.
- [MajikKey](https://github.com/Majikah/majik-key) — cryptographic identity and key management.


---

## License

[Apache-2.0](LICENSE) — free for personal and commercial use.

---

## Author and maintenance

Created and maintained independently by **Zelijah**.

- **GitHub**: [github.com/jedlsf](https://github.com/jedlsf)
  
- **Project repository**: [github.com/jedlsf/majik-sku](https://github.com/jedlsf/majik-product)
  
- **Personal website**: [thezelijah.world](https://www.thezelijah.world)

## Support

- For usage questions and ordinary bug reports, use [GitHub Issues](https://github.com/jedlsf/majik-product/issues).
- For security-sensitive reports, follow the [Security Policy](./SECURITY.md).
