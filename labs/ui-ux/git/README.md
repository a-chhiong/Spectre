# Spectre × Git — Quiet Rails UI/UX prototype (v16)

> Status: **static design exploration**. Nothing in `apps/` or `packages/` is wired to this folder yet.
>
> **Implementation notes (shared workspace):** Git is available only in **Tauri Desktop** and the **VS Code extension** (the browser app has no Git UI/provider). The shared `spectre-git-workspace` restores the **Commit List Layout** setting — **Horizontal** (commit list above details) and **Vertical** (list beside details, two-line rows with graph lane) — persisted in `spectre_git_commit_list_layout` and exposed as a single toolbar toggle in the commit graph (not duplicated in the Repository menu); the repository toolbar also carries a first-layer **Accounts** button that opens the Accounts modal with a PAT-first Add Account form and secure token storage (OS keychain on Desktop, SecretStorage in VS Code); below 820px the internal sidebar collapses refs into a compact horizontal ribbon (Local Changes keeps a capped file-tree split), horizontal rows drop secondary metadata columns, and the graph pane stacks by container query; Graph-only always fills the full list height. In VS Code, the **Spectre Git** webview embeds the same shared Git workspace including its internal sidebar for Local Changes (unstaged/staged/conflicts, stage/unstage/discard), commits, branches, remotes, tags, and stashes alongside the graph/diff/commit/merge/focus surfaces; the native sidebar remains a lightweight launcher only. Diff hunk headers use the prototype’s flat accent styling and hidden-context rows stay quiet, left-aligned `⋯ N unchanged lines` buttons; all scroll surfaces share the `quietScrollbarStyles` treatment (10px auto-hiding rounded thumb, hidden arrows) across shadow-DOM and light-DOM components.
> Built from the original single-file artifact (`spectre-git-ux-prototype.html`) and refined against Fork's & GitKraken's interaction models — without copying their chrome, menu copy or shortcuts. Everything stays in Spectre's Quiet Rails design language.
> **v16** closes out the prototype with the remaining real-world edge states (**Non-Git Zero-State (`Init` + `Clone`)**, **Detached `HEAD`**, and **Binary / Rename / Mode / EOL / Large-File Diff Guards**) plus two console polish fixes from v15.

## 0. What's new in v16

- **Non-Git Zero-State (`?init=0` or Repository `⋯` → *Simulate non-Git folder*):** Calm sidebar empty card with `.gitignore` template picker (`Spectre Docs`, `Node / TypeScript`, `None`), centered main empty state, disabled remote toolbar buttons, and **`Initialize Git Repository`** + **`Clone Repository…`** dialog (live `git clone` command preview, URL → destination auto-fill, `--depth 1`, `--recurse-submodules`, Sandbox guard).
- **Detached `HEAD` (`?detached=1` or Commit right-click → *Checkout commit (detached HEAD)*):** Amber `HEAD · <sha>` status-foot pill, bottom XOR banner with **`Create branch here…`** and **`Return to <branch>`**, disabled Push button, and truthful `git status` / `git rev-parse --abbrev-ref HEAD` console output.
- **Diff edge cases (`?edgefiles=1` or Repository `⋯` → *Edge-case files*):**
  - `assets/brand-mark.png` — side-by-side binary PNG preview (`HEAD` vs `Working`, dimensions & sizes) with `Stage File` / `Unstage File`.
  - `scripts/release-check.sh` — `R100` badge, `← scripts/check-release.sh`, `mode 100644 → 100755`, and `CRLF → LF` pills + metadata bar.
  - `assets/bundle-stats.min.json` — large/minified file guard (`2.4 MB · 18,420 lines`) with **`Load diff anyway`** reveal and `Stage File`.
- **v15 console polish fixes:** Collapsed `Activity & Hook Log` rows now cleanly hide their body so expand/collapse visibly changes row height; clicking anywhere on `.console-minimized-pill` restores the window.

### v15 highlights (kept)

- **Detached `Git Console & Activity` window:** Removed the bottom `.log-drawer` from `.main-inner` so Local Changes, Graph, and the 3-pane merge conflict view keep full vertical room. Reopens via the `>_` toolbar button (or `?log=1` / `?console=1`), minimizes to a non-blocking bottom-center pill, maximizes, and closes on `Esc`.
- **`Activity & Hook Log` tab:** Structured command rows with exit-code badges (`0` / `1`), optional `hook` / `cli` tags, timestamp, duration (`ms`), expandable multi-line stdout/stderr, `Copy` command button, `All` / `Errors` filter chips, `Clear`, and a **`Simulate hook error`** demo button that triggers a realistic `pre-commit` lint failure, unread danger dot on `>_`, and an actionable **`View Log`** toast.
- **`Git Console` tab (non-interactive `git --no-pager`):** Live-state runner with quick preset chips (`status`, `log --oneline -8`, `branch -vv`, `reflog -n 6`, `diff --stat`, `stash list`, `tag -l`, `help`), `↑`/`↓` command history, `clear`, and truthful guards for interactive TTY commands (`rebase -i`, `add -p`, `vim`) pointing to **`Open native terminal`** in Disk mode.
- **Browser Sandbox awareness (`?runtime=sandbox`):** Badges the window `Sandbox · isomorphic-git`, hides `Open native terminal`, and explains local-only restrictions if you run remote commands (`fetch`, `pull`, `push`, `remote -v`).

### v14 highlights (kept)

- **Truthful merge index state:** Starting a merge shows only **`Conflicted (2)`** (`UU schema.dbml`, `UD legacy-auth.yaml`) and **`Staged (2)`** (auto-merged `package.json`, `.github/workflows/ci.yml`) — zero unrelated `Unstaged` noise and zero duplicate `schema.dbml` entries.
- **Clean conflict → staged transition:** Saving resolved `schema.dbml` or accepting `legacy-auth.yaml` moves it cleanly from **`Conflicted` → `Staged`** (`Conflicted 1 → 0`, `Staged 2 → 3 → 4`).
- **Auto-filled `.git/MERGE_MSG` handoff:** While `Conflicted > 0`, the bottom conflict banner is visible and the Commit Composer stays hidden. Once `Conflicted === 0`, the conflict banner hides and the Commit Composer wakes up pre-filled with `Merge branch 'main' into <branch>`, offering **`Commit Merge (4)`** and **`Abort Merge`**.

### v13 highlights (kept)

- **Full-file 3-pane merge geometry:** Top-left `[A]` (`feat/git-ui`) and top-right `[B]` (`main`) render the complete `schema.dbml` with continuous line numbers and highlighted conflict bands; bottom `Output` shows the complete resulting merged file.
- **Header + gutter checkboxes (order-preserving):** Check a gutter checkbox beside any conflict band in `A` or `B` (or the header checkbox for the whole file). Checking both appends them in the exact order you checked them (`A → B` or `B → A`), tagged with `A`'s teal or `B`'s amber left edge in `Output`.
- **Conflict stepper & gated `Save`:** `▲` / `▼` arrows step through conflict bands; `Save` stays locked/disabled until `0` conflicts remain, then stages `schema.dbml` and advances to the next conflicted file.

