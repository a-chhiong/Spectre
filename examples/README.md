# Spectre examples

- `default/` - canonical files for Spectre's starter **Default Project** (bundled into the web and Tauri apps). The app imports these files directly, so editing them here updates the default project everywhere.

## `default/` structure

- `openapi/` - root OpenAPI spec, `/users` path item, and reusable `User` schema
- `markdown/description.md` - API description embedded via an OpenAPI `$ref`
- `mermaid/template.mmd` - sample Mermaid diagram
- `plantuml/shared.puml`, `plantuml/template.puml` - sample PlantUML diagram and local include
- `data/settings.yaml`, `data/sample.json` - plain YAML/JSON viewer samples
- `dbml/ecommerce.dbml` - sample e-commerce DBML schema
