import { vi, type Mock } from 'vitest';
import type {
  GitBlameLine,
  GitBranch,
  GitCapabilities,
  GitCommit,
  GitCommitDetail,
  GitConflictData,
  GitDiffFile,
  GitDiffOptions,
  GitExecResult,
  GitFileEntry,
  GitLogEntry,
  GitMode,
  GitReflogEntry,
  GitRemoteInfo,
  GitStash,
  GitStatus,
  GitTag
} from '../../packages/core/git/types';
import type { GitLogListener, GitProvider } from '../../packages/state/git/git-provider';
import { buildUnifiedHunks } from '../../packages/core/git/diff';
import { gitService } from '../../packages/state/git/git-service';

type MockedMethods<T> = {
  [K in keyof T]: T[K] extends (...args: infer A) => infer R ? Mock<(...args: A) => R> : T[K];
};

export type FakeGitProvider = MockedMethods<GitProvider> & {
  logListeners: GitLogListener[];
  emitLog: (entry: GitLogEntry) => void;
};

export const EMPTY_GIT_STATUS: GitStatus = {
  isRepo: false,
  branch: '',
  ahead: 0,
  behind: 0,
  diverged: false,
  detachedHead: null,
  paused: null,
  files: [],
  dirtyCount: 0,
  stagedCount: 0,
  unstagedCount: 0,
  conflictedCount: 0
};

export const EMPTY_GIT_CAPABILITIES: GitCapabilities = {
  remotes: false,
  hooks: false,
  nativeTerminal: false,
  interactiveRebase: false,
  lineStage: true,
  blame: false,
  realReflog: false,
  exportZipWithGit: false
};

export const FULL_GIT_CAPABILITIES: GitCapabilities = {
  remotes: true,
  hooks: false,
  nativeTerminal: false,
  interactiveRebase: true,
  lineStage: true,
  blame: true,
  realReflog: true,
  exportZipWithGit: true
};

export function makeCommit(overrides: Partial<GitCommit> & { sha: string }): GitCommit {
  const shortSha = overrides.shortSha ?? overrides.sha.slice(0, 7);
  return {
    id: overrides.sha,
    shortSha,
    subject: 'feat: sample commit',
    body: '',
    author: 'Alice Dev',
    authorEmail: 'alice@example.com',
    initials: 'AD',
    timestampMs: 1_700_000_000_000,
    relativeTime: '2 hours ago',
    dateLabel: '2026-12-26',
    parents: [],
    refs: [],
    ...overrides
  };
}

export const DEFAULT_COMMITS: GitCommit[] = [
  makeCommit({
    sha: '3333333333333333333333333333333333333333',
    subject: 'feat: latest work',
    parents: ['2222222222222222222222222222222222222222'],
    refs: [{ label: 'main', kind: 'main' }]
  }),
  makeCommit({
    sha: '2222222222222222222222222222222222222222',
    subject: 'fix: middle fix',
    author: 'Bob Ops',
    authorEmail: 'bob@example.com',
    initials: 'BO',
    relativeTime: '1 day ago',
    parents: ['1111111111111111111111111111111111111111'],
    refs: [
      { label: 'origin/main', kind: 'remote' },
      { label: 'v1.0', kind: 'tag' }
    ]
  }),
  makeCommit({
    sha: '1111111111111111111111111111111111111111',
    subject: 'chore: root commit',
    author: 'Carol Root',
    authorEmail: '',
    initials: 'CR',
    relativeTime: '3 days ago',
    parents: [],
    refs: [
      { label: 'feat/ui', kind: 'branch' },
      { label: 'origin/feat/ui', kind: 'remote' }
    ]
  })
];

