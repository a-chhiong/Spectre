# Spectre · Workspace Chrome Exploration

> Status: **static design exploration** (Dec 20, 2026). Nothing in `src/` is wired to these files yet.

Artifacts here:

| File | What it is |
| :--- | :--- |
| [`concepts.html`](./concepts.html) | Visual concept board: current shell vs. three directions, migration map, and what to borrow / avoid from Figma. |
| [`index.html`](./index.html) | Clickable **Quiet Rails** prototype (light/dark, layouts, tabs, previews, formatting palette, splitters). |
| `prototype.css` / `prototype.js` | Shared assets for `index.html`. Vanilla JS, no dependencies, no build step. |
| [`git/`](./git/) | **Spectre × Git** prototype (v7): Source Control rail view, Repository sidebar with an action-only strip, nested Unstaged / Staged changed-file trees (Local Changes), and one unified sidebar search box (Local Changes filters changed files; All Commits searches commits with a compact message/author/path/diff-content + repository/current-branch options menu); Accounts row in the Repository menu; flat unified Local Changes / All Commits strips; simplified Fork-like hunk surface (no sign gutter, flat borderless headers repeated per split pane, accent hover/focus highlight border + pinned Stage/Unstage + Discard… pill with inline confirm), draggable Unstaged / Staged sidebar splitter, Fork-style diff controls (unified/Split diff with word-level intra-line highlights, whitespace, wrap, context ±, entire file), horizontal/vertical commit layouts with Commit / Changes details tabs (no duplicate File Tree tab), Ctrl/⌘+Click two-commit quick compare with combined range tree and base→target diff, detached commit window, hunk staging, rendered visual diffs, stash, conflict flow. **v7** adds Fork-parity **Fetch / Pull / Push / Save stash / New tag dialogs** with live command previews, Stash dropdown (Recent Stashes · Save Snapshot…), real stash save/restore incl. untracked files, tag → Push all tags, Force push with lease + diverged rejection flow, and an **interactive rebase deep dive** (live replay plan, reword/edit/squash/fixup/drop/reorder, validation, autosquash, resulting-history preview, conflict/edit paused banner with Continue/Skip/Abort, graph rewrite, Undo via ORIG_HEAD, Pull with rebase). See [`git/README.md`](./git/README.md). |
| `icon.png` | Copy of `public/icon.png` so the prototype folder is portable. |

Open either HTML file directly in a browser, or let the dev server serve it (`http://localhost:3000/labs/ui-ux/`). Append `?theme=dark` to start in dark mode.

---

## 1. What’s actually wrong with the current chrome?

The three-column model is **not** the problem. The problem is that horizontal chrome is repeated around it and several controls are detached from what they affect.

At the Tauri default window size (`1280 × 820`):

| Layer | Current | Quiet Rails |
| :--- | :--- | :--- |
| Global top header | `38px` (`app-header`: brand, 3 panel toggles, fullscreen, theme, menu) | **removed** — 46px activity rail instead |
| Global bottom footer | `22px` (`app-footer`: project, lock, stats, A−/A+, spellcheck, save state, version) | **removed** — storage status lives under Explorer; writing prefs live in a popover |
| Explorer top | `30px` tabs (`Files / Outline`) + `30px` `folder-header` = **60px** | **32px** explorer strip (project switcher + new file/folder + lock) |
| Editor top | `30px` `tab-bar` + `30px` `format-toolbar` = **60px** | **32px** editor strip (tabs + word count + `Aa`); formatting floats in or pins on demand |
| Preview top | `30px` `tool-bar` | **32px** preview strip (format glyph + filename left; contextual actions right; redundant text format chip removed) |
| Splitter visual weight | `4px` solid gray bars | `1px` hairlines with an `8px` hit area |

Consequences at `1280 × 820`:

- Content in Explorer / Preview starts **68px** from the top; editor content starts **98px** from the top when the Markdown format bar is visible.
- Editor viewport height is **700px** with the format bar, **730px** without it.
- Quiet Rails starts every pane at **32px** and gives the editor **788px** of height: **+58px** vs. no-format-bar and **+88px** (+12.6%) vs. format-bar-active, before any pinning.
- The top edge shows up to **four unrelated horizontal rows** (header → sidebar tabs / editor tabs / preview bar → folder header / format bar), each with its own padding and visual language.
- Brand + panel toggles consume a full-width band even though panel toggles are naturally about panes, and project/status/save state are split between header, sidebar header, and footer.

The user pain — “the top header wastes real estate” — is real, but deleting the header alone only recovers 38px. The bigger win is **removing the header + footer and collapsing duplicated column strips into one shared 32px rhythm**.

---

## 2. Four directions considered

### 01 · Current: Three-column stack (baseline)

Conventional and discoverable. Icon buttons in the header are always visible and nothing is hidden behind new UI. However, chrome stacks up and competes with content. Keep the three-column model; remove the wrapper bands.

### 02 · Quiet Rails (recommended)

