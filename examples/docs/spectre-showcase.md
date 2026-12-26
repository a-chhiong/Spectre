# Spectre Markdown & Diagram Showcase

Open this document in **Spectre** (Web, Tauri Desktop, or VS Code **Spectre: Open Preview**) to verify offline **PlantUML** rendering (pure-JS Graphviz, `!theme`, local `!include` / `!includesub`, CJK paths, Shadow DOM isolation, error cards), **Mermaid** diagrams, and **GitHub Markdown extras** (Alerts, Task Lists, Footnotes, Emoji, Diff blocks, responsive wide tables, and scroll/zoom ergonomics).

[TOC]

---

## 1. Sequence Diagram (`plantuml` + Hyperlinks + UTF-8)

```plantuml
@startuml
title Spectre Preview Hydration Flow
autonumber

actor Author
participant "Markdown Parser" as Md
participant "Diagram Processor" as Proc
participant "Sanitizer" as San

Author -> Md : Edit Markdown (UTF-8: 你好 / 🚀)
Md --> Proc : Emit placeholder <div>
Proc -> San : Render SVG offline
San --> Proc : Sanitized inline <svg>
note right of Proc
  Rendered completely offline under Strict CSP.
  [[https://plantuml.com PlantUML Docs]]
end note
@enduml
```

---

## 2. Graphviz Class Diagram (`puml` Alias)

Exercises pure-JS Graphviz layout (`viz-global-nowasm.js`) with zero WebAssembly.

```puml
@startuml
interface RenderJob {
  +el: HTMLElement
  +key: string
  +source: string
  +includes: Record<string, string>
}

class DiagramProcessor {
  -cache: Map<string, string>
  +renderAll(root: HTMLElement): Promise<void>
}

class SvgSanitizer {
  +sanitizeAndMount(stage: HTMLElement, svg: string): void
}

DiagramProcessor --> RenderJob : schedules
DiagramProcessor --> SvgSanitizer : mounts output
@enduml
```

---

## 3. Omitted `@startuml` / `@enduml`

Verifies implicit diagram wrapping when `@startuml` and `@enduml` are omitted.

```plantuml
Alice -> Bob : Hello without @startuml
Bob --> Alice : Rendered seamlessly!
```

---

## 4. Offline `!theme` Support

Explicit `!theme` directives take precedence over default light/dark theme selection.

```plantuml
@startuml
!theme cerulean-outline

start
:Parse Markdown fence;
if (Cache hit?) then (yes)
  :Mount cached SVG;
else (no)
  :Render offline with PlantUML;
  :Sanitize & mount SVG;
endif
stop
@enduml
```

---

## 5. Local `!include` (Standard & CJK Folder Paths)

### Includes `../diagrams/shared/actors.puml`

```plantuml
@startuml
!include ../diagrams/shared/actors.puml

Buyer -> Gateway : Open order #ORD-2026-8842
Gateway -> Ticketing : Fetch ticket & pickup pass
Ticketing -> DB : SELECT * FROM booking.tickets
DB --> Ticketing : TKT-9017-A
Ticketing --> Gateway : Digital pass payload
Gateway --> Buyer : Render order-confirmation.html
@enduml
```

### Includes `../diagrams/測試/deployment.puml` (CJK Folder Name)

```plantuml
!include ../diagrams/測試/deployment.puml
```

---

## 6. Local `!includesub` (`puml`)

Includes only the `!startsub ACTORS` and `!startsub FOOTER` sections from `../diagrams/shared/actors.puml`.

```puml
@startuml
!includesub ../diagrams/shared/actors.puml!ACTORS

Buyer -> Gateway : Toggle Light / Dark theme
Gateway -> Ticketing : Re-render with theme tokens
Ticketing --> Buyer : Theme-matched vector SVG

!includesub ../diagrams/shared/actors.puml!FOOTER
@enduml
```

---

## 7. Style & Gradient Isolation

Two diagrams on the same page with distinct `skinparam` palettes never bleed styles into each other or into the host document.

