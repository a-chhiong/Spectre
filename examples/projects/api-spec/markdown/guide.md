# {{projectName}} — Writing Guide

This project keeps API documentation close to the specification it describes.

## Files

- `openapi/openapi.yaml` is the root OpenAPI document.
- `openapi/paths/users.yaml` contains the `/users` operation.
- `openapi/components/schemas/user.yaml` defines the reusable `User` schema.
- `markdown/description.md` is embedded into `info.description` via `$ref`.

## Tips

- Edit the YAML files to see the Swagger preview refresh automatically.
- Use Ctrl/Cmd+Click on a `$ref` path to jump to its source file.
- Export the preview as Offline or CDN-hosted HTML from the toolbar.