```
┌────┬──────────────────────┬──────────────────────────┬──────────────────────────┐
│ 46 │ Explorer strip  32px │ Editor strip       32px  │ Preview strip      32px  │
│ px │ ▾ Spectre Sample  +  │ [desc.md] [openapi] Aa▾  │ M↓ desc.md  ⚙ ⧉ ↑      │
│    ├──────────────────────┼──────────────────────────┼──────────────────────────┤
│ ▤  │ ▾ openapi            │ 1  # Spectre API         │ Spectre API  1.0.0 OAS   │
│ ⌕  │   openapi.yaml   ●   │ 2                        │ A focused example API…   │
│ ☰  │ ▾ markdown           │ 3  A focused example…    │ ┌ Note ────────────────┐ │
│    │   description.md     │ 4  OpenAPI specifications│ │ Everything runs…     │ │
│    │   guide.md           │    ┌──────────────────┐  │ └──────────────────────┘ │
│    │ …                    │    │ Aa ▾ formatting… │  │ Overview                 │
│ ◫  │                      │    └──────────────────┘  │ ┌ table ───────────────┐ │
│ ⛶  │                      │                          │ │ /users  GET  List…   │ │
│ ☾  │                      │                          │                          │
│ ⚙• │ ● Sandbox · Saved    │                          │                          │
└────┴──────────────────────┴──────────────────────────┴──────────────────────────┘
```

- **46px activity rail** (full height): static Spectre mark; Explorer, Search, Outline; then at the bottom a three-segment **view switch** (Split / Write / Read icons — active segment = current state), fullscreen, theme, and the plain **Preferences gear** (no badge/dot overlay).
- **One 32px strip per pane**, all aligned:
  - Explorer: project switcher + new file/folder + lock. Rail selects Files / Search / Outline, so the old `Files | Outline` tab row disappears.
  - Editor: open tabs left; word-count chip + `Aa ▾` right. Word-count chip opens a **Document stats** popover (words / chars / lines only). Writing preferences live in the Preferences gear.
  - Preview: format glyph + filename left; contextual groups (YAML filter / DBML Doc-ERD / diagram zoom) + style, copy, export right. The old `MARKDOWN` / `OPENAPI` text pill is removed — it repeated the format glyph. The glyph keeps a tooltip + `aria-label`. Preview styling stays here.
- **Formatting palette** floats under the `Aa ▾` disclosure in the editor, overlays only a few lines while open, closes on outside click / Esc. The trigger is always visible and stateful: chevron, accent wash while open, updated tooltip, `aria-expanded` for the palette and `aria-pressed` for the pinned bar. `Pin` turns it into an inline wrapping bar above the editor; clicking `Aa` again or `Unpin` removes it. **Pinning is a preference for people who want persistent access, not a discoverability fallback.** This entry is tagged **N** — existing format commands keep working without it.
- **View switch** (rail bottom) is an icon-only, three-segment control. No text caption, no popover:
  - `Split` = Editor + Preview · `Write` = Editor only · `Read` = Preview only.
  - The active segment gets the accent wash and `aria-pressed="true"`; each segment has a tooltip naming the arrangement (`Split — Editor + Preview`, etc.).
  - **Explorer is independent** via its rail buttons. Closing Explorer never changes the active segment, so `Split` stays highlighted and there is no “custom layout” state. Tagged **T** — pane visibility already exists; only the control shape/placement changes.
  - **Focus mode is removed as a duplicate.** Existing Focus behavior maps to `Write` + collapsed Explorer (full-width editor); the prototype no longer exposes a separate Focus row or shortcut. Whether existing Focus remains as an alias or is retired is a later product decision.
- **Preferences** (gear, tagged **T**) is **settings-only, single-stage, one row grammar**: 288px-wide popover, 30px rows, 8px inset, 24px controls, right edges aligned. No nested screens or second-stage links.
  - **Header**: `Preferences` + `v0.0.7` (version shown once — no separate About row). The gear is a plain icon with tooltip / accessible name simply **Preferences** — no status dot/badge, no extra decoration; saved/unsaved state is shown only by the Explorer status foot.
  - **Editor**: Font size (`A− 13px A+`) as one grouped 24px stepper; **Line numbers**, **Spellcheck** and **Editor–preview scroll sync** as full-row switches (`role="switch"`, `aria-checked`) — clicking the label or anywhere on the row toggles it. **Spellcheck is real in current code** (`settingsService.spellcheck$` → CodeMirror `spellcheck` compartment; footer toggle). **Hybrid rich Markdown** also exists in code (`settingsService.hybridMarkdown$` / live-preview extension) but is removed from Preferences because the formatting palette already exposes it as `Rich`; the backend setting stays. No `ABC` chip.
  - **Removed from Preferences**: Workspace status + Save (redundant — storage status/Save already live in the clickable Explorer status foot; `⌘S` still works), Help links (Keyboard shortcuts / About Spectre — no second stage), and the Hybrid rich Markdown row. This panel now only owns editor settings.
- **Projects popover** (Explorer strip, tagged **T**) is the single home for project operations, structured in fixed zones: one compact 248px popover with a single contiguous top **icon row** — `New`, `Load/Open folder`, `Import ZIP`, `Export ZIP`, mode-aware `Delete project…` / `Close folder` sitting right next to each other — then a divider and an always-visible filter + **scroll-capped project list** (~7 visible rows). Every action is an icon button (28px) with a custom tooltip that appears on hover/focus and auto-hides; `aria-label`s mirror the tooltip text. Delete/Close opens a compact alert dialog stating the mode-aware consequence — no permanent warning copy in the popover. Only the list scrolls, so popover height stays fixed whether there are 2, 12 or 100 projects. The header shows the count, the active project is checked and scrolled into view, and the list supports `↑` / `↓` / `Home` / `End` plus `Enter` while filtering. The prototype includes 12 demo projects. The logo is a static brand mark; import/export are **not** repeated in Preferences. Preview export lives in the preview strip because it exports the rendered document, not the project archive.
- **Splitters** (tagged **T**): 1px hairline + wider hit target; drag to resize, double-click to collapse Explorer / hide Preview.
- **Scope trace** (prototype-only, never part of Spectre UI): the HTML opens with E/T/N tags on representative controls and a floating `Prototype` dock at bottom-right. **E** = already in the current codebase (relocated/restyled only), **T** = existing feature with a minor tweak, **N** = nice-to-have entry, not required for this plastic-surgery pass. The dock toggles tags on/off, switches the **Mode: Sandbox / Tauri** preview, and opens the **Scope map** — every entry with a one-line justification. See section 3 below.