```plantuml
@startuml
skinparam backgroundColor #FFF8E7
skinparam component {
  BackgroundColor #FFE082/#FFB300
  BorderColor #E65100
}
[Commerce API] --> [Order Service]
@enduml
```

```plantuml
@startuml
skinparam backgroundColor #E8F5E9
skinparam component {
  BackgroundColor #A5D6A7/#43A047
  BorderColor #1B5E20
}
[Ticketing Worker] --> [PostgreSQL]
@enduml
```

---

## 8. Intentional PlantUML Syntax Error Card

Malformed PlantUML renders an isolated, accessible error card without breaking neighboring diagrams.

```plantuml
@startuml
this is not valid plantuml syntax -> -> ???
@enduml
```

---

## 9. GitHub Alerts

> [!NOTE]
> Useful context that readers should notice even while skimming documentation.

> [!TIP]
> Helpful advice for working productively in Spectre:
> - Supports nested lists, `inline code`, and **formatting** completely offline :bulb:
> - Adapts borders and inline SVG icons cleanly across Light and Dark themes.

> [!IMPORTANT]
> Keep relative `$ref`, `use * from`, and `!include` paths inside the workspace boundary[^1].

> [!WARNING]
> Editing `data/settings.yaml` changes runtime configuration; validate limits before promoting to PRD.

> [!CAUTION]
> Always verify destructive migrations against SIT and UAT before executing them on Production.

> Standard blockquotes without a `[!TYPE]` tag continue to render as ordinary blockquotes.

---

## 10. GitHub Task Lists

Unordered and nested task lists:

- [x] Unify `examples/` around Spectre Commerce & Smart Ticketing :rocket:
- [x] Keep monolithic `ecommerce.dbml` alongside distributed `ticketing/` DBML :+1:
  - [ ] Export the API overview to offline HTML and review print pagination

Ordered task list:

1. [x] Build web, desktop, and VS Code bundles under Strict CSP :tada:
2. [ ] Verify `docs/infra-topology.md` Windows backslash paths in VS Code

---

## 11. Emoji, Footnotes, Diff Blocks & Responsive Wide Table

GitHub `:shortcode:` syntax expands inline (:rocket:, :sparkles:, :+1:, :checkered_flag:, :warning:), while ASCII emoticons like :) or :/ and URLs such as https://plantuml.com stay untouched[^spectre].

```diff
- !include http://localhost:8080/plantuml/svg/...
+ ```plantuml (100% offline pure-JS Graphviz inside Spectre)
```

### Spectre Capability Matrix (Wide, Aligned & Rich Cells)

This 9-column table exercises the local horizontal scroll frame, sticky first column, mixed column alignment, inline code, **bold**, *italic*, ~~strikethrough~~, [links](https://github.com/a-chhiong/Spectre), `:emoji:`, footnotes[^matrix], `<br>` line breaks, and escaped pipes (`a \| b`):

| Capability | Trigger / Syntax | Engine | Theme Controls | Offline | Web / Tauri | VS Code | Export | Notes |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Markdown** | `.md` / `.markdown` | `marked` + DOMPurify | Light / Dark / Tint | :white_check_mark: | :white_check_mark: | :white_check_mark: | HTML / PDF | Alerts, tasks, footnotes, TOC, emoji |
| **OpenAPI / Swagger** | `openapi.yaml` / `.json` | Swagger UI + `$ref` resolver | Light / Dark | :white_check_mark: | :white_check_mark: | :white_check_mark: | HTML / PDF | YAML + JSON coexisting specs & MD `$ref` |
| **DBML** | `.dbml` + `use * from` | `@dbml/core` | Theme-matched ERD | :white_check_mark: | :white_check_mark: | :white_check_mark: | SVG / PNG / HTML / PDF | Monolithic & distributed coexistence |
| **PlantUML** | `plantuml` / `puml` / `.puml` | Pure-JS Graphviz (`wasm2js`) | `!theme`, auto dark | :white_check_mark: | :white_check_mark: | :white_check_mark: | SVG / PNG / PDF | Local `!include` / `!includesub`, CJK paths |
| **Mermaid** | `mermaid` / `.mmd` | Bundled Mermaid 11 | Theme presets | :white_check_mark: | :white_check_mark: | :white_check_mark: | SVG / PNG / PDF | Flow, sequence, state, gantt, pie, ERD |
| **YAML / JSON Tree** | Plain `.yaml` / `.json` | Structured viewer | Light / Dark | :white_check_mark: | :white_check_mark: | :white_check_mark: | Copy / Raw | Non-OpenAPI configs & payloads |
| **Static HTML** | `.html` / `.htm` | Sandboxed `iframe` | `prefers-color-scheme` | :white_check_mark: | :white_check_mark: | :white_check_mark: | HTML / Print | Zero JS execution; pure-CSS interactivity |
| **Responsive tables** | GFM pipe tables<br>> 4 columns = wide | Table wrapper | Inherits theme | :white_check_mark: | :white_check_mark: | :white_check_mark: | Full-width print | Escaped pipe: `a \| b`; sticky first col |

---

## 12. Inline Mermaid Diagrams & Scroll Ergonomics

When scrolling through long engineering specifications with the mouse wheel or touch fling, the document should glide smoothly right across embedded Mermaid and PlantUML diagrams without trapping scroll momentum.

```mermaid
flowchart LR
  A["Markdown Source"] --> B{"Fence Type"}
  B -->|plantuml| C["PlantUML Engine"]
  B -->|mermaid| D["Mermaid Engine"]
  C --> E["Sanitized SVG"]
  D --> E
  E --> F["Live Preview / Offline HTML"]
