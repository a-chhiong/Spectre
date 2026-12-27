import type {
  GitBlameLine,
  GitBranch,
  GitCapabilities,
  GitCloneOptions,
  GitCommit,
  GitCommitDetail,
  GitConflictData,
  GitDiffFile,
  GitDiffHunk,
  GitDiffOptions,
  GitExecResult,
  GitignorePreset,
  GitLogEntry,
  GitMode,
  GitPullOptions,
  GitPushOptions,
  GitRebaseTodoItem,
  GitReflogEntry,
  GitRemoteInfo,
  GitResetMode,
  GitStash,
  GitStatus,
  GitTag,
  GitTransportOptions
} from '../../core/git/types';

export interface GitCliTransport {
  exec(cwd: string, args: string[], opts?: GitTransportOptions): Promise<GitExecResult>;
  openNativeTerminal?(cwd: string): Promise<void>;
}

export type GitLogListener = (entry: GitLogEntry) => void;

export interface GitMergeResult {
  conflicted: boolean;
  message: string;
}

export interface GitProvider {
  readonly mode: GitMode;
  readonly capabilities: GitCapabilities;
  readonly cwd: string;

  onLog(listener: GitLogListener): () => void;

  isRepo(): Promise<boolean>;
  initRepo(gitignorePreset?: GitignorePreset): Promise<void>;
  cloneRepo(opts: GitCloneOptions): Promise<void>;

  getStatus(): Promise<GitStatus>;
  getDiff(path: string, opts?: GitDiffOptions): Promise<GitDiffFile>;
  getFileBlob(ref: string, path: string): Promise<string | null>;

  stageFile(path: string): Promise<void>;
  unstageFile(path: string): Promise<void>;
  stageFolder(prefix: string): Promise<void>;
  unstageFolder(prefix: string): Promise<void>;
  stageAll(): Promise<void>;
  unstageAll(): Promise<void>;
  stageLines(path: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void>;
  unstageLines(path: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void>;
  discardFile(path: string, untracked?: boolean): Promise<void>;
  discardLines(path: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void>;
  addToGitignore(pattern: string): Promise<void>;

  commit(subject: string, body?: string, amend?: boolean): Promise<{ sha: string }>;

  getCommits(opts?: { limit?: number; skip?: number; branch?: string }): Promise<GitCommit[]>;
  getCommitDetail(sha: string): Promise<GitCommitDetail | null>;
  compareCommits(baseSha: string, targetSha: string): Promise<GitCommitDetail | null>;
  getCommitFileDiff(
    sha: string,
    path: string,
    opts?: { baseSha?: string; context?: number; ignoreWhitespace?: boolean; entireFile?: boolean }
  ): Promise<GitDiffFile>;
  getCommitTreePaths?(sha: string): Promise<string[]>;

  getBranches(): Promise<GitBranch[]>;
  createBranch(name: string, startRef?: string, checkout?: boolean): Promise<void>;
  switchBranch(name: string): Promise<void>;
  renameBranch(oldName: string, newName: string): Promise<void>;
  deleteBranch(name: string, force?: boolean): Promise<void>;
  checkoutDetached(sha: string): Promise<void>;

  mergeBranch(branch: string): Promise<GitMergeResult>;
  getConflictData(path: string): Promise<GitConflictData | null>;
  resolveConflictFile(path: string, resolution: string | 'keep' | 'delete'): Promise<void>;
  abortMerge(): Promise<void>;

  cherryPick(sha: string): Promise<GitMergeResult>;
  revertCommit(sha: string): Promise<GitMergeResult>;
  resetBranch(targetSha: string, mode: GitResetMode): Promise<void>;

  getTags(): Promise<GitTag[]>;
  createTag(name: string, targetSha?: string, message?: string): Promise<void>;
  deleteTag(name: string): Promise<void>;

  getStashes(): Promise<GitStash[]>;
  saveStash(message?: string, includeUntracked?: boolean): Promise<void>;
  popStash(index?: number): Promise<void>;
  applyStash(index?: number): Promise<void>;
  dropStash(index?: number): Promise<void>;

  getReflog(limit?: number): Promise<GitReflogEntry[]>;
  getFileHistory(path: string, limit?: number): Promise<GitCommit[]>;
  getFileBlame(path: string): Promise<GitBlameLine[]>;

  getRemotes(): Promise<GitRemoteInfo[]>;
  fetchRemote(remote?: string, all?: boolean, prune?: boolean): Promise<string>;
  pullRemote(opts: GitPullOptions): Promise<string>;
  pushRemote(opts: GitPushOptions): Promise<string>;

  startInteractiveRebase(baseRef: string, items: GitRebaseTodoItem[]): Promise<GitMergeResult>;
  continueRebase(): Promise<void>;
  abortRebase(): Promise<void>;
  skipRebaseStep(): Promise<void>;

  runConsoleCommand(rawCmd: string): Promise<GitExecResult>;
  openNativeTerminal?(): Promise<void>;
  exportZipWithGit?(): Promise<Blob>;
}

export const GITIGNORE_TEMPLATES: Record<GitignorePreset, string> = {
  spectre: [
    '# Spectre workspace',
    '.env',
    '.env.local',
    '.DS_Store',
    'Thumbs.db',
    'dist/',
    'node_modules/',
    '*.log',
    ''
  ].join('\n'),
  node: [
    'node_modules/',
    'dist/',
    'build/',
    'coverage/',
    '.env',
    '.env.local',
    '*.log',
    '.DS_Store',
    ''
  ].join('\n'),
  none: ''
};