Why it wins: it removes global chrome, aligns all three panes to a single 32px strip, keeps navigation one click away, and gives every displaced control a contextual home. It adapts Figma’s “canvas first, chrome recedes” habit without pretending Spectre is a direct-manipulation design canvas.

**What the collapsed controls actually trade.** Saying “formatting is hidden by default” or “layout options are hidden behind a button” conflates three separate things:

1. **Discoverability** — solved by a persistent, stateful trigger, not by a permanent bar. `Aa ▾` looks like a disclosure control, gets an accent when open/pinned, and changes tooltip. The view switch is a visible three-segment control whose active segment is the current arrangement; no caption, no hover required to read state, and tooltips name the options.
2. **Access cost** — the genuine trade-off. Formatting behind a palette costs one click/keystroke per formatting session (once open, individual commands are still one click); a pinned bar costs `30–57px` of editor height and visual attention on every screen. Common inline edits keep direct keyboard shortcuts. Pin remains for people who value zero-click access over space.
3. **State fidelity without over-coupling** — a hint must describe the control’s own scope. The view switch is Editor vs Preview only, so closing Explorer cannot desync it. Focus is folded into Write rather than kept as a second state that visually duplicates it. If `Split` is active, both panes really are split.

So the default should stay: palette collapsed, bar not pinned, no `spectre_format_pinned = true` fallback. Auto-opening once on first Markdown edit could still be a one-time onboarding hint, but it is not required for discoverability.

### 03 · Command Deck (low-risk fallback)

One `34px` global command bar holds logo, project switcher, a `Split | Write | Read` layout control, storage status, theme, and overflow. Keep the three columns; collapse sidebar rows into one; remove the footer and permanent format bar like Quiet Rails.

- **Pro:** lowest migration risk; workspace actions stay in one predictable bar.
- **Con:** still a full-width band, still “app chrome above three panes”, and the bar doesn’t align with pane content. Least Figma-like of the three.

### 04 · Canvas Chrome (experimental / presentation mode)

No persistent rail or pane strips. Project pill top-left, preview actions pill top-right, Format pill bottom-center, Explorer as a floating glass sheet, status bottom-left.

- **Pro:** maximum canvas; strongest visual impact for demos.
- **Con:** overlays cover source/preview, increase pointer travel, weaken discoverability, and complicate focus order/positioning. Better as an optional **Presentation mode** than the default shell.

---

## 3. Scope trace — what is actually in this prototype

This pass is **plastic surgery on existing Spectre UX**, not a feature drop. The prototype makes scope visible:

- E/T/N tags sit on representative controls (`body.scope-on`); the **Tags: on/off** button in the bottom-right `Prototype` dock toggles them.
- **Scope map** opens the full list with counts (currently **E 9 · T 12 · N 2**), grouped as follows:

| Tag | Meaning | In the prototype |
| :--- | :--- | :--- |
| **E** | Existing in the current codebase — relocated or restyled only | **Multi-project (one active at a time, many stored/registered within the current storage mode)**, Explorer tree, file CRUD, project lock, Search & Outline, tabs, editing surface, existing writing settings, formatting commands, preview engines & controls, project actions, theme/fullscreen, storage status/Save/version. |
| **T** | Existing feature with a minor tweak | 46px rail + 32px strips, rail views with collapse-on-active-click, icon-only view switch (Split/Write/Read — existing pane visibility re-expressed), **consolidated Projects popover** (248px wide, one contiguous top icon row for create/open/import/export/delete-close, always-visible search + scroll-capped list, auto-hiding tooltips, Delete/Close confirmation dialog), **phone breakpoint view** (<=720px single-pane shell: top-bar rail, Write|Read only, Explorer slide-over sheet, bottom-sheet formatting palette, frame-contained dialogs/toasts; Device: Phone preview), **settings-only Preferences panel** (header/version + Editor rows: grouped stepper, three full-row switches; no Workspace/Save, Hybrid row, Help/About second stage or ABC chip), word-count → Document stats popover, dropping the redundant format text badge, Explorer status foot, 1px splitters + flat icon buttons. |
| **N** | Nice to have — proposal only, not required at this stage | `Aa ▾` formatting palette + Pin, the scope trace overlay itself. |

**Multi-project already exists — verify before redesigning it:**