### v12 highlights (kept)

- **Direct branch checkboxes (no jargon):** Check `[ ] feat/git-ui` or `[ ] main` directly inside the header of each side in both Unified and Split diff views. Check one to keep it (the other side dims and strikes through); check both to keep both; uncheck anytime to toggle.
- **Zero floating-pill overlap:** Removed floating conflict pills completely so branch headers and actions stay crisp at every viewport width.
- **Explicit branch names in bottom banners:** Replaced `All Ours` / `All Theirs` with `Keep all <currentBranch>` / `Keep all main`, and rebase conflict buttons with actual branch/base names.

### v11 highlights (kept)

- **Zero extra conflict UI:** Each `UU` conflict block renders directly as a standard `.local-hunk` with the same floating **`Ours | Theirs | Both`** (or **`Reset`**) pill used for `Stage | Discard…`.
- **Works with existing diff toolbar controls:** Toggle **`Split diff`** to view `Ours` (left) vs `Theirs` (right) inside `.sbs`; use **`Alt+↑` / `Alt+↓`** to jump between conflicts; use **`Open in Authoring Workspace`** for manual edits.
- **`Mark Resolved` lives in the `32px` diff strip** — no extra banner bar above the hunks.
- **Modify/Delete (`UD`)** reuses the existing `.empty-state` layout with `Keep Modified` / `Accept Delete`.
- **Bottom-docked conflict banner (XOR with Commit Composer):** During merge or rebase conflicts the Commit Composer hides (and `Ctrl/Cmd+Enter` commit is blocked), freeing vertical room for the diff; the composer stays visible during normal changes or a rebase `edit` stop.

### v10 highlights (kept)

- **Bottom-docked conflict & rebase banners:** Moved `renderConflictBanner()` and `renderRebaseBanner()` to the bottom of `.main-inner` (directly above the log drawer, matching the `30px` `status-foot` rhythm) so the `32px` top strips never shift down or break Quiet Rails alignment.
- **Sustainable rendered preview (`HEAD | Side-by-Side | Working` + `Flip`):** Removed fake green/red AST diff overlays from DBML, Mermaid, and Markdown previews. Instead, `Read` mode renders pure `HEAD` and `Working` snapshots side-by-side (or blinks in place with **`Flip`**) — zero custom diff-engine maintenance per viewer. During an unresolved conflict, `schema.dbml` shows a realistic parser-error notice until conflict markers are cleared.
- **Production-realistic conflict resolution (`UU` + `UD`):**
  - Dedicated **`Conflicted (N)`** section pinned above `Unstaged` / `Staged` in the Local Changes sidebar.
  - **`schema.dbml` (`UU`):** editable `<textarea>` for each block's **Merged Result** (supports `Ours`, `Theirs`, `Both`, or manual `Edit`) + **`Mark Resolved (git add)`** button that stages the file and jumps to the next conflict.
  - **`legacy-auth.yaml` (`UD`):** Modify/Delete decision card (**`Keep Modified`** vs **`Accept Delete`**).
  - Bottom banner counts remaining conflicted files and lights up **`Continue Merge`** once all are resolved.

### v9 highlights (kept)