```

```mermaid
sequenceDiagram
  participant Author
  participant Editor
  participant Preview
  participant Exporter
  Author->>Editor: Update docs/spectre-showcase.md
  Editor->>Preview: Debounced render
  Preview-->>Author: Crisp SVG diagrams
  Author->>Exporter: Export Offline HTML
  Exporter-->>Author: Self-contained .html
```

```mermaid
stateDiagram-v2
  [*] --> Idle
  Idle --> Rendering: Document edited
  Rendering --> Ready: Sanitized SVG mounted
  Ready --> Rendering: Theme or zoom changed
  Ready --> [*]
```

```mermaid
%%{init: {'gantt': {'useWidth': 900}}}%%
gantt
  title Release Verification Pipeline
  dateFormat YYYY-MM-DD
  axisFormat %b %d
  todayMarker off
  section Authoring
  Update specs & DBML :a1, 2026-12-20, 2d
  section Verification
  Run unit & UI tests :a2, after a1, 2d
  section Release
  Build Web, VSIX & Tauri :a3, after a2, 1d
```

```mermaid
pie title Example Formats in Spectre
  "OpenAPI (YAML + JSON)" : 2
  "DBML (Monolith + Distributed)" : 2
  "Markdown Docs" : 7
  "Diagrams (Mermaid + PlantUML + WebP)" : 10
  "Data & HTML" : 3
```

---

## 13. Intentional Mermaid Syntax Error

Malformed Mermaid renders cleanly as an inline error card without disrupting any other section on the page.

```mermaid
graph TD
  A --> B
  this is not valid mermaid syntax ???
```

---

## 14. Zoomed Diagram & Long-Document Scroll Check

To verify diagram pan/zoom ergonomics across desktop trackpads, mouse wheels, and touchscreens:

1. Hover any Mermaid or PlantUML diagram above and click **Fit to width** or zoom in.
2. Drag inside the diagram viewport to pan horizontally across wide diagrams.
3. Scroll vertically with the mouse wheel or one-finger touch fling over both prose and diagrams — when a diagram has no internal vertical overflow, scrolling continues smoothly down the document without snagging.

[^1]: Relative workspace path checks protect both the Tauri desktop app and VS Code extension from traversing outside the active project folder.
[^spectre]: Footnotes support multi-line text and `inline code`, jumping cleanly between bottom definitions and their inline references via back-reference links.
[^matrix]: This cell intentionally combines **bold**, *italic*, ~~strikethrough~~, `inline code`, [links](https://github.com/a-chhiong/Spectre), :rocket:, and escaped pipes to exercise rich inline Markdown inside wide tables.