- `projectManager.projects$` is a list, persisted through the IndexedDB `projects` store (`dbService.saveProject` / `getProjects`); the existing `folder-header` dropdown lists all entries and `folder-tree.selectProject()` calls `projectManager.switchProject(key)`.
- **Web Sandbox (`mode: 'virtual'`)**: multiple projects live in IndexedDB — New Project templates (including opt-in Default Project), imported ZIP/folder. Deleting the last project leaves an empty workspace; the next New Project dialog can start from the bundled Default Project.
- **Tauri (`mode: 'physical'`)**: multiple local folders can be registered via Open Folder, New Project (asks for the destination folder), Import ZIP (pick folder). `closeFolder()` removes the workspace registration only; it never deletes disk files, and no project is auto-created when the list is empty.
- **The remove action is intentionally mode-aware**:
  - **Web Sandbox**: `Delete project` (danger/trash, confirmation copy) — deletes the project record and its files from IndexedDB; deleting the last project leaves an empty workspace without auto-creating a Default Project.
  - **Tauri**: the slot becomes `Close folder` (neutral folder-with-X icon, no danger styling) — removes the folder from Spectre’s project list and stops watching; **files on disk stay untouched**. Current `menu-dropdown.ts` already separates `Delete Project` (web) from `Close Folder` (Tauri), and `projectManager.deleteProject()` delegates to `closeFolder()` in Tauri.
  - Prototype preview: use the **Mode: Sandbox / Tauri** button in the bottom-right prototype bar. The Actions tooltips, Load/Open folder naming, Delete/Close icon + danger tone, confirmation dialog copy, and storage labels (`Sandbox · Saved in browser` ↔ `Disk · Saved to disk`) update together. The confirmation dialog states the consequence explicitly only when triggered.
- `switchProject()` flushes pending writes, stops the current watcher, clears dirty/conflict state, then loads the chosen project's files/tabs. Only **one project is active in memory** at a time — there are no side-by-side project workspaces or project tabs.
- `refreshProjectList()` filters by runtime mode (`isTauri ? 'physical' : 'virtual'`), so Web only lists virtual projects and Tauri only lists physical ones. In Tauri the registry itself still lives in IndexedDB metadata; clearing app data loses the folder list (not the disk files), and folders can be re-opened.
- **Scaling to 10+ projects (what the current dropdown does not solve yet):** `folder-header.ts` renders every `projects$` entry flat in the dropdown — no filter, no height cap/scroll, no visible count, no roving keyboard navigation — so a long list would grow past the viewport. `refreshProjectList()` sorts newest-created first (`createdAt` desc), not by last use. The prototype keeps the same data/capabilities and adds a **T** UI tweak: 12 demo projects, one top icon toolbar holding creation + current-project actions, always-visible search, a ~7-row scroll cap, active project checked and scrolled into view, count in the header, `↑`/`↓`/`Home`/`End` + filter `Enter`-to-switch, hover/focus tooltips on icon buttons, and a confirmation dialog for Delete/Close. Because only the list scrolls, the popover height is constant regardless of project count. This needs no new backend state — just client-side filtering over `projects$`. Real implementation may still want product decisions on recent/last-used ordering and disambiguating duplicate folder names (e.g. showing a path).
- The prototype’s 12 demo projects represent this existing capability; switching is simulated (the mock file tree stays the same, project name/current check/search metadata update). The per-project “Sandbox” meta chip was removed because all listed projects share the current runtime mode.

Important consequences:

- Every **N** entry can be dropped without blocking the plastic-surgery pass. The format toolbar and footer controls can stay in the short term; the **E/T** parts are the safe reskin. The view switch is **T** because switching Editor/Preview visibility already exists; only its presentation changes.
- **Focus mode is intentionally not in the prototype.** `Write` (Editor only) + collapsed Explorer already yields an editor-only workspace. Existing Focus can be retired or kept temporarily as an alias/shortcut — product call, not UI.
- **Mock data**: CodeMirror, preview renderers, filesystem, IndexedDB and Tauri watching are not wired in this static HTML; they stand in for current features. Preview content is illustrative.
- The bottom-right `Prototype` dock and E/T/N tags are annotations, never part of Spectre UI.

---

## 4. Figma principles: borrow vs. leave

**Borrow**

1. **Canvas first, chrome recedes** — neutral chrome surface, one accent, hairline dividers, flat icon buttons that wait for hover.
2. **Contextual controls live next to their object** — preview style/copy/export in the preview strip; formatting at the editor edge.
3. **One rail, one panel at a time** — Files / Search / Outline share one slot.
4. **Dense strips, forgiving hit areas** — 32px strips, 24–27px controls, 1px splitters with 8px drag targets.
5. **Progressive disclosure with visible, stateful triggers** — collapsed ≠ hidden: `Aa ▾` shows open/pinned state and a chevron; the icon-only view switch shows the active arrangement through its selected segment; the gear clearly signals preferences and status.
6. **Quiet active states** — accent reserved for active/selected/focus; hover uses a subtle surface; no outlined boxes on every header button.

**Leave behind**

1. **Right-hand properties inspector** — Spectre is not a direct-manipulation canvas; keyboard + snippets + on-demand palette are faster.
2. **Bottom-center primary tool pill** — over code it covers the lines being edited; anchor the format palette to the editor strip.
3. **Icon-only everything** — developer tools need discoverability; keep tooltips, labels on infrequent/destructive actions, and `⌘⇧P`.
4. **Floating chrome everywhere by default** — overlays occlude text and complicate keyboard/focus behavior.
5. **Account / multiplayer chrome** — local-first storage state (`Sandbox` vs disk, saved vs unsaved) is the meaningful presence signal.

---

## 5. Prototype tour (`index.html`)

Everything is static demo data, but the interactions are wired:

