// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../packages/ui/git/git-diff-view';
import '../packages/ui/git/git-graph-view';
import '../packages/ui/git/git-console-window';
import type { SpectreGitDiff } from '../packages/ui/git/git-diff-view';
import type { SpectreGitGraph } from '../packages/ui/git/git-graph-view';
import type { SpectreGitConsole } from '../packages/ui/git/git-console-window';
import type { GitCommitDetail, GitLogEntry } from '../packages/core/git/types';
import {
  DEFAULT_COMMITS,
  FULL_GIT_CAPABILITIES,
  makeConflict,
  makeDiff
} from './helpers/fake-git-provider';

function collectEvents<T = any>(el: HTMLElement, name: string): T[] {
  const events: T[] = [];
  el.addEventListener(name, (e) => events.push((e as CustomEvent<T>).detail));
  return events;
}

async function mountDiff(props: Partial<SpectreGitDiff> = {}): Promise<SpectreGitDiff> {
  const el = document.createElement('spectre-git-diff') as SpectreGitDiff;
  Object.assign(el, props);
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

async function mountGraph(props: Partial<SpectreGitGraph> = {}): Promise<SpectreGitGraph> {
  const el = document.createElement('spectre-git-graph') as SpectreGitGraph;
  Object.assign(el, props);
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

async function mountConsole(props: Partial<SpectreGitConsole> = {}): Promise<SpectreGitConsole> {
  const el = document.createElement('spectre-git-console') as SpectreGitConsole;
  el.capabilities = { ...FULL_GIT_CAPABILITIES };
  Object.assign(el, props);
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

describe('spectre-git-diff interactions', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('renders clean vs select-file empty states and meta notes with file actions', async () => {
    const el = await mountDiff({ isClean: true });
    expect(el.renderRoot.querySelector('.empty-title')?.textContent).toBe('Working tree clean');
    el.isClean = false;
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.empty-title')?.textContent).toBe('Select a file');

    el.diff = makeDiff('src/app.ts', {
      renamedFrom: 'old.ts',
      similarity: 80,
      modeChange: '100644 → 100755',
      eolWarning: 'LF → CRLF',
      raw: 'RAWDIFF'
    });
    await el.updateComplete;
    const meta = el.renderRoot.querySelector('.meta-bar')?.textContent || '';
    expect(meta).toContain('Renamed from old.ts (80%)');
    expect(meta).toContain('Mode 100644 → 100755');
    expect(meta).toContain('Line endings LF → CRLF');

    const history = collectEvents<{ path: string }>(el, 'open-history');
    const openFile = collectEvents<{ path: string }>(el, 'open-file');
    (el.renderRoot.querySelector('button[aria-label="File history and blame"]') as HTMLButtonElement).click();
    (el.renderRoot.querySelector('button[aria-label="Open file in authoring workspace"]') as HTMLButtonElement).click();
    expect(history).toEqual([{ path: 'src/app.ts' }]);
    expect(openFile).toEqual([{ path: 'src/app.ts' }]);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    });
    (el.renderRoot.querySelector('button[aria-label="Copy unified diff"]') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith('RAWDIFF'));
  });

  it('uses the shared quiet scrollbar and flat accent hunk styling', async () => {
    const styles = (customElements.get('spectre-git-diff') as unknown as { styles?: unknown }).styles;
    const css = Array.isArray(styles) ? styles.map(String).join('') : String(styles ?? '');
    expect(css).toContain('*::-webkit-scrollbar');
    expect(css).toContain('@supports (-moz-appearance: none)');
    expect(css).not.toContain('@supports not selector(::-webkit-scrollbar)');
    expect(css).toMatch(/\.hunk-head\s*\{[^}]*color:\s*var\(--accent-fg/);
    expect(css).toMatch(/\.diff-gap-row\s*\{[^}]*background:\s*transparent/);
    expect(css).not.toMatch(/\.diff-gap-row\s*\{[^}]*border-top:\s*1px dashed/);
  });

  it('clarifies split/wrap conflict, navigates changed files, and opens overflowing diff menu', async () => {
    const el = await mountDiff({
      diff: makeDiff('src/app.ts'),
      wordWrap: true,
      fileNavIndex: 1,
      fileNavCount: 3
    });
    const nav = collectEvents<{ delta: number }>(el, 'file-nav');
    expect(el.renderRoot.querySelector('.file-path-dir')?.textContent).toBe('src/');
    expect(el.renderRoot.querySelector('.file-path-name')?.textContent).toBe('app.ts');
    expect(el.renderRoot.querySelector('.file-nav-count')?.textContent).toBe('2 of 3');
    (el.renderRoot.querySelector('button[aria-label="Next changed file"]') as HTMLButtonElement).click();
    (el.renderRoot.querySelector('button[aria-label="Previous changed file"]') as HTMLButtonElement).click();
    expect(nav).toEqual([{ delta: 1 }, { delta: -1 }]);

    const splitBtn = el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Split diff"]')!;
    expect(splitBtn.disabled).toBe(true);
    expect(splitBtn.getAttribute('aria-pressed')).toBe('false');
    expect(splitBtn.title).toContain('word wrap');

    el.wordWrap = false;
    el.sideBySide = false;
    await el.updateComplete;
    expect((el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Unified diff"]')!).getAttribute('aria-pressed')).toBe('true');
    expect((el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Split diff"]')!).getAttribute('aria-pressed')).toBe('false');

    el.sideBySide = true;
    await el.updateComplete;
    expect((el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Split diff"]')!).getAttribute('aria-pressed')).toBe('true');
    expect((el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Word wrap"]')!).disabled).toBe(true);

    // Overflow menu opens from the "..." trigger and closes after choosing an action.
    const trigger = el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="More diff actions"]')!;
    trigger.click();
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.tools-menu')).not.toBeNull();
    expect(el.renderRoot.querySelector('.tools-menu')?.textContent).toContain('Show entire file');
    const menuCopy = Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.tools-menu-item')).find((b) =>
      b.textContent?.includes('Copy unified diff')
    )!;
    menuCopy.click();
    await el.updateComplete;
    expect(el.overflowOpen).toBe(false);
  });

  it('emits diff-option events for toolbar toggles and clamps context controls', async () => {
    const el = await mountDiff({ diff: makeDiff(), contextLines: 3 });
    const emitted = collectEvents<Record<string, any>>(el, 'diff-option');
    const click = (label: string) =>
      (el.renderRoot.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement).click();

    click('Ignore whitespace');
    click('Show whitespace characters');
    click('Word wrap');
    click('Decrease context lines');
    click('Increase context lines');
    click('Show entire file');
    click('Split diff');
    expect(emitted).toEqual([
      { key: 'ignoreWhitespace' },
      { key: 'showWhitespace', value: true },
      { key: 'wordWrap', value: true },
      { key: 'contextDelta', delta: -1 },
      { key: 'contextDelta', delta: 1 },
      { key: 'entireFile' },
      { key: 'sideBySide' }
    ]);

    el.contextLines = 0;
    await el.updateComplete;
    expect(
      (el.renderRoot.querySelector('button[aria-label="Decrease context lines"]') as HTMLButtonElement).disabled
    ).toBe(true);
    el.contextLines = 20;
    await el.updateComplete;
    expect(
      (el.renderRoot.querySelector('button[aria-label="Increase context lines"]') as HTMLButtonElement).disabled
    ).toBe(true);
  });

  it('selects changed lines, stages selection, and requires 2-step discard confirmation', async () => {
    const el = await mountDiff({ diff: makeDiff() });
    const staged = collectEvents<{ path: string; lineIndices: number[] }>(el, 'stage-lines');
    const discarded = collectEvents<{ path: string; lineIndices: number[] }>(el, 'discard-lines');

    // Select the single added line
    const addLines = el.renderRoot.querySelectorAll<HTMLElement>('.diff-line.add');
    expect(addLines.length).toBeGreaterThanOrEqual(1);
    (addLines[0].querySelector('.ln.selectable') as HTMLElement).click();
    await el.updateComplete;
    const stageSelected = el.renderRoot.querySelector<HTMLButtonElement>('.hunk-action.stage')!;
    expect(stageSelected.textContent).toBe('Stage 1');
    stageSelected.click();
    expect(staged).toHaveLength(1);
    expect(staged[0].path).toBe('src/app.ts');
    expect(staged[0].lineIndices).toHaveLength(1);
    await el.updateComplete;

    // Select a line again then discard it with the 2-step confirmation
    (addLines[0].querySelector('.ln.selectable') as HTMLElement).click();
    await el.updateComplete;
    const discardSelected = el.renderRoot.querySelector<HTMLButtonElement>('.hunk-action.discard')!;
    expect(discardSelected.textContent).toBe('Discard 1');
    discardSelected.click();
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.discard-prompt-lbl')?.textContent).toContain('Discard hunk?');
    expect(discarded).toHaveLength(0);
    (el.renderRoot.querySelector('.hunk-action.discard-confirm') as HTMLButtonElement).click();
    expect(discarded).toHaveLength(1);
    expect(discarded[0].lineIndices).toEqual(staged[0].lineIndices);

    // Staged mode swaps to unstage-lines and hides discard
    el.stagedMode = true;
    await el.updateComplete;
    const unstaged = collectEvents<{ path: string }>(el, 'unstage-lines');
    (el.renderRoot.querySelector('.hunk-action.stage') as HTMLButtonElement).click();
    expect(unstaged).toHaveLength(1);
    expect(el.renderRoot.querySelector('.hunk-action.discard')).toBeNull();
  });

  it('handles binary and large-file cards with stage/unstage and reveal actions', async () => {
    const el = await mountDiff({
      diff: makeDiff('logo.png', {
        binary: { mime: 'image', oldSizeBytes: 10, newSizeBytes: 20 },
        hunks: []
      })
    });
    const stageFile = collectEvents<{ path: string }>(el, 'stage-file');
    const unstageFile = collectEvents<{ path: string }>(el, 'unstage-file');
    expect(el.renderRoot.querySelector('.binary-card')).not.toBeNull();
    const stageBtn = el.renderRoot.querySelector<HTMLButtonElement>('.binary-head button')!;
    expect(stageBtn.textContent?.trim()).toBe('Stage File');
    stageBtn.click();
    expect(stageFile).toEqual([{ path: 'logo.png' }]);

    el.stagedMode = true;
    await el.updateComplete;
    const unstageBtn = el.renderRoot.querySelector<HTMLButtonElement>('.binary-head button')!;
    expect(unstageBtn.textContent?.trim()).toBe('Unstage File');
    unstageBtn.click();
    expect(unstageFile).toEqual([{ path: 'logo.png' }]);

    el.stagedMode = false;
    el.diff = makeDiff('bundle.min.js', {
      largeFile: { sizeBytes: 3_000_000, lineCount: 1000, sizeLabel: '2.9 MB' },
      hunks: []
    });
    await el.updateComplete;
    const reveal = collectEvents<{ path: string }>(el, 'diff-reveal-large');
    const buttons = Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.empty-card button'));
    buttons.find((b) => b.textContent?.includes('Load diff anyway'))!.click();
    expect(reveal).toEqual([{ path: 'bundle.min.js' }]);
    buttons.find((b) => b.textContent?.includes('Stage File'))!.click();
    expect(stageFile).toEqual([{ path: 'logo.png' }, { path: 'bundle.min.js' }]);
  });

  it('resolves UU conflicts with picks, select-all, conflict navigation, and emits assembled output', async () => {
    const conflict = makeConflict('src/app.ts', 'UU');
    conflict.blocks.push({
      id: 'b2',
      title: 'Conflict 2',
      baseLines: ['base2'],
      oursStart: 3,
      oursLines: ['ours two'],
      theirsStart: 3,
      theirsLines: ['theirs two'],
      pickOrder: [],
      manualText: null
    });
    conflict.segments.push({ kind: 'conflict', blockId: 'b2' });
    const el = await mountDiff({ conflict });
    const saved = collectEvents<{ path: string; content: string }>(el, 'conflict-save');

    const saveBtn = () =>
      Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        b.textContent?.trim().startsWith('Save')
      )!;
    expect(saveBtn().disabled).toBe(true);
    expect(el.renderRoot.querySelectorAll('.merge-unresolved')).toHaveLength(2);

    // Select all from ours label
    const allA = el.renderRoot.querySelector<HTMLInputElement>('input[aria-label="Select all from main"]')!;
    allA.click();
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.merge-unresolved')).toHaveLength(0);
    expect(saveBtn().disabled).toBe(false);
    saveBtn().click();
    expect(saved).toHaveLength(1);
    expect(saved[0].path).toBe('src/app.ts');
    expect(saved[0].content).toContain('ours line');
    expect(saved[0].content).toContain('ours two');
    expect(saved[0].content).not.toContain('theirs line');

    // Next/previous conflict navigation highlights Conflict 2
    (el.renderRoot.querySelector('button[aria-label="Next conflict"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.merge-band-head.active')?.textContent).toContain('Conflict 2');
    (el.renderRoot.querySelector('button[aria-label="Previous conflict"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.merge-band-head.active')?.textContent).toContain('Conflict 1');
  });

  it('resolves modify/delete conflicts with keep and delete actions and opens file', async () => {
    const el = await mountDiff({ conflict: makeConflict('gone.txt', 'UD') });
    const saved = collectEvents<{ content: string }>(el, 'conflict-save');
    const openFile = collectEvents<{ path: string }>(el, 'open-file');
    (Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Keep Modified')
    ) as HTMLButtonElement).click();
    (Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Accept Delete')
    ) as HTMLButtonElement).click();
    expect(saved.map((s) => s.content)).toEqual(['keep', 'delete']);
    (el.renderRoot.querySelector('button[aria-label="Open file in authoring workspace"]') as HTMLButtonElement).click();
    expect(openFile).toEqual([{ path: 'gone.txt' }]);
  });
});

describe('spectre-git-graph interactions', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  const detail: GitCommitDetail = {
    commit: DEFAULT_COMMITS[0],
    files: [
      { path: 'src/app.ts', status: 'M', additions: 1, deletions: 1 },
      { path: 'docs/guide.md', status: 'A', additions: 4, deletions: 0 }
    ],
    totalAdditions: 5,
    totalDeletions: 1
  };

  it('emits commit-select, ctrl-click compare, parent jump, and focused detail events', async () => {
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail
    });
    const selects = collectEvents<{ sha: string }>(el, 'commit-select');
    const compares = collectEvents<{ baseSha: string; targetSha: string }>(el, 'commit-compare');
    const focused = collectEvents<{ expanded: boolean }>(el, 'detail-focus-change');
    const rows = el.renderRoot.querySelectorAll<HTMLElement>('.row');

    rows[1].click();
    expect(selects).toEqual([{ sha: DEFAULT_COMMITS[1].sha }]);

    rows[2].dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
    expect(compares).toEqual([
      { baseSha: DEFAULT_COMMITS[0].sha, targetSha: DEFAULT_COMMITS[2].sha }
    ]);

    (el.renderRoot.querySelector('.parent-link') as HTMLButtonElement).click();
    expect(selects[1]).toEqual({ sha: DEFAULT_COMMITS[1].sha });

    // No fake modal dialog exists anymore.
    expect(el.renderRoot.querySelector('dialog.commit-dlg')).toBeNull();

    // Double click expands the inline commit detail review.
    rows[1].dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await el.updateComplete;
    expect(el.detailExpanded).toBe(true);
    expect(el.classList.contains('is-detail-focused')).toBe(true);
    expect(focused).toEqual([{ expanded: true }]);

    // Focus button toggles back out.
    (el.renderRoot.querySelector('button[aria-label="Exit focused commit details"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.detailExpanded).toBe(false);
    expect(el.classList.contains('is-detail-focused')).toBe(false);
    expect(focused).toEqual([{ expanded: true }, { expanded: false }]);

    // Focus button enters again; Escape exits.
    (el.renderRoot.querySelector('button[aria-label="Focus commit details"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.detailExpanded).toBe(true);
    expect(el.classList.contains('is-detail-focused')).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await el.updateComplete;
    expect(el.detailExpanded).toBe(false);
    expect(focused).toEqual([
      { expanded: true },
      { expanded: false },
      { expanded: true },
      { expanded: false }
    ]);
  });

  it('opens the commit context menu with all history actions and emits commit-action', async () => {
    const el = await mountGraph({ commits: DEFAULT_COMMITS, selectedSha: DEFAULT_COMMITS[0].sha, detail });
    const actions = collectEvents<{ action: string; sha: string }>(el, 'commit-action');
    const row = el.renderRoot.querySelectorAll<HTMLElement>('.row')[1];
    const expected: Array<[string, string]> = [
      ['New branch here…', 'branch'],
      ['New tag here…', 'tag'],
      ['Checkout detached', 'detach'],
      ['Cherry-pick', 'cherry-pick'],
      ['Revert', 'revert'],
      ['Reset branch here…', 'reset']
    ];
    for (const [label, action] of expected) {
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 60 }));
      await el.updateComplete;
      const item = Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.ctx-item')).find((b) =>
        b.textContent?.includes(label)
      )!;
      expect(item).not.toBeUndefined();
      item.click();
      expect(actions.at(-1)).toEqual({ action, sha: DEFAULT_COMMITS[1].sha });
    }
    expect(actions.map((a) => a.action)).toEqual(expected.map(([, a]) => a));
  });

  it('wires changes-tab tree tools, diff cache requests, open-history, filter chips, and compare clear', async () => {
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail,
      detailTab: 'changes',
      activeFilterChips: [
        { key: 'branch:main', label: 'main' },
        { key: 'folder:feature', label: 'feature/*' }
      ],
      compareSha: DEFAULT_COMMITS[1].sha
    });
    const treeRequests = collectEvents<{ sha: string }>(el, 'request-commit-tree');
    const diffRequests = collectEvents<{ path: string; sha: string }>(el, 'request-commit-file-diff');
    const openedHistory = collectEvents<{ path: string }>(el, 'open-history');
    const removedChips = collectEvents<{ key: string }>(el, 'remove-filter-chip');

    expect(el.renderRoot.querySelector('.compare-panel')).not.toBeNull();
    expect(el.renderRoot.querySelector('.filter-chip')?.textContent).toContain('main');

    // Selecting a changed file requests its commit diff
    (el.renderRoot.querySelector('.tree-file-row[title="src/app.ts"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(diffRequests.map((r) => r.path)).toContain('src/app.ts');
    expect(diffRequests[0].sha).toBe(DEFAULT_COMMITS[1].sha);

    // Show unchanged requests tree because commitTreePaths is empty
    (el.renderRoot.querySelector('button[aria-label="Show unchanged files"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(treeRequests).toEqual([{ sha: DEFAULT_COMMITS[1].sha }]);

    // Filter files narrows tree (scope to main detail pane — the popout dialog renders a second copy)
    const mainTree = () =>
      el.renderRoot.querySelector('.detail-body.changes-mode .commit-changes')!;
    const search = mainTree().querySelector<HTMLInputElement>(
      'input[aria-label="Search files in commit changes"]'
    )!;
    search.value = 'guide';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    expect(mainTree().querySelectorAll('.tree-file-row')).toHaveLength(1);
    expect(mainTree().querySelector('.tree-file-row')?.textContent).toContain('guide.md');

    // Flat toggle updates pressed state
    const flatBtn = el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Toggle flat or folder tree"]')!;
    flatBtn.click();
    await el.updateComplete;
    expect(flatBtn.getAttribute('aria-pressed')).toBe('true');
    (el.renderRoot.querySelector('button[aria-label="Toggle flat or folder tree"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(
      el.renderRoot.querySelector('button[aria-label="Toggle flat or folder tree"]')?.getAttribute('aria-pressed')
    ).toBe('false');

    // Clear filter then collapse/expand folders
    search.value = '';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    const collapse = el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Collapse all folders"]')!;
    collapse.click();
    await el.updateComplete;
    expect(mainTree().querySelector('.tree-folder-btn')?.getAttribute('aria-expanded')).toBe('false');
    (el.renderRoot.querySelector('button[aria-label="Expand all folders"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(mainTree().querySelector('.tree-folder-btn')?.getAttribute('aria-expanded')).toBe('true');

    // Open history from changes tree? use commit tab file history button after switching back
    el.detailTab = 'commit';
    await el.updateComplete;
    (el.renderRoot.querySelector('button[aria-label="File history"]') as HTMLButtonElement).click();
    expect(openedHistory).toEqual([{ path: 'src/app.ts' }]);

    // Filter chip removal + clear all
    (el.renderRoot.querySelector('button[aria-label="Remove filter main"]') as HTMLButtonElement).click();
    expect(removedChips).toEqual([{ key: 'branch:main' }]);
    const clearAll = collectEvents(el, 'clear-all-filters');
    (Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.filter-chips-bar button')).find((b) =>
      b.textContent?.includes('Clear all')
    ) as HTMLButtonElement).click();
    expect(clearAll).toHaveLength(1);

    // Clear compare button
    const clearCompare = collectEvents(el, 'commit-clear-compare');
    (Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Clear compare')
    ) as HTMLButtonElement).click();
    expect(clearCompare).toHaveLength(1);
  });

  it('filters commits by search field and handles empty results', async () => {
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail
    });
    const search = el.renderRoot.querySelector<HTMLInputElement>('input[aria-label="Search commits"]')!;
    search.value = 'Bob Ops';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.row')).toHaveLength(1);
    expect(el.renderRoot.textContent).toContain('1 commit');
    expect(el.renderRoot.textContent).toContain('Filtered');

    const field = el.renderRoot.querySelector<HTMLSelectElement>('select[aria-label="Search field"]')!;
    field.value = 'message';
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.row')).toHaveLength(0);
    expect(el.renderRoot.textContent).toContain('No commits match your filter.');

    field.value = 'author';
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.row')).toHaveLength(1);
  });

  it('supports vertical commit list layout, commit context header, and changed-file navigation', async () => {
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail,
      listLayout: 'vertical',
      detailTab: 'changes'
    });
    expect(el.classList.contains('list-vertical')).toBe(true);
    const rows = el.renderRoot.querySelectorAll<HTMLElement>('.row');
    expect(rows[0].classList.contains('vertical')).toBe(true);
    expect(rows[0].querySelector('.graph-v-content')).not.toBeNull();
    expect(rows[0].querySelector('.graph-v-bottom')?.textContent).toContain(DEFAULT_COMMITS[0].subject);
    expect(rows[0].querySelector('.graph-v-top')?.textContent).toContain(DEFAULT_COMMITS[0].shortSha);

    const splitter = el.renderRoot.querySelector('.graph-h-splitter')!;
    expect(splitter.getAttribute('aria-orientation')).toBe('vertical');
    expect(splitter.getAttribute('aria-label')).toContain('Resize');

    const context = el.renderRoot.querySelector('.commit-context')!;
    expect(context.querySelector('.commit-context-sha')?.textContent).toContain(DEFAULT_COMMITS[0].shortSha);
    expect(context.querySelector('.commit-context-subject')?.textContent).toContain(DEFAULT_COMMITS[0].subject);
    expect(context.querySelector('.commit-context-meta')?.textContent).toContain(DEFAULT_COMMITS[0].author);

    // Layout toggle emits the layout change event.
    const layoutEvents = collectEvents<{ layout: string }>(el, 'commit-list-layout-change');
    (
      el.renderRoot.querySelector('button[aria-label="Horizontal commit list layout"]') as HTMLButtonElement
    ).click();
    expect(layoutEvents).toEqual([{ layout: 'horizontal' }]);

    // Changed-file tree has prev/next navigation wired to the diff strip.
    expect(el.renderRoot.querySelectorAll<HTMLButtonElement>('.tree-file-row').length).toBe(2);
    expect(
      el.renderRoot.querySelector('.tree-file-row.selected')?.getAttribute('title')
    ).toBe('src/app.ts');
    (el.renderRoot.querySelector('button[aria-label="Next changed file"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.changesSelectedFile).toBe('docs/guide.md');
    expect(
      el.renderRoot.querySelector('.tree-file-row.selected')?.getAttribute('title')
    ).toBe('docs/guide.md');
    (el.renderRoot.querySelector('button[aria-label="Previous changed file"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.changesSelectedFile).toBe('src/app.ts');
  });

  it('drags and resets the vertical-layout splitter with per-layout persistence', async () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail,
      listLayout: 'vertical'
    });
    expect(el.splitRatio).toBeCloseTo(0.42, 2);
    const splitter = el.renderRoot.querySelector<HTMLElement>('.graph-h-splitter')!;
    const container = splitter.parentElement!;
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 1000,
      bottom: 600,
      width: 1000,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({})
    } as DOMRect);

    const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 420, clientY: 100 });
    Object.defineProperty(down, 'pointerId', { value: 1 });
    splitter.dispatchEvent(down);
    expect(el.isResizingSplit).toBe(true);
    const move = new MouseEvent('pointermove', { bubbles: true, clientX: 600, clientY: 100 });
    Object.defineProperty(move, 'pointerId', { value: 1 });
    splitter.dispatchEvent(move);
    await el.updateComplete;
    expect(el.splitRatio).toBeCloseTo(0.6, 2);
    const up = new MouseEvent('pointerup', { bubbles: true, clientX: 600, clientY: 100 });
    Object.defineProperty(up, 'pointerId', { value: 1 });
    splitter.dispatchEvent(up);
    expect(el.isResizingSplit).toBe(false);
    expect(localStorage.getItem('spectre_git_graph_split_ratio_vertical')).toBe('0.600');

    // Switching back to horizontal loads its own persisted ratio (default 0.52).
    el.listLayout = 'horizontal';
    await el.updateComplete;
    expect(el.splitRatio).toBeCloseTo(0.52, 2);
    el.listLayout = 'vertical';
    await el.updateComplete;
    expect(el.splitRatio).toBeCloseTo(0.6, 2);

    // Double-click resets only the current layout.
    splitter.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await el.updateComplete;
    expect(el.splitRatio).toBeCloseTo(0.42, 2);
    expect(localStorage.getItem('spectre_git_graph_split_ratio_vertical')).toBe('0.420');
  });
});