export const DEFAULT_BRANCHES: GitBranch[] = [
  {
    name: 'main',
    sha: DEFAULT_COMMITS[0].sha,
    shortSha: DEFAULT_COMMITS[0].shortSha,
    subject: DEFAULT_COMMITS[0].subject,
    isCurrent: true,
    isRemote: false,
    upstream: 'origin/main',
    ahead: 1,
    behind: 0,
    diverged: false
  },
  {
    name: 'feat/ui',
    sha: DEFAULT_COMMITS[2].sha,
    shortSha: DEFAULT_COMMITS[2].shortSha,
    subject: DEFAULT_COMMITS[2].subject,
    isCurrent: false,
    isRemote: false,
    ahead: 2,
    behind: 1,
    diverged: true
  },
  {
    name: 'feature/dark',
    sha: DEFAULT_COMMITS[1].sha,
    shortSha: DEFAULT_COMMITS[1].shortSha,
    subject: DEFAULT_COMMITS[1].subject,
    isCurrent: false,
    isRemote: false,
    ahead: 0,
    behind: 0,
    diverged: false
  },
  {
    name: 'origin/main',
    sha: DEFAULT_COMMITS[1].sha,
    shortSha: DEFAULT_COMMITS[1].shortSha,
    subject: DEFAULT_COMMITS[1].subject,
    isCurrent: false,
    isRemote: true,
    ahead: 0,
    behind: 1,
    diverged: false
  },
  {
    name: 'origin/feat/ui',
    sha: DEFAULT_COMMITS[2].sha,
    shortSha: DEFAULT_COMMITS[2].shortSha,
    subject: DEFAULT_COMMITS[2].subject,
    isCurrent: false,
    isRemote: true,
    ahead: 0,
    behind: 0,
    diverged: false
  }
];

export const DEFAULT_TAGS: GitTag[] = [
  {
    name: 'v1.0',
    sha: DEFAULT_COMMITS[1].sha,
    shortSha: DEFAULT_COMMITS[1].shortSha,
    message: 'Release 1.0',
    annotated: true,
    pushed: false
  }
];

export const DEFAULT_STASHES: GitStash[] = [
  {
    index: 0,
    id: 'stash@{0}',
    branch: 'main',
    message: 'WIP config tweaks',
    relativeTime: '5 minutes ago',
    files: ['src/app.ts']
  },
  {
    index: 1,
    id: 'stash@{1}',
    branch: 'feat/ui',
    message: 'WIP docs',
    relativeTime: '1 hour ago',
    files: ['README.md']
  }
];

export const DEFAULT_REFLOG: GitReflogEntry[] = [
  {
    index: 0,
    sha: DEFAULT_COMMITS[0].sha,
    shortSha: DEFAULT_COMMITS[0].shortSha,
    action: 'commit',
    message: 'feat: latest work',
    relativeTime: '2 hours ago'
  },
  {
    index: 1,
    sha: DEFAULT_COMMITS[1].sha,
    shortSha: DEFAULT_COMMITS[1].shortSha,
    action: 'commit',
    message: 'fix: middle fix',
    relativeTime: '1 day ago'
  },
  {
    index: 2,
    sha: DEFAULT_COMMITS[2].sha,
    shortSha: DEFAULT_COMMITS[2].shortSha,
    action: 'commit',
    message: 'chore: root commit',
    relativeTime: '3 days ago'
  }
];

export const DEFAULT_REMOTES: GitRemoteInfo[] = [
  { name: 'origin', fetchUrl: 'https://example.com/repo.git', pushUrl: 'https://example.com/repo.git' }
];

export const DEFAULT_STATUS_FILES: GitFileEntry[] = [
  { path: 'src/app.ts', status: 'M', staged: false, unstaged: true, conflicted: false },
  { path: 'README.md', status: 'M', staged: true, unstaged: false, conflicted: false },
  { path: 'docs/new.md', status: 'A', staged: false, unstaged: true, conflicted: false }
];

export function makeStatus(overrides: Partial<GitStatus> = {}): GitStatus {
  const files = overrides.files ?? DEFAULT_STATUS_FILES;
  return {
    isRepo: true,
    branch: 'main',
    upstream: 'origin/main',
    ahead: 1,
    behind: 0,
    diverged: false,
    detachedHead: null,
    paused: null,
    files,
    dirtyCount: files.length,
    stagedCount: files.filter((f) => f.staged && !f.conflicted).length,
    unstagedCount: files.filter((f) => f.unstaged && !f.conflicted).length,
    conflictedCount: files.filter((f) => f.conflicted).length,
    ...overrides
  };
}

export function makeDiff(path = 'src/app.ts', overrides: Partial<GitDiffFile> = {}): GitDiffFile {
  const hunks = buildUnifiedHunks('line one\nline two\nline three\n', 'line one\nline TWO changed\nline three\n');
  return {
    path,
    status: 'M',
    hunks,
    additions: 1,
    deletions: 1,
    ...overrides
  };
}