- **Rail**: static Spectre mark; toggle Explorer / Search / Outline (click active icon again to collapse the panel); icon-only **view switch** with three segments — active segment = `Split` / `Write` / `Read`; fullscreen; theme; plain **Preferences gear** with no badge (tooltip/name simply `Preferences`). The gear opens the settings-only Preferences panel: header + version, `EDITOR` rows (grouped font-size stepper + full-row switches for Line numbers, Spellcheck, Editor–preview scroll sync) — one 30px row grammar, label-left / control-right. No Workspace/status/Save row, no Hybrid rich Markdown, no Help/About second stage, no `ABC` chip. No import/export there.
- **Scope trace** (prototype overlay): bottom-right `Prototype` bar toggles E/T/N tags, switches **Mode: Sandbox ↔ Tauri**, and opens the **Scope map**; `Esc` closes the map first. Tags and the mode toggle are annotation-only.
- **Explorer**: Projects popover evolves the existing multi-project dropdown (12 demo projects; switching is simulated) and is the single home for project operations in a compact 248px popover: one contiguous top **icon row** — `+` New, folder Load/Open, import Import ZIP, export Export ZIP, trash/folder-with-X Delete project/Close folder all adjacent with 4px gaps — then divider, always-visible search + scrollable list. Search is focused on open; the list caps at ~214px (~7 rows) and scrolls; the header shows the count (`12`, or `n of 12` while filtering), the active project is checked and scrolled into view on open, `↑`/`↓`/`Home`/`End` move through visible projects, and `Enter` in the filter switches to the first match. Filtering to no match shows an empty-state message. All five icon action buttons expose custom `data-tip` tooltips on hover/focus that hide automatically, with matching `aria-label`s — no text labels. In **Sandbox** mode the folder button tooltip is `Load folder…` and the trash button is red with tooltip `Delete project… — clears data in this browser sandbox`; in **Tauri** mode they become `Open folder…` and a neutral folder-with-X tooltip `Close folder — files on disk stay untouched`. Clicking the remove button opens a compact confirmation dialog (Sandbox: red Delete project with permanent-deletion copy; Tauri: accent Close folder with “Files on disk are not deleted” copy) and the toast matches the mode. Collapsible folders; open any of the 7 demo files; search with live filtering and highlighted matches; document outline that scrolls the Markdown preview. Lock button switches editing off/on (hides new-file/folder actions and disables `Aa`).
- **Editor strip**: switch / add / close tabs (inactive tabs hide their close button at narrow pane widths, active tab stays closable); overflowing tabs scroll horizontally via trackpad/touch swipe or vertical mouse wheel (mapped to horizontal), with no visible scrollbar and subtle 14px edge fades only on the side(s) with hidden tabs; switching, opening, or closing a tab auto-scrolls the active tab into view (preserving manual scroll across unrelated re-renders). Word-count chip opens a Document stats popover (words/chars/lines only); `Aa ▾` opens the formatting palette (chevron rotates, accent wash, `aria-expanded=true`); Pin turns the trigger into an active pressed state (`aria-pressed=true`) and pins the bar; clicking `Aa` again unpins.
- **Preferences gear**: settings only — plain gear icon with no badge; font size changes editor code size; switches are full-row buttons (`role="switch"` + `aria-checked`) — clicking the label or row toggles Line numbers / Spellcheck / Editor–preview scroll sync; line numbers actually hide the gutter. The Explorer status foot mirrors saved/unsaved state; saving stays there (click) or `⌘S`. Formatting palette `Rich` still toggles the existing hybrid Markdown setting without a duplicate Preferences row. One panel only — no Workspace row, no Help/About second stage.
- **Preview**: adapts per format — Markdown doc, Swagger endpoint cards (click headers to expand/collapse), DBML icon-only Doc/ERD segmented switch (document and linked-tables icons with `aria-label` + tooltip, no text labels), Mermaid sequence diagram, PlantUML component diagram, YAML structured tree (filter, expand/collapse all). Diagram zoom controls (`−`, `100%`, `+`, fit) scale the stage. Style popover and export menu change per format.
- **View switch**: `Split` (Editor + Preview), `Write` (Editor only), `Read` (Preview only) — Explorer is independent via the rail and never changes the active segment. No Focus row/shortcut: Write + collapsed Explorer is the editor-only state. Drag splitters to resize; double-click left splitter closes Explorer; double-click main splitter hides Preview.
- **Shortcuts**: `⌘/Ctrl+S` saves the active dirty file (clears amber dot/status), `⌘/Ctrl+Shift+E` Explorer, `⌘/Ctrl+Shift+F` Search, `⌘/Ctrl+Shift+O` Outline, `Esc` closes scope map / popovers / palette.
- **Dark mode**: toggle in the rail; start with `?theme=dark`. `?project=Payments%20API` (or any demo project name, URL-encoded) starts on that project. `?device=phone` starts in the phone preview frame.
- **Phone breakpoint view**: click **Device: Desktop/Phone** in the Prototype dock (or open with `?device=phone`) to preview the single-pane phone shell inside a 390×844 device frame with a mock status bar; the same layout applies automatically via a CSS container query on real viewports `<=720px`. The 46px rail becomes a 46px top bar: Files / Search / Outline icons on the left; icon-only **Write | Read** switch (Split is removed), theme, and plain Preferences gear on the right — no project chip in the middle (project switching lives inside the Explorer sheet’s strip). Explorer becomes a 320px slide-over sheet with a dimmed scrim (`esc` / scrim / selecting a file closes it); project popover fits inside. Editor: tabs scroll horizontally with hidden scrollbar + edge fades, `Aa` formatting palette becomes a bottom sheet whose rows wrap instead of clipping, pinned bar scrolls horizontally. Preview: structured filter group hidden, DBML icon switch and diagram zoom remain, content padding/tables adapt, ERD scrolls inside the pane. Preferences popover stays within the frame; delete/close confirmation and toasts stay inside the device frame. Touch targets grow (34px top-bar buttons, 38px tree rows, 40px search/strips). Leaving phone mode restores the previous desktop layout and Explorer state (entering phone from Split defaults to Read; from Write stays Write). On an actual phone viewport the device frame/status bar are skipped and safe-area insets are respected.

