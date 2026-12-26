# Spectre Commerce API

A Petstore-style, multi-file OpenAPI 3.0.3 specification modeling the **Spectre Commerce** storefront — spanning **catalog**, **orders**, and **users**.

> **Tip:** This Markdown document is embedded directly into `openapi/openapi.yaml` via `$ref: "../docs/api-overview.md"`. Editing this file automatically updates the rendered Swagger UI overview.

## Environments & Base URLs

| Environment | Base URL | Purpose |
| :--- | :--- | :--- |
| **Production** | `https://api.spectre-commerce.example/v2` | Live storefront traffic |
| **Staging** | `https://staging-api.spectre-commerce.example/v2` | Pre-release integration testing |
| **Local Sandbox** | `http://localhost:8080/v2` | Mock server & development |

## Authentication

Click **Authorize** above to attach credentials to interactive requests:

- **`bearerAuth`** — Short-lived JWT issued by the IAM service (`Authorization: Bearer <token>`).
- **`apiKeyAuth`** — Internal service key passed via `X-API-Key`.
- **`commerceOAuth`** — OAuth 2.0 scopes: `read:catalog`, `write:catalog`, `read:orders`, `write:orders`.

## Pagination, Filtering & Errors

- List endpoints accept `limit` (`1`–`100`, default `20`) and return `{ items, nextCursor }`.
- Errors follow **RFC 7807 Problem Details** (`application/problem+json`) defined in the shared JSON schema `components/schemas/error.json` — demonstrating cross-format **YAML ↔ JSON `$ref` resolution**.

## Quick Example

```bash
curl -H "Authorization: Bearer <token>" \
  "https://api.spectre-commerce.example/v2/products?status=running_low&limit=10"
```

## Coexisting Specs & Data Model

- **Partner & Fulfillment API (JSON)**: See `openapi/openapi.json` for warehouse inventory, DHL shipments, and signed order webhooks.
- **Database Schema**: Mirrors `dbml/ecommerce.dbml` (`core.users`, `core.orders`, `product.products`).
- **Sample Payload**: See `data/sample.json` and `html/order-confirmation.html` for order `#ORD-2026-8842`.
