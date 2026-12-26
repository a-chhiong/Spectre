# Spectre Commerce & Smart Ticketing Workspace

Welcome to **Spectre** — a local-first workspace for authoring and previewing OpenAPI specifications, DBML schemas, Markdown documentation, Mermaid/PlantUML diagrams, YAML/JSON configs, and static HTML side by side.

This default workspace brings together two complementary, real-world domains in **6 focused folders**:

- **Spectre Commerce** — a full single-file **E-commerce DBML** monolith, a **Petstore-style hybrid OpenAPI** spec (YAML + coexisting JSON with embedded Markdown descriptions), plain **YAML/JSON** data samples, and a zero-JS interactive **HTML order confirmation & digital pass**.
- **Smart Ticketing Platform (`智慧票務平台`)** — a **distributed multi-file DBML** project (`use * from`), standalone **Mermaid / PlantUML** diagrams (with `!include`, `!includesub`, and CJK paths), and **PRD / SIT / UAT** network topology fixtures.

## Workspace Tour

| Folder | What's inside | Best viewer |
| :--- | :--- | :--- |
| **`openapi/`** | [openapi.yaml](openapi/openapi.yaml) (Store API, YAML) + [openapi.json](openapi/openapi.json) (Partner API, JSON), modular `paths/`, and YAML/JSON `components/schemas/` | Swagger UI |
| **`dbml/`** | Monolithic [ecommerce.dbml](dbml/ecommerce.dbml) (18 tables, 6 schemas) + distributed [ticketing/index.dbml](dbml/ticketing/index.dbml) (`use * from` 3 domain files) | DBML Doc & ERD |
| **`diagrams/`** | [architecture.mmd](diagrams/architecture.mmd), [checkout-flow.mmd](diagrams/checkout-flow.mmd), [decision-flow.mmd](diagrams/decision-flow.mmd), [booking-sequence.puml](diagrams/booking-sequence.puml), `shared/`, `測試/`, and `topology/` | Mermaid / PlantUML |
| **`docs/`** | [api-overview.md](docs/api-overview.md), [partner-api.md](docs/partner-api.md), [api-guide.md](docs/api-guide.md), [database-guide.md](docs/database-guide.md), [adr-0001-docs-as-code.md](docs/adr-0001-docs-as-code.md), [infra-topology.md](docs/infra-topology.md), [spectre-showcase.md](docs/spectre-showcase.md) | Markdown |
| **`data/`** | [settings.yaml](data/settings.yaml) (runtime config) and [sample.json](data/sample.json) (order payload) | YAML / JSON Tree |
| **`html/`** | [order-confirmation.html](html/order-confirmation.html) (CSS-only tabs, accordions, SVG pass, dark & print modes) | Sandboxed HTML |

## Platform Architecture at a Glance

```mermaid
flowchart LR
    Client["Web / Mobile Client"] --> GW["API Gateway"]
    GW --> Commerce["Spectre Commerce API<br/>(openapi.yaml)"]
    GW --> Partner["Partner & Fulfillment API<br/>(openapi.json)"]
    GW --> Ticket["Smart Ticketing Service<br/>(dbml/ticketing)"]
    Commerce --> EcomDB[("PostgreSQL<br/>ecommerce.dbml")]
    Ticket --> TicketDB[("PostgreSQL<br/>iam / catalog / booking")]
    Partner --> Carrier["DHL Express / Webhooks"]

    classDef client fill:#e0f2fe,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e
    classDef api fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d
    classDef db fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
    class Client client
    class GW,Commerce,Partner,Ticket,Carrier api
    class EcomDB,TicketDB db
```

## Quick Tips (Web, Tauri & VS Code)

- **Navigate cross-file references**: Use <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + **Click** on OpenAPI `$ref` paths, DBML `use * from './...'` imports, PlantUML `!include` directives, or Markdown links.
- **Try Windows path compatibility**: Open [Infra Topology Runbook](docs\infra-topology.md) to verify backslash paths, CJK filenames, and parentheses across Tauri and VS Code.
- **Explore Markdown & diagram features**: Open [docs/spectre-showcase.md](docs/spectre-showcase.md) for alerts, tasks, footnotes, emoji, wide tables, inline Mermaid/PlantUML, and isolated syntax error cards.
- **Compare DBML styles**: Switch between the complete single-file [dbml/ecommerce.dbml](dbml/ecommerce.dbml) and the team-split [dbml/ticketing/index.dbml](dbml/ticketing/index.dbml) — each compiles independently without shadowing the other.
- **Compare OpenAPI formats**: Both [openapi/openapi.yaml](openapi/openapi.yaml) and [openapi/openapi.json](openapi/openapi.json) render in Swagger UI side by side and share schemas across YAML and JSON.
