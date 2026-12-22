# 💠 Spectre
> **Modern Web & Native Desktop Workspace for APIs, Schemas, Diagrams, and Documentation**  
> *Dual-Mode Persistence (Browser IndexedDB Sandbox + Tauri v2 Disk) • CodeMirror 6 IDE • OpenAPI / DBML / Markdown / Mermaid / PlantUML / HTML*

[![Deploy to GitHub Pages](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml/badge.svg)](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml)
[![Version: v0.1.3](https://img.shields.io/badge/version-v0.1.3-emerald.svg)](./package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

---

## 🌟 What is Spectre?

**Spectre** is a local-first workspace for authoring and previewing OpenAPI specifications, DBML schemas, Markdown documentation, Mermaid/PlantUML diagrams, YAML/JSON, and static HTML side by side. Built with **Lit 3**, **CodeMirror 6**, **RxJS**, and **Vite**, it ships as a **client-side web app** (IndexedDB sandbox) and a **Tauri v2 desktop app** with native disk access and live filesystem watching.

| Area | Capabilities |
| :--- | :--- |
| **Shell & workflow** | **46px activity rail** (Explorer / Search / Outline, `Split` / `Write` / `Read`, theme, fullscreen, Preferences), aligned **32px pane strips**, filterable **Projects popover** with ZIP/folder import-export and mode-aware delete/close, **Document stats**, **`Aa` formatting palette** (pinnable), **1px splitters**, and a **≤720px single-pane phone shell**. Writing workflow includes Quick Open, Command Palette, inline Explorer Search, Focus Mode alias, outline, scroll sync, and project templates. |
| **Storage** | **Web Sandbox**: IndexedDB (`spec_studio_db`) with starter project, ZIP import/export, and folder upload. **Tauri Desktop**: native folder picker, direct UTF-8 file I/O, 500ms debounced autosave, recursive file watching, mtime conflict resolution, unsaved-close guards, missing-folder relocation, and OS Trash deletion. |
| **Preview engines** | **Markdown** (GFM alerts, tasks, footnotes, emoji, TOC, table presets, highlighting, sanitized Mermaid/PlantUML blocks), **OpenAPI/Swagger** (multi-file `$ref` resolution + Swagger UI), **DBML** (multi-file Doc + ERD views with outline, breadcrumbs, and theming), **Mermaid & offline PlantUML** (pure-JS Graphviz, includes/themes, pan/zoom/fit), **YAML/JSON** tree viewer, and **sandboxed HTML** iframe. |
| **Editor** | CodeMirror 6 with YAML/JSON/XML/HTML/Markdown/PlantUML/Mermaid/DBML support, hybrid rich Markdown, formatting/snippet/table/image/TOC tools, inline diagnostics, document formatting, `F12` / `Shift+F12` / `F2` navigation, and clickable `$ref`/include/link jumps. |
| **Exports & security** | SVG, PNG, self-contained offline HTML, PDF (A4, optional cover), rich-text copy, and ZIP import/export; DOMPurify + allowlist SVG sanitization; strict CSP without `unsafe-eval` or `wasm-unsafe-eval`; fully offline diagram runtime. |

---

## 🏛️ Architecture & Data Flow

Spectre uses **Lit 3 Web Components** wired to a central **RxJS** `projectManager` singleton (provided via `@lit/context` in [`src/app.js`](./src/app.js)) and backed by a pluggable `StorageProvider` interface:

```mermaid
flowchart TB
    subgraph Shell ["1. Workspace Shell & Layout (Lit 3 + RxJS)"]
        App["app-root<br/>ContextProvider • Layout/Explorer State • Shortcuts • Tauri Close Guard"]
        Rail["activity-rail<br/>Explorer/Search/Outline • Split/Write/Read • Theme • Preferences"]
        Layout["workspace-layout<br/>1px Splitters • Tablet Drawer • Phone Sheet"]
        Tree["workspace-sidebar • folder-header • folder-tree • explorer-status-foot<br/>Projects Popover • Lock • CRUD • Storage/Conflict Status"]
        Editor["tab-bar & code-editor<br/>Tabs • Document Stats • Aa Palette/Pin • CodeMirror 6"]
        Overlays["command-palette • workspace-search-panel • app-dialog<br/>Quick Open • Inline Search • Conflict/Trash/Prompt Modals"]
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

    App --> Rail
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

    classDef shell fill:#e0f2fe,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e
    classDef viewers fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d
    classDef core fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
    classDef provider fill:#fae8ff,stroke:#c026d3,stroke-width:1.5px,color:#701a75
    class App,Rail,Layout,Tree,Editor,Overlays shell
    class CodeViewer,Engines,Utils viewers
    class PM,Router core
    class IDB,TauriFS provider
```

The shell components — `<activity-rail>` (Explorer / Search / Outline, Split / Write / Read, Preferences), `<workspace-sidebar>` (strips + Files/Search/Outline slots + `<explorer-status-foot>`), `<outline-panel>`, `<tab-bar>` (tabs + Document stats + `Aa` palette), `<format-toolbar>`, `<command-palette>`, `<workspace-search-panel>`, and `<tool-bar>` — are shared web components mounted in [`src/app.js`](./src/app.js), so every writing feature ships to both the browser and Tauri targets.

### Workspace shell map

| Region | Component(s) | What lives there |
| :--- | :--- | :--- |
| **46px activity rail** | `<activity-rail>` | Spectre mark; Explorer / Search / Outline buttons; icon-only `Split` / `Write` / `Read` view switch; fullscreen; theme; **Preferences** gear + popover (font size, line numbers, spellcheck, scroll sync, version) |
| **Explorer strip** | `<folder-header>` inside `<workspace-sidebar>` | Project switcher + 248px Projects popover (New, Load/Open folder, Import ZIP, Export ZIP, mode-aware Delete/Close + filter + keyboard list + confirm dialog), New file / New folder (when unlocked and Files view), lock toggle |
| **Explorer body** | `<folder-tree>`, `<workspace-search-panel>`, `<outline-panel>` | Files tree (dirty dots, active accent bar), inline workspace Search (`Aa` / `ab` / `.*` + results), document outline |
| **Explorer status foot** | `<explorer-status-foot>` | `Sandbox` / `Disk` mode, saved/dirty/saving state, click to save, contextual `Resolve` (disk conflict) or `Relocate` (missing folder) |
| **Editor strip** | `<tab-bar>` | Tabs with overflow scroll/fades, drag reorder, context menu, word-count chip → Document stats popover, `Aa ▾` formatting palette + Pinned formatting bar |
| **Preview strip** | `<tool-bar>` | Format glyph (tooltip + aria-label) + filename / DBML breadcrumb; structured filter, DBML Doc/ERD icon switch, diagram zoom; style, copy, export |
| **Splitters** | `<workspace-layout>` | 1px hairlines with 8px hit areas; drag to resize (persisted), double-click collapses Explorer / hides Preview |

---

## ⌨️ Workspace Controls, Shortcuts & Persistence

### Editor, Canvas & Splitter Controls

| Control / Gesture | Context | Action & Notes |
| :--- | :--- | :--- |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>S</kbd> | Global / Explorer foot | Immediately saves active file and checks disk `mtime` conflicts in Tauri mode |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>O</kbd> | Global (Tauri) | Opens the native local folder picker (`openLocalFolder`) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>P</kbd> | Global | Quick Open palette (fuzzy file search by name/path) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd> | Global | Command Palette (formatting, navigation, view, settings, insert snippets) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd> | Global | Toggle Explorer (Files view) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>F</kbd> | Global | Open Explorer Search in workspace (case/word/regex toggles, inline results) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>O</kbd> | Global | Toggle Explorer (Document Outline view) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>F</kbd> | CodeMirror Editor | In-file search & replace panel (`@codemirror/search`) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>K</kbd> | CodeMirror Editor (Markdown) | Bold, italic, and link formatting |
| <kbd>Shift</kbd> + <kbd>Alt</kbd> + <kbd>F</kbd> | CodeMirror Editor | Format Document (JSON, YAML preserving comments, Markdown, DBML) |
| <kbd>F12</kbd> / <kbd>Shift</kbd>+<kbd>F12</kbd> / <kbd>F2</kbd> | CodeMirror Editor | Go to Definition (incl. JSON pointers), Find References, Rename Symbol across workspace |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd> | Global | Toggle Focus Mode alias (Write layout + collapsed Explorer) |
| <kbd>Ctrl</kbd>/<kbd>Cmd</kbd> + **Click** | CodeMirror Editor | Jumps to `$ref:`, `use * from`, or relative Markdown links (prompts to create boilerplate if missing) and resolves JSON pointers to the target line |
| `::` + snippet name | CodeMirror Editor | Snippet completion (`::table`, `::callout`, `::mermaid`, `::path-get`, `::schema`, `::ref`, ...) |
| **Paste / Drop image** | CodeMirror Editor (Markdown) | Inserts image as data URL; pasting rich HTML from Word/Google Docs converts to Markdown |
| <kbd>Alt</kbd>+<kbd>Cmd</kbd> / <kbd>Ctrl</kbd>+<kbd>Alt</kbd> / <kbd>Shift</kbd>+<kbd>Alt</kbd> + <kbd>↑</kbd>/<kbd>↓</kbd> | CodeMirror Editor | Adds cursor above or below for multi-cursor editing |
| **Drag** (Left-Click) | Diagram Viewer / DBML ERD | Smooth pointer-captured canvas panning |
| **Mouse Wheel / Trackpad Scroll** | Diagram Viewer | Translates the diagram canvas vertically and horizontally (`deltaX` / `deltaY`) |
| <kbd>Ctrl</kbd> + **Wheel** / **Trackpad Pinch** | Diagram Viewer / DBML ERD | Cursor-anchored zoom (`10%`–`1000%` in `<diagram-viewer>`; `10%`–`800%` in embedded DBML ERDs) |
| **Double-Click** / **Fit** / **1:1** | Diagram Viewer | Fits diagram with `10%` padding (`1.5x` max upscale) or resets to `100%` (`1:1`) |
| **Double-Click Splitter** | Workspace Layout | Toggles the File Tree (Splitter 1) or Previewer (Splitter 2) panel |
| **Right-Click Tab** / **Drag Tab** | Editor strip (`<tab-bar>`) | Opens `Close` / `Close Others` / `Close All` menu or reorders open tabs |
| **Mouse Wheel over Tabs** | Editor strip (`<tab-bar>`) | Scrolls overflowing tabs horizontally; active tab auto-scrolls into view and edge fades track hidden tabs |

### Persistence, Locking & Exports

| Feature | Details |
| :--- | :--- |
| **Project Lock (`locked$`)** | Projects open in read-only safety mode (`locked: true`) by default. Toggle the lock icon in `<folder-header>` to enable editing and file/folder CRUD. |
| **Layout & Breakpoint** | Desktop (`>= 1024px`) uses the Quiet Rails 46px rail + aligned 32px pane strips; Explorer clamps to `160px`–`450px` and Editor/Preview to `10%`–`90%` via 1px splitters (persisted in `spectre_explorer_width` / `spectre_split_ratio`). Tablet (`721–1023px`) keeps the stacked Editor/Preview split with a slide-over Explorer drawer. Phone (`<= 720px`) is a single-pane shell: top-bar rail, Write/Read only, Explorer slide-over sheet, bottom-sheet formatting palette. |
| **Local Persistence & URLs** | Stores `spec_studio_theme` (`light` / `dark`), `spec_studio_linenumbers`, `spec_studio_current_project`, `spectre_layout` (`split` / `editor` / `preview`), `spectre_explorer_view` (`files` / `search` / `outline`), `spectre_explorer_open`, `spectre_explorer_width`, `spectre_split_ratio`, and `spectre_format_pinned`, and syncs active state into `#/<projectKey>/<filePath>` via `history.replaceState`. |
| **Supported Preview Formats** | `.md` / `.markdown`, `.yaml` / `.yml` / `.json` (OpenAPI/Swagger specs + fragments → Swagger UI; conventional YAML/JSON → structured tree viewer), `.dbml`, `.mmd` / `.mermaid`, `.puml` / `.plantuml` / `.pu` / `.wsd` / `.iuml`, and `.html` / `.htm` (plus editor highlighting for `.xml` / `.svg` / `.xsd` / `.wsdl`). |
| **Export Pipeline** | **Diagrams & DBML ERD**: `Export SVG`, `Export PNG`, `Export PDF`. **Markdown, DBML Doc, Swagger & HTML**: self-contained offline `Export HTML` (inline CSS/SVG, inlined Swagger UI assets), `Export PDF`, and `Export PDF (cover page)` with A4 `@page` rules and break-avoidance for tables/code/diagrams. Offline remote-image embedding is guarded: http(s) only, no credentials, loopback/private/link-local hosts blocked, image content-type allowlist, 10 MiB per-image / 25 MiB total / 100-image caps, timeout, and bounded concurrency. Tauri uses native Save dialogs; web uses downloads. Also **Copy preview as rich text** (`text/html` + `text/plain`), **Copy preview as Markdown** (raw generated Markdown for DBML previews), and **Export / Import ZIP** in both Web and Tauri modes. |
| **Writing Preferences** | Persisted in localStorage: `spectre_spellcheck` (default on), `spectre_hybrid_markdown` (hybrid rich Markdown mode, toggled from the formatting palette `Rich` action), `spectre_scroll_sync` (default on), `spectre_font_size` (`11–22px`, default `14`), `spectre_table_style` (`unified` / `github` / `striped` / `bordered` / `minimal`), `spectre_mermaid_light_theme` / `spectre_mermaid_dark_theme` (`spectre` / `neutral` / `default` / `base` / `forest` / `dark`), `spectre_mermaid_fit` (`fit` / `actual` / `stretch`), `spectre_plantuml_max_svg_size` (default `8192`, `0` disables), and `spectre_format_pinned` (format bar pinned). Preview Style controls (tint, table style, Mermaid themes/fit) live in the preview strip’s style popover and Command Palette. The **Preferences** rail popover owns Editor settings only (font size stepper, line numbers, spellcheck, scroll sync) and shows `v<package.json version>` once in its header; the Editor strip word-count chip opens **Document stats** (words/chars/lines), and storage/save state lives in the Explorer status foot. |

---

## 🖋️ Markdown Writing Features (Markdown Preview Kit parity)

Spectre ports the Markdown writing experience achieved in **Markdown Preview Kit** into a shared Lit/TypeScript implementation:

| Feature | Details |
| :--- | :--- |
| **GitHub Extras** | Alerts (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), styled task list checkboxes (`- [ ]` / `- [x]`), footnotes (`[^1]` + definitions with back-reference navigation), and emoji shortcodes (`:rocket:`), while leaving ASCII emoticons and code blocks untouched. |
| **Heading Anchors & TOC** | VS Code-compatible slugified heading IDs (duplicate-safe) and `[TOC]` / `[[toc]]` markers that expand into a clickable table of contents (`<div class="toc-container">`). Toolbar and Command Palette can insert the marker at the cursor. |
| **Responsive Table Presets** | Tables are wrapped in accessible local-scroll frames with 5 styles: `unified` (default), `github`, `striped`, `bordered`, `minimal`; switch via Command Palette (`Markdown Table Style: ...`) or settings persistence. Wide tables keep a sticky first column and print at full width. |
| **Hybrid Rich Editing** | Toggle **Rich** in the formatting palette (or Command Palette) to hide Markdown syntax markers on inactive lines and render headings, bold/italic, inline code, links, blockquotes, and fenced code blocks with live preview styling inside CodeMirror. Cursor/selection lines reveal raw syntax for editing. |
| **Formatting Palette & Pinned Bar** | Click `Aa ▾` in the Editor strip to open the floating palette (`Esc` / outside click closes), or **Pin** it into a wrapping bar above the editor (`Aa` or **Unpin** removes it; persisted in `spectre_format_pinned`). Controls: heading selector, bold/italic/strikethrough/inline code/link, bullet/numbered/task lists, quote, code block, callout, horizontal rule, table insert/row/column actions, image picker, snippet insert menu, TOC, Rich toggle, and Format Document. |
| **Diff Blocks** | Fenced `diff` blocks render explicit line-level add/remove/hunk/context spans (`spectre-diff-*`) with red/green backgrounds in both preview and offline HTML export, independent of runtime highlight.js DOM tokens. |
| **Self-Contained Exports** | Markdown/DBML/Swagger HTML exports inline all CSS and rendered diagrams (Mermaid/PlantUML SVG) with no CDN dependencies; Swagger UI CSS/JS is inlined from bundled `swagger-ui-dist`. PDF export uses shared A4 print CSS with optional cover page. |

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
├── labs/                                  # Experimental scripts, dbdocs scraping utilities & ui-ux design exploration
├── scripts/
│   ├── build-viz-nowasm.mjs               # Deterministic Binaryen wasm2js Graphviz build
│   ├── check-bundle.mjs                   # Strict-CSP, sanitization & bundle-size gate
│   └── check-architecture.mjs             # Shared app / VS Code host / webview boundary gate
├── examples/                              # Canonical example projects, templates & QA fixtures
│   ├── projects/                          # Complete workspaces: sample, blank, api-spec, database-docs, adr
│   └── fixtures/path-and-scroll/          # Manual QA workspace for path resolution & diagram scrolling
├── public/
│   ├── favicon.svg & icon.png             # Brand icons
│   ├── syntax_example.js                  # Raw-file manifest for the default sample project
│   └── vendor/plantuml/                   # Offline TeaVM PlantUML + pure-JS Graphviz runtime (plantuml.js, viz-global-nowasm.js)
├── src/
│   ├── main.ts                            # App bootstrap & global stylesheet imports
│   ├── app.js                             # <app-root> workspace shell, layout/explorer state, commands, shortcuts & Tauri close guard
│   ├── assets/                            # Static brand images & framework SVGs
│   ├── components/                        # Shared Lit viewers & UI chrome (TypeScript-first):
│   │                                      # activity-rail (views, Split/Write/Read, theme/fullscreen, Preferences),
│   │                                      # workspace-sidebar, explorer-status-foot, outline-panel, format-toolbar,
│   │                                      # tab-bar is in features/editor; command-palette, workspace-search-panel,
│   │                                      # markdown-viewer, swagger-viewer, yaml-json-viewer, tool-bar (format glyph +
│   │                                      # Document/ERD switch), app-dialog
│   ├── context/workspace-context.ts       # @lit/context token for ProjectManager
│   ├── features/
│   │   ├── editor/                        # <code-editor>, EditorController, editor-tools.ts, <tab-bar> (Editor strip + palette)
│   │   ├── folder/                        # <folder-tree>, <folder-header> (Explorer strip + Projects popover + confirm)
│   │   ├── layout/                        # <workspace-layout> 1px split grid, tablet drawer & phone slide-over sheet
│   │   └── viewer/                        # <code-viewer> & ViewerController (scroll sync, rich copy, exports)
│   ├── infra/router.ts                    # URL hash router (#/<projectKey>/<filePath>)
│   ├── services/
│   │   ├── commands.ts                    # Command registry for Command Palette & menus
│   │   ├── settings.ts                    # Persisted writing preferences (spellcheck, fonts, hybrid, tables)
│   │   ├── platform.ts                    # Native Tauri save dialogs ↔ browser download fallback
│   │   ├── db.ts                          # IndexedDB wrapper (spec_studio_db v2)
│   │   ├── project-manager.ts             # Central RxJS workspace, templates, workspace edits & persistence
│   │   └── storage/                       # StorageProvider, runtime detection, IndexedDB & Tauri FS providers
│   ├── styles/                            # main.css, variables.css (Light/Dark HSL), syntax-tokens.css (GitHub Primer)
│   ├── types/                             # TypeScript domain interfaces & ambient module types
│   └── utils/                             # TS writing toolkit: markdown-render, markdown-format, markdown-toc,
│                                          # live-preview, outline, workspace-search, diagnostics, format-document,
│                                          # snippets, project-templates, symbol-refs, structured-document,
│                                          # plantuml-includes, svg-sanitizer, css-safety, remote-image-fetcher,
│                                          # clipboard, dialogs, toast, shell-icons, dbml-converter,
│                                          # diagram-processor, spec-resolver, file-exporter, ...
├── src-tauri/
│   ├── Cargo.toml & build.rs              # Tauri v2 Rust crate (tauri 2.13, fs, dialog, log, trash 5)
│   ├── tauri.conf.json                    # Window config (1280x820), bundle & devUrl (localhost:3000)
│   ├── capabilities/default.json          # Tauri window, print, dialog & scoped filesystem/watch permissions
│   ├── icons/                             # Desktop, Windows Store, macOS, iOS & Android icons
│   └── src/{main.rs, lib.rs}              # Tauri entrypoint & move_to_trash Rust command
├── tools/
│   ├── package.json                       # Shiki & js-yaml tooling dependencies
│   ├── fetch-grammars.mjs                 # Downloads PlantUML, Mermaid & DBML TextMate grammars
│   ├── sync-plantuml.mjs                  # Syncs @plantuml/core + builds viz-global-nowasm.js
│   ├── token-parity-test.mjs              # Shiki vs. CodeMirror token color parity test bench
│   ├── dbml-highlight-audit.mjs           # Line-by-line DBML TextMate vs. CodeMirror audit
│   └── syntaxes/                          # 27 TextMate grammars (1 DBML, 1 PlantUML, 25 Mermaid)
├── src-vsix/
│   ├── languages/                         # PlantUML & Mermaid language configurations
│   └── syntaxes/                          # DBML, PlantUML (jebbs), Mermaid TextMate grammars + Markdown injections
├── index.html                             # Vite HTML entry (<app-root>)
├── package.json                           # Frontend dependencies & Vite/Tauri scripts
├── tsconfig.json                          # TypeScript strict configuration (noEmit)
├── vite.config.js                         # Dev port (3000), BASE_URL support & Vite build config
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

# Run typecheck + tests + production build (includes CSP/size & architecture gates)
npm run check

# Run the build gates individually
npm run check:bundle
npm run check:architecture

# Regenerate public/vendor/plantuml/ from @plantuml/core (pure-JS Graphviz via wasm2js)
npm run sync:plantuml

# Launch the native Tauri v2 desktop app (starts Vite dev server automatically)
npm run tauri dev

# Build native desktop installers / binaries
npm run tauri build
```

> **Build Notes**: [`vite.config.js`](./vite.config.js) uses `process.env.BASE_URL || '/'`, runs the dev server strictly on `port: 3000` (auto-opening the browser unless `TAURI_ENV_PLATFORM` is set), targets `esnext`, and loads `/vendor/plantuml/plantuml.js` dynamically from `public/vendor/plantuml/` via a Vite-ignored dynamic import (no `new Function`). `npm run build` fails if preview/runtime artifacts contain WebAssembly APIs, `eval`/`new Function`, embedded `.wasm`, external diagram CDNs, or authored `innerHTML`/network sinks, or if CSPs reintroduce `'unsafe-eval'`/`'wasm-unsafe-eval'`, or if bundle sizes exceed their ceilings. The VS Code extension build (`src-vsix/`) runs the same gate on its host/webview output and contributes PlantUML (jebbs) + Mermaid TextMate grammars and Markdown code-block injections.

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
| **Markdown & Highlight** | [marked](https://marked.js.org/), `marked-footnote`, `markdown-it-emoji`, [DOMPurify](https://github.com/cure53/DOMPurify), [highlight.js](https://highlightjs.org/), `turndown` + GFM | `^12.0.1` / `^1.4.0` / `^3.1.0` / `^3.5.1` / `^11.11.1` / `^7.x` | Sanitized Markdown rendering, GitHub extras, table presets, HTML→Markdown paste & fenced code coloring |
| **Formatting & Validation** | `@codemirror/search`, `@codemirror/lint`, `yaml` | `^6.x` / `^6.x` / `^2.x` | In-file search/replace, diagnostics, comment-preserving YAML formatting |
| **OpenAPI / Swagger** | [swagger-ui-dist](https://swagger.io/tools/swagger-ui/) & [js-yaml](https://github.com/nodeca/js-yaml) | `^5.36.0` / `^4.1.0` | Multi-file `$ref` resolution & interactive API docs |
| **DBML Engine** | [`@dbml/core`](https://dbml.dbdiagram.io/) | `^8.3.0` | Multi-file DBML AST parsing for Docs & ERDs |
| **Diagram Engines** | [Mermaid](https://mermaid.js.org/), [PlantUML](https://plantuml.com/), [d3-zoom](https://d3js.org/d3-zoom) | `^11.15.0` / vendored / `^3.0.0` | Offline vector diagram rendering & interactive canvas pan/zoom (`d3-zoom` imported in `diagram-viewer.js`) |
| **Archive I/O** | [JSZip](https://stuk.github.io/jszip/) | `^3.10.1` | Browser project ZIP import and export |
| **Desktop Shell** | [Tauri v2](https://v2.tauri.app/) (`fs`, `dialog`, `trash`) | `^2.13.0` (Rust `2.13.0`) | Native disk access, recursive file watching & OS Trash deletion |
| **Build & Types** | [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [Binaryen](https://github.com/WebAssembly/binaryen) & [Terser](https://terser.org/) | `^8.4.4` / `^7.0.2` / `132.0.0` / `5.51.4` | Fast HMR dev server, static bundling, `wasm2js` Graphviz generation & strict CSP/size gates |
| **Testing** | [Vitest](https://vitest.dev/) & [jsdom](https://github.com/jsdom/jsdom) | `^5.1.2` / `^31.2.0` | Unit, sanitizer, remote-image-guard, pure-JS Graphviz & PlantUML engine smoke tests |

---

## 🚀 Automated CI/CD & Deployment

This repository uses three GitHub Actions workflows:

- **[`.github/workflows/ci.yml`](./.github/workflows/ci.yml)** — runs on pushes and pull requests: `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` across Ubuntu, Windows, and macOS, plus a `cargo check` job for the Tauri Rust crate on Ubuntu.
- **[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)** — continuously deploys the pure web app to **GitHub Pages** on every push to `main` or `master` (or manual `workflow_dispatch`): runs typecheck, tests, and `npm run build` with `BASE_URL=/${{ github.event.repository.name }}/`, then publishes `./dist`.
- **[`.github/workflows/release.yml`](./.github/workflows/release.yml)** — publishes a combined release when you push a `v*.*.*` tag (or trigger it manually from the Actions tab). It validates that `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and `src-vsix/package.json` share the same version, verifies the web build, attaches `spectre-web-<version>.zip` + SHA-256 checksum, builds/attaches the VS Code extension `spectre-<version>.vsix`, and builds/attaches native **Tauri v2** installers for Windows, Linux, macOS Intel, and macOS Apple Silicon to the same GitHub Release.

To cut a release, bump the version in `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` (and `src-tauri/Cargo.lock`), `src-vsix/package.json` (and `src-vsix/package-lock.json`), then push a matching tag such as `v0.1.0` or run the **Release** workflow manually.

```mermaid
flowchart LR
    A["Push to main / master"] --> B["CI checks<br/>typecheck • tests • build"]
    B --> C["Deploy workflow<br/>GitHub Pages (web app)"]

    D["Push v*.*.* tag<br/>or manual Release"] --> E["Validate versions<br/>package.json • tauri.conf.json • Cargo.toml • src-vsix"]
    E --> F["Verify & package web<br/>spectre-web.zip + SHA-256"]
    E --> G["Matrix Tauri builds<br/>Windows • Linux • macOS Intel • Apple Silicon"]
    E --> V["Build VS Code extension<br/>spectre-&lt;version&gt;.vsix"]
    F --> H["Draft GitHub Release"]
    G --> H
    V --> H
    H --> I["Publish release<br/>web bundle + VSIX + native installers"]

    classDef ci fill:#e0f2fe,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e
    classDef release fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d
    classDef output fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
    class A,B,D,E,F,G,V ci
    class H release
    class C,I output
```

---

## 📄 License

MIT License © 2026 [T.C. Lee (a-chhiong)](https://github.com/a-chhiong)
