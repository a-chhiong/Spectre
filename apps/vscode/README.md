# Spectre for VS Code

**Spectre** is a local-first preview workspace for OpenAPI/Swagger, DBML, Markdown, Mermaid/PlantUML diagrams, YAML/JSON, and static HTML — rendered in a dedicated VS Code preview panel.

This extension is the VS Code shell around Spectre's shared viewer core (`packages/preview`, `packages/ui`, `packages/state`, and `packages/core`), so the web app, the Tauri desktop app, and this extension all use the same rendering code.

## Commands & Git Workspace Entry Points

- **Spectre: Open Preview** (`spectre.openPreview`) — opens the preview panel beside the active editor. Also available from the editor title bar for all supported files.
- **Spectre: Open Git Workspace** (`spectre.openGit`) — opens Spectre's integrated Quiet Rails Git workspace (diffs, line-level staging, 3-pane merge conflict resolver, commit graph, history/blame, and detached Git Console & Activity window) backed by allow-listed system `git`.
- **Spectre: Refresh Git Status** (`spectre.refreshGitSidebar`) — refreshes the Spectre Git sidebar and status bar indicator.

Ways to launch **Spectre Git** in VS Code:
1. **Activity Bar** — click the **Spectre** icon to open the **Git Workspace** sidebar (shows active branch, changed files, recent commits, and quick-launch actions).
2. **Source Control panel** — click the branch button in the `SOURCE CONTROL` header (`scm/title`).
3. **Status Bar** — click the live `$(git-branch) <branch>` pill on the bottom-left status bar.
4. **Explorer context menu** — right-click any file or folder → **Spectre: Open Git Workspace**.
5. **Keyboard shortcut** — `Ctrl+Alt+G` (Windows/Linux) or `Cmd+Alt+G` (macOS).
6. **Command Palette** — `Ctrl+Shift+P` / `Cmd+Shift+P` → `Spectre: Open Git Workspace`.

Supported files: `.md`, `.markdown`, `.puml`, `.plantuml`, `.wsd`, `.pu`, `.iuml`, `.mmd`, `.mermaid`, `.yaml`, `.yml`, `.json`, `.dbml`, `.html`, `.htm`.

Standalone `.puml` / `.mmd` files stay in the normal text editor. Spectre contributes its own language configurations and TextMate grammars for PlantUML (from [jebbs/vscode-plantuml](https://github.com/qjebbs/vscode-plantuml), MIT) and Mermaid (from [bpruitt-goddard/vscode-mermaid-syntax-highlight](https://github.com/bpruitt-goddard/vscode-mermaid-syntax-highlight), MIT), including fenced `plantuml` / `puml` / `mermaid` code-block injections in Markdown, plus its own editor-title **Open Preview** action (and Command Palette command) without registering those files as custom editors, so both extensions can preview the same file side by side.

The webview runs under VS Code's **Strict** CSP with no `'unsafe-eval'` or `'wasm-unsafe-eval'`, renders PlantUML through pure-JS Graphviz (`wasm2js`), and sanitizes Mermaid/PlantUML SVG output before mounting.

## HTML Export

The preview toolbar offers two standalone HTML export modes:

- **Export HTML (Offline)** — self-contained document with inline CSS, sanitized inline Mermaid/PlantUML SVG diagrams, and guarded remote image embedding (private/local hosts blocked; content-type allowlist, per-image/total size caps, timeout, count and concurrency limits).
- **Export HTML (CDN Hosted)** — smaller document that loads pinned CDN assets (fonts, highlight.js, and Swagger UI for OpenAPI exports) while diagrams stay inline.

## Settings

- `spectre.markdown.tableStyle` — `unified` (default), `github`, `striped`, `bordered`, `minimal`
- `spectre.mermaid.lightTheme` / `spectre.mermaid.darkTheme` — `vscode` (default, derives colors from the active VS Code theme), `spectre`, `neutral`, `default`, `base`, `forest`, `dark`
- `spectre.mermaid.fit` — `actual` (default), `fit`, `stretch` (applies to both Mermaid and PlantUML inline diagrams)
- `spectre.plantuml.maxSvgSize` — maximum allowed rendered PlantUML SVG width/height in pixels before failing safely (`8192` default, `0` disables)
- `spectre.appearance.tintColor` — custom accent/link tint color as a hex value (e.g. `#14b8a6`); empty uses the default palette (VS Code link color for preview text). The same tint can be changed from the preview toolbar's style popover.
- `spectre.workspace.maxFiles` / `spectre.workspace.maxFileSizeKb` — limits for multi-file resolution (`$ref`, DBML `use`, PlantUML native `!include*` / `!theme ... from`)

## Companion with Markdown Preview Kit

Spectre does not patch VS Code's built-in Markdown preview, and it does not register standalone `.puml`/`.mmd` files as custom editors. If you love the built-in preview, install [Markdown Preview Kit](https://github.com/a-chhiong/MarkdownPreviewKit) for Markdown, PlantUML, and Mermaid (including standalone files) and use Spectre for DBML, OpenAPI/Swagger, YAML/JSON, HTML, and the unified preview panel. Both extensions expose their own preview button for standalone PlantUML and Mermaid files. If you want a one-stop experience, open Markdown files with **Spectre: Open Preview** directly.

## Development

From `apps/vscode/`:

```bash
npm install
npm run build        # bundles host + webview into dist/
npm run watch        # rebuild on change
npm run typecheck
npm test
npm run package      # builds and creates spectre-<version>.vsix
```

To try it in VS Code:

```bash
code --extensionDevelopmentPath=apps/vscode
# or install the packaged VSIX:
code --install-extension spectre-<version>.vsix
```

The shared viewer source lives in the repository's `packages/` directory and is imported read-only into the webview bundle. Host-only VS Code code lives in `apps/vscode/src/host/`.