Suggested checks: phone frame via `Device: Phone` (`390×844`) plus desktop `1280–1440px`; also real narrow viewport `<=720px`. Default Tauri width (`1280 × 820`) was used as the desktop design target; Explorer defaults to `236px`, editor/preview default to `46 / 54` split, so the 470px DBML ERD fits at 1280px without horizontal scroll.

---

## 6. Mapping to the current Lit components

| Current component | Quiet Rails change |
| :--- | :--- |
| `src/features/header/app-header.ts` | Remove from shell (or keep as a legacy fallback). Split its controls between the `<activity-rail>`, the view switch, the Preferences gear, and the project switcher. |
| `src/components/panel-toggles.ts` | Replacement (**T**): rail Explorer/Search/Outline buttons + an icon-only 3-segment **view switch** (`Split` / `Write` / `Read`) that owns only the Editor/Preview arrangement. The visibility capability already exists; only the control shape/placement changes. Explorer visibility stays independent so the active segment can never desync. If time-boxed, current toggles/splitters can stay for the first cut. |
| `src/components/workspace-sidebar.ts` | Rail owns Files / Search / Outline selection; panel body keeps tree / search / outline slots. Drop the 30px `Files | Outline` tab row. |
| `src/features/folder/folder-header.ts` | Merge the existing project selector + new file/folder + lock into one 32px explorer strip. Keep the existing multi-project list (`projects$`, `switchProject`) and fold existing project actions into the same compact 248px Projects popover: one contiguous top icon row (New / Load-Open folder / Import ZIP / Export ZIP / mode-aware Delete-Close, all adjacent) with hover/focus tooltips, then always-visible filter + 214px scroll-capped list, and confirmation dialog. Client-side filter + scroll cap + count + active-into-view + roving keyboard nav handle 10+ projects without touching the service. The project button is flex-shrinkable with an ellipsized name; the three strip action buttons never shrink, so they remain visible even at the 200px Explorer minimum. |
| `src/features/editor/tab-bar.js` | Becomes the editor strip: tabs + word-count chip + `Aa ▾` disclosure (chevron, active state, `aria-expanded` / `aria-pressed`). Word-count chip opens Document stats; line-numbers/spellcheck/font-size controls move to Preferences. |
| `src/components/format-toolbar.ts` | Render inside the floating **format palette** and optional **pinned bar**; the `Aa ▾` trigger stays visible and stateful; keep all existing `spectre-editor-command` events/shortcuts. |
| `src/components/tool-bar.ts` | Restyle to 32px; format glyph + filename on the left, contextual groups on the right. Drop the `MARKDOWN` / `OPENAPI` text pill — the glyph already identifies format (keep tooltip + accessible label). Preview-specific styling stays in its style popover. |
| `src/components/app-footer.ts` | Dissolve into: (a) 30px storage status foot inside Explorer (with contextual Resolve/Relocate when disk conflict/missing-folder occurs; click saves), (b) Document stats popover (words/chars/lines), (c) **settings-only Preferences** gear: plain icon, header/version + Editor rows (font size, line numbers, spellcheck, scroll sync), one 30px row grammar. No status badge on the gear. Hybrid Markdown stays exposed through the formatting palette `Rich` toggle; Help/About and Workspace/Save are not in Preferences. Import/export are not duplicated there. |
| `src/features/layout/workspace-layout.js` | Grid columns become `explorer 1px editor 1px preview`; 1px splitters with hit-area pseudo-element; double-click behaviors preserved. Existing Focus mode has no separate control here — it maps to Write + collapsed Explorer. |
| `src/app.js` | Remove `<app-header>` / `<app-footer>` from render; add rail, view switch, storage subscription, and persistence for new preferences. |
| `src/styles/variables.css` | Add prototype tokens: `--rail-w: 46px`, `--strip-h: 32px`, format colors, preview callout/tokens; keep existing theme hooks. |

### New state / persistence ideas

- `spectre_layout`: `'split' | 'editor' | 'preview'` (default `'split'`) — Editor/Preview arrangement only. Explorer state is separate, so there is no custom-layout state to persist.
- `spectre_explorer_view`: `'files' | 'search' | 'outline'` (replaces `spectre_sidebar_tab`).
- `spectre_explorer_open`: boolean; remember last panel state. There is no separate Focus state to persist.
- `spectre_explorer_width`, `spectre_split_ratio`: persist dragged sizes.
- `spectre_format_pinned`: boolean (default `false`).
- Keep existing `spectre_*` keys for font size, spellcheck, hybrid Markdown, scroll sync, table/diagram styles, tint, PlantUML max SVG size, etc. The Preferences gear should read/write the same `settingsService` subjects as the footer/command palette, not new duplicate state. Hybrid rich Markdown remains controlled by `settingsService.hybridMarkdown$` via the formatting palette `Rich` command even though its Preferences row is removed.

### Responsive behavior

