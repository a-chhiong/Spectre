# {{projectName}}

A focused example API for exploring multi-file OpenAPI specifications in Spectre.

## Overview

The **{{projectName}}** is a small user directory that demonstrates how a realistic OpenAPI project is organized across multiple files:

- Root spec: `openapi/openapi.yaml`
- Path items: `openapi/paths/`
- Reusable schemas: `openapi/components/schemas/`

This document is embedded into the OpenAPI info section through a Markdown `$ref`:

```yaml
info:
  description:
    $ref: "../markdown/description.md"
```

## Base URL

```text
https://api.example.com/v1
```

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/users` | List users using the `User` schema |

## Data Model

The `User` schema defines:

- `id` — unique identifier (`uuid`)
- `username` — display / registration name
- `email` — email address

## Authentication

The sample endpoint is public. In a production API, send a bearer token:

```http
Authorization: Bearer <token>
```

## Working with this project

> [!TIP]
> Use Ctrl/Cmd+Click on a `$ref` path in the editor to jump to the referenced YAML file.

> [!NOTE]
> Editing this Markdown file or any referenced YAML file refreshes the Swagger preview automatically.

## Related Files

| File | Purpose |
| --- | --- |
| `openapi/openapi.yaml` | Root OpenAPI 3.0 specification |
| `openapi/paths/users.yaml` | `/users` operation |
| `openapi/components/schemas/user.yaml` | Reusable `User` schema |
