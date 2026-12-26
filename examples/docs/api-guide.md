# Spectre Commerce API — Authoring Guide

This workspace keeps **YAML** and **JSON** OpenAPI specifications modular and tightly coupled to human-readable Markdown documentation.

## Layout

- `openapi/openapi.yaml` — Primary storefront OpenAPI 3.0.3 spec (YAML).
- `openapi/openapi.json` — Coexisting Partner & Fulfillment API spec (JSON).
- `openapi/paths/products.yaml`, `orders.yaml`, `users.yaml` — Reusable path items referenced via JSON pointers (`#/collection`, `#/item`).
- `openapi/components/schemas/product.yaml`, `order.yaml`, `user.yaml` — Reusable YAML domain models.
- `openapi/components/schemas/error.json` — Shared RFC 7807 `ApiError` schema in JSON.
- `docs/api-overview.md` & `docs/partner-api.md` — Dedicated Markdown descriptions embedded via `$ref`.

## Working Tips

- Open **either** `openapi/openapi.yaml` or `openapi/openapi.json` to launch an interactive Swagger UI preview.
- Opening any referenced child fragment (such as `openapi/paths/products.yaml`) displays a shortcut banner linking directly back to its actual parent root spec.
- Use <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + **Click** on any `$ref` path (including JSON pointers like `#/collection`) to jump straight to the target file and line.
- Export either spec as self-contained **Offline HTML** or **PDF** directly from the preview toolbar.
