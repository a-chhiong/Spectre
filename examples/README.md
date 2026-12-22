# Spectre examples

Single source of truth for bundled example projects, project templates, and manual QA fixtures. The app imports these files directly (via Vite `?raw` imports in `public/syntax_example.js` and `src/utils/project-templates.ts`), so editing them here updates the default project and project templates everywhere.

Every folder under `projects/` and `fixtures/` is a complete, self-contained workspace you can open directly.

## `projects/`

Complete starter projects and "New Project" templates.

- `sample/` — canonical Default Project workspace (bundled into Web, Tauri, and VS Code):
  - `openapi/` — root OpenAPI spec, `/users` path item, and reusable `User` schema
  - `markdown/` — API description embedded via `$ref`, full Markdown showcase, and sample diagram includes
  - `mermaid/template.mmd` — standalone Mermaid sample
  - `plantuml/shared.puml`, `plantuml/template.puml` — PlantUML sample + local include
  - `data/settings.yaml`, `data/sample.json` — plain YAML/JSON viewer samples
  - `dbml/ecommerce.dbml` — e-commerce DBML schema
- `api-spec/` — complete focused OpenAPI project (spec, paths, schema, description, guide, architecture diagram, shared PlantUML styles)
- `database-docs/` — complete DBML schema + Markdown database guide
- `adr/` — complete ADR document + supporting Mermaid flow diagram
- `blank/` — minimal single-file OpenAPI project

Templates use `{{projectName}}` and `{{date}}` placeholders, rendered by `src/utils/project-templates.ts`.

## `fixtures/path-and-scroll/`

Manual QA fixture for the Windows path resolver and inline diagram scroll fixes:

- `README.md` — references `diagrams\...webp` images with backslashes, CJK names, and parentheses, links to `infra\readme.md`, and includes long Mermaid/PlantUML sections for wheel/touch-fling testing
- `infra/readme.md` — links back using both `/` and `\` separators
- `diagrams/*.webp` — generated placeholder architecture diagrams for PRD/SIT/UAT
