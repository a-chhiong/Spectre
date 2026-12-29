import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  runHostGit: vi.fn()
}));

vi.mock('../src/host/gitRunner', () => ({
  runHostGit: mocks.runHostGit
}));

vi.mock('vscode', () => {
  class EventEmitter<T> {
    private listeners: Array<(value: T) => void> = [];
    public event = (listener: (value: T) => void) => {
      this.listeners.push(listener);
      return { dispose: () => {} };
    };
    public fire(value: T): void {
      for (const listener of this.listeners) listener(value);
    }
    public dispose(): void {
      this.listeners = [];
    }
  }
  class TreeItem {
    public id?: string;
    public description?: string;
    public tooltip?: string;
    public iconPath?: unknown;
    public command?: unknown;
    public contextValue?: string;
    constructor(public label: string, public collapsibleState: number) {}
  }
  class ThemeIcon {
    constructor(public id: string) {}
  }
  return {
    TreeItem,
    ThemeIcon,
    EventEmitter,
    TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
    window: {
      activeTextEditor: undefined
    },
    workspace: {
      workspaceFolders: [{ uri: { fsPath: '/repo' } }],
      getWorkspaceFolder: () => undefined
    }
  };
});

import {
  GitSidebarItem,
  GitSidebarProvider,
  parsePorcelainSummary
} from '../src/host/gitSidebarView';

const STATUS = [
  '# branch.head main',
  '# branch.ab +2 -1',
  '1 M. N... 100644 100644 100644 aaa bbb src/staged.ts',
  '1 .M N... 100644 100644 100644 aaa bbb src/unstaged.ts',
  '1 MM N... 100644 100644 100644 aaa bbb src/both.ts',
  '2 R. N... 100644 100644 100644 aaa bbb R100 src/renamed.ts\tsrc/original.ts',
  'u UU N... 100644 100644 100644 100644 aaa bbb ccc src/conflict.ts',
  '? src/new.ts'
].join('\n');

function mockGitResponses(): void {
  mocks.runHostGit.mockImplementation(async ({ args }: { args: string[] }) => {
    const cmd = args[0];
    if (cmd === 'rev-parse') return { stdout: 'true\n', stderr: '', exitCode: 0, durationMs: 1 };
    if (cmd === 'status') return { stdout: STATUS, stderr: '', exitCode: 0, durationMs: 1 };
    if (cmd === 'log') {
      return {
        stdout: 'abc1234\x1ffix: bug\n1234567\x1ffeat: thing\n',
        stderr: '',
        exitCode: 0,
        durationMs: 1
      };
    }
    if (cmd === 'branch') {
      return {
        stdout:
          'refs/heads/main\x1f*\x1forigin/main\nrefs/heads/feature/x\x1f \x1f\nrefs/remotes/origin/main\x1f \x1f\nrefs/remotes/origin/HEAD\x1f \x1f\n',
        stderr: '',
        exitCode: 0,
        durationMs: 1
      };
    }
    if (cmd === 'tag') return { stdout: 'v1.0\nv0.9\n', stderr: '', exitCode: 0, durationMs: 1 };
    if (cmd === 'stash') {
      return { stdout: 'stash@{0}\x1fWIP changes\n', stderr: '', exitCode: 0, durationMs: 1 };
    }
    return { stdout: '', stderr: '', exitCode: 1, durationMs: 1 };
  });
}

function flattenChildren(items: GitSidebarItem[]): GitSidebarItem[] {
  return items.flatMap((item) => [item, ...(item.children ? flattenChildren(item.children) : [])]);
}