export function makeConflict(path = 'src/app.ts', code: GitConflictData['code'] = 'UU'): GitConflictData {
  return {
    path,
    code,
    oursLabel: 'main',
    theirsLabel: 'feat/ui',
    baseText: 'shared\n',
    oursText: 'shared\nours\n',
    theirsText: 'shared\ntheirs\n',
    blocks: [
      {
        id: 'b1',
        title: 'Conflict 1',
        baseLines: ['base'],
        oursStart: 1,
        oursLines: ['ours line'],
        theirsStart: 1,
        theirsLines: ['theirs line'],
        pickOrder: [],
        manualText: null
      }
    ],
    segments: [
      { kind: 'common', lines: ['shared'] },
      { kind: 'conflict', blockId: 'b1' }
    ]
  };
}

export function makeBlame(path = 'src/app.ts'): GitBlameLine[] {
  void path;
  return [
    {
      lineNumber: 1,
      sha: DEFAULT_COMMITS[1].sha,
      shortSha: DEFAULT_COMMITS[1].shortSha,
      author: 'Bob Ops',
      dateLabel: '2026-12-26',
      content: 'line one',
      groupStart: true
    },
    {
      lineNumber: 2,
      sha: DEFAULT_COMMITS[1].sha,
      shortSha: DEFAULT_COMMITS[1].shortSha,
      author: 'Bob Ops',
      dateLabel: '2026-12-26',
      content: 'line two',
      groupStart: false
    }
  ];
}

export interface FakeGitOptions {
  mode?: GitMode;
  capabilities?: Partial<GitCapabilities>;
  status?: Partial<GitStatus>;
  commits?: GitCommit[];
  branches?: GitBranch[];
  tags?: GitTag[];
  stashes?: GitStash[];
  reflog?: GitReflogEntry[];
  remotes?: GitRemoteInfo[];
  diff?: GitDiffFile;
  conflict?: GitConflictData | null;
}

