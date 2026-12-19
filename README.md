# 💠 Spectre
> **Modern Web & Native Desktop Workspace for APIs, Schemas, Diagrams, and Documentation**  
> *Dual-Mode Persistence (Browser IndexedDB Sandbox + Tauri v2 Disk) • CodeMirror 6 IDE • OpenAPI / DBML / Markdown / Mermaid / PlantUML / HTML*

[![Deploy to GitHub Pages](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml/badge.svg)](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml)
[![Version: v1.0.0](https://img.shields.io/badge/version-v1.0.0-emerald.svg)](./package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

---

## 🌟 What is Spectre?

**Spectre** is a local-first workspace for authoring and previewing OpenAPI specifications, DBML database schemas, Markdown documentation, Mermaid/PlantUML diagrams, and static HTML side by side. Built with **Lit 3 Web Components**, **CodeMirror 6**, **RxJS**, and **Vite**, it runs both as a **100% client-side Pure Web App** and as a **Tauri v2 Native Desktop App** (`com.achhiong.spectre`) with physical disk access and live filesystem watching.

* 💾 **Dual Storage Architecture (Browser Sandbox ↔ Tauri v2 Disk)**:
  * **Web Sandbox (`virtual`)**: Powered by `IndexedDBStorageProvider` (`spec_studio_db`), bootstrapping a starter project (`openapi/`, `mermaid/`, `plantuml/`, `markdown/`, `dbml/`) from [`public/syntax_example.js`](./public/syntax_example.js) with full ZIP import/export (`JSZip`) and browser folder upload (`webkitdirectory`).
  * **Tauri v2 Desktop (`physical`)**: Powered by `TauriFSStorageProvider` with native folder selection (`@tauri-apps/plugin-dialog`), direct UTF-8 file I/O (`@tauri-apps/plugin-fs`, 3 MB text guardrail), `500ms` debounced autosave, recursive filesystem watching (`250ms` delay, `1500ms` self-write suppression), mtime conflict resolution (`Reload` / `Overwrite`), unsaved close guards, missing-folder relocation, and OS Trash deletion (`move_to_trash`).
* 🔌 **Six Integrated Live Preview Engines**:
  * **Markdown** (`<markdown-viewer>`): Renders sanitized GitHub-flavored Markdown (`marked` + `DOMPurify`), syntax-highlighted code blocks (`highlight.js/lib/core`, 21 languages), recursive `@import` and Obsidian-style `![[path]]` transclusions, inline Mermaid/PlantUML blocks, and clickable workspace cross-links.
  * **OpenAPI / Swagger** (`<swagger-viewer>`): Recursively resolves multi-file `$ref` links (`js-yaml`, JSON Pointers with `~0`/`~1` escaping, and raw `.md` `$ref` embeds) via `resolverService` and renders interactive **Swagger UI** (`swagger-ui-dist`) with spec sanitization, warning banners, and child-fragment navigation back to root specs.
  * **DBML Data Dictionary & ERDs** (`<dbml-viewer>` + `<dbml-menu>`): Compiles single-file and multi-file (`use` / `reuse`, optionally anchored by `index.dbml`) DBML via `@dbml/core` (`^8.3.0`). Provides **Doc** and **ERD** toolbar modes, a floating searchable outline (**Schemas** / **Groups** toggle), breadcrumb navigation, schema-qualified (`schema.table`) Mermaid ERDs with `headercolor` styling and `Ctrl`+wheel zoom/pan, cross-referenced FK links, index tables, copy-name actions, and modal `<dialog>` column notes.
  * **Mermaid & PlantUML Diagrams** (`<diagram-viewer>`): Renders standalone `.mmd`/`.mermaid` files via `mermaid` (`^11.15.0`) and `.puml`/`.plantuml`/`.pu` files via vendored offline **PlantUML** (`viz-global.js` + `plantuml.js` serialized through `enqueuePuml`), complete with drag-to-pan, cursor-anchored `Ctrl`+wheel / trackpad pinch zoom (`10%`–`1000%`), `1:1` reset, and double-click `Fit to Screen`.
  * **Sandboxed Static HTML** (`<html-viewer>`): Previews `.html`/`.htm` inside a script-disabled `<iframe sandbox="" referrerpolicy="no-referrer">` (`srcdoc`) in both Web and Tauri builds.
* ✏️ **CodeMirror 6 IDE & Aligned Syntax Palette**: Supports `.yaml`/`.yml`, `.json`, `.xml`/`.svg`/`.xsd`/`.wsdl`, `.html`/`.htm`, `.md`/`.markdown` (including nested fenced code blocks), plus custom `StreamLanguage` tokenizers for **PlantUML**, **Mermaid**, and **DBML** (`src/utils/highlight-handler.js`). Features toggleable line numbers and fold gutters, bracket matching, autocompletion, multi-cursor shortcuts, read-only project locking (`locked$`), and underlined clickable reference links (`$ref:`, `@import`, `use * from`) opened with `Ctrl`/`Cmd`+Click.
* 📐 **Resizable Three-Column Workspace & Multi-Format Exports**: Switch seamlessly between a 3-column desktop CSS Grid (`folder-tree`, `tab-bar` + `code-editor`, `code-viewer`) and a responsive `< 1024px` mobile stacked layout with a slide-over file drawer. Export previews directly from `<tool-bar>` as **SVG**, **PNG**, standalone **HTML**, or print-ready **PDF** (`window.print()`).

---

## 🏛️ Architecture & Data Flow

Spectre uses **Lit 3 Web Components** wired to a central **RxJS** `projectManager` singleton (provided via `@lit/context` in [`src/app.js`](./src/app.js)) and backed by a pluggable `StorageProvider` interface:

```mermaid
flowchart TB
    subgraph Shell ["1. Workspace Shell & Layout (Lit 3 + RxJS)"]
        App["app-root<br/>ContextProvider • Shortcuts • Ref Creation • Tauri Close Guard"]
        Header["app-header<br/>panel-toggles • Fullscreen • Light/Dark Theme • menu-dropdown"]
        Layout["workspace-layout<br/>3-Col Desktop Grid • Mobile Stacked + Slide-Over Drawer"]
        Tree["folder-tree & folder-header<br/>Project Switcher • Lock Toggle • CRUD • SVG File Icons"]
        Editor["tab-bar & code-editor<br/>Drag Reorder • Dirty Dots • CodeMirror 6 + StreamLanguage"]
        Overlays["app-footer & app-dialog<br/>Sync Status • Conflict/Trash/Prompt Modals"]
    end

    subgraph Viewers ["2. Preview Routing & Viewers (src/features/viewer/ & src/components/)"]
        CodeViewer["code-viewer & ViewerController<br/>Extension Router • tool-bar • Export Dispatch"]
        Engines["Viewers<br/>markdown-viewer • swagger-viewer • dbml-viewer (+ dbml-menu)<br/>diagram-viewer • html-viewer"]
        Utils["Utilities (src/utils/)<br/>spec-resolver • dbml-converter • diagram-processor • file-exporter"]
    end

    subgraph Core ["3. State, Routing & Storage Providers"]
        PM["projectManager (src/services/project-manager.ts)<br/>BehaviorSubjects • 500ms Debounced Saves • Conflict Detection"]
        Router["routerService (src/infra/router.ts)<br/>Hash Sync (#/projectKey/filePath)"]
        IDB["IndexedDBStorageProvider + dbService<br/>Browser Sandbox (spec_studio_db v2)"]
        TauriFS["TauriFSStorageProvider + src-tauri<br/>plugin-fs • plugin-dialog • Recursive Watch • move_to_trash"]
    end

    App --> Header
    App --> Layout
    App --> Overlays
    Layout --> Tree
    Layout --> Editor
    Layout --> CodeViewer
    CodeViewer --> Engines
    Engines --> Utils
    App --> PM
    Editor --> PM
    CodeViewer --> PM
    PM --> Router
    PM -->|"Web Mode"| IDB
    PM -->|"Tauri v2 Mode"| TauriFS
```

---

## ⌨️ Workspace Controls, Shortcuts & Persistence

### Editor, Canvas & Splitter Controls

| Control / Gesture | Context | Action & Notes |
| :--- | :--- | :--- |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>S</kbd> | Global / Footer | Immediately saves active file and checks disk `mtime` conflicts in Tauri mode |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>O</kbd> | Global (Tauri) | Opens the native local folder picker (`openLocalFolder`) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + **Click** | CodeMirror Editor | Jumps to `$ref:`, `@import`, or `use * from` target (prompts to create boilerplate if missing) |
| <kbd>Alt</kbd>+<kbd>Cmd</kbd> / <kbd>Ctrl</kbd>+<kbd>Alt</kbd> / <kbd>Shift</kbd>+<kbd>Alt</kbd> + <kbd>↑</kbd>/<kbd>↓</kbd> | CodeMirror Editor | Adds cursor above or below for multi-cursor editing |
| **Drag** (Left-Click) | Diagram Viewer / DBML ERD | Smooth pointer-captured canvas panning |
| **Mouse Wheel / Trackpad Scroll** | Diagram Viewer | Translates the diagram canvas vertically and horizontally (`deltaX` / `deltaY`) |
| <kbd>Ctrl</kbd> + **Wheel** / **Trackpad Pinch** | Diagram Viewer / DBML ERD | Cursor-anchored zoom (`10%`–`1000%` in `<diagram-viewer>`; `10%`–`800%` in embedded DBML ERDs) |
| **Double-Click** / **Fit** / **1:1** | Diagram Viewer | Fits diagram with `10%` padding (`1.5x` max upscale) or resets to `100%` (`1:1`) |
| **Double-Click Splitter** | Workspace Layout | Toggles the File Tree (Splitter 1) or Previewer (Splitter 2) panel |
| **Right-Click Tab** / **Drag Tab** | Tab Bar | Opens `Close` / `Close Others` / `Close All` menu or reorders open tabs |

### Persistence, Locking & Exports

| Feature | Details |
| :--- | :--- |
| **Project Lock (`locked$`)** | Projects open in read-only safety mode (`locked: true`) by default. Toggle the lock icon in `<folder-header>` to enable editing and file/folder CRUD. |
| **Layout & Breakpoint** | Desktop (`>= 1024px`) clamps Tree (`160px`–`450px`) and Editor/Preview split (`10%`–`90%`). Mobile (`< 1024px`) stacks Preview above Editor (`15%`–`85%`) with a slide-over Tree drawer. |
| **Local Persistence & URLs** | Stores `spec_studio_theme` (`light` / `dark`), `spec_studio_linenumbers`, `spec_studio_current_project`, and syncs active state into `#/<projectKey>/<filePath>` via `history.replaceState`. |
| **Supported Preview Formats** | `.md` / `.markdown`, `.yaml` / `.yml` / `.json` (OpenAPI/Swagger), `.dbml`, `.mmd` / `.mermaid`, `.puml` / `.plantuml` / `.pu`, and `.html` / `.htm` (plus editor highlighting for `.xml` / `.svg` / `.xsd` / `.wsdl`). |
| **Export Pipeline** | **Diagrams & DBML ERD**: `Export SVG`, `Export PNG`, `Export PDF`. **Markdown, DBML Doc, Swagger & HTML**: `Export HTML` (standalone self-contained bundle) and `Export PDF` (`window.print()` with print-focused CSS). |

---

## 📝 DBML Syntax Support & Compatibility

Spectre parses DBML locally using [`@dbml/core`](https://dbml.dbdiagram.io/) (`^8.3.0`). Core language constructs work offline, while certain visual annotations exclusive to commercial platforms (`dbdiagram.io` / `dbdocs.io`) are rejected by the open-source parser:

* **Supported Features**:
  * Core blocks: `Project` (with `database_type` and Markdown `Note`), `Table`, `Enum`, `TableGroup`, and `Ref` relationships.
  * Multi-file modularity: Split schemas across workspace files with `use` / `reuse` (e.g., `use * from './auth'`) and optional `index.dbml` entrypoints.
  * Customizations & annotations: Table header colors (`[headercolor: #3498DB]`), table/column/index notes (`[note: '...']` or triple-quoted Markdown notes), and inline `PK` / `not null` / `unique` / `increment` / `default` settings.
* **Unsupported by Upstream `@dbml/core`**:
  * `TableGroup` style attributes such as `[color: #fff]` or inline group settings rejected by `@dbml/core` grammar.
  * Colored relationships (`Ref: a.id > b.id [color: #fff]`).
  * Standalone sticky `Note` blocks (`Note my_note { '...' }`), `DiagramView` blocks, and `records { ... }` data blocks (which throw a `SyntaxError` in `@dbml/core` v8.3.0).

---

## 📂 Repository Structure

```text
Spectre/
├── .github/workflows/
│   ├── ci.yml                             # Typecheck, tests, web build & Tauri cargo check
│   ├── deploy.yml                         # Automated GitHub Pages CI/CD pipeline
│   └── release.yml                        # Versioned web + Tauri native GitHub Releases
├── tests/                                 # Vitest unit tests (spec resolver, DBML converter, exports)
├── .vscode/                               # Legacy extension launch/task definitions
├── docs/                                  # DBML integration notes, architecture plan & sample schemas
├── icon/                                  # Master icon.svg & Sharp-based public/icon.png generator
├── labs/                                  # Experimental scripts & dbdocs scraping utilities
├── public/
│   ├── ecommerce.dbml                     # Standalone e-commerce DBML sample
│   ├── favicon.svg & icon.png             # Brand icons
│   ├── syntax_example.js                  # Starter Virtual Sandbox project templates
│   └── vendor/plantuml/                   # Offline TeaVM PlantUML + Viz.js runtime (plantuml.js, viz-global.js)
├── src/
│   ├── main.ts                            # App bootstrap & global stylesheet imports
│   ├── app.js                             # <app-root> shell, ContextProvider, shortcuts & Tauri close guard
│   ├── assets/                            # Static brand images & framework SVGs
│   ├── components/                        # Shared Lit viewers & UI chrome (tool-bar, menu-dropdown, panel-toggles,
│   │                                      # app-footer, app-dialog, markdown-viewer, swagger-viewer,
│   │                                      # dbml-viewer, dbml-menu, diagram-viewer, html-viewer)
│   ├── context/workspace-context.ts       # @lit/context token for ProjectManager
│   ├── features/
│   │   ├── editor/                        # <code-editor>, EditorController, <tab-bar>
│   │   ├── folder/                        # <folder-tree>, <folder-header>
│   │   ├── header/                        # <app-header>
│   │   ├── layout/                        # <workspace-layout> split grid & responsive drawer
│   │   └── viewer/                        # <code-viewer> & ViewerController
│   ├── infra/router.ts                    # URL hash router (#/<projectKey>/<filePath>)
│   ├── services/
│   │   ├── db.ts                          # IndexedDB wrapper (spec_studio_db v2)
│   │   ├── project-manager.ts             # Central RxJS workspace & persistence orchestrator
│   │   └── storage/                       # StorageProvider, runtime detection, IndexedDB & Tauri FS providers
│   ├── styles/                            # main.css, variables.css (Light/Dark HSL), syntax-tokens.css (GitHub Primer)
│   ├── types/                             # TypeScript domain interfaces & ambient module types
│   └── utils/                             # dbml-converter, diagram-processor, spec-resolver,
│                                          # file-exporter, file-icons, highlight-handler, hljs-core
├── src-tauri/
│   ├── Cargo.toml & build.rs              # Tauri v2 Rust crate (tauri 2.13, fs, dialog, log, trash 5)
│   ├── tauri.conf.json                    # Window config (1280x820), bundle & devUrl (localhost:3000)
│   ├── capabilities/default.json          # Tauri window, print, dialog & scoped filesystem/watch permissions
│   ├── icons/                             # Desktop, Windows Store, macOS, iOS & Android icons
│   └── src/{main.rs, lib.rs}              # Tauri entrypoint & move_to_trash Rust command
├── tools/
│   ├── package.json                       # Shiki & js-yaml tooling dependencies
│   ├── fetch-grammars.mjs                 # Downloads PlantUML, Mermaid & DBML TextMate grammars
│   ├── token-parity-test.mjs              # Shiki vs. CodeMirror token color parity test bench
│   ├── dbml-highlight-audit.mjs           # Line-by-line DBML TextMate vs. CodeMirror audit
│   └── syntaxes/                          # 27 TextMate grammars (1 DBML, 1 PlantUML, 25 Mermaid)
├── index.html                             # Vite HTML entry (<app-root>)
├── package.json                           # Frontend dependencies & Vite/Tauri scripts
├── tsconfig.json                          # TypeScript strict configuration (noEmit)
├── vite.config.js                         # Dev port (3000), BASE_URL support & external PlantUML module
└── LICENSE                                # MIT License
```

---

## 🛠️ Quick Start & Local Development

### Prerequisites
* **Node.js** (GitHub Actions CI uses **Node.js 22 LTS**; **v22.12+** required) and **npm**
* **Rust & Cargo** (`rust-version = "1.92"` in [`src-tauri/Cargo.toml`](./src-tauri/Cargo.toml)) + platform Tauri prerequisites — *only required for native desktop builds*

### Web App & Tauri Desktop
```bash
# Install dependencies
npm install

# Start Vite development server (http://localhost:3000, strictPort: true)
npm run dev

# Build optimized production static bundle into dist/
npm run build

# Preview the production bundle locally
npm run preview

# Run TypeScript typechecking
npm run typecheck

# Run unit tests (Vitest)
npm test

# Run typecheck + tests + production build
npm run check

# Launch the native Tauri v2 desktop app (starts Vite dev server automatically)
npm run tauri dev

# Build native desktop installers / binaries
npm run tauri build
```

> **Build Notes**: [`vite.config.js`](./vite.config.js) uses `process.env.BASE_URL || '/'`, runs the dev server strictly on `port: 3000` (auto-opening the browser unless `TAURI_ENV_PLATFORM` is set), targets `esnext`, and keeps `/vendor/plantuml/plantuml.js` external so the vendored TeaVM bundle loads dynamically from `public/vendor/plantuml/`.

### Syntax Parity & Icon Tooling
```bash
# Audit CodeMirror vs. Shiki TextMate token parity (tools/)
cd tools
npm install
npm run test:tokens
node dbml-highlight-audit.mjs

# Refresh TextMate grammars in tools/syntaxes/
node fetch-grammars.mjs

# Regenerate public/icon.png (1024x1024) from icon/icon.svg
cd ../icon
npm install
node convert-svg-to-png.js
```

---

## 🧰 Tech Stack

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **UI Framework** | [Lit](https://lit.dev/) & `@lit/context` | `^3.1.2` / `^1.1.0` | Web Components & workspace context injection |
| **State & Routing** | [RxJS](https://rxjs.dev/) | `^7.8.1` | Reactive `BehaviorSubject` workspace streams & debounced saves |
| **Code Editor** | [CodeMirror 6](https://codemirror.net/) | `^6.0.1` | Multi-language editing, compartments, folding & clickable links |
| **Markdown & Highlight** | [marked](https://marked.js.org/), [DOMPurify](https://github.com/cure53/DOMPurify), [highlight.js](https://highlightjs.org/) | `^12.0.1` / `^3.5.1` / `^11.11.1` | Sanitized Markdown rendering, transclusions & fenced code coloring |
| **OpenAPI / Swagger** | [swagger-ui-dist](https://swagger.io/tools/swagger-ui/) & [js-yaml](https://github.com/nodeca/js-yaml) | `^5.36.0` / `^4.1.0` | Multi-file `$ref` resolution & interactive API docs |
| **DBML Engine** | [`@dbml/core`](https://dbml.dbdiagram.io/) | `^8.3.0` | Multi-file DBML AST parsing for Docs & ERDs |
| **Diagram Engines** | [Mermaid](https://mermaid.js.org/), [PlantUML](https://plantuml.com/), [d3-zoom](https://d3js.org/d3-zoom) | `^11.15.0` / vendored / `^3.0.0` | Offline vector diagram rendering & interactive canvas pan/zoom (`d3-zoom` imported in `diagram-viewer.js`) |
| **Archive I/O** | [JSZip](https://stuk.github.io/jszip/) | `^3.10.1` | Browser project ZIP import and export |
| **Desktop Shell** | [Tauri v2](https://v2.tauri.app/) (`fs`, `dialog`, `trash`) | `^2.13.0` (Rust `2.13.0`) | Native disk access, recursive file watching & OS Trash deletion |
| **Build & Types** | [Vite](https://vite.dev/) & [TypeScript](https://www.typescriptlang.org/) | `^8.4.4` / `^7.0.2` | Fast HMR dev server, static bundling & `tsc --noEmit` checking |
| **Testing** | [Vitest](https://vitest.dev/) | `^5.1.2` | Unit tests for the spec resolver, DBML converter & export helpers |

---

## 🚀 Automated CI/CD & Deployment

This repository uses three GitHub Actions workflows:

- **[`.github/workflows/ci.yml`](./.github/workflows/ci.yml)** — runs on pushes and pull requests: `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` across Ubuntu, Windows, and macOS, plus a `cargo check` job for the Tauri Rust crate on Ubuntu.
- **[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)** — continuously deploys the pure web app to **GitHub Pages** on every push to `main` or `master` (or manual `workflow_dispatch`): runs typecheck, tests, and `npm run build` with `BASE_URL=/${{ github.event.repository.name }}/`, then publishes `./dist`.
- **[`.github/workflows/release.yml`](./.github/workflows/release.yml)** — publishes a combined release when you push a `v*.*.*` tag (or trigger it manually from the Actions tab). It validates that `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` share the same version, verifies the web build, attaches `spectre-web-<version>.zip` + SHA-256 checksum, and builds/attaches native **Tauri v2** installers for Windows, Linux, macOS Intel, and macOS Apple Silicon to the same GitHub Release.

To cut a release, bump the version in `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` (and `src-tauri/Cargo.lock`), then push a matching tag such as `v1.0.0` or run the **Release** workflow manually.

---

## 📄 License

MIT License © 2026 [T.C. Lee (a-chhiong)](https://github.com/a-chhiong)
