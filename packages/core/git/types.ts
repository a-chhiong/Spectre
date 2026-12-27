export type GitFileStatusCode =
  | 'M'
  | 'A'
  | 'D'
  | 'R'
  | 'U'
  | 'UU'
  | 'UD'
  | 'DU'
  | 'AA';

export type GitMode = 'disk' | 'sandbox';
export type GitignorePreset = 'spectre' | 'node' | 'none';
export type GitResetMode = 'soft' | 'mixed' | 'hard';
export type GitRebaseAction = 'pick' | 'reword' | 'edit' | 'squash' | 'fixup' | 'drop';
export type GitConflictResolutionChoice = 'A' | 'B';

export interface GitCapabilities {
  remotes: boolean;
  hooks: boolean;
  nativeTerminal: boolean;
  interactiveRebase: boolean;
  lineStage: boolean;
  blame: boolean;
  realReflog: boolean;
  exportZipWithGit: boolean;
}

export interface GitFileEntry {
  path: string;
  status: GitFileStatusCode;
  staged: boolean;
  unstaged: boolean;
  conflicted: boolean;
  renamedFrom?: string;
  similarity?: number;
  modeChange?: string;
  eolWarning?: string;
  binary?: boolean;
  sizeBytes?: number;
}

export interface GitDetachedHead {
  sha: string;
  shortSha: string;
  commitMessage?: string;
  prevBranch?: string;
}

export interface GitPausedOperation {
  kind: 'merge' | 'rebase' | 'cherry-pick' | 'revert';
  target?: string;
  branch?: string;
  stepIndex?: number;
  totalSteps?: number;
  message?: string;
}

export interface GitStatus {
  isRepo: boolean;
  branch: string;
  upstream?: string;
  ahead: number;
  behind: number;
  diverged: boolean;
  detachedHead: GitDetachedHead | null;
  paused: GitPausedOperation | null;
  mergeMsg?: string;
  files: GitFileEntry[];
  dirtyCount: number;
  stagedCount: number;
  unstagedCount: number;
  conflictedCount: number;
}

export interface GitDiffLine {
  kind: 'ctx' | 'add' | 'del';
  content: string;
  oldLine: number | null;
  newLine: number | null;
}

export interface GitDiffHunk {
  id: string;
  header: string;
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  lines: GitDiffLine[];
  staged?: boolean;
  noNewlineAtEof?: boolean;
}

export interface GitBinaryDiffMeta {
  mime: string;
  oldSizeBytes: number;
  newSizeBytes: number;
  oldDataUrl?: string;
  newDataUrl?: string;
}

export interface GitLargeFileMeta {
  sizeBytes: number;
  lineCount: number;
  sizeLabel: string;
}

export interface GitDiffFile {
  path: string;
  status: GitFileStatusCode;
  renamedFrom?: string;
  similarity?: number;
  modeChange?: string;
  eolWarning?: string;
  binary?: GitBinaryDiffMeta | null;
  largeFile?: GitLargeFileMeta | null;
  hunks: GitDiffHunk[];
  additions: number;
  deletions: number;
  raw?: string;
}

export interface GitRefBadge {
  label: string;
  kind: 'branch' | 'main' | 'remote' | 'tag';
}

export interface GitCommit {
  id: string;
  sha: string;
  shortSha: string;
  subject: string;
  body: string;
  author: string;
  authorEmail: string;
  initials: string;
  timestampMs: number;
  relativeTime: string;
  dateLabel: string;
  parents: string[];
  refs: GitRefBadge[];
  lane?: number;
}

export interface GitCommitFile {
  path: string;
  status: GitFileStatusCode;
  additions: number;
  deletions: number;
  renamedFrom?: string;
}

export interface GitCommitDetail {
  commit: GitCommit;
  files: GitCommitFile[];
  totalAdditions: number;
  totalDeletions: number;
}

export interface GitBranch {
  name: string;
  sha: string;
  shortSha: string;
  subject: string;
  isCurrent: boolean;
  isRemote: boolean;
  upstream?: string;
  ahead: number;
  behind: number;
  diverged: boolean;
}

export interface GitTag {
  name: string;
  sha: string;
  shortSha: string;
  message?: string;
  annotated: boolean;
  pushed: boolean;
}

export interface GitStash {
  index: number;
  id: string;
  branch: string;
  message: string;
  relativeTime: string;
  files: string[];
}

export interface GitReflogEntry {
  index: number;
  sha: string;
  shortSha: string;
  action: string;
  message: string;
  relativeTime: string;
}

export interface GitBlameLine {
  lineNumber: number;
  sha: string;
  shortSha: string;
  author: string;
  dateLabel: string;
  content: string;
  groupStart: boolean;
}

export interface GitConflictBlock {
  id: string;
  title: string;
  baseLines: string[];
  oursStart: number;
  oursLines: string[];
  theirsStart: number;
  theirsLines: string[];
  pickOrder: GitConflictResolutionChoice[];
  manualText: string | null;
}

export interface GitConflictData {
  path: string;
  code: 'UU' | 'UD' | 'DU' | 'AA';
  oursLabel: string;
  theirsLabel: string;
  baseText: string;
  oursText: string;
  theirsText: string;
  blocks: GitConflictBlock[];
  segments: Array<
    | { kind: 'common'; lines: string[] }
    | { kind: 'conflict'; blockId: string }
  >;
}

export interface GitRebaseTodoItem {
  sha: string;
  shortSha: string;
  subject: string;
  action: GitRebaseAction;
  newMessage?: string;
}

export interface GitLogEntry {
  id: number;
  ts: string;
  cmd: string;
  out: string;
  exitCode: number;
  durationMs: number;
  kind: 'git' | 'hook' | 'console' | 'error';
  expanded: boolean;
}

export interface GitRemoteInfo {
  name: string;
  fetchUrl: string;
  pushUrl: string;
}

export interface GitExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

export interface GitTransportOptions {
  stdin?: string;
  optionalLocks?: boolean;
}

export interface GitCloneOptions {
  url: string;
  dir: string;
  branch?: string;
  shallow?: boolean;
  submodules?: boolean;
}

export interface GitPullOptions {
  remote: string;
  branch?: string;
  rebase?: boolean;
  autostash?: boolean;
}

export interface GitPushOptions {
  remote: string;
  branch: string;
  targetBranch?: string;
  forceWithLease?: boolean;
  pushTags?: boolean;
}

export interface GitDiffOptions {
  staged?: boolean;
  context?: number;
  ignoreWhitespace?: boolean;
  entireFile?: boolean;
  revealLarge?: boolean;
}

export interface GitGraphLaneRow {
  sha: string;
  lane: number;
  colorIndex: number;
  activeLanes: number[];
  mergeEdges: Array<{ fromLane: number; toLane: number; colorIndex: number }>;
  totalLanes: number;
  topLanes?: number[];
  bottomLanes?: number[];
  incomingEdges?: Array<{ fromLane: number; toLane: number; colorIndex: number }>;
  outgoingEdges?: Array<{ fromLane: number; toLane: number; colorIndex: number }>;
}
