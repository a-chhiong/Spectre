# ADR-0001: Docs-as-Code Workspace Architecture

- **Status:** Accepted
- **Date:** 2026-12-26
- **Deciders:** Platform Architecture, API Engineering, Developer Experience

[TOC]

## Context

Product documentation, API specifications, database schemas, and architecture diagrams previously lived in separate tools (hosted wikis, SaaS diagram editors, and isolated spec repos). Every release introduced drift between `openapi.yaml`, the PostgreSQL schema, and onboarding guides.

We needed a **local-first, offline-capable** workspace layout that:

- Runs identically in the browser (IndexedDB), Tauri desktop (local disk), and VS Code extension.
- Keeps OpenAPI specs, DBML schemas, diagrams, and Markdown cross-referenced via relative paths.
- Supports strict CSP rules with zero external CDN dependencies or WebAssembly runtime requirements.

## Decision

Adopt a **6-folder role-based docs-as-code layout** backed by Spectre:

1. **`openapi/`** — Petstore-style multi-file YAML primary spec coexisting with a JSON partner spec, embedding Markdown descriptions via `$ref`.
2. **`dbml/`** — Complete monolithic E-commerce schema alongside a distributed multi-file Smart Ticketing project (`use * from`).
3. **`diagrams/`** — Standalone Mermaid, PlantUML (with shared `!include` / `!includesub`), and topology images.
4. **`docs/`** — Guides, ADRs, runbooks, and feature showcase documentation.
5. **`data/`** — Non-OpenAPI YAML configs and JSON sample payloads.
6. **`html/`** — Zero-JS static HTML artifacts for sandboxed receipt/pass previews.

## Consequences

### Positive

- Single Git pull request updates API contract, DB schema, diagram, and docs together.
- Automated tests verify `$ref` integrity, `@dbml/core` parsing, PlantUML includes, and Windows path resolution.
- Works 100% offline in air-gapped environments.

### Negative / Risks

- Contributors must keep relative paths clean when moving shared schemas or diagrams (mitigated by `F12` / diagnostics checks).
- Upstream `@dbml/core` grammar lags behind a few commercial extensions such as `records { ... }` blocks.

## Alternatives Considered

| Option | Pros | Cons |
| :--- | :--- | :--- |
| Separate wiki + SaaS ERD tools | Familiar web UI | Constant schema drift, no Git PR review, requires internet |
| Single monolithic Markdown file | Easy to search | Poor reuse for OpenAPI `$ref`, DBML, and PlantUML includes |
| **Spectre 6-folder workspace** | **Unified PRs, live offline previews, automated integrity tests** | **Requires team familiarity with relative `$ref` / `use` paths** |

```mermaid
---
config:
  theme: base
  themeVariables:
    primaryColor: "#ede9fe"
    primaryTextColor: "#4c1d95"
    primaryBorderColor: "#7c3aed"
    lineColor: "#64748b"
  flowchart:
    curve: basis
---
flowchart LR
  Context["Context & Drivers"] --> Decision["ADR Decision"]
  Decision --> Specs["OpenAPI + DBML + Docs"]
  Specs --> Outcome["Verified Workspace"]

  classDef phase fill:#ede9fe,stroke:#7c3aed,stroke-width:1.5px,color:#4c1d95
  class Context,Decision,Specs,Outcome phase
```
