// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../packages/ui/git/git-console-window';
import '../packages/ui/git/git-diff-view';
import '../packages/ui/git/git-graph-view';
import '../packages/ui/git/git-history-view';
import '../packages/ui/git/git-dialogs';
import type { SpectreGitConsole } from '../packages/ui/git/git-console-window';
import type { SpectreGitDiff } from '../packages/ui/git/git-diff-view';
import type { SpectreGitGraph } from '../packages/ui/git/git-graph-view';
import { buildUnifiedHunks } from '../packages/core/git/diff';

describe('Git UI Lit components', () => {
  beforeEach(() => {
    document.body.textContent = '';
  });

  afterEach(() => {
    document.body.textContent = '';
  });

  it('renders spectre-git-console activity & console tabs and minimized pill', async () => {
    const el = document.createElement('spectre-git-console') as SpectreGitConsole;
    el.open = true;
    el.activeTab = 'activity';
    el.logs = [
      { id: 1, ts: '10:00:00', cmd: 'git status', out: 'clean', exitCode: 0, durationMs: 12, kind: 'git', expanded: false },
      { id: 2, ts: '10:00:01', cmd: 'git commit', out: 'hook error', exitCode: 1, durationMs: 42, kind: 'hook', expanded: true }
    ];
    document.body.appendChild(el);
    await el.updateComplete;

    // Collapsed exit 0 row hides pre; expanded exit 1 row renders pre
    const pres = el.renderRoot.querySelectorAll('pre.log-pre');
    expect(pres).toHaveLength(1);
    expect(pres[0].textContent).toContain('hook error');

    // Minimize shows clickable pill
    el.minimized = true;
    await el.updateComplete;
    const pill = el.renderRoot.querySelector('.minimized-pill')!;
    expect(pill).not.toBeNull();
    let restored = false;
    el.addEventListener('console-restore', () => { restored = true; });
    pill.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(restored).toBe(true);
  });

  it('renders spectre-git-diff for normal hunks, binary files, large files, and 3-pane merge conflicts', async () => {
    const el = document.createElement('spectre-git-diff') as SpectreGitDiff;
    const hunks = buildUnifiedHunks('a\nb\n', 'a\nB\n');
    el.diff = {
      path: 'demo.txt',
      status: 'M',
      hunks,
      additions: 1,
      deletions: 1
    };
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.file-path')?.textContent).toBe('demo.txt');

    // Binary card
    el.diff = {
      path: 'logo.png',
      status: 'M',
      binary: { mime: 'image', oldSizeBytes: 120, newSizeBytes: 240 },
      hunks: [],
      additions: 0,
      deletions: 0
    };
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.binary-card')).not.toBeNull();

    // Large file guard
    el.diff = {
      path: 'bundle.min.json',
      status: 'M',
      largeFile: { sizeBytes: 2_400_000, lineCount: 12000, sizeLabel: '2.3 MB' },
      hunks: [],
      additions: 0,
      deletions: 0
    };
    await el.updateComplete;
    expect(el.renderRoot.textContent || el.renderRoot.querySelector('.empty-title')?.textContent).toContain('Large');

    // 3-pane merge conflict resolver
    el.diff = null;
    el.conflict = {
      path: 'schema.dbml',
      code: 'UU',
      oursLabel: 'feat/ui',
      theirsLabel: 'main',
      baseText: 'base\n',
      oursText: 'ours\n',
      theirsText: 'theirs\n',
      blocks: [
        {
          id: 'b1',
          title: 'Conflict 1',
          baseLines: ['base'],
          oursStart: 1,
          oursLines: ['ours'],
          theirsStart: 1,
          theirsLines: ['theirs'],
          pickOrder: [],
          manualText: null
        }
      ],
      segments: [{ kind: 'conflict', blockId: 'b1' }]
    };
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.merge-unresolved')).not.toBeNull();
    const saveBtn = Array.from(el.renderRoot.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Save')
    )!;
    expect(saveBtn.disabled).toBe(true);
  });

  it('renders spectre-git-graph lanes, inline commit diffs, 2-pane changes tab, compare panel, and filter chips', async () => {
    const el = document.createElement('spectre-git-graph') as SpectreGitGraph;
    const c1 = {
      id: 'c1',
      sha: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      shortSha: 'aaaaaaa',
      subject: 'feat: graph test',
      body: '',
      author: 'Alice',
      authorEmail: 'a@x.com',
      initials: 'AL',
      timestampMs: Date.now(),
      relativeTime: 'now',
      dateLabel: '2026-12-26',
      parents: ['bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'],
      refs: [{ label: 'main', kind: 'main' as const }]
    };
    const c2 = {
      ...c1,
      id: 'c2',
      sha: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      shortSha: 'bbbbbbb',
      subject: 'root',
      parents: [],
      refs: []
    };
    el.commits = [c1, c2];
    el.selectedSha = c1.sha;
    el.activeFilterChips = [{ key: 'branch:main', label: 'main' }];
    el.detail = {
      commit: c1,
      files: [{ path: 'README.md', status: 'M', additions: 1, deletions: 1 }],
      totalAdditions: 1,
      totalDeletions: 1
    };
    el.commitTreePaths = ['README.md', 'unchanged.md'];
    el.commitFileDiffs = {
      [`:${c1.sha}:README.md:3:0:0`]: {
        path: 'README.md',
        status: 'M',
        hunks: buildUnifiedHunks('old line for OpenAPI\n', 'new line for DBML\n'),
        additions: 1,
        deletions: 1
      }
    };
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.row')).toHaveLength(2);
    expect(el.renderRoot.querySelector('.lane-svg circle')).not.toBeNull();
    expect(el.renderRoot.querySelector('.filter-chip')?.textContent).toContain('main');
    expect(el.renderRoot.querySelector('.lane-svg[data-merge="true"]')).toBeNull();
    expect(el.renderRoot.querySelector('.graph-h-splitter')).not.toBeNull();
    const graphStyles = (el.constructor as { styles?: unknown }).styles;
    const graphCss = Array.isArray(graphStyles)
      ? graphStyles.map(String).join('')
      : String(graphStyles ?? '');
    expect(graphCss).toMatch(/\.graph-h-splitter\s*\{[^}]*flex:\s*0 0 1px/);
    expect(graphCss).not.toMatch(/\.graph-h-splitter::after/);
    // Unified top bar replaces the old duplicate detail strip and hosts all three tabs.
    expect(el.renderRoot.querySelector('.detail > .strip')).toBeNull();
    expect(el.renderRoot.querySelectorAll('.graph-topbar .git-tab')).toHaveLength(3);
    const tabTexts = Array.from(el.renderRoot.querySelectorAll('.graph-topbar .git-tab')).map((t) =>
      t.textContent?.trim()
    );
    expect(tabTexts[0]).toContain('Graph');
    expect(tabTexts[1]).toBe('Commit');
    expect(tabTexts[2]).toContain('Changes');
    const graphTab = el.renderRoot.querySelectorAll<HTMLButtonElement>('.graph-topbar .git-tab')[0];
    graphTab.click();
    await el.updateComplete;
    expect(el.graphOnly).toBe(true);
    expect(el.renderRoot.querySelector('.split.graph-only')).not.toBeNull();
    const graphFocusBtn = el.renderRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="Focus commit graph"]'
    );
    expect(graphFocusBtn).not.toBeNull();
    expect(graphFocusBtn!.disabled).toBe(false);
    const changesTab = el.renderRoot.querySelectorAll<HTMLButtonElement>('.graph-topbar .git-tab')[2];
    changesTab.click();
    await el.updateComplete;
    expect(el.graphOnly).toBe(false);
    expect(el.detailTab).toBe('changes');
    expect(el.renderRoot.querySelector('.split.graph-only')).toBeNull();
    expect(el.renderRoot.querySelector('button[aria-label="Focus changes"]')).not.toBeNull();
    const commitTab = el.renderRoot.querySelectorAll<HTMLButtonElement>('.graph-topbar .git-tab')[1];
    commitTab.click();
    await el.updateComplete;
    expect(el.detailTab).toBe('commit');
    expect(el.graphOnly).toBe(false);
    expect(el.renderRoot.querySelector('button[aria-label="Focus commit details"]')).not.toBeNull();
    // Horizontal scroll + column width minimum for reaching off-screen resizers.
    expect(graphCss).toMatch(/\.list\s*\{[^}]*overflow-x:\s*auto/);
    expect(graphCss).toMatch(/min-width:\s*var\(--graph-min-w/);
    expect(el.style.getPropertyValue('--graph-min-w')).toContain('px');

    // Expand file diff inline in Commit tab
    const fileRow = el.renderRoot.querySelector('.commit-file-row') as HTMLElement;
    expect(fileRow).not.toBeNull();
    fileRow.click();
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.commit-file-diff spectre-git-diff')).not.toBeNull();

    // Compare header renders when compareSha is set
    el.compareSha = c2.sha;
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.compare-panel')).not.toBeNull();
    // CSSOM fallback ensures columns and horizontal splitter work even if style-src-attr blocks inline style attributes
    expect(el.style.getPropertyValue('--graph-cols')).toContain('px');
    el.splitRatio = 0.35;
    await el.updateComplete;
    expect(el.style.getPropertyValue('--graph-top-flex')).toBe('0.35');
    expect(el.style.getPropertyValue('--graph-bot-flex')).toBe('0.65');

    // Empty authorEmail must not render dangling "<>"
    el.detail = { ...el.detail!, commit: { ...c1, authorEmail: '' } };
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.author-name')?.textContent).not.toContain('<>');

    // Changes tab renders 2-pane tree + live commit diff
    el.compareSha = '';
    el.detailTab = 'changes';
    await el.updateComplete;
    expect(el.renderRoot.querySelector('.commit-changes .changes-tree-pane')).not.toBeNull();
    const changesDiff = el.renderRoot.querySelector('.commit-changes .commit-diff-pane spectre-git-diff') as SpectreGitDiff;
    expect(changesDiff).not.toBeNull();
    await changesDiff.updateComplete;

    // Regression: README.md prose must not get code syntax token colors
    expect(changesDiff.renderRoot.querySelectorAll('.tok-key, .tok-type')).toHaveLength(0);

    // Regression: diff-option must bubble exactly ONCE (not double-emitted by spectre-git-graph)
    const seenKeys: string[] = [];
    el.addEventListener('diff-option', (ev: Event) => {
      seenKeys.push((ev as CustomEvent<{ key: string }>).detail.key);
    });
    for (const label of [
      'Ignore whitespace',
      'Show whitespace characters',
      'Split diff',
      'Word wrap',
      'Decrease context lines',
      'Increase context lines',
      'Show entire file'
    ]) {
      const btn = changesDiff.renderRoot.querySelector(
        `.direct-tools button[aria-label="${label}"]`
      ) as HTMLButtonElement;
      expect(btn).not.toBeNull();
      btn.click();
      await changesDiff.updateComplete;
    }
    expect(seenKeys).toEqual([
      'ignoreWhitespace',
      'showWhitespace',
      'sideBySide',
      'wordWrap',
      'contextDelta',
      'contextDelta',
      'entireFile'
    ]);
  });

  it('draws clean merge/collapse curves without duplicate lane stubs and marks merge nodes', async () => {
    const el = document.createElement('spectre-git-graph') as SpectreGitGraph;
    const mk = (sha: string, parents: string[], subject: string) => ({
      id: sha,
      sha,
      shortSha: sha.slice(0, 7),
      subject,
      body: '',
      author: 'Alice',
      authorEmail: 'a@x.com',
      initials: 'AL',
      timestampMs: Date.now(),
      relativeTime: 'now',
      dateLabel: '2026-12-30',
      parents,
      refs: []
    });
    el.commits = [
      mk('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', ['mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm'], 'A'),
      mk('mmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmm', [
        'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
        'ffffffffffffffffffffffffffffffffffffffff'
      ], "Merge branch 'main' into Aaron"),
      mk('ffffffffffffffffffffffffffffffffffffffff', ['rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'], 'fix'),
      mk('xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', ['yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'], 'X'),
      mk('yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy', ['rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr'], 'Y'),
      mk('rrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrrr', [], 'root')
    ];
    document.body.appendChild(el);
    await el.updateComplete;

    const rows = Array.from(el.renderRoot.querySelectorAll<HTMLElement>('.row'));
    expect(rows).toHaveLength(6);
    const svgs = rows.map((row) => row.querySelector<SVGSVGElement>('.lane-svg')!);

    // Merge commit: merged-in parent curves from the node to the next lane;
    // it must not also paint a detached vertical stub in that new lane.
    expect(svgs[1].getAttribute('data-merge')).toBe('true');
    expect(svgs[1].querySelectorAll('circle')).toHaveLength(2);
    expect(svgs[1].querySelectorAll('path')).toHaveLength(1);
    const mergeLines = Array.from(svgs[1].querySelectorAll('line'));
    expect(mergeLines).toHaveLength(2);
    expect(mergeLines.map((line) => line.getAttribute('x1'))).toEqual(['12', '12']);

    // Common ancestor: the side lane collapses into the node with a curve, not
    // a straight top stub duplicated on the old lane.
    expect(svgs[5].getAttribute('data-merge')).toBe('false');
    expect(svgs[5].querySelectorAll('circle')).toHaveLength(1);
    expect(svgs[5].querySelectorAll('path')).toHaveLength(1);
    const collapseLines = Array.from(svgs[5].querySelectorAll('line'));
    expect(collapseLines).toHaveLength(1);
    expect(collapseLines[0].getAttribute('x1')).toBe('12');
  });

  it('supports 2-step discard confirmation, gap rows, readOnly mode, and unwrapped side-by-side hunk jump', async () => {
    const el = document.createElement('spectre-git-diff') as SpectreGitDiff;
    const hunks = buildUnifiedHunks(
      Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n') + '\n',
      Array.from({ length: 20 }, (_, i) => (i === 1 ? 'EDIT 2' : i === 18 ? 'EDIT 19' : `line ${i + 1}`)).join('\n') + '\n',
      { context: 1 }
    );
    expect(hunks.length).toBe(2);
    el.diff = { path: 'sample.ts', status: 'M', hunks, additions: 2, deletions: 2 };
    el.sideBySide = true;
    el.wordWrap = false;
    document.body.appendChild(el);
    await el.updateComplete;

    // Gap row rendered between separated hunks in the flat prototype style
    const gapRows = el.renderRoot.querySelectorAll<HTMLButtonElement>('.diff-gap-row');
    expect(gapRows.length).toBeGreaterThanOrEqual(2);
    expect(gapRows[0].textContent).toContain('unchanged line');
    expect(gapRows[0].getAttribute('title')).toBe('Show entire file');

    // Alt+ArrowDown highlights the next hunk in unwrapped side-by-side mode (no header buttons)
    expect(el.renderRoot.querySelector('button[aria-label="Next hunk"]')).toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true }));
    await el.updateComplete;
    expect(el.hoveredHunkId).toBe(hunks[1].id);

    // 2-step Discard confirmation
    let discardEmitted = false;
    el.addEventListener('discard-lines', () => { discardEmitted = true; });
    const discardBtn = el.renderRoot.querySelector('.hunk-action.discard') as HTMLButtonElement;
    discardBtn.click();
    await el.updateComplete;
    expect(discardEmitted).toBe(false);
    expect(el.renderRoot.querySelector('.discard-prompt-lbl')?.textContent).toContain('Discard hunk?');
    (el.renderRoot.querySelector('.hunk-action.discard-confirm') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(discardEmitted).toBe(true);

    // readOnly hides hunk action buttons
    el.readOnly = true;
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.hunk-action')).toHaveLength(0);
  });

  it('segments entireFile diffs into tight Fork-style change blocks and stages only the clicked cluster', async () => {
    const el = document.createElement('spectre-git-diff') as SpectreGitDiff;
    const oldLines = Array.from({ length: 40 }, (_, i) => `line ${i + 1}`);
    const newLines = oldLines.map((l, i) => (i === 9 ? 'EDIT 10' : i === 29 ? 'EDIT 30' : l));
    const hunks = buildUnifiedHunks(`${oldLines.join('\n')}\n`, `${newLines.join('\n')}\n`, {
      entireFile: true
    });
    expect(hunks).toHaveLength(1);
    el.diff = { path: 'long.ts', status: 'M', hunks, additions: 2, deletions: 2 };
    el.entireFile = true;
    document.body.appendChild(el);
    await el.updateComplete;

    // Redundant @@ -1,N +1,M @@ header is omitted in entireFile mode
    expect(el.renderRoot.querySelectorAll('.hunk-head')).toHaveLength(0);

    // Only the 2 changed clusters (±2 ctx lines) are wrapped in .change-block
    const blocks = el.renderRoot.querySelectorAll('.change-block');
    expect(blocks).toHaveLength(2);
    expect(blocks[0].querySelectorAll('.diff-line').length).toBeGreaterThanOrEqual(5);
    expect(blocks[0].querySelectorAll('.diff-line').length).toBeLessThanOrEqual(7);
    expect(blocks[1].querySelectorAll('.diff-line').length).toBeGreaterThanOrEqual(5);
    expect(blocks[1].querySelectorAll('.diff-line').length).toBeLessThanOrEqual(7);

    // Keyboard hunk navigation works across clustered change blocks even with one hunk.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true }));
    await el.updateComplete;
    expect(el.activeHunkIdx).toBe(1);

    // Clicking Stage inside cluster 1 emits stage-lines with ONLY cluster 1's changed indices
    let stagedIndices: number[] = [];
    el.addEventListener('stage-lines', (ev: Event) => {
      stagedIndices = (ev as CustomEvent<{ lineIndices: number[] }>).detail.lineIndices;
    });
    (blocks[0].querySelector('.hunk-action.stage') as HTMLButtonElement).click();
    expect(stagedIndices.length).toBe(2);
    expect(stagedIndices.every((idx) => idx < 20)).toBe(true);
  });

  it('prevents activity log rows from collapsing when 40 errors are logged', async () => {
    const el = document.createElement('spectre-git-console') as SpectreGitConsole;
    el.open = true;
    el.activeTab = 'activity';
    el.logs = Array.from({ length: 40 }, (_, i) => ({
      id: i + 1,
      ts: '10:00:00',
      cmd: `git cmd-${i + 1}`,
      out: `err ${i + 1}`,
      exitCode: 1,
      durationMs: 5,
      kind: 'error' as const,
      expanded: false
    }));
    document.body.appendChild(el);
    await el.updateComplete;

    expect(el.renderRoot.querySelectorAll('.log-row')).toHaveLength(40);
    const stylesText = (el.constructor as typeof SpectreGitConsole & { styles: unknown[] }).styles
      .map((s) => String(s))
      .join('\n');
    expect(stylesText).toMatch(/\.log-row\s*\{[^}]*flex-shrink:\s*0/);
  });
});
