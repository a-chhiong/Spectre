# 💠 Spectre
> **Modern Web & Native Desktop Workspace for APIs, Schemas, Diagrams, and Documentation**  
> *Dual-Mode Persistence (Browser IndexedDB Sandbox + Tauri v2 Disk) • CodeMirror 6 IDE • OpenAPI / DBML / Markdown / Mermaid / PlantUML / HTML*

[![Deploy to GitHub Pages](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml/badge.svg)](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml)
[![Version: v0.3.10](https://img.shields.io/badge/version-v0.3.10-emerald.svg)](./package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

---

## 🌟 What is Spectre?

**Spectre** is a local-first workspace for authoring and previewing OpenAPI specifications, DBML schemas, Markdown documentation, Mermaid/PlantUML diagrams, YAML/JSON, and static HTML side by side. Built with **Lit 3**, **CodeMirror 6**, **RxJS**, and **Vite**, it ships as a **client-side web app** (IndexedDB sandbox) and a **Tauri v2 desktop app** with native disk access and live filesystem watching.

| Area | Capabilities |
| :--- | :--- |
| **Shell & workflow** | **46px activity rail** (Projects / Explorer / Search / Source Control, `Split` / `Write` / `Read`, theme, fullscreen, Preferences), aligned **32px pane strips**, filterable **Projects popover** with ZIP/folder import-export and mode-aware delete/close, **Document stats**, **`Aa` formatting palette** (pinnable), **1px splitters**, and a **≤720px single-pane phone shell**. Writing workflow includes Quick Open, Command Palette, inline Explorer Search, Focus Mode alias, in-viewer outlines (Markdown + DBML), scroll sync, and project templates. |
| **Storage** | **Web Sandbox**: IndexedDB (`spec_studio_db`) with opt-in default project/template creation, ZIP import/export, and folder upload. **Tauri Desktop**: native folder picker (including new-project save location), direct UTF-8 file I/O, 500ms debounced autosave, recursive file watching, mtime conflict resolution, unsaved-close guards, missing-folder relocation, OS Trash deletion, and non-intrusive GitHub Releases **update notices** (Tauri desktop only; the browser app has no update check/UI because it always loads the latest deployment). |
| **Preview engines** | **Markdown** (GFM alerts, tasks, footnotes, emoji, TOC, table presets, highlighting, sanitized Mermaid/PlantUML blocks, toolbar heading outline), **OpenAPI/Swagger** (multi-file `$ref` resolution + Swagger UI), **DBML** (multi-file Doc + ERD views with toolbar table outline, breadcrumbs, and theming), **Mermaid & offline PlantUML** (pure-JS Graphviz, includes/themes, pan/zoom/fit), **YAML/JSON** tree viewer, and **sandboxed HTML** iframe. |
| **Editor** | CodeMirror 6 with YAML/JSON/XML/HTML/Markdown/PlantUML/Mermaid/DBML support, hybrid rich Markdown, formatting/snippet/table/image/TOC tools, inline diagnostics, document formatting, `F12` / `Shift+F12` / `F2` navigation, and clickable `$ref`/include/link jumps. |
| **Source Control (Git)** | Integrated Quiet Rails Git workspace (`Ctrl/Cmd+Shift+G`) on **Tauri Desktop** and the **VS Code extension** via `GitProvider` (native allow-listed system `git`): Local Changes (hunk & line-level staging/discarding, binary preview, rename/mode/EOL & large-file guards), **3-pane `A \| B` + live `Output` Merge Conflict Resolver**, Commit Composer (Amend, Merge), SVG Commit Graph & Compare with a **Commit List Layout** toolbar toggle (**Horizontal**: list above details, **Vertical**: list beside details, persisted in `spectre_git_commit_list_layout`), Branches & Detached `HEAD`, Stashes, Tags, Safe Reset & Reflog, File History & Blame, and the detached **`Git Console & Activity`** window. The repository toolbar includes a first-layer **Accounts** button (active avatar/status dot) that opens the Accounts modal (account list, Account / Repositories tabs, **Update token…**, Enable Notifications, and a PAT-first **Add Account** form with a compact provider select, username and personal access token); access tokens are stored in the **OS keychain** on Tauri Desktop and **VS Code SecretStorage** in the extension — never `localStorage` or IndexedDB. In the **VS Code extension**, the **Spectre Git** tab embeds the same full shared Git workspace with its own sidebar for changes, branches, remotes, tags, and stashes alongside the graph/diff/commit/merge/focus surfaces. The **web browser app has no Git feature** — Browser Sandbox can’t read native `.git/` metadata, so the Source Control entry/commands are hidden and `.git/` folders remain untouched. |
| **Exports & security** | SVG, PNG, self-contained offline HTML, PDF (A4, optional cover), rich-text copy, and ZIP import/export; DOMPurify + allowlist SVG sanitization; strict CSP without `unsafe-eval` or `wasm-unsafe-eval`; fully offline diagram runtime. |

---

## 🏛️ Architecture & Data Flow

Spectre uses **Lit 3 Web Components** wired to a central **RxJS** `projectManager` singleton (provided via `@lit/context` in [`apps/web/src/app-root.ts`](./apps/web/src/app-root.ts)) and backed by a pluggable `StorageProvider` interface:

```mermaid
flowchart TB
    subgraph Shell ["1. Workspace Shell & Layout (apps/web/src/)"]
        App["app-root<br/>ContextProvider • Layout/Explorer State • Shortcuts • Tauri Close Guard"]
        Rail["activity-rail<br/>Explorer/Search/Source Control • Split/Write/Read • Theme • Preferences"]
        Layout["workspace-layout<br/>1px Splitters • Docked Tablet Sidebar • Phone Slide-Over Drawer"]
        Tree["workspace-sidebar • folder-header • folder-tree<br/>Projects Popover • Lock • CRUD • File Tree"]
        Editor["tab-bar & code-editor<br/>Tabs • Aa Palette/Pin • CodeMirror 6"]
        Status["workspace-status-bar<br/>Storage/Save • Branch • Update Notice • Ln/Col + Word Stats"]
        Overlays["command-palette • workspace-search-panel • app-dialog<br/>Quick Open • Inline Search • Conflict/Trash/Prompt Modals"]
    end

    subgraph Viewers ["2. Preview Routing & Viewers (packages/preview/)"]
        CodeViewer["code-viewer & ViewerController<br/>Extension Router • tool-bar (packages/ui) • Export Dispatch"]
        Engines["Viewers<br/>markdown-viewer • swagger-viewer • dbml-viewer (+ dbml-menu)<br/>diagram-viewer • html-viewer"]
        Utils["Utilities (packages/core/ + packages/preview/rendering/)<br/>spec-resolver • dbml-converter • diagram-processor • file-exporter"]
    end

    subgraph Core ["3. State, Routing & Storage Providers (packages/state/)"]
        PM["projectManager (packages/state/project-manager.ts)<br/>BehaviorSubjects • 500ms Debounced Saves • Conflict Detection"]
        Router["routerService (packages/state/router.ts)<br/>Hash Sync (#/projectKey/filePath)"]
        IDB["IndexedDBStorageProvider + dbService<br/>Browser Sandbox (spec_studio_db v2)"]
        TauriFS["TauriFSStorageProvider + apps/desktop<br/>plugin-fs • plugin-dialog • Recursive Watch • move_to_trash"]
    end

    App --> Rail
    App --> Layout
    App --> Status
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
    class App,Rail,Layout,Tree,Editor,Status,Overlays shell
    class CodeViewer,Engines,Utils viewers
    class PM,Router core
    class IDB,TauriFS provider
```

The shell components — `<activity-rail>` (Explorer / Search / Source Control, Split / Write / Read, Preferences), `<workspace-sidebar>` (strips + Files/Search/Projects slots), `<workspace-status-bar>` (unified 20px/24px footer: save state, branch, update notice, Ln/Col + word stats), `<tab-bar>` (tabs + `Aa` palette), `<format-toolbar>`, `<command-palette>`, `<workspace-search-panel>`, and `<tool-bar>` — are mounted in [`apps/web/src/app-root.ts`](./apps/web/src/app-root.ts), so every writing feature ships to both the browser and Tauri desktop targets.

### Workspace shell map

| Region | Component(s) | What lives there |
| :--- | :--- | :--- |
| **46px activity rail** | `<activity-rail>` | Spectre mark; Projects / Explorer / Search / Source Control buttons; icon-only `Split` / `Write` / `Read` view switch; fullscreen; theme; **Preferences** gear + popover (font size, line numbers, spellcheck, scroll sync; Tauri desktop adds Updates) |
| **Explorer strip** | `<folder-header>` inside `<workspace-sidebar>` | Project switcher + 248px Projects popover (New, Load/Open folder, Import ZIP, Export ZIP, mode-aware Delete/Close + filter + keyboard list + confirm dialog), New file / New folder (when unlocked and Files view), lock toggle |
| **Explorer body** | `<folder-tree>`, `<workspace-search-panel>` | Files tree (dirty dots, active accent bar), inline workspace Search (`Aa` / `ab` / `.*` + results) |
| **Unified status footer** | `<workspace-status-bar>` (shell bottom, 20px desktop / 24px phone) | Icon-only `Sandbox` / `Disk` mode + save state, click to save / `Resolve` / `Relocate`, Git branch / `HEAD` chip, Tauri-desktop-only update chip (`Spectre vX.Y.Z` → release page; hidden on web), `Ln/Col` + Word stats popover (moved from tab bar); no drawer footer |
| **Editor strip** | `<tab-bar>` | Tabs with overflow scroll/fades, drag reorder, context menu, `Aa ▾` formatting palette + Pinned formatting bar |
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
| **Layout & Breakpoint** | Desktop (`>= 1024px`) uses the Quiet Rails 46px rail + aligned 32px pane strips; Explorer clamps to `160px`–`450px` and Editor/Preview to `10%`–`90%` via 1px splitters (persisted in `spectre_explorer_width` / `spectre_split_ratio`). Tablet (`721–1023px`) keeps the 46px rail, docks the Explorer sidebar like desktop (`treeVisible` open by default, persisted), and stacks Editor/Preview vertically in the remaining space. Phone (`<= 720px`) is a single-pane shell: top-bar rail, Write/Read only, Explorer slide-over drawer, bottom-sheet formatting palette, and 24px footer. |
| **Local Persistence & URLs** | Stores `spec_studio_theme` (`light` / `dark`), `spec_studio_linenumbers`, `spec_studio_current_project`, `spectre_layout` (`split` / `editor` / `preview`), `spectre_explorer_view` (`files` / `search` / `projects` / `git`), `spectre_explorer_open`, `spectre_explorer_width`, `spectre_split_ratio`, and `spectre_format_pinned`, and syncs active state into `#/<projectKey>/<filePath>` via `history.replaceState`. |
| **Supported Preview Formats** | `.md` / `.markdown`, `.yaml` / `.yml` / `.json` (OpenAPI/Swagger specs + fragments → Swagger UI; conventional YAML/JSON → structured tree viewer), `.dbml`, `.mmd` / `.mermaid`, `.puml` / `.plantuml` / `.pu` / `.wsd` / `.iuml`, and `.html` / `.htm` (plus editor highlighting for `.xml` / `.svg` / `.xsd` / `.wsdl`). |
| **Export Pipeline** | **Diagrams & DBML ERD**: `Export SVG`, `Export PNG`, `Export PDF`. **Markdown, DBML Doc, Swagger & HTML**: self-contained offline `Export HTML` (inline CSS/SVG, inlined Swagger UI assets), `Export PDF`, and `Export PDF (cover page)` with A4 `@page` rules and break-avoidance for tables/code/diagrams. Offline remote-image embedding is guarded: http(s) only, no credentials, loopback/private/link-local hosts blocked, image content-type allowlist, 10 MiB per-image / 25 MiB total / 100-image caps, timeout, and bounded concurrency. Tauri uses native Save dialogs; web uses downloads. Also **Copy preview as rich text** (`text/html` + `text/plain`), **Copy preview as Markdown** (raw generated Markdown for DBML previews), and **Export / Import ZIP** in both Web and Tauri modes. |
| **Writing Preferences** | Persisted in localStorage: `spectre_spellcheck` (default on), `spectre_hybrid_markdown` (hybrid rich Markdown mode, toggled from the formatting palette `Rich` action), `spectre_scroll_sync` (default on), `spectre_font_size` (`11–22px`, default `14`), `spectre_table_style` (`unified` / `github` / `striped` / `bordered` / `minimal`), `spectre_mermaid_light_theme` / `spectre_mermaid_dark_theme` (`spectre` / `neutral` / `default` / `base` / `forest` / `dark`), `spectre_mermaid_fit` (`fit` / `actual` / `stretch`), `spectre_plantuml_max_svg_size` (default `8192`, `0` disables), and `spectre_format_pinned` (format bar pinned). Preview Style controls (tint, table style, Mermaid themes/fit) live in the preview strip’s style popover and Command Palette. The **Preferences** rail popover owns Editor settings (font size stepper, line numbers, spellcheck, scroll sync); Tauri desktop adds the Updates release-notice section and footer update chip (both absent in the browser app). **Document stats** (words/chars/lines) opens from the footer words chip, and storage/save + cursor state live in `<workspace-status-bar>`. |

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
├── apps/
│   ├── web/                       # Web & desktop app: index.html, vite.config.ts, src/
│   │   └── src/
│   │       ├── main.ts, app-root.ts, workspace-context.ts
│   │       ├── layout/            # activity-rail, command-palette, workspace-layout, workspace-sidebar, workspace-status-bar
│   │       ├── explorer/          # folder-header, folder-tree, project-manager-view, workspace-search-panel
│   │       └── editor/            # CodeMirror 6 editor, controller, tools, format-toolbar, highlight-handler, live-preview, tab-bar
│   ├── desktop/                   # Flat Tauri v2 native wrapper around apps/web/dist
│   │   └── Cargo.toml, tauri.conf.json, build.rs, capabilities/, icons/, src/
│   └── vscode/                    # VS Code extension wrapping packages/preview: src/host/ + src/webview/ + grammars/languages/media
│
├── packages/                      # Shared across Web/Desktop & VS Code (3-layer DAG, no src/ nesting)
│   ├── core/                      # [Domain] Pure rules, parsers, types & starter manifest
│   │   ├── data/                  # Default project manifest (syntax_example.js)
│   │   ├── dbml/                  # DBML parser / converter
│   │   ├── diagrams/              # PlantUML include resolution
│   │   ├── markdown/              # Rendering, formatting, TOC, diagnostics
│   │   ├── openapi/               # $ref resolver & structured YAML/JSON document model
│   │   ├── shared/                # CSS safety, diff block plugin, image data helpers
│   │   ├── types/                 # Shared TypeScript interfaces & ambient declarations
│   │   └── workspace/             # Path utils, outline, search, snippets, symbol refs, templates, images
│   ├── state/                     # [Application] State, routing, settings, commands & storage adapters
│   │   ├── router.ts, project-manager.ts, commands.ts, settings.ts, db.ts, platform.ts, remote-image-fetcher.ts
│   │   └── storage/               # StorageProvider interface, runtime detection, IndexedDB & Tauri FS providers
│   ├── ui/                        # [Presentation] Shared UI kit, styles, icons & public assets
│   │   ├── app-dialog.ts, tool-bar.ts, clipboard.ts, dialog.ts, dom-safe.ts, file-icons.ts, hljs-core.ts, shell-icons.ts, toast.ts
│   │   ├── styles/                # main.css, syntax-tokens.css, variables.css
│   │   └── public/                # Shared static assets: icon.png, vendor/plantuml/
│   └── preview/                   # [Presentation] All format viewers & diagram/export rendering
│       ├── code-viewer.ts, code-viewer.css, viewer-controller.ts
│       ├── viewers/               # markdown, swagger, dbml (+ dbml-menu), diagram, html, yaml-json
│       └── rendering/             # diagram-processor, file-exporter, svg-sanitizer
│
├── tools/                         # Shiki/token parity, grammar tooling & sync-plantuml.mjs
├── scripts/                       # Vite preset (vite-preset.mjs), build, CSP/bundle & 3-layer architecture gates
├── examples/                      # Canonical merged default project
├── tests/                         # Vitest unit tests
├── docs/, labs/, icon/, .github/
├── package.json                   # Root orchestration scripts (web/desktop/vscode/tauri)
├── tsconfig.json                  # Strict TS config for packages/*, apps/web, tests
└── vitest.config.ts               # Root Vitest config
```

---

## 🛠️ Quick Start & Local Development

### Prerequisites
* **Node.js** (GitHub Actions CI uses **Node.js 22 LTS**; **v22.12+** required) and **npm**
* **Rust & Cargo** (`rust-version = "1.92"` in [`apps/desktop/Cargo.toml`](./apps/desktop/Cargo.toml)) + platform Tauri prerequisites — *only required for native desktop builds*

### Web App & Tauri Desktop
```bash
# Install dependencies
npm install

# Start Vite development server (http://localhost:3000, strictPort: true)
npm run dev

# Build optimized production static bundle into apps/web/dist/
npm run build

# Preview the production bundle locally
npm run preview

# Run TypeScript typechecking
npm run typecheck

# Run unit tests (Vitest)
npm test

# Run typecheck + tests + production build (includes CSP/size & architecture gates)
npm run check

# Run full verification across web, VS Code extension, and Tauri Rust crate
npm run check:all

# Run the VS Code extension and Tauri checks individually
npm run typecheck:vsix
npm run test:vsix
npm run build:vsix
npm run tauri:check

# Run the build gates individually
npm run check:bundle
npm run check:architecture

# Regenerate packages/ui/public/vendor/plantuml/ from @plantuml/core (pure-JS Graphviz via wasm2js)
npm run sync:plantuml

# Launch the native Tauri v2 desktop app (starts Vite dev server automatically)
npm run tauri dev

# Build native desktop installers / binaries
npm run tauri build
```

> **Build Notes**: [`apps/web/vite.config.ts`](./apps/web/vite.config.ts) delegates to the shared preset in [`scripts/vite-preset.mjs`](./scripts/vite-preset.mjs), uses `process.env.BASE_URL || '/'`, runs the dev server strictly on `port: 3000` (auto-opening the browser unless `TAURI_ENV_PLATFORM` is set), targets `esnext`, and loads `/vendor/plantuml/plantuml.js` dynamically from `packages/ui/public/vendor/plantuml/` via a Vite-ignored dynamic import (no `new Function`). `npm run build` fails if preview/runtime artifacts contain WebAssembly APIs, `eval`/`new Function`, embedded `.wasm`, external diagram CDNs, or authored `innerHTML`/network sinks, or if CSPs reintroduce `'unsafe-eval'`/`'wasm-unsafe-eval'`, or if bundle sizes exceed their ceilings. The VS Code extension build (`apps/vscode/`) runs the same gate on its host/webview output and contributes PlantUML (jebbs) + Mermaid TextMate grammars and Markdown code-block injections.

### Syntax Parity & Icon Tooling
```bash
# Audit CodeMirror vs. Shiki TextMate token parity (tools/)
cd tools
npm install
npm run test:tokens
node dbml-highlight-audit.mjs

# Refresh TextMate grammars in tools/syntaxes/
node fetch-grammars.mjs

# Regenerate packages/ui/public/icon.png (1024x1024) from icon/icon.svg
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
| **Diagram Engines** | [Mermaid](https://mermaid.js.org/), [PlantUML](https://plantuml.com/), [d3-zoom](https://d3js.org/d3-zoom) | `^11.15.0` / vendored / `^3.0.0` | Offline vector diagram rendering & interactive canvas pan/zoom (`d3-zoom` imported in `diagram-viewer.ts`) |
| **Archive I/O** | [JSZip](https://stuk.github.io/jszip/) | `^3.10.1` | Browser project ZIP import and export |
| **Desktop Shell** | [Tauri v2](https://v2.tauri.app/) (`fs`, `dialog`, `trash`) | `^2.13.0` (Rust `2.13.0`) | Native disk access, recursive file watching & OS Trash deletion |
| **Build & Types** | [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [Binaryen](https://github.com/WebAssembly/binaryen) & [Terser](https://terser.org/) | `^8.4.4` / `^7.0.2` / `132.0.0` / `5.51.4` | Fast HMR dev server, static bundling, `wasm2js` Graphviz generation & strict CSP/size gates |
| **Testing** | [Vitest](https://vitest.dev/) & [jsdom](https://github.com/jsdom/jsdom) | `^5.1.2` / `^31.2.0` | Unit, sanitizer, remote-image-guard, pure-JS Graphviz & PlantUML engine smoke tests |

---

## 🚀 Automated CI/CD & Deployment

This repository uses three GitHub Actions workflows:

- **[`.github/workflows/ci.yml`](./.github/workflows/ci.yml)** — runs on pushes and pull requests: `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` across Ubuntu and Windows, plus a `cargo check` job for the Tauri Rust crate on Ubuntu.
- **[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)** — continuously deploys the pure web app to **GitHub Pages** on every push to `main` or `master` (or manual `workflow_dispatch`): runs typecheck, tests, and `npm run build` with `BASE_URL=/${{ github.event.repository.name }}/`, then publishes `apps/web/dist`.
- **[`.github/workflows/release.yml`](./.github/workflows/release.yml)** — publishes a combined release when you push a `v*.*.*` tag (or trigger it manually from the Actions tab). It validates that `package.json`, `apps/desktop/tauri.conf.json`, `apps/desktop/Cargo.toml`, and `apps/vscode/package.json` share the same version, verifies the web build, attaches `spectre-web-<version>.zip` + SHA-256 checksum, builds/attaches the VS Code extension `spectre-<version>.vsix`, and builds/attaches native **Tauri v2** installers for Windows, Linux, and macOS (Universal) to the same GitHub Release, plus a Windows **portable ZIP** (`Spectre_<version>_windows-x64-portable.zip`) containing a standalone `Spectre.exe` that can be extracted and run from any folder without installation. The Windows NSIS installer uses the vendored `apps/desktop/nsis/installer.nsi` template so NSIS upgrades install in place instead of showing the stock "Already Installed / uninstall before installing" page (legacy WiX/MSI migrations still get the stock prompt).

To cut a release, bump the version in `package.json`, `apps/desktop/tauri.conf.json`, `apps/desktop/Cargo.toml` (and `apps/desktop/Cargo.lock`), `apps/vscode/package.json` (and `apps/vscode/package-lock.json`), then push a matching tag such as `v0.1.0` or run the **Release** workflow manually.

```mermaid
flowchart LR
    A["Push to main / master"] --> B["CI checks<br/>typecheck • tests • build"]
    B --> C["Deploy workflow<br/>GitHub Pages (web app)"]

    D["Push v*.*.* tag<br/>or manual Release"] --> E["Validate versions<br/>package.json • tauri.conf.json • Cargo.toml • apps/vscode"]
    E --> F["Verify & package web<br/>spectre-web.zip + SHA-256"]
    E --> G["Matrix Tauri builds<br/>Windows • Linux • macOS Universal"]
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