- **Line-level staging & discarding (Fork's #1 daily feature):** Click the line-number gutter on any added/removed line in Local Changes (or `Shift+Click` for a range) in **both unified and split views**. The floating hunk bar stays pinned with **`Stage N line(s)` / `Unstage N line(s)` / `Discard N` / `Clear`**, actually splitting the hunk between Unstaged and Staged cleanly (and detaching the edited sub-hunk from the full-file cache).
- **Local Changes & Explorer file context menus:** Right-click any changed file to *Stage/Unstage*, *Discard changes / Delete untracked file* (undoable), *Stash this file only*, add **`<filename>` / `*.<ext>` / `<dir>/` to `.gitignore`**, open *File History* or *Blame / Annotate*, open in Authoring Workspace, or *Copy relative path*. Right-clicking files in **Explorer** also opens *File History*, *Blame*, and *Review Changes in Git*.
- **Per-block merge conflict resolver (GitKraken-style):** Clicking **Simulate conflict** opens a 2-block conflict resolver for `schema.dbml` with split `Current` vs `Incoming` cards, per-block **`Ours / Theirs / Both / Reset`** buttons, live **Merged Result** preview, and a **`Continue Merge`** button once all blocks are resolved (creating a real 2-parent merge commit). Switching layout to **`Read`** renders the DBML ERD reflecting your resolved conflict choices live!
- **Per-file History & Blame (with Visual Time-Travel):** Accessible from the diff strip (`History` icon), Commit Details file rows (hover icon), or file context menus. Switch between **`History | Blame`** and **`Diff | Visual Preview`** to scrub revisions of `.dbml`/`.mmd`/`.md` visually, or click any grouped **Blame gutter** row to jump directly to that commit in **All Commits**.
- **`Rename branch…` dialog:** Available from any non-`main` branch right-click menu; validates ref names, re-groups `/` folders automatically, preserves upstream/filters, and logs `git branch -m`.
- **`Undo ▾` Reflog History Menu:** Upgraded `Undo` into a split button matching `Stash ▾`. Lists recent `HEAD` moves (updated live on commits, checkouts, resets, merges, and renames) with one-click **`Undo now`** (`ORIG_HEAD`), **`Rescue branch`**, and **`Reset…`** per entry.

### v8 highlights (kept)

- **Browser Sandbox mode (`runtime=sandbox`):** Switch live between **Disk (Desktop / VSIX)** and **Sandbox (Browser · local Git)** from the Repository `⋯` menu (or `?runtime=sandbox`). Sandbox mode shows Spectre's hollow status dot + `Sandbox` label in the footer, disables remote `Fetch`/`Pull`/`Push` with explanatory tooltips, hides `Remotes`, remote ref pills, `local` tag badges, `Accounts`, and `Commit & Push`, adds a compact local-Git notice bar with a quick `Disk` switch, and replaces OS-only repo menu actions with **`Export repository ZIP (.git)…`**.
- **Wired `New branch…` dialog + dynamic `/` folder grouping:** `New branch…` is no longer a placeholder. It validates Git ref names, lets you pick any start commit/ref, optionally checks out the new branch (`git switch -c`), and updates sidebar folder trees dynamically when you create branches like `release/v0.3` or `hotfix/login`.
- **Fork-style Branch & Commit context menus:**
  - Right-click any **branch** in the sidebar: *Checkout*, *New branch from…*, *Merge into current* (creates a real 2-parent merge commit), *Interactive rebase onto…*, *Delete* (guarded for current branch and `main`).
  - Right-click any **commit** in All Commits: *Create branch here…*, *New tag here…*, *Cherry-pick*, *Revert*, *Reset current branch to here…*, *Interactive rebase from here…*, *Open in commit window*, *Copy full SHA*.
- **Safe Reset dialog (`--soft` / `--mixed` / `--hard`):** Plain-English radio cards with target commit summary, danger warning + danger button for `--hard`, live command preview, and undoable `ORIG_HEAD` snapshot.
- **Generalized `ORIG_HEAD` Undo:** Undo restores commits, branches, tags, working tree hunks, and `aheadBehind` after rebase, reset, merge, cherry-pick, revert, or branch deletion.
- **Per-folder Stage / Unstage:** Hover any folder row inside Unstaged/Staged trees in Local Changes to stage or unstage every file inside it in one click.
- **Hunk Navigation (`Alt+↑` / `Alt+↓`):** Compact Prev/Next hunk buttons in the Local Changes diff strip plus keyboard shortcuts that scroll and briefly flash the target hunk.
- **Real Clipboard Copy:** Copy full SHA, copy unified diff, and copy repository path now write via `navigator.clipboard.writeText` with safe fallback.

### v7 highlights (kept)

### Remote & stash dialogs (Fork screenshots → Quiet Rails sheets)

All five dialogs share one grammar: an accent-soft icon badge + title + subtitle, labelled fields, native-checkbox rows with helper text, callouts for warnings/validation, a mono **command preview** in the footer (every action still logs the concrete Git command), Cancel + primary CTA. Forms submit with `Enter`; `Esc`, overlay click and the close button dismiss.

| Toolbar action | Dialog | Fields / behaviours |
| :--- | :--- | :--- |
| **Fetch** | Fetch latest changes from remote repository | Remote select (`origin`), **Fetch all remotes** checkbox (disables the remote select and switches the command to `git fetch --all --prune`), live command preview, result logged/toasted. |
| **Pull** | Pull remote branches and merge them into your local branch | Remote, remote Branch (`origin/main`, upstream tag), **Into** (current checked-out branch, read-only), **Rebase instead of merge** (`--rebase` / `--no-rebase`), **Stash and reapply local changes** (disabled when clean). Warns about dirty working tree; pulls log pre-stash + `git pull` + `git stash pop`; clears the branch's behind counter. |
| **Push** | Push your local changes to remote repository | **Branch** (local branches with ↑/↓/diverged hints), **To** (`default (origin/<branch>)` or another remote branch refspec), **Push all tags** (shows which tags are new), **Force push** (uses `--force-with-lease`, never bare `--force`), live status (`↑2 commits ahead`, `diverged — force push required`, `Everything up-to-date`) and command preview. Pushing a diverged branch without Force push is **rejected with a non-fast-forward error** and logged; enabling Force push updates the CTA to **Force Push** and clears divergence. |
| **Stash** (main button) | Save stash | Optional message, **Include untracked files** (Fork's "Stage new files" behaviour — helper: "By default stash ignores new files until you stage them"), live summary of how many files will be stashed and which stay behind, command preview (`--include-untracked`, `-m`). Saving actually removes those hunks from the working tree. |
| **Stash** `▾` chevron | Stash menu | **Recent Stashes** (last five with message/id/branch/time → opens Stash view) and **Save Snapshot…** (opens Save stash). Empty state shows a muted "Recent Stashes" row like Fork. |
| Repository menu → **New tag…** | New tag | Name (validated against Git ref rules + duplicates), Target commit (HEAD + recent commits), optional annotation message (`git tag -a` vs lightweight). New tags stay **local** (sidebar shows a `local` badge and the ref pill appears in the graph) until pushed. |
| Repository menu → **Interactive rebase…** / All Commits toolbar | Interactive Rebase | See deep dive below. |

**Stash flow is real in the demo:** Save stash hides tracked hunks (and untracked files only when included) so the Unstaged/Staged trees and dirty count shrink; **Pop** restores the hunks and drops the stash; **Apply** restores and keeps it; **Drop** removes it. Stash ids re-index (`stash@{0}` newest). `README.md` (status `U`) demonstrates the untracked-file choice — leave it in the working tree or include it. Empty stash view offers **Save Snapshot…**.

**Tag → push loop:** create `v0.2.2` from the Repository menu → it appears in Tags with a `local` badge → open **Push…** → the hint reads "1 new tag will be pushed (v0.2.2)" → check **Push all tags** (enables Push even when the branch is up-to-date) → both `git push origin <branch>` and `git push origin --tags` are logged; the `local` badge clears.

### Interactive rebase deep dive

The modal is now a real **rebase plan editor** (740px sheet, mobile-friendly):

- **Branch + Onto selectors** — pick which local branch to rebase and any local branch / remote ref / tag as the new base. The replay list is computed live from `base..branch` (oldest → newest, Git todo order); changing base or branch rebuilds it and preserves row actions for commits that remain. No-op ranges show an explanatory empty state and disable Start Rebase.
- **Per-commit actions** — `Pick`, `Reword`, `Edit`, `Squash`, `Fixup`, `Drop`, each with an inline note explaining what happens (`Squash` merges messages and folds into the row above; `Fixup` keeps the previous message; `Edit` pauses after applying). **Reword** swaps the message for an inline input; **↑ / ↓** reorders. `Drop` dims/strikes the row.
- **Live validation** — squash/fixup without an earlier kept commit, empty reword message, and missing base are blocked with an error summary after Start Rebase (focus moves to the bad input, `aria-invalid` is set); errors clear as soon as fixed. Dropping every commit is allowed but warned (`All N commits will be dropped — <branch> will point at <base>`).
- **Options** — **Autosquash** appends `--autosquash` (hint notes if any `fixup!`/`squash!` commits exist in range) and **Simulate conflict (demo)** pauses the replay on the second step (or first if only one) with a conflict in that step's first changed file.
- **Resulting history preview** — shows the resulting commit list with action chips (`pick`, `pick + squash`, …), combined messages for squashes, collapsed commit count (`2 → 1 commit`), rewrite warning ("Force push (`--force-with-lease`) will be needed to update origin/<branch>") and the exact `git rebase -i [--autosquash] <base>` command in the footer.
- **Applying the plan rewrites the demo graph**: replayed commits get fresh SHAs/dates on top of the chosen base, branch ref moves, unreachable old commits are pruned, squashed/fixup file lists are unioned, reworded messages replace originals, drop-all points the branch at the base, ahead count is recomputed and rewritten tracked branches become **diverged** (the Push dialog then demonstrates rejection → Force push with lease). The previous state is snapshotted so the repository **Undo** button performs `git reset --hard ORIG_HEAD` and restores everything.
- **Paused rebase banner** (same calm banner grammar as merge conflicts):
  - **Conflict** — `Rebasing <branch> onto <base> · CONFLICT in <file> · Step X of Y` with **Accept Ours / Accept Theirs / Accept Both**, then **Continue Rebase** (primary) + **Skip Commit** / **Abort Rebase**. Resolution choices log `git checkout --ours/--theirs` / `git merge-file --union`.
  - **Edit stop** — accent-tinted banner `· stopped at <sha> to edit · Step X of Y` with **Continue Rebase** / **Abort Rebase**.
  - Continue replays the plan and logs `git rebase --continue`; Skip drops the conflicted step and logs `git rebase --skip`; Abort clears the paused state and logs `git rebase --abort` without touching history.

### Rebase scenario walkthroughs (what the UI supports end-to-end)

1. **Polish a feature branch before review** — All Commits → Interactive rebase → default `feat/git-ui` onto `main` → set the older commit to `Reword`, the newer to `Squash` → preview shows combined message and `2 → 1 commit` → Start Rebase → graph shows one rewritten commit and ahead `↑1` → Push… warns **diverged** → Push is rejected (non-fast-forward logged) → enable **Force push** → `git push --force-with-lease origin feat/git-ui` succeeds. `Undo` before pushing restores the original tip via `ORIG_HEAD`.
2. **Reorder commits** — move a row with ↑/↓; the preview and GRAPH replay order update; a rewrite warning appears for tracked branches.
3. **Resolve a conflict mid-rebase** — enable **Simulate conflict** (or a real conflict would pause the same way) → banner offers Ours/Theirs/Both → accept → **Continue Rebase**; or **Skip Commit** to drop the conflicting commit; or **Abort Rebase** to leave history untouched.
4. **Stop to amend a commit** — set action `Edit` → Start pauses with the edit banner → amend in Local Changes → **Continue Rebase** finishes the replay.
5. **Drop commits** — mark rows `Drop`; dropping everything moves the branch to the base (warning explains the result).
6. **Rebase on pull** — switch to a behind branch (`fix/csp-gate`) → Pull → check **Rebase instead of merge** and **Stash and reapply local changes** → logs pre-pull stash, `git pull --rebase origin main`, pre-stash pop; behind badge clears and local changes return.
7. **Push tags** — Repository menu → New tag… → `v0.2.2` → sidebar tag shows `local` → Push… → Push all tags → log shows `git push origin --tags` → badge clears.
8. **Stash with untracked files** — Stash `▾` → Save Snapshot… → message optional → leave **Include untracked files** off to stash 4 tracked files while `README.md` stays, or enable it to clean all 5 → Pop/Apply restores them (Apply keeps the stash).
9. **Safe fetch/pull with dirty tree** — Fetch all remotes, Pull with stash & reapply; warnings explain the dirty tree before running.

### Other v7 details

- Repository toolbar tooltips now open the corresponding dialogs; Push stays accent-highlighted with count badge when ahead (or diverged); Undo tooltip switches to `Undo last interactive rebase (reset --hard ORIG_HEAD)` after a rebase.
- New URL params: `modal=push|pull|fetch|stash|tag|rebase`, `diverge=1` (marks current tracked branch diverged for the push-with-lease demo). Old `?modal=rebase` still opens the rebase planner.
- Accessibility: dialogs use `role="dialog"` + `aria-modal` + `aria-labelledby` heading, labelled form controls, native checkboxes with `aria-describedby` hints, `role="alert"` validation, `type="button"` on cancel/close, Enter submits, `Esc`/overlay dismiss, and focus/caret is preserved across rerenders while typing. (Production should prefer native `<dialog>` for top-layer + inert semantics; this prototype keeps the existing full-rerender modal root.)

---

## 1. What's in this version

### Shell
- **46px activity rail** — Projects, Explorer, Search, **Source Control** (dirty badge); Split / Write / Read view toggle; theme toggle; **Preferences** gear (settings only).
- **Status foot** — `Disk · N dirty` + branch pill with quick-switch popover.
- **Responsive ≤900px** — sidebar becomes a drawer (hamburger in the mobile strip), panes stack.

### Repository column (Fork-inspired, Spectre-native)
- **Action-only strip**: **Fetch, Pull, Push, Stash, Undo** + **Git output log** + **Simulate merge conflict** fill the 32px sidebar strip (no separate action row and no redundant "Repository" text label — the rail entry and `⋯` repo menu already identify the context; saves vertical and horizontal space). Icon-only Quiet Rails buttons with tooltips/aria-labels; Push is highlighted when ahead and carries a count badge. The sidebar is 272px wide in Git views.
- **Strip menu (`⋯`)** → Spectre-styled Repository popover (grouped sections, header/footer, branch + dirty + account status): *Refresh status, Reveal in File Explorer, Open console here, Copy repository path* · *New branch…, New tag…, Interactive rebase…* · *Repository & editor preferences…*.
- **Local Changes lives in the sidebar** (Fork-style split): while Local Changes is active, the sidebar shows **Unstaged** (fills the top, scrolls independently) and **Staged** (anchored at the bottom, capped at 46% height, scrolls independently) sections with `Stage` / `Unstage` header buttons and collapsible folder trees (status badge, format glyph, leaf file name, hover stage/unstage, full-path tooltip) in place of the Branches/Remotes/Tags/Stashes sections. A draggable horizontal splitter sits between Unstaged and Staged: drag it vertically to resize both trees (15–85%), use `↑`/`↓` when focused, or double-click it to reset to the automatic layout; the ratio is remembered in `localStorage`. Branches, remotes, tags, stashes and submodules return when All Commits (or Stash) is open. The main pane is now just the full-width diff + composer — no extra changed-files column.
- **Unified sidebar search row** (one box, one place, same styling in every view — modelled on the Local Changes filter):
  - **Local Changes**: filters changed files (`Filter changed files`).
  - **All Commits**: searches commits with the Fork-style options menu opened from a compact chevron inside the box — field **Commit message / Author / Path / Diff content** and scope **Repository / Current branch** (with checkmarks). Matching commits filter the graph list and the graph strip shows the count (`1 of 9 commits`). The sidebar below keeps showing the full Branches / Remotes / Tags / Stashes tree (filterable by funnel + eye actions).
  - **Stash**: filters refs (same box, legacy ref text filter).
  - No sidebar mode tabs row, no "Search Commits" heading, no second selector row or helper note — roughly 75px of vertical space saved; the graph toolbar has no search input either. Clear button inside the box, `Esc` closes the options menu first then clears the query.
  - When a reference filter text query is active in Stash view, auto-expands matching refs, hides empty sections, highlights matches, shows counts (`2/4`), supports `Esc` / clear button and empty state.
- **Ref funnel filters**: hover any branch, folder, remote or tag → funnel button filters the Commit Graph to commits reachable from that ref. Plain-click = exclusive; **Ctrl/⌘-click** adds to a multi-ref filter. Works with folders (`feat/*`) and tags/remotes. Filter chips + Clear appear in a **filter panel above the commit graph**. The funnel on the current branch toggles filtering by it (and keeps tracking after a branch switch) — there is no redundant "Filter active branch" button in the graph toolbar.
- **Hide / restore refs**: eye button hides a branch/folder/remote/tag from the sidebar and ref pills; a **Hidden (n)** section restores them. Checked-out branches stay visible.
- Pinned Local Changes / Commit Graph, Branches with `feat/` `fix/` folders, Remotes, Tags, Stashes.

### Local Changes — diff-first (Fork-inspired layout, Spectre chrome)
- **Sidebar changed-file trees** (`Split`/`Read`): Unstaged / Staged sections with `Stage` / `Unstage` header buttons, nested collapsible folders (`apps › web › src › git › …`), status badge squares (`M` / `U` / `A` / `D`), format glyph, hover stage/unstage action, and a `Filter changed files` box. Demo data includes nested paths so the tree grouping is visible. Selecting a file closes the mobile sidebar drawer.
- **Large diff pane**: file strip with status/path/+adds/−dels, copy diff, open in authoring workspace, and Fork-style **diff toolbar**:
  - **Ignore whitespace** — whitespace-only del/add pairs collapse into context (try `architecture.mmd`).
  - **Show whitespace characters** — renders spaces/tabs as `·` / `→`.
  - **Word wrap** — wraps long diff lines inside the pane/cells.
  - **Decrease / Increase context lines** — recalculates hunk context around the full old/new file (0–20 lines).
  - **Show entire file** — expands the whole file with hunk markers; collapsed-gap rows `⋯ N unchanged lines` jump to this too.
  - **Split diff** — two aligned panes with the hunk header repeated in each pane, paired del/add rows, and plain muted empty cells; unified mode stacks `−` / `+` lines with old/new line-number columns. Neither mode shows a `+` / `−` sign gutter — the row wash and tinted text carry the change.
  - **Word-level intra-line highlights** — token (word/punctuation) LCS diff marks the exact changed words inside paired `−` / `+` lines with stronger pink/green washes in **both unified and split** views (Fork-style); unpaired added/removed lines keep plain line washes. Changed lines tint all code text with the add/del foreground; unchanged context lines keep lightweight **syntax highlighting**.
- **Flat Fork-style hunks**: borderless teal `@@ … @@ label` headers on the editor surface, horizontal scroll, no per-hunk card or header band. Hovering or focusing a hunk draws a 1px accent highlight border around it, and hunk actions stay invisible until then: a small white pill floats at the top-right of the visible hunk (pinned while scrolling a tall hunk) with **Stage** + **Discard…** for unstaged hunks, or **Unstage** for staged hunks. **Discard…** opens a compact inline `Discard hunk?` confirm (`Cancel` / `Discard`); `Esc` or clicking elsewhere cancels. Staged hunks have no extra left-edge stripe or tag — the `Unstage` action communicates their state.
- **Docked commit composer**: subject (+50-char counter), 2-row Description, Amend checkbox, **Commit split button** (`Commit & Push`, `Amend last commit`). `Ctrl/⌘+Enter` still commits.
- **View toggle now drives Local Changes**:
  - **Split** — Repository sidebar with Unstaged/Staged file trees + full-width diff + composer
  - **Write** — focus mode: full-width diff + composer, sidebar hidden on desktop (mobile drawer still works)
  - **Read** — visual preview only (`HEAD` / `Visual Diff` / `Working`) for DBML ERD, Mermaid, Markdown, OpenAPI, with the changed-file tree still in the sidebar
- The visual preview is **no longer the default side pane** — it lives in `Read` mode (plus stash view), so reviewing text diffs gets the full width.

### Accounts & authentication (inside the Repository menu)
- The **Repository menu (`⋯`)** ends with an **ACCOUNTS** section: a row showing the active account avatar/status dot, username, server, online/offline status and account count, plus an **Accounts…** action. Clicking it opens the Accounts modal. The small account name was removed from the menu header so the account lives in one place (branch + dirty stay in the header).
- The **gear** popover is settings-only **Preferences** (editor font size, line numbers, spellcheck, scroll sync) — it no longer carries any account entry or offline dot.
- The Accounts modal is Fork-style: account list with avatars/status dots, `+` / `−`, account hero link, **Account | Repositories** tabs, fields (Server Type, Authentication Type, Username, Status), **Update token…** inline flow (sets account online), **Enable Notifications**, and per-account repositories with visibility/access.
- `+` opens an **Add account** form (GitHub / GitLab / Bitbucket, username, access token; empty token adds an offline account). `−` removes the selected account (keeps at least one).
- Prototype only: tokens are not persisted anywhere. Production must use the OS keychain (Tauri), VS Code `SecretStorage`, or OAuth device flow — never `localStorage`/IndexedDB.

### All Commits (Commit Graph), Stash, Conflicts, Log, Authoring
- **All Commits** (renamed from Commit Graph in the sidebar to match Fork's repository view): multi-lane SVG DAG, pinned WIP row, ref pills with branch/remote/tag/check glyphs, author avatar + name, short SHA and absolute date columns, field-aware search highlighting, reachable-from-ref filtering, Jump to HEAD, **Ctrl/⌘+Click multi-select compare** (Shift+Click also works), double-click a commit row to open the commit window, interactive rebase modal (also reachable from the Repository popover).
- **Quick compare between commits** — plain click selects one commit; **Ctrl/⌘+click** another toggles a second selected commit for comparison. Both rows (and both graph nodes) stay highlighted in the accent selection color. The details pane switches to **Changes** and shows a `Compare <base.sha> ↔ <target.sha>` header with both commit rows (older/base first, newer/target second), a combined changed-file tree across the commit range, and real base→target diffs for the selected file. Ctrl/⌘+clicking the same commit again, clicking `Clear`, or plain-clicking any commit returns to the single-commit view. The **Commit** tab also lists the files changed between the pair with inline compare diffs.
- **Unified 32px top strips** — All Commits uses the same flat design language as the Local Changes diff strip: left context (`branch` glyph + current branch + `↑2` / `9 commits` or `1 of 9 commits`), right flat 24px icon-only tools (Jump to HEAD, Interactive rebase, Appearance) with tooltips/aria-labels and the muted `Ctrl+Click to compare · Double-click opens commit window` hint — no boxed text buttons.
- **Appearance menu** (toolbar icon): **Theme** Light / Dark and **Commit List Layout**:
  - **Horizontal** — full-width single-line commit rows on top (message, author, SHA, date columns) with commit details below.
  - **Vertical** — narrow two-line commit column on the left (author/SHA/date line + refs/message line) with commit details on the right.
- **Commit details tabs — `Commit | Changes`** (plus an **open in separate window** button). There is no repository File Tree tab: Spectre's own file explorer already covers browsing repository files, so commit details stay focused on the commit and its changes.
  - **Commit**: author block with avatar + date, REFS pills, full SHA with copy, clickable PARENTS (navigates to that commit), commit message, changed-files list with status badges and **Expand All / Collapse All**; each file row expands to an inline diff (hunk headers, old/new line numbers, stacked del/add, shared diff toolbar options). In compare mode it lists the files changed between the two selected commits and expands to base→target diffs.
  - **Changes**: compact commit context row (avatar, author, SHA, date, message) + folder-tree of changed files (file status badges, file icons) with search filter, **show unchanged files** eye toggle (adds the rest of the repo dimmed), flat/tree toggle, expand-all/collapse-all chevrons; selecting a file shows its diff on the right — or an “Unchanged in this commit” note for unchanged files. In compare mode this row becomes the compare header; the tree spans the compared range and the diff is computed base→target.
- **Detached commit window**: title bar (avatar, author, short SHA, date, commit message) with minimize / maximize / close, same Commit / Changes tabs and content. `Esc` closes it. Available from the popout button in the details tabs or by double-clicking a commit row.
- **Sidebar**: `Local Changes` (count), `All Commits` (count), Filter (contextual: changed files vs refs), then either the Unstaged/Staged file trees (Local Changes) or Branches, Remotes, Tags, Stashes, **Submodules**, Hidden refs with funnel / hide actions (All Commits / Stash).
- **Stash view** — pop / apply / drop + visual diff preview.
- **Conflict banner** — Simulate Conflict → Accept Ours / Theirs / Both → Continue Merge / Abort.
- **Git output drawer** — shell-command log for every action.
- **Authoring workspace** — Explorer badges, tabs with dirty dots, split editor + rendered preview (now respects Preferences font size / line numbers), `Review Changes` shortcut.

### URL parameters (handy for sharing/tuning a screen)

| Parameter | Values | Effect |
| :--- | :--- | :--- |
| `theme` | `light` / `dark` | Start theme (also remembered in `localStorage`) |
| `rail` | `git` / `files` / `search` / `projects` | Initial rail view |
| `view` | `changes` / `graph` / `stash` / `history` | Initial Git view (`history` = File History & Blame) |
| `historyFile` | file path e.g. `schema.dbml` | File opened in File History & Blame view |
| `historyTab` | `history` / `blame` | Initial tab inside File History & Blame view |
| `layout` | `split` / `editor` / `preview` | Git: sidebar file trees + diff / diff-only focus / visual preview · Authoring: split / editor / preview |
| `diff` | `unified` / `side` | Diff style (side = side-by-side) |
| `entire` | `1` | Show entire file in diffs on load |
| `wrap` | `1` | Word wrap diff lines on load |
| `ws` | `show` / `ignore` | Show whitespace characters / ignore whitespace-only changes |
| `list` | `horizontal` / `vertical` | All Commits layout (default horizontal) |
| `tab` | `commit` / `changes` | Active commit-details tab |
| `preview` | `before` / `diff` / `after` | Visual preview mode |
| `branch` | `main` / `feat/git-ui` / `feat/dbml-erd` / `fix/csp-gate` | Current branch |
| `file` | `schema.dbml` / `architecture.mmd` / `README.md` / `api.yaml` / `notes.md` | Active explorer/editor file |
| `q` | any text | Pre-fill the subtle ref filter (Stash view) |
| `search` | any text | Pre-fill the All Commits search query |
| `searchField` | `message` / `author` / `path` / `content` | Commit search field (default message) |
| `searchScope` | `repo` / `branch` | Commit search scope (default repo) |
| `filter` | comma list e.g. `branch:feat/git-ui,folder:feat` | Active ref filters (keys: `branch:`, `folder:`, `remote:`, `tag:`) |
| `accounts` | `1` | Open Accounts modal on load |
| `prefs` | `1` | Open Preferences popover on load |
| `menu` | `repo` / `search` | Open Repository popover / Search options menu on load |
| `conflict` | `1` | Start with merge-conflict banner |
| `log` | `1` | Start with Git output drawer open |
| `commit` | commit id e.g. `c9` | Selected commit in the graph |
| `compare` | commit id e.g. `c3` | Second commit selected for comparison with `commit` |
| `modal` | `rebase` / `push` / `pull` / `fetch` / `stash` / `tag` / `branch` / `reset` / `rename` | Open a Git dialog on load (rebase planner, push, pull, fetch, save stash, new tag, new branch, safe reset, rename branch) |
| `runtime` | `disk` / `sandbox` | Switch between Disk mode (Desktop / VSIX) and Browser Sandbox mode (local-only Git) |
| `diverge` | `1` | Mark the current tracked branch diverged so Push demonstrates force-with-lease / rejection |

Examples: `?runtime=sandbox`, `?modal=branch`, `?modal=reset&view=graph&commit=c6`, `?layout=preview`, `?view=graph&list=vertical&tab=changes`, `?view=graph&commit=c6&compare=c3&tab=changes`, `?view=graph&commit=c2&tab=changes&diff=side&entire=1`, `?view=graph&search=eval&searchField=content`, `?layout=editor&diff=side`, `?view=graph&filter=branch:feat/git-ui`, `?accounts=1`, `?prefs=1`, `?menu=repo`, `?theme=dark`, `?modal=rebase&view=graph`, `?modal=push&diverge=1`, `?modal=pull`, `?modal=stash`, `?modal=tag`.

---

## 2. Design decisions / differences from Fork screenshots

- **Not a Fork clone.** We reuse Fork's interaction model (diff-first Local Changes, sidebar ref filter + funnel filters, accounts dialog), but render it with Spectre's Quiet Rails tokens, 32px strips, teal accent, sidebar section grammar, popover language and icon-only rail conventions.
- **Repository actions live in a title-less 32px action strip** (icon-only buttons with tooltips) — merged into the strip instead of a separate action row and stripped of the redundant "Repository" label, saving 32px vertically and roughly 65px horizontally. The sidebar widens to 272px in Git views so the actions and nested file trees fit. A compact mobile-only bar carries the drawer hamburger at ≤900px.
- **Repository menu is Spectre-native** — grouped sections with icons, repo header (branch / dirty), the **ACCOUNTS** row (active account + `Accounts…` → Accounts modal) and local path footer; only actions relevant to Spectre's workspace (no Git Flow / Git LFS / Worktree / Treemap / Benchmark copy-paste). `Interactive rebase…` opens the existing modal; `Repository & editor preferences…` opens the Preferences popover.
- **Local Changes puts the diff first** (Fork layout): the Repository sidebar swaps its Branches/Remotes/Tags/Stashes tree for nested Unstaged / Staged changed-file trees while Local Changes is active (Unstaged grows from the top, Staged anchors at the bottom — both scroll independently; the filter box switches to changed files), leaving the full-width diff + docked composer as the main pane; visual preview is secondary via the **Read** view mode. The diff controls mirror Fork's control set (ignore whitespace, whitespace characters, word wrap, context ±, whole file, **Split diff**) but use Quiet Rails icon buttons and teal active washes. The hunk surface follows Fork's simplified model: no sign gutter, flat borderless hunk headers, hunk actions hidden until hover/focus and pinned to the visible hunk's top-right, and an inline confirm before discarding a hunk.
- **Commit layouts match Fork's naming** — Horizontal = full-width list on top with details underneath; Vertical = narrow list column on the left with details on the right — surfaced through the appearance menu (Theme + Commit List Layout) instead of Fork's top toolbar.
- **Commit details use a Commit / Changes tab model** while keeping Spectre's tabs, author block, status badges and tokens. Fork's third "File Tree" tab is intentionally dropped: Spectre is a workspace editor with its own built-in file explorer/tree, so duplicating a full-repository browser inside commit details was redundant. The detached commit window mirrors Fork's separate commit window with Spectre chrome (and supports minimize / maximize / close).
- **Multi-commit compare is Ctrl/⌘+Click** (Fork-style multi-select): click a commit, then Ctrl/⌘+click another (Shift+Click still works as an alias). Both rows and graph nodes stay highlighted in the accent selection color; the details pane shows the two commit rows older→newer, a combined changed-file tree across the compared range, and base→target diffs. Plain-clicking any commit, Ctrl/⌘+clicking the compare row again, or `Clear` returns to single-commit details. Mock compare diffs are derived from the existing demo diff/snapshot tables rather than a real git object store.
- **View toggle is meaningful everywhere**: Split / Write / Read map to Sidebar file trees + Diff / Diff-only focus / Visual preview in Git, and Split / Write / Read in authoring. Tooltips update per context.
- **Accounts live inside the Repository menu** (not the gear, not a toolbar chip): the gear stays a settings-only Preferences popover, while account identity/status and the `Accounts…` entry sit alongside the other repository-level actions.
- **Filters** are reachable both ways: free-text sidebar Filter (like Fork's "Filter") and reachable-from-ref funnel filters in the sidebar with a chip panel above the commit graph (no duplicate toolbar button).
- **One search surface**: every sidebar view shares the same single-row search box (Local Changes filters changed files; All Commits searches commits with the Fork-style field + scope menu tucked behind an inline chevron) instead of tabs, headings or a second search box in the graph toolbar.
- **Consistent strip language**: Local Changes diff strip, the commit-graph strip and commit-detail strips all use 32px Quiet Rails headers with left context and flat icon-only tools on the right — no boxed toolbar buttons.
- **Syntax highlighting, paired split view and token-level intra-line highlights** keep diffs readable without external libraries; highlighting is intentionally lightweight (DBML / Mermaid / YAML keywords, types, strings, numbers) and applies to unchanged context lines, while changed lines use Fork-style add/del foreground tinting so the change reads first. Both unified and split views use the same token LCS pairing so changed words — not just whole lines — stand out.
- **Other refinements kept**: focus/caret + scroll preservation across renders, safe DOM builder (no `innerHTML`), dark `color-scheme`, `prefers-reduced-motion`, `Esc` closes modal → prefs → repo menu → commit menu → branch popover → discard confirm → mobile drawer → ref filter, `Ctrl/Cmd+Enter` commit, full keyboard focus restoration.

---

## 3. Fine-tuning checklist / open questions

- **Local Changes density**: Repository sidebar 272px at desktop now carries the action strip, nav and nested changed-file trees; try `?layout=editor` for diff-focus. Per-folder hover stage/unstage is wired in v8; consider drag-and-drop between Unstaged and Staged or multi-select next.
- **Diff features next**: line-level staging checkboxes (Fork-style), collapsible unchanged lines per-gap (currently gap click jumps to whole file), synchronized independent side-by-side horizontal scroll, image/binary diff rendering. (Hunk navigation `Alt+↑`/`Alt+↓` is wired in v8.)
- **Commit details next**: compare mode currently pairs two commits via Ctrl/⌘+click and derives diff content from the mock snapshot/diff tables; consider arbitrary multi-commit selection, compare with working tree, commit details Spacebar popup, remembering collapsed files per commit across sessions, search match markers on the minimap.
- **Composer**: commit split menu currently has `Commit & Push` + `Amend last commit`; `Commit & Push` still pushes directly while the toolbar Push opens the dialog — confirm whether it should open the Push dialog with Push all tags / force options later; add co-author / hooks output? Is 2-row Description right?
- **Repository menu items**: `New branch…`, `New tag…`, `Interactive rebase…`, Runtime toggle (`Disk` ↔ `Browser Sandbox`), and Push/Pull/Fetch/Stash dialogs are all wired. `Copy repository path` now copies via `navigator.clipboard.writeText`. Accounts live here (section row above the footer in Disk mode) — decide whether multiple accounts should list individually in a submenu later.
- **Remote / rebase simulation limits**: only the `origin` remote and `origin/main` remote branch are modelled; Push/Pull/Fetch simulate network results; rebase `Edit` pauses without a real editor; conflict file is derived from the replayed commit's first changed file; stash snapshots restore hunks saved at stash time (later edits to the same hunk are not merged). Production should wire these to real `GitProvider` commands and handle non-fast-forward errors from the server.
- **Accounts**: real auth providers, token validation, SSH key management, notification integration, repository-permission scopes; keychain/SecretStorage design must be settled before implementation.
- **Filters & search**: the unified search box searches commits in All Commits via field/scope; refs are filtered by funnel + eye actions (no separate text filter on refs there). Consider adding a "Filter refs" field option if needed, regex/case toggles, or a keyboard shortcut to focus the sidebar search; multi-filter UX hint discoverability; maybe add "Hide checked-out" override.
- **Graph**: row density (32px), 4 lanes, filter panel placement; compact mode?
- **Language**: `Local Changes` vs `Changes`, `Commit Graph` vs `History`; `Read` mode naming for visual preview.
- **Mobile**: current ≤900px keeps the changed-file trees in the slide-over sidebar drawer (hamburger in the mobile strip); selecting a file closes the drawer so the diff/preview fills the screen. Consider quick file switcher tabs (Changes / Diff / Preview) if drawer switching feels slow.

---

## 4. Intended production mapping (not built here)

| Prototype piece | Target |
| :--- | :--- |
| Sidebar action strip / repo menu + Accounts entry / commit split | `packages/state/git/` `GitProvider` commands (`status`, `fetch`, `pull`, `push`, `stash`, `reflog`, `stageHunk`, `commit`, `rebase`, `branches`, `tags`). Tauri (Rust + git CLI), VS Code (Node host + git CLI), Web (`isomorphic-git`, local-only). |
| Diff-first Local Changes | New Lit components under `apps/web/src/git/` (`git-changes-view`, `git-change-tree`, `git-diff-pane`, `git-composer`), with the change trees mounted in the Source Control sidebar; diff parser in `packages/core/git/diff-parser.ts`; syntax tokens reuse existing highlight tokens (`syntax-tokens.css`). |
| Visual preview (Read mode / stash / time-travel) | Existing viewers (`packages/preview/viewers/dbml-viewer.ts`, `diagram-viewer.ts`, `markdown-viewer.ts`) with diff overlays. |
| Accounts modal & token flow | `packages/state/git/auth/` — OS keychain via Tauri plugin / VS Code `SecretStorage`; OAuth device flow or PAT entry; server providers (GitHub/GitLab/Bitbucket); token status checks and notification settings. Never store tokens in IndexedDB/localStorage. |
| Ref filters (text + funnel reachable sets) | `packages/state/git/ref-filter.ts` — pure ref matching + commit reachability via `git rev-list <refs>`; persisted per repo/workspace. |
| Activity rail / status foot / gear / repo menu | Extend `<activity-rail>` (Git entry, settings-only gear), `<workspace-status-bar>` (branch chip/popover), Preferences popover (editor settings only), and the Repository menu (grouped actions + Accounts row opening the Accounts modal). |

## 5. Verification done on this prototype

- No console errors (Chromium, 1440×920 desktop, 441–500px narrow, light + dark).
- Screens checked visually: Local Changes Split / Write (sidebar hidden focus) / Read (preview + file tree sidebar), nested Unstaged/Staged trees in the Repository sidebar, action-only sidebar strip (no "Repository" text), unified flat commit-graph strip matching the diff strip, same single-row search box in Local Changes + All Commits (inline search-options chevron, no tabs/heading/extra row), unified field/scope options menu, unified + **Split diff** + entire-file + ignore-whitespace + show-whitespace + word-wrap, flat borderless hunk headers repeated per split pane, no sign gutter, add/del tinted line text, hover/focus hunk pill pinned top-right (also while scrolling a tall hunk), discard confirm state, Commit tab with all files expanded, Changes tab with folder tree + diff, Ctrl/⌘+Click two-commit compare (both rows highlighted, compare header with both commit rows, combined tree, base→target diff, Commit-tab inline compare diffs), Horizontal and Vertical commit layouts, Appearance menu (light/dark + layout switch), detached commit window (Changes & Commit tabs, maximized), filtered Graph, narrow layout, light + dark.
- Interactions exercised: changed-file filter (`schema` → Unstaged 1/5, Staged 1/1, counts update, clear restores), switching Local Changes ↔ All Commits swaps sidebar trees ↔ refs and updates the same search box placeholder (`Filter changed files` ↔ `Commit message`), folder expand/collapse in the changed-file tree, per-file stage/unstage moves rows between Unstaged/Staged, selecting a file updates the diff, commit details show only Commit / Changes tabs, Repository menu ACCOUNTS row shows active account/server/status/count and opens the Accounts modal (gear popover is settings-only), All Commits inline chevron opens search options menu, switching field (Author query `Maya` → 1 of 9 commits) and scope (Repository / Current branch), commit search highlight, graph strip flat tools Jump to HEAD / Interactive rebase / Appearance (icon tooltips + aria-labels), Commit Graph horizontal/vertical switch via Appearance, theme switch from Appearance, outside-click popover close, parent-hash navigation, Ctrl+Click compare (toggles second commit, both rows/nodes selected, range file tree, base→target diff, Clear / repeat Ctrl+Click / plain click exit; Shift+Click alias), double-click commit row → window, window minimize/maximize/close/Esc, Commit tab Expand All/Collapse All + per-file toggle, Changes tree search / show unchanged files / select unchanged / flat-tree switch / expand-collapse, diff toolbar all seven controls (ignore whitespace collapses the whitespace-only `architecture.mmd` line, context ± recalculates hunk headers, whole file expands all 26 Cargo.toml lines, Split diff toggle), word-level intra-line highlights present in both unified and split views (right side shows new `role_id uuid…`, not old text), split paired cells with aligned divider, hunk hover/focus shows `Stage` + `Discard…` pinned top-right, `Stage`/`Unstage` updates counts and the hover action label, `Discard…` → `Discard hunk?` with `Cancel`/`Esc` keep and `Discard` remove the hunk, commit flow (new commit appears in list + details), plus earlier sidebar/accounts/filter/rebase/stash/conflict flows.
- **v7 verification**: automated headless-Edge CDP run covering 176 assertions with zero console errors — Fetch (default/all-remotes command, submit, Esc), Pull (remote/branch/Into, Rebase toggle, Stash toggle callout, submit on behind branch with stash & rebase log sequence), Push (branch/target/status, Push all tags, Force push label + `--force-with-lease`, up-to-date disabled, diverged rejection error, successful force push after rewrite), Stash (chevron menu Recent Stashes + Save Snapshot, message typing preserves focus/caret, untracked include/exclude summary + command, save hides 4 vs 5 files, Pop restores, Apply keeps, Drop re-indexes, Save Snapshot from empty stash view), New tag (validation empty/invalid/duplicate, annotated command, local badge, push-all-tags enablement + log + badge clear), Pull rebase with pre-pull stash, rebase modal (oldest-first rows, base/branch switches, empty state, autosquash flag, validation errors + aria-invalid, reword preview, squash combined result + rewrite warning, graph rewrite/squash/reword/drop-all, conflict Accept Ours → Continue → reorder check, Abort, Skip, Edit stop/Continue, Undo via ORIG_HEAD restoring commits/tip/ahead), URL params (`modal=*`, `diverge=1`), dark theme, narrow-width modal fit, modal Enter submit, existing Local Changes filter/stage-unstage, All Commits search, Accounts modal, Escape handling. Screenshots inspected for Fetch/Pull/Push/Save stash/Stash menu/Rebase planner/Squash+conflict preview/Conflict banner/Resolved banner/Post-continue graph/Diverged push/Rejected push/Force push/New tag dark/Rebase dark/narrow Pull & Rebase.