- **> 1024px desktop**: Quiet Rails three-pane shell (rail + Explorer + Editor + Preview), resizable 1px splitters, Split/Write/Read.
- **721–1023px tablet/small window**: existing codebase slide-over Explorer pattern (`workspace-layout.js` `max-width: 1023px`, `folder-tree.js` sheet); desktop shell can stay with Explorer overlaying. Prototype keeps the desktop shell here for now.
- **<=720px phone**: implemented as a container-driven single-pane shell (see Phone breakpoint view above). CSS uses `@container appframe (max-width: 720px)` plus JS `matchMedia`; desktop layout/Explorer state is snapshotted and restored on leaving phone mode. Safe-area insets + `100dvh` (via `app-shell` flex) prepare for real mobile browsers; device frame + status bar render only in prototype `phone-preview` mode.
- **Real mobile browser limitations**: folder pickers/`webkitdirectory` are unreliable on phones — use Sandbox (IndexedDB) with Import/Export ZIP; hover tooltips aren’t available on touch, so controls keep `aria-label` + visible active states.

### Accessibility notes

- Rail items need `aria-label`, `aria-pressed` / `aria-expanded`, and a visible tooltip on hover/focus. Do not rely on browser `title` in production. Each view-switch segment exposes `aria-pressed` and its arrangement in the accessible name; the switch container has `role="group"` + label. The gear’s accessible name is simply `Preferences` (it owns settings only); the icon has no status dot or badge, and storage/save state is exposed by the Explorer status foot.
- Popovers: focus trap or at least focus restore to trigger, `Esc` closes, click outside closes, arrow-key navigation where they behave like menus. For the view switch, arrow keys could move between segments (roving tabindex) in production.
- Keep ≥ 24px hit targets (rail 30px, icon buttons 24px in strips, 27px tree rows) even though strips are compact. View-switch segments are plain 30×30 icon buttons stacked with no outer track/pill or inset ring (34×34 on phone); the gear is 30×30. Active segment = accent wash + accent icon, same as rail view buttons. The scope trace overlay is prototype-only and not an accessibility requirement.
- Don’t hide focus-visible outlines; accent ring for keyboard focus.
- Tab strip should remain keyboard-scrollable/roving-tabindex; `Aa ▾` exposes `aria-expanded` (palette open) and `aria-pressed` (bar pinned).
- Ensure `prefers-reduced-motion` disables palette/popover/caret animation (prototype already does).

---

## 7. Trade-offs / decisions still open

1. **Stage scope**: this pass is plastic surgery on existing UX. The **N** entries (`Aa ▾` palette + pin, scope overlay) are saved as proposals for later and must not block shipping the E/T reskin. The view switch and settings-only Preferences panel sit in **T** (existing capabilities/controls reorganized, not new features) alongside the rail/strip reskin. For the first implementation, the format toolbar and footer controls can remain while the shell, strips, view switch, Preferences panel, tokens and sprites are reskinned.
2. **Focus mode**: prototype drops a separate Focus entry because Write (Editor only) + collapsed Explorer produces the same working surface. Decide whether existing Focus mode is retired, or kept temporarily as a shortcut/alias that sets Write + hides Explorer.
3. **Preferences scope (settled in prototype)**: Preferences is **settings only** — header/version + Editor rows (font size, line numbers, spellcheck, scroll sync). Workspace status/Save live only in the Explorer status foot (`⌘S` also saves); Help/About second-stage links are removed; Hybrid rich Markdown is removed from the panel because the formatting palette `Rich` command already owns it (`settingsService.hybridMarkdown$` stays). Preview style settings (tint, table style, Mermaid themes/fit, PlantUML max SVG) stay in the preview style popover because they are contextual to the render, not global editor settings.
4. **Disk conflict / missing folder states**: the sandbox demo has no errors, but real Tauri mode can be `conflict` or `missing-folder`. The footer currently exposes `Resolve` (Reload / Overwrite) and `Relocate`. The reskin should turn the Explorer status foot into an actionable row (`Changed on disk · Resolve`, `Folder missing · Relocate`). Implement this before replacing `app-footer`.
5. **Gear name**: resolved — the gear tooltip/accessible name is simply `Preferences`; status/Save are not duplicated inside the popover.
6. **Project switching while Explorer is closed**: the project switcher lives in the Explorer strip; when Explorer is collapsed, the user must click a rail Explorer icon first. The logo is now a static brand mark rather than a duplicate project menu. If this tests poorly, add a compact project chip elsewhere instead of re-adding a second full project menu.
7. **Formatting default**: keep the palette collapsed with no `spectre_format_pinned = true` fallback; `Aa ▾` + shortcuts + active state carry discoverability. A one-time onboarding hint could be considered only if testing shows people miss it.
8. **Command Deck vs. Quiet Rails**: if component churn needs to stay minimal for one release, ship Command Deck first (34px global bar, no footer, one sidebar strip, palette-based formatting) and migrate to Quiet Rails later. The visual difference is ~34px + alignment.
9. **Format text badge removed**: the colored `MARKDOWN` / `OPENAPI` pill duplicated the format glyph beside the filename, so the preview strip is now just glyph + filename (with `title` and `aria-label` on the glyph for hover/screen readers). Confirm in user testing that the glyphs are recognizable enough without the text label; if not, show the label on hover/focus or for first-run only.

---

## 8. Quick verification checklist used while building

