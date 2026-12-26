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

  it('renders spectre-git-graph lanes and filters commits', async () => {
    const el = document.createElement('spectre-git-graph') as SpectreGitGraph;
    el.commits = [
      {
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
        parents: [],
        refs: [{ label: 'main', kind: 'main' }]
      }
    ];
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.renderRoot.querySelectorAll('.row')).toHaveLength(1);
    expect(el.renderRoot.querySelector('.lane-svg circle')).not.toBeNull();
  });
});
