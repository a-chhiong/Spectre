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

async function openDiffMenu(el: SpectreGitDiff): Promise<void> {
  if (!el.renderRoot.querySelector('.tools-menu')) {
    (el.renderRoot.querySelector('button[aria-label="More diff actions"]') as HTMLButtonElement).click();
    await el.updateComplete;
  }
}

function diffMenuItem(el: SpectreGitDiff, label: string): HTMLButtonElement {
  return el.renderRoot.querySelector(
    `.tools-menu button[aria-label="${label}"]`
  ) as HTMLButtonElement;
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
    await openDiffMenu(el);
    diffMenuItem(el, 'File history and blame').click();
    await el.updateComplete;
    await openDiffMenu(el);
    diffMenuItem(el, 'Open file in authoring workspace').click();
    await el.updateComplete;
    expect(history).toEqual([{ path: 'src/app.ts' }]);
    expect(openFile).toEqual([{ path: 'src/app.ts' }]);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    });
    await openDiffMenu(el);
    diffMenuItem(el, 'Copy unified diff').click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith('RAWDIFF'));
  });

  it('uses the shared quiet scrollbar and grey non-selectable hunk headers', async () => {
    const styles = (customElements.get('spectre-git-diff') as unknown as { styles?: unknown }).styles;
    const css = Array.isArray(styles) ? styles.map(String).join('') : String(styles ?? '');
    expect(css).toContain('*::-webkit-scrollbar');
    expect(css).toContain('@supports (-moz-appearance: none)');
    expect(css).not.toContain('@supports not selector(::-webkit-scrollbar)');
    expect(css).toMatch(/\.hunk-head\s*\{[^}]*color:\s*var\(--text-3/);
    expect(css).toMatch(/\.hunk-head\s*\{[^}]*user-select:\s*none/);
    expect(css).toMatch(/\.sbs-hunk-hdr\s*\{[^}]*color:\s*var\(--text-3/);
    expect(css).toMatch(/\.sbs-hunk-hdr\s*\{[^}]*user-select:\s*none/);
    expect(css).toMatch(/\.tok-str\s*\{\s*color:\s*#b45309/);
    expect(css).toMatch(/\.tok-key\s*\{\s*color:\s*#0e7490/);
    expect(css).toMatch(/\.hunk\.staged\s*\{\s*background:\s*transparent/);
    expect(css).toMatch(/\.diff-gap-row\s*\{[^}]*background:\s*transparent/);
    expect(css).not.toMatch(/\.diff-gap-row\s*\{[^}]*border-top:\s*1px dashed/);
    expect(css).not.toMatch(/repeating-linear-gradient/);
    expect(css).toMatch(/\.sbs-pane\s*\{[^}]*overscroll-behavior:\s*contain/);
    expect(css).toMatch(/\.scroll\s*\{[^}]*overscroll-behavior:\s*contain/);
    expect(css).toMatch(/\*::-webkit-scrollbar-thumb\s*\{[^}]*color-mix\(/);
    // Hunk hover highlight is a full overlay border above sticky gutters (all four edges).
    expect(css).not.toMatch(/\.hunk\s*\{[^}]*outline:/);
    expect(css).toMatch(
      /\.hunk::after,\s*\.change-block::after,\s*\.sbs-hunk-block::after,\s*\.sbs-change-block::after\s*\{[^}]*inset:\s*0;[^}]*border:\s*1px solid transparent;[^}]*pointer-events:\s*none;[^}]*z-index:\s*5;/
    );
    expect(css).toMatch(/\.hunk:hover::after[^{]*\{[^}]*border-color:\s*var\(--accent/);
    expect(css).not.toMatch(/\.sbs-pane\.(left|right)[^{]*box-shadow:\s*inset/);
  });

  it('keeps file stage/discard actions out of the diff bar and overflow menu', async () => {
    const el = await mountDiff({ diff: makeDiff('src/app.ts') });
    expect(el.renderRoot.querySelector('.file-actions')).toBeNull();
    expect(el.renderRoot.querySelector('button[aria-label="Previous hunk"]')).toBeNull();
    expect(el.renderRoot.querySelector('button[aria-label="Next hunk"]')).toBeNull();
    expect(el.renderRoot.querySelector('.file-nav')).toBeNull();
    await openDiffMenu(el);
    const menuText = el.renderRoot.querySelector('.tools-menu')?.textContent || '';
    expect(menuText).not.toContain('Stage file');
    expect(menuText).not.toContain('Unstage file');
    expect(menuText).not.toContain('Discard');
    // View controls live only on the bar, never duplicated inside the overflow menu.
    expect(menuText).not.toContain('Unified diff');
    expect(menuText).not.toContain('Split diff');
    expect(menuText).not.toContain('Show entire file');
    expect(menuText).not.toContain('context lines');
    expect(menuText).toContain('File History & Blame');
    expect(menuText).toContain('Copy unified diff');
    expect(menuText).toContain('Open in authoring workspace');
  });

  it('clarifies split/wrap conflict, exposes view controls on the bar, and opens overflowing diff menu', async () => {
    const el = await mountDiff({
      diff: makeDiff('src/app.ts'),
      wordWrap: true
    });
    expect(el.renderRoot.querySelector('.file-path-dir')?.textContent).toBe('src/');
    expect(el.renderRoot.querySelector('.file-path-name')?.textContent).toBe('app.ts');

    // All view controls stay directly on the diff bar; the overflow menu mirrors them for compact layouts.
    for (const label of [
      'Unified diff',
      'Split diff',
      'Ignore whitespace',
      'Show whitespace characters',
      'Word wrap',
      'Show entire file',
      'Decrease context lines',
      'Increase context lines'
    ]) {
      expect(el.renderRoot.querySelector(`.direct-tools button[aria-label="${label}"]`)).not.toBeNull();
    }

    const directBtn = (label: string) =>
      el.renderRoot.querySelector<HTMLButtonElement>(`.direct-tools button[aria-label="${label}"]`)!;
    const splitBtn = directBtn('Split diff');
    expect(splitBtn.disabled).toBe(true);
    expect(splitBtn.getAttribute('aria-pressed')).toBe('false');
    expect(splitBtn.title).toContain('word wrap');

    el.wordWrap = false;
    el.sideBySide = false;
    await el.updateComplete;
    expect(directBtn('Unified diff').getAttribute('aria-pressed')).toBe('true');
    expect(directBtn('Split diff').getAttribute('aria-pressed')).toBe('false');

    el.sideBySide = true;
    await el.updateComplete;
    expect(directBtn('Split diff').getAttribute('aria-pressed')).toBe('true');
    expect(directBtn('Word wrap').disabled).toBe(true);

    // Overflow menu opens from the "..." trigger and closes after choosing an action.
    await openDiffMenu(el);
    expect(el.renderRoot.querySelector('.tools-menu')).not.toBeNull();
    expect(el.renderRoot.querySelector('.tools-menu')?.textContent).not.toContain('Show entire file');
    const menuCopy = Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.tools-menu-item')).find((b) =>
      b.textContent?.includes('Copy unified diff')
    )!;
    menuCopy.click();
    await el.updateComplete;
    expect(el.overflowOpen).toBe(false);
  });

  it('syncs side-by-side panes without scroll echo or staircase empty stripes', async () => {
    const hunks = makeDiff('src/app.ts').hunks;
    const el = await mountDiff({
      diff: { ...makeDiff('src/app.ts'), hunks },
      sideBySide: true,
      wordWrap: false
    });
    const panes = el.renderRoot.querySelectorAll<HTMLElement>('.sbs-pane');
    expect(panes).toHaveLength(2);
    const left = panes[0];
    const right = panes[1];

    left.scrollTop = 120;
    left.dispatchEvent(new Event('scroll'));
    expect(right.scrollTop).toBe(120);

    // A delayed echo scroll event from the follower must not bounce back to the source.
    right.scrollTop = 80;
    right.dispatchEvent(new Event('scroll'));
    expect(left.scrollTop).toBe(120);

    // Moving the wheel to the other pane makes it the active scroll source.
    right.dispatchEvent(new Event('wheel', { bubbles: true }));
    right.scrollTop = 40;
    right.dispatchEvent(new Event('scroll'));
    expect(left.scrollTop).toBe(40);
  });

  it('emits diff-option events for toolbar toggles and clamps context controls', async () => {
    const el = await mountDiff({ diff: makeDiff(), contextLines: 3 });
    const emitted = collectEvents<Record<string, any>>(el, 'diff-option');
    const directBtn = (label: string) =>
      el.renderRoot.querySelector<HTMLButtonElement>(`.direct-tools button[aria-label="${label}"]`)!;
    const click = async (label: string) => {
      directBtn(label).click();
      await el.updateComplete;
    };

    await click('Ignore whitespace');
    await click('Show whitespace characters');
    await click('Split diff');
    await click('Word wrap');
    await click('Decrease context lines');
    await click('Increase context lines');
    await click('Show entire file');
    expect(emitted).toEqual([
      { key: 'ignoreWhitespace' },
      { key: 'showWhitespace', value: true },
      { key: 'sideBySide' },
      { key: 'wordWrap', value: true },
      { key: 'contextDelta', delta: -1 },
      { key: 'contextDelta', delta: 1 },
      { key: 'entireFile' }
    ]);

    el.contextLines = 0;
    await el.updateComplete;
    expect(directBtn('Decrease context lines').disabled).toBe(true);
    el.contextLines = 20;
    await el.updateComplete;
    expect(directBtn('Increase context lines').disabled).toBe(true);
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

    // Double click expands the inline commit detail review in focus mode.
    rows[1].dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await el.updateComplete;
    expect(el.detailExpanded).toBe(true);
    expect(el.classList.contains('is-detail-focused')).toBe(true);
    expect(focused).toEqual([{ expanded: true }]);
    // Layout toggle stays present and operable while focused.
    expect(el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Vertical commit list layout"]')?.disabled).toBe(false);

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

    // Filter chips live inline in the graph strip (no extra notice row);
    // removal + clear all still work.
    expect(el.renderRoot.querySelector('.filter-chips-bar')).toBeNull();
    (el.renderRoot.querySelector('button[aria-label="Remove filter main"]') as HTMLButtonElement).click();
    expect(removedChips).toEqual([{ key: 'branch:main' }]);
    const clearAll = collectEvents(el, 'clear-all-filters');
    (Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.strip-filters button')).find((b) =>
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
    expect(el.renderRoot.querySelector('.git-tab')?.textContent).toContain('1');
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

  it('supports vertical commit list layout and changed-file navigation without a redundant context row', async () => {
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

    // No separate commit-context row duplicating the selected row.
    expect(el.renderRoot.querySelector('.commit-context')).toBeNull();

    // Layout toggle emits the layout change event.
    const layoutEvents = collectEvents<{ layout: string }>(el, 'commit-list-layout-change');
    (
      el.renderRoot.querySelector('button[aria-label="Horizontal commit list layout"]') as HTMLButtonElement
    ).click();
    expect(layoutEvents).toEqual([{ layout: 'horizontal' }]);

    // Changed-file navigation happens through the file tree, with no extra header arrows.
    expect(el.renderRoot.querySelectorAll<HTMLButtonElement>('.tree-file-row').length).toBe(2);
    expect(
      el.renderRoot.querySelector('.tree-file-row.selected')?.getAttribute('title')
    ).toBe('src/app.ts');
    expect(el.renderRoot.querySelector('button[aria-label="Next changed file"]')).toBeNull();
    expect(el.renderRoot.querySelector('button[aria-label="Previous changed file"]')).toBeNull();
    (el.renderRoot.querySelector('.tree-file-row[title="docs/guide.md"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.changesSelectedFile).toBe('docs/guide.md');
    expect(
      el.renderRoot.querySelector('.tree-file-row.selected')?.getAttribute('title')
    ).toBe('docs/guide.md');
    (el.renderRoot.querySelector('.tree-file-row[title="src/app.ts"]') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(el.changesSelectedFile).toBe('src/app.ts');
  });

  it('resizes and persists the Changes tree pane by grabbing its splitter', async () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail,
      detailTab: 'changes'
    });
    expect(el.changesTreeWidth).toBe(248);
    expect(el.style.getPropertyValue('--git-changes-tree-w')).toBe('248px');
    const splitter = el.renderRoot.querySelector<HTMLElement>('.changes-tree-splitter')!;
    expect(splitter).not.toBeNull();
    expect(splitter.getAttribute('aria-orientation')).toBe('vertical');
    expect(splitter.getAttribute('aria-label')).toContain('Resize');
    const container = splitter.parentElement!;
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 0,
      right: 900,
      bottom: 600,
      width: 800,
      height: 600,
      x: 100,
      y: 0,
      toJSON: () => ({})
    } as DOMRect);

    const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 348, clientY: 100 });
    Object.defineProperty(down, 'pointerId', { value: 1 });
    splitter.dispatchEvent(down);
    expect(el.isResizingChangesTree).toBe(true);
    const move = new MouseEvent('pointermove', { bubbles: true, clientX: 448, clientY: 100 });
    Object.defineProperty(move, 'pointerId', { value: 1 });
    splitter.dispatchEvent(move);
    await el.updateComplete;
    expect(el.changesTreeWidth).toBe(348);
    expect(el.style.getPropertyValue('--git-changes-tree-w')).toBe('348px');
    const up = new MouseEvent('pointerup', { bubbles: true, clientX: 448, clientY: 100 });
    Object.defineProperty(up, 'pointerId', { value: 1 });
    splitter.dispatchEvent(up);
    expect(el.isResizingChangesTree).toBe(false);
    expect(localStorage.getItem('spectre_git_changes_tree_width')).toBe('348');

    // Clamps width so the diff pane always keeps room.
    const down2 = new MouseEvent('pointerdown', { bubbles: true, clientX: 448, clientY: 100 });
    Object.defineProperty(down2, 'pointerId', { value: 2 });
    splitter.dispatchEvent(down2);
    const move2 = new MouseEvent('pointermove', { bubbles: true, clientX: 950, clientY: 100 });
    Object.defineProperty(move2, 'pointerId', { value: 2 });
    splitter.dispatchEvent(move2);
    await el.updateComplete;
    expect(el.changesTreeWidth).toBe(560);
    const up2 = new MouseEvent('pointerup', { bubbles: true, clientX: 950, clientY: 100 });
    Object.defineProperty(up2, 'pointerId', { value: 2 });
    splitter.dispatchEvent(up2);
    expect(localStorage.getItem('spectre_git_changes_tree_width')).toBe('560');

    // Keyboard arrows nudge and double-click resets.
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await el.updateComplete;
    expect(el.changesTreeWidth).toBe(544);
    splitter.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await el.updateComplete;
    expect(el.changesTreeWidth).toBe(248);
    expect(localStorage.getItem('spectre_git_changes_tree_width')).toBe('248');
  });

  it('uses Chromium-safe :host selectors so focused Commit/Changes hide the graph list', async () => {
    const styles = (customElements.get('spectre-git-graph') as unknown as { styles?: unknown }).styles;
    const css = Array.isArray(styles) ? styles.map(String).join('') : String(styles ?? '');
    expect(css).toMatch(/\.split\s*\{[^}]*display:\s*flex/);
    expect(css).toContain(':host(.is-detail-focused) .list');
    expect(css).toContain(':host(.is-detail-focused) .graph-h-splitter');
    expect(css).toContain(':host(.is-detail-focused) .detail');
    expect(css).toContain(':host(.is-graph-focused) .list');
    // :host(...):not(...) fails to match in Chromium/WebView2, leaving the list visible.
    expect(css).not.toMatch(/:host\([^)]*\):not\(/);
  });

  it('compacts horizontal commit rows in narrow panes without horizontal scrolling', async () => {
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail
    });
    const styles = (customElements.get('spectre-git-graph') as unknown as { styles?: unknown }).styles;
    const css = Array.isArray(styles) ? styles.map(String).join('') : String(styles ?? '');
    expect(css).toMatch(/:host\s*\{[^}]*container-type:\s*inline-size/);
    expect(css).toMatch(/@container\s*\(max-width:\s*720px\)/);
    expect(css).toMatch(
      /@container\s*\(max-width:\s*720px\)[\s\S]*?\.list\s*\{[^}]*min-height:\s*max\(200px,\s*42%\)[^}]*overflow-x:\s*hidden/
    );
    expect(css).toMatch(
      /@container\s*\(max-width:\s*720px\)[\s\S]*?:host\(\.list-vertical\)\s+\.split\.graph-only\s+\.list[\s\S]*?flex:\s*1 1 0/
    );
    expect(css).toMatch(
      /@container\s*\(max-width:\s*720px\)[\s\S]*?\.row:not\(\.vertical\)\s*\{[^}]*grid-template-columns:\s*var\(--graph-graph-w,\s*78px\)\s+minmax\(0,\s*1fr\)/
    );
    expect(css).toMatch(
      /\.row:not\(\.vertical\)\s*>\s*\[data-col="author"\][\s\S]*?display:\s*none/
    );
    expect(css).toMatch(
      /\.graph-header:not\(\.vertical\)\s*>\s*\.col-sha\s*\{[^}]*display:\s*none/
    );
    expect(css).toMatch(
      /\.commit-changes\s*\{[^}]*min\(var\(--git-changes-tree-w,\s*248px\),\s*38%\)/
    );
    expect(css).toMatch(
      /@container\s*\(max-width:\s*520px\)[\s\S]*?\.commit-changes\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/
    );

    const row = el.renderRoot.querySelector<HTMLElement>('.row')!;
    expect(row.querySelector('[data-col="graph"]')).not.toBeNull();
    expect(row.querySelector('[data-col="description"]')).not.toBeNull();
    expect(row.querySelector('[data-col="author"]')).not.toBeNull();
    expect(row.querySelector('[data-col="date"]')).not.toBeNull();
    expect(row.querySelector('[data-col="sha"]')).not.toBeNull();
    expect(el.renderRoot.querySelector('.graph-header .col-description')).not.toBeNull();
  });

  it('supports equal focus mode on all three tabs and keeps layout operable while focused', async () => {
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail
    });
    const tabs = () => el.renderRoot.querySelectorAll<HTMLButtonElement>('.graph-topbar .git-tab');
    const focusBtn = () =>
      el.renderRoot.querySelector<HTMLButtonElement>(
        '.graph-topbar button[aria-pressed][aria-label^="Focus"], .graph-topbar button[aria-label^="Exit focused"]'
      )!;
    const layoutBtn = (label: string) =>
      el.renderRoot.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
    const layoutEvents = collectEvents<{ layout: string }>(el, 'commit-list-layout-change');

    // Commit tab focus.
    expect(focusBtn().getAttribute('aria-label')).toBe('Focus commit details');
    focusBtn().click();
    await el.updateComplete;
    expect(el.detailExpanded).toBe(true);
    expect(el.classList.contains('is-detail-focused')).toBe(true);
    expect(el.classList.contains('is-graph-focused')).toBe(false);
    expect(focusBtn().getAttribute('aria-label')).toBe('Exit focused commit details');
    // Layout toggle stays visible and operable while focused.
    expect(layoutBtn('Horizontal commit list layout').disabled).toBe(false);
    expect(layoutBtn('Vertical commit list layout').disabled).toBe(false);
    layoutBtn('Vertical commit list layout').click();
    await el.updateComplete;
    expect(layoutEvents).toEqual([{ layout: 'vertical' }]);
    expect(el.detailExpanded).toBe(true);

    // Switching to Graph while focused keeps focus and retargets it to the graph.
    tabs()[0].click();
    await el.updateComplete;
    expect(el.graphOnly).toBe(true);
    expect(el.detailExpanded).toBe(true);
    expect(el.classList.contains('is-detail-focused')).toBe(true);
    expect(el.classList.contains('is-graph-focused')).toBe(true);
    expect(focusBtn().getAttribute('aria-label')).toBe('Exit focused commit graph');
    expect(layoutBtn('Horizontal commit list layout').disabled).toBe(false);

    // Exit then focus Graph directly; layout toggle remains available throughout.
    focusBtn().click();
    await el.updateComplete;
    expect(el.detailExpanded).toBe(false);
    expect(layoutBtn('Horizontal commit list layout')).not.toBeNull();
    expect(focusBtn().getAttribute('aria-label')).toBe('Focus commit graph');
    focusBtn().click();
    await el.updateComplete;
    expect(el.detailExpanded).toBe(true);
    expect(el.classList.contains('is-graph-focused')).toBe(true);
    expect(layoutBtn('Horizontal commit list layout').disabled).toBe(false);
    layoutBtn('Horizontal commit list layout').click();
    await el.updateComplete;
    expect(layoutEvents).toEqual([{ layout: 'vertical' }, { layout: 'horizontal' }]);
    expect(el.detailExpanded).toBe(true);

    // Switching to Changes keeps focus and targets the changes pane.
    tabs()[2].click();
    await el.updateComplete;
    expect(el.graphOnly).toBe(false);
    expect(el.detailTab).toBe('changes');
    expect(el.detailExpanded).toBe(true);
    expect(el.classList.contains('is-detail-focused')).toBe(true);
    expect(el.classList.contains('is-graph-focused')).toBe(false);
    expect(focusBtn().getAttribute('aria-label')).toBe('Exit focused changes');
    expect(layoutBtn('Horizontal commit list layout').disabled).toBe(false);
    focusBtn().click();
    await el.updateComplete;
    expect(el.detailExpanded).toBe(false);
  });

  it('toggles the commit actions three-dot menu closed on a second click', async () => {
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail
    });
    const actions = () => el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Commit actions"]')!;
    expect(actions().getAttribute('aria-expanded')).toBe('false');

    actions().click();
    await el.updateComplete;
    expect(el.contextMenu).not.toBeNull();
    expect(el.contextMenu?.anchor).toBe('button');
    expect(el.renderRoot.querySelector('.ctx-menu')).not.toBeNull();
    expect(actions().getAttribute('aria-expanded')).toBe('true');

    actions().click();
    await el.updateComplete;
    expect(el.contextMenu).toBeNull();
    expect(el.renderRoot.querySelector('.ctx-menu')).toBeNull();
    expect(actions().getAttribute('aria-expanded')).toBe('false');

    // Right-click opens at the pointer; the toolbar button then opens its own
    // anchored menu instead of treating the pointer menu as its toggle.
    const row = el.renderRoot.querySelector<HTMLElement>('.row')!;
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 60 }));
    await el.updateComplete;
    expect(el.contextMenu?.anchor).toBe('pointer');
    actions().click();
    await el.updateComplete;
    expect(el.contextMenu?.anchor).toBe('button');
    expect(el.renderRoot.querySelector('.ctx-menu')).not.toBeNull();
  });

  it('keeps context actions in fixed slots and disables them without a selected commit', async () => {
    const el = await mountGraph({
      commits: DEFAULT_COMMITS,
      selectedSha: DEFAULT_COMMITS[0].sha,
      detail: null
    });
    const actions = el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Commit actions"]')!;
    const focus = el.renderRoot.querySelector<HTMLButtonElement>('button[aria-label="Focus commit details"]')!;
    expect(actions).not.toBeNull();
    expect(focus).not.toBeNull();
    expect(actions.disabled).toBe(true);
    expect(focus.disabled).toBe(true);
    // Graph focus is always available because the commit graph itself is present.
    (el.renderRoot.querySelectorAll<HTMLButtonElement>('.graph-topbar .git-tab')[0] as HTMLButtonElement).click();
    await el.updateComplete;
    const graphFocus = el.renderRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="Focus commit graph"]'
    )!;
    expect(graphFocus.disabled).toBe(false);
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