describe('GitSidebarProvider', () => {
  beforeEach(() => {
    mocks.runHostGit.mockReset();
    mockGitResponses();
  });

  it('parses porcelain v2 status including staged/unstaged, renames, conflicts, and untracked files', () => {
    const parsed = parsePorcelainSummary(STATUS);
    expect(parsed.branch).toBe('main');
    expect(parsed.ahead).toBe(2);
    expect(parsed.behind).toBe(1);
    expect(parsed.changes).toHaveLength(6);
    const byPath = new Map(parsed.changes.map((c) => [c.path, c]));
    expect(byPath.get('src/staged.ts')).toMatchObject({ staged: true, unstaged: false, status: 'M' });
    expect(byPath.get('src/unstaged.ts')).toMatchObject({ staged: false, unstaged: true, status: 'M' });
    expect(byPath.get('src/both.ts')).toMatchObject({ staged: true, unstaged: true });
    expect(byPath.get('src/renamed.ts')).toMatchObject({ staged: true, status: 'R' });
    expect(byPath.get('src/conflict.ts')).toMatchObject({ conflicted: true });
    expect(byPath.get('src/new.ts')).toMatchObject({ status: '?', unstaged: true, staged: false });
  });

  it('builds grouped tree nodes for changes, commits, branches, tags, and stashes', async () => {
    const provider = new GitSidebarProvider();
    const summary = await provider.getStatusSummary();
    expect(summary.isRepo).toBe(true);
    expect(summary.staged.map((c) => c.path).sort()).toEqual(['src/both.ts', 'src/renamed.ts', 'src/staged.ts']);
    expect(summary.unstaged.map((c) => c.path).sort()).toEqual([
      'src/both.ts',
      'src/new.ts',
      'src/unstaged.ts'
    ]);
    expect(summary.conflicts.map((c) => c.path)).toEqual(['src/conflict.ts']);
    expect(summary.branches.map((b) => `${b.name}:${b.remote ? 'r' : 'l'}:${b.current ? 'c' : 'n'}`)).toEqual([
      'main:l:c',
      'feature/x:l:n',
      'origin/main:r:n'
    ]);
    expect(summary.tags).toEqual(['v1.0', 'v0.9']);
    expect(summary.stashes).toEqual([{ index: 0, selector: 'stash@{0}', message: 'WIP changes' }]);

    const root = await provider.getChildren();
    const labels = root.map((r) => String(r.label));
    expect(labels).toContain('Staged Changes (3)');
    expect(labels).toContain('Changes (3)');
    expect(labels).toContain('Merge Conflicts (1)');
    expect(labels).toContain('Recent Commits');
    expect(labels).toContain('Branches (2)');
    expect(labels).toContain('Remotes (1)');
    expect(labels).toContain('Tags (2)');
    expect(labels).toContain('Stashes (1)');

    const all = flattenChildren(root);
    const stagedFile = all.find((i) => i.filePath === 'src/staged.ts' && i.staged);
    expect(stagedFile?.contextValue).toBe('spectreChange:staged');
    expect(stagedFile?.command).toEqual({
      command: 'spectre.git.openChange',
      title: 'Open Change in Spectre Git',
      arguments: ['src/staged.ts', true]
    });
    const unstagedFile = all.find((i) => i.filePath === 'src/unstaged.ts');
    expect(unstagedFile?.contextValue).toBe('spectreChange:unstaged');
    expect(unstagedFile?.command?.arguments).toEqual(['src/unstaged.ts', false]);

    const commit = all.find((i) => i.label === 'fix: bug');
    expect(commit?.description).toBe('abc1234');
    expect(commit?.command?.command).toBe('spectre.git.revealCommit');
    expect(commit?.command?.arguments).toEqual(['abc1234']);

    const branch = all.find((i) => i.branchName === 'feature/x');
    expect(branch?.contextValue).toBe('spectreBranch');
    expect(branch?.command?.command).toBe('spectre.git.checkoutBranch');
    const remote = all.find((i) => i.branchName === 'origin/main');
    expect(remote?.contextValue).toBe('spectreRemote');
    expect(all.find((i) => i.branchName === 'main')?.contextValue).toBe('spectreBranch:current');

    const tag = all.find((i) => i.refKey === 'tag:v1.0');
    expect(tag?.command).toEqual({
      command: 'spectre.git.filterRef',
      title: 'Filter Commits by Tag',
      arguments: ['tag:v1.0']
    });

    const stash = all.find((i) => i.stashSelector === 'stash@{0}');
    expect(stash?.stashIndex).toBe(0);
    expect(stash?.command).toMatchObject({ command: 'spectre.git.showView', arguments: ['stashes'] });
  });

  it('reports no-folder and non-repo states cleanly', async () => {
    mocks.runHostGit.mockResolvedValueOnce({ stdout: 'false\n', stderr: '', exitCode: 0, durationMs: 1 });
    const notRepo = new GitSidebarProvider();
    const root = await notRepo.getChildren();
    expect(root.some((r) => String(r.label) === 'Not a Git repository')).toBe(true);
  });
});
