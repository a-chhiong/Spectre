# Spectre Path & Scroll Test Template

This fixture reproduces the Windows-style relative asset paths and inline diagram scroll cases:

- Images with backslashes, CJK names, and parentheses: `diagrams\智慧票務平台_CI-網路拓撲(PRD).webp`
- Local Markdown cross-file links with backslashes: `infra\readme.md`
- Inline Mermaid and PlantUML blocks surrounded by long paragraphs for wheel/touch fling testing

> Open this folder in the Tauri app or the VS Code extension (**Spectre: Open Preview**). The Markdown host resolves the Windows-style paths to workspace files.

## Architecture Images

### PRD

![智慧票務平台 CI-網路拓撲 (PRD)](diagrams\智慧票務平台_CI-網路拓撲(PRD).webp)

### SIT

![智慧票務平台 CI-網路拓撲 (SIT)](diagrams\智慧票務平台_CI-網路拓撲(SIT).webp)

### UAT

![智慧票務平台 CI-網路拓撲 (UAT)](diagrams\智慧票務平台_CI-網路拓撲(UAT).webp)

Related document: [Infra README](infra\readme.md)

---

## Scroll Test — Mermaid

Keep the mouse wheel / one-finger fling over the diagram below; the document should continue scrolling naturally.

```mermaid
flowchart LR
  Client["Client"] --> Gateway["API Gateway"]
  Gateway --> Auth["Auth Service"]
  Gateway --> Lounge["Lounge Service"]
  Lounge --> DB[("PostgreSQL")]
  Lounge --> Cache[("Redis")]
  Auth --> IAM["IAM / SSO"]
```

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

---

## Scroll Test — PlantUML

```plantuml
@startuml
actor Guest
participant "Lounge Portal" as Portal
participant "Booking Service" as Booking
database "PostgreSQL" as DB

Guest -> Portal : Open lounge booking
Portal -> Booking : GET /availability
Booking -> DB : Query inventory
DB --> Booking : Availability
Booking --> Portal : JSON response
Portal --> Guest : Render schedule
@enduml
```

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

Filler paragraph — scroll over this text to compare with scrolling over the diagram. The document is intentionally long enough to have plenty of vertical overflow.

---

## Zoomed Diagram Scroll Test

1. Hover the Mermaid block and click **Fit to width** or zoom in.
2. Drag with the mouse to pan, and verify wheel scrolling still moves the page vertically when the diagram has no vertical overflow.
3. On a touch device, verify one-finger fling scrolls the document at every zoom level.

## End of fixture