export function createFakeGitProvider(opts: FakeGitOptions = {}): FakeGitProvider {
  const mode: GitMode = opts.mode ?? 'sandbox';
  const capabilities: GitCapabilities = { ...FULL_GIT_CAPABILITIES, ...opts.capabilities };
  const status = makeStatus(opts.status);
  const commits = opts.commits ?? DEFAULT_COMMITS;
  const branches = opts.branches ?? DEFAULT_BRANCHES;
  const tags = opts.tags ?? DEFAULT_TAGS;
  const stashes = opts.stashes ?? DEFAULT_STASHES;
  const reflog = opts.reflog ?? DEFAULT_REFLOG;
  const remotes = opts.remotes ?? DEFAULT_REMOTES;
  const diff = opts.diff ?? makeDiff();
  const logListeners: GitLogListener[] = [];
  const conflict =
    opts.conflict === undefined
      ? makeConflict()
      : opts.conflict;

  const detailFor = (sha: string): GitCommitDetail => {
    const commit = commits.find((c) => c.sha === sha) ?? commits[0];
    return {
      commit,
      files: [
        { path: 'src/app.ts', status: 'M', additions: 1, deletions: 1 },
        { path: 'README.md', status: 'M', additions: 0, deletions: 0 }
      ],
      totalAdditions: 1,
      totalDeletions: 1
    };
  };

  const provider = {
    mode,
    capabilities,
    cwd: mode === 'disk' ? 'D:/repo' : '/sandbox/repo',
    logListeners,
    onLog: vi.fn((listener: GitLogListener) => {
      logListeners.push(listener);
      return () => {
        const idx = logListeners.indexOf(listener);
        if (idx >= 0) logListeners.splice(idx, 1);
      };
    }),
    emitLog(entry: GitLogEntry) {
      for (const listener of [...logListeners]) listener(entry);
    },

    isRepo: vi.fn(async () => status.isRepo),
    initRepo: vi.fn(async () => {}),
    cloneRepo: vi.fn(async () => {}),
    getStatus: vi.fn(async () => status),
    getDiff: vi.fn(async (path: string, _opts?: GitDiffOptions) => ({ ...diff, path })),
    getFileBlob: vi.fn(async () => null),

    stageFile: vi.fn(async () => {}),
    unstageFile: vi.fn(async () => {}),
    stageFolder: vi.fn(async () => {}),
    unstageFolder: vi.fn(async () => {}),
    stageAll: vi.fn(async () => {}),
    unstageAll: vi.fn(async () => {}),
    stageLines: vi.fn(async () => {}),
    unstageLines: vi.fn(async () => {}),
    discardFile: vi.fn(async () => {}),
    discardLines: vi.fn(async () => {}),
    addToGitignore: vi.fn(async () => {}),

    commit: vi.fn(async () => ({ sha: '4444444444444444444444444444444444444444' })),

    getCommits: vi.fn(async () => commits),
    getCommitDetail: vi.fn(async (sha: string) => detailFor(sha)),
    compareCommits: vi.fn(async (_base: string, target: string) => detailFor(target)),
    getCommitFileDiff: vi.fn(async (sha: string, path: string) => ({
      ...makeDiff(path),
      raw: `diff --git a/${path} b/${path} (${sha.slice(0, 7)})`
    })),
    getCommitTreePaths: vi.fn(async () => ['src/app.ts', 'README.md', 'unchanged.md']),

    getBranches: vi.fn(async () => branches),
    createBranch: vi.fn(async () => {}),
    switchBranch: vi.fn(async () => {}),
    renameBranch: vi.fn(async () => {}),
    deleteBranch: vi.fn(async () => {}),
    checkoutDetached: vi.fn(async () => {}),

    mergeBranch: vi.fn(async () => ({ conflicted: false, message: 'Merged' })),
    getConflictData: vi.fn(async (path: string) => (conflict ? { ...conflict, path } : null)),
    resolveConflictFile: vi.fn(async () => {}),
    abortMerge: vi.fn(async () => {}),

    cherryPick: vi.fn(async () => ({ conflicted: false, message: 'Cherry-picked' })),
    revertCommit: vi.fn(async () => ({ conflicted: false, message: 'Reverted' })),
    resetBranch: vi.fn(async () => {}),

    getTags: vi.fn(async () => tags),
    createTag: vi.fn(async () => {}),
    deleteTag: vi.fn(async () => {}),

    getStashes: vi.fn(async () => stashes),
    saveStash: vi.fn(async () => {}),
    popStash: vi.fn(async () => {}),
    applyStash: vi.fn(async () => {}),
    dropStash: vi.fn(async () => {}),

    getReflog: vi.fn(async () => reflog),
    getFileHistory: vi.fn(async () => commits.slice(0, 2)),
    getFileBlame: vi.fn(async () => makeBlame()),

    getRemotes: vi.fn(async () => remotes),
    fetchRemote: vi.fn(async () => 'Fetched origin'),
    pullRemote: vi.fn(async () => 'Pulled main'),
    pushRemote: vi.fn(async () => 'Pushed main'),

    startInteractiveRebase: vi.fn(async () => ({ conflicted: false, message: 'Rebase complete' })),
    continueRebase: vi.fn(async () => {}),
    abortRebase: vi.fn(async () => {}),
    skipRebaseStep: vi.fn(async () => {}),

    runConsoleCommand: vi.fn(
      async (raw: string): Promise<GitExecResult> => ({
        stdout: `ran ${raw}`,
        stderr: '',
        exitCode: 0,
        durationMs: 4
      })
    ),
    openNativeTerminal: vi.fn(async () => {}),
    exportZipWithGit: vi.fn(async () => new Blob(['zip'], { type: 'application/zip' }))
  };

  return provider as unknown as FakeGitProvider;
}

/**
 * Reset the shared singleton gitService to its empty state between tests.
 * (The external-provider flag stays set once any test calls setExternalProvider,
 * which keeps bindToProjectManager from creating a real sandbox provider.)
 */
export function resetGitService(): void {
  gitService.provider$.next(null);
  gitService.activeMode$.next('sandbox');
  gitService.capabilities$.next({ ...EMPTY_GIT_CAPABILITIES });
  gitService.repoInitialized$.next(false);
  gitService.status$.next({ ...EMPTY_GIT_STATUS, files: [] });
  gitService.commits$.next([]);
  gitService.branches$.next([]);
  gitService.tags$.next([]);
  gitService.stashes$.next([]);
  gitService.reflog$.next([]);
  gitService.remotes$.next([]);
  gitService.logs$.next([]);
  gitService.hasUnreadLogError$.next(false);
  gitService.busy$.next(false);
  gitService.remoteBusy$.next(false);
  gitService.lastError$.next(null);
}

/** Attach a fake provider to gitService, populate all observables, and wait for completion. */
export async function attachFakeGit(provider: FakeGitProvider): Promise<void> {
  gitService.setExternalProvider(provider);
  await gitService.refreshAll();
  await Promise.resolve();
}

export async function flushUi(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}