describe('spectre-git-console interactions', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  const logs: GitLogEntry[] = [
    { id: 1, ts: '10:00:00', cmd: 'git status', out: 'clean', exitCode: 0, durationMs: 5, kind: 'git', expanded: false },
    { id: 2, ts: '10:00:01', cmd: 'git push', out: 'rejected', exitCode: 1, durationMs: 9, kind: 'error', expanded: true }
  ];

  it('handles window controls, tabs, error filtering, log toggling, and clear actions', async () => {
    const el = await mountConsole({
      open: true,
      activeTab: 'activity',
      logs,
      mode: 'sandbox',
      capabilities: { ...FULL_GIT_CAPABILITIES, nativeTerminal: true }
    });
    const dlg = el.renderRoot.querySelector<HTMLDialogElement>('dialog.console-dlg')!;
    expect(dlg.hasAttribute('open')).toBe(true);
    expect(el.renderRoot.querySelector('.titlebar .pill')?.textContent).toContain('Sandbox · Local Git');

    const events: string[] = [];
    for (const name of [
      'console-minimize',
      'console-toggle-maximize',
      'console-close',
      'console-clear-logs',
      'console-open-terminal'
    ]) {
      el.addEventListener(name, () => events.push(name));
    }
    (el.renderRoot.querySelector('button[aria-label="Minimize console window"]') as HTMLButtonElement).click();
    (el.renderRoot.querySelector('button[aria-label="Maximize console window"]') as HTMLButtonElement).click();
    (el.renderRoot.querySelector('button[aria-label="Close console window"]') as HTMLButtonElement).click();
    expect(events).toEqual(['console-minimize', 'console-toggle-maximize', 'console-close']);

    const filters = collectEvents<{ filter: string }>(el, 'console-filter');
    const tabs = collectEvents<{ tab: string }>(el, 'console-tab');
    const toggles = collectEvents<{ id: number }>(el, 'console-toggle-log');
    (Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.sub-actions button')).find((b) =>
      b.textContent?.includes('Errors (1)')
    ) as HTMLButtonElement).click();
    (Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.sub-actions button')).find((b) =>
      b.textContent?.trim() === 'Clear'
    ) as HTMLButtonElement).click();
    expect(filters).toEqual([{ filter: 'errors' }]);
    expect(events).toContain('console-clear-logs');

    // Click expanded log header toggles id 2
    const heads = el.renderRoot.querySelectorAll<HTMLButtonElement>('.log-head');
    expect(heads).toHaveLength(2);
    heads[1].click();
    expect(toggles).toEqual([{ id: 2 }]);

    // Switch filter to errors in props hides successful rows
    el.filter = 'errors';
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.log-row')).toHaveLength(1);
    expect(el.renderRoot.querySelector('.log-row')?.classList.contains('is-error')).toBe(true);

    // Console tab buttons
    const tabButtons = el.renderRoot.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabButtons[1].click();
    expect(tabs).toEqual([{ tab: 'console' }]);

    // Maximized label
    el.maximized = true;
    await el.updateComplete;
    expect(el.renderRoot.querySelector('button[aria-label="Restore console size"]')).not.toBeNull();
  });

  it('runs commands from input, history, presets, handles clear, and appends capping transcript', async () => {
    const el = await mountConsole({
      open: true,
      activeTab: 'console',
      mode: 'disk',
      branch: 'main',
      capabilities: { ...FULL_GIT_CAPABILITIES, nativeTerminal: true }
    });
    const runs = collectEvents<{ command: string }>(el, 'console-run');
    const terminal = collectEvents(el, 'console-open-terminal');
    (Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Open native terminal')
    ) as HTMLButtonElement).click();
    expect(terminal).toHaveLength(1);

    const input = el.renderRoot.querySelector<HTMLInputElement>('#git-console-input')!;
    input.value = 'git status';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(runs).toEqual([{ command: 'git status' }]);

    // ArrowUp recalls submitted command
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
    await el.updateComplete;
    expect(input.value).toBe('git status');
    // ArrowDown clears
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    await el.updateComplete;
    expect(input.value).toBe('');

    // Local "clear" command empties transcript without emitting
    input.value = 'clear';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(runs).toHaveLength(1);

    // Preset chip emits console-run
    const chip = el.renderRoot.querySelector<HTMLButtonElement>('.presets .chip')!;
    const chipCmd = chip.textContent!.trim();
    chip.click();
    expect(runs[1]).toEqual({ command: chipCmd });

    // appendResult adds output rows and caps at 60
    el.appendResult('git log', { stdout: 'abc123', stderr: '', exitCode: 0, durationMs: 2 });
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.entry')).toHaveLength(1);
    expect(el.renderRoot.querySelector('.entry-out')?.textContent).toContain('abc123');
    el.appendResult('git fail', { stdout: '', stderr: 'fatal: nope', exitCode: 128, durationMs: 2 });
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.entry')).toHaveLength(2);
    expect(el.renderRoot.querySelectorAll('.entry.is-error')).toHaveLength(1);
    for (let i = 0; i < 65; i++) {
      el.appendResult(`cmd ${i}`, { stdout: String(i), stderr: '', exitCode: 0, durationMs: 1 });
    }
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.entry')).toHaveLength(60);
  });

  it('shows minimized pill with error count and emits restore / close', async () => {
    const el = await mountConsole({
      open: true,
      minimized: true,
      activeTab: 'activity',
      logs
    });
    const pill = el.renderRoot.querySelector<HTMLElement>('.minimized-pill')!;
    expect(pill.textContent).toContain('1 err');
    let restored = 0;
    let closed = 0;
    el.addEventListener('console-restore', () => { restored++; });
    el.addEventListener('console-close', () => { closed++; });
    pill.click();
    expect(restored).toBe(1);
    (pill.querySelector('button[aria-label="Close console window"]') as HTMLButtonElement).click();
    expect(closed).toBe(1);
    expect(restored).toBe(1);
  });
});