- No console errors in Chromium at `1280–1400px`.
- Tabs open/close/switch; active tab updates editor code, preview, outline, stats, dirty status. When tabs overflow (e.g. 3 tabs in a narrow editor pane): scrollbar stays hidden; right/left edge fade classes track scroll position; vertical wheel scrolls horizontally; selecting the first/last/off-screen file auto-scrolls the active tab into view; closing the active tab reveals the replacement.
- Format palette fits inside the editor pane at 1280px default; pin bar wraps without hiding controls; `Aa` unpins. `Aa ▾` states: closed (`aria-expanded=false`, `aria-pressed=false`) → palette open (`true/false`, chevron rotated) → pinned (`false/true`, bar visible, chevron rotated) → unpinned (both false).
- View switch: active segment + `aria-pressed` follow `Split` / `Write` / `Read`; plain 30×30 stacked icon buttons with no outer pill/track or inset outline (34×34 horizontal on phone, Split hidden); switching changes only Editor/Preview columns. Explorer rail toggle changes grid from `236px 1px ed 1px pv` to `ed 1px pv` without changing the active segment. No Focus row, exit pill or `⌘⇧M` handler remains.
- Scope trace: tags default on (`body.scope-on`); dock counts show `E 9 · T 12 · N 2`; the view switch and Preferences gear both carry **T** markers; multi-project + `projectManager` list operations sit under **E**; `Tags: on/off` toggles all E/T/N badges including those on opened popovers; `Scope map` opens the 3-section panel with 23 items (including the consolidated Projects popover, confirmation dialog, and phone breakpoint under **T**); `Esc` closes the panel first; no scope element is required for app interactions.
- Phone breakpoint: `Device: Phone` (or `?device=phone`) frames the app at 390px; app-shell container width 390 triggers phone layout; top bar shows Files/Search/Outline left + Write|Read (no Split) + theme + plain gear right (no project chip; rail-spacer pushes controls right); Files icon opens the Explorer sheet (320px) with scrim; selecting a file / search result closes the sheet; scrim click and `Esc` close it; project popover fits inside sheet; Write shows editor with horizontally scrolling tabs + wrapping bottom-sheet format palette; Read shows preview with structured filter hidden and DBML icon switch working; Preferences popover and delete confirm fit inside the frame; toasts stay inside; toggling back to Desktop restores split layout + Explorer open + `236px` grid columns; `?device=phone` boot works (note browser tool path navigation can't include query; toggle dock works).
- Projects popover with 12 projects: 248px wide; header shows `Projects` + `12`; one contiguous top row has five adjacent 28px icon-only buttons (New project, Load/Open folder, Import ZIP, Export current project as ZIP, mode-aware Delete project…/Close folder) with 4px gaps — all with `data-tip` / `aria-label`, no visible text, and tooltips that appear on hover/focus and auto-hide; there is no bottom footer; divider; filter field always visible and focused on open; list capped at ~214px and scrolls (only the list scrolls — popover stays 248px wide and ~330px tall); active project checked and visible; typing filters (`n of 12`), no matches shows empty state, `Enter` switches to first match; `↑`/`↓`/`Home`/`End` move focus among visible projects; clicking Delete/Close closes the popover and opens the confirmation dialog; `Esc` cancels the dialog and restores focus to the project button; confirming removes the project, updates count/current project/trigger/search metadata, and shows the mode-aware toast; switching resets the filter and updates trigger label (with title) + active check; long names truncate in trigger and list rows with native `title` tooltips.
- Mode toggle (prototype bar): Sandbox shows folder tooltip `Load folder…`, red trash icon tooltip `Delete project… — clears data in this browser sandbox`, `Sandbox · Saved in browser`, dialog title `Delete project?` with red **Delete project** button + permanent IndexedDB copy, and removal toast about clearing browser sandbox data. Tauri shows folder tooltip `Open folder…`, neutral folder-with-X icon tooltip `Close folder — files on disk stay untouched`, `Disk · Saved to disk`, dialog title `Close folder?` with accent **Close folder** button + “Files on disk are not deleted” copy, and removal toast saying files stay untouched. Switching modes while dirty keeps `Unsaved · ⌘S`; saving switches to the correct saved label. Projects popover stays open when mode changes from the dock (labels/tooltips/icon update in place).
- Preferences gear: settings-only popover (~288px wide, much shorter now that Workspace/Help are removed) fits above the rail at 1280×820. Header shows `Preferences` + `v0.0.7` once; only `EDITOR` section remains; rows are 30px with controls flush right at 24px. Font size is one grouped `A− 13px A+` stepper; full-row switches are Line numbers, Spellcheck, Editor–preview scroll sync (no Hybrid rich Markdown row, no `ABC` chip); no `WORKSPACE` status/Save block, no `HELP`/Keyboard shortcuts/About rows, no nested second-stage view. Gear button name/tooltip is `Preferences` and the icon has no status badge/dot; Explorer foot mirrors saved/unsaved state, and `Save` + storage status remain there. Switches expose `role="switch"` + `aria-checked`; font size changes editor code size; line numbers hides gutter; formatting palette `Rich` still toggles hybrid Markdown. Popover contains no import/export/open/new/delete or save/status actions.
- Projects popover (single contiguous top icon row) is the only place containing Open folder / New project / Import ZIP / Export ZIP / Delete or Close project, and its confirmation dialog is the only removal warning.
- DBML ERD (470px stage) fits at 1280px preview width; diagrams scale within pane; YAML filter/collapse works.
- Light/dark tokens cover preview docs, tables, callouts, code blocks, ERD, diagrams, structured data.
