import JSZip from 'jszip';
import {
  buildUnifiedHunks,
  countHunkTotals,
  formatBytesLabel,
  isBinaryPath,
  isImagePath,
  isLargeFileText,
  splitLines
} from '../../core/git/diff';
import { applyHunkToText } from '../../core/git/patch';
import { computeThreeWayMerge } from '../../core/git/merge';
import {
  formatDateLabel,
  formatNowTime,
  formatRelativeTime,
  makeInitials,
  normalizeRepoPath,
  parseConsoleCommandTokens,
  validateRefName
} from '../../core/git/parsers';
import type {
  GitBlameLine,
  GitBranch,
  GitCapabilities,
  GitCloneOptions,
  GitCommit,
  GitCommitDetail,
  GitCommitFile,
  GitConflictData,
  GitDiffFile,
  GitDiffHunk,
  GitDiffOptions,
  GitExecResult,
  GitFileEntry,
  GitignorePreset,
  GitLogEntry,
  GitPausedOperation,
  GitPullOptions,
  GitPushOptions,
  GitRebaseTodoItem,
  GitRefBadge,
  GitReflogEntry,
  GitRemoteInfo,
  GitResetMode,
  GitStash,
  GitStatus,
  GitTag
} from '../../core/git/types';
import {
  GITIGNORE_TEMPLATES,
  type GitLogListener,
  type GitMergeResult,
  type GitProvider
} from './git-provider';

export interface SandboxProjectAdapter {
  projectKey: string;
  getFiles: () => Promise<Array<{ path: string; content: string; type: 'file' | 'dir' }>>;
  writeFile: (path: string, content: string) => Promise<void>;
  deleteFile: (path: string) => Promise<void>;
}

interface SandboxCommit {
  sha: string;
  subject: string;
  body: string;
  author: string;
  authorEmail: string;
  timestampMs: number;
  parents: string[];
  snapshot: Record<string, string>;
}

interface SandboxConflictEntry {
  path: string;
  code: 'UU' | 'UD' | 'DU' | 'AA';
  baseText: string;
  oursText: string;
  theirsText: string;
  resolved: boolean;
  choice?: 'merged' | 'keep' | 'delete';
}

interface SandboxStashEntry {
  id: string;
  branch: string;
  message: string;
  timestampMs: number;
  files: Record<string, string>;
}

interface SandboxReflogEntry {
  sha: string;
  action: string;
  message: string;
  timestampMs: number;
}

interface SandboxRepoState {
  initialized: boolean;
  currentBranch: string;
  detachedSha: string | null;
  detachedPrevBranch: string | null;
  branches: Record<string, string>;
  commits: Record<string, SandboxCommit>;
  index: Record<string, string>;
  tags: Array<{ name: string; sha: string; message?: string; annotated: boolean }>;
  stashes: SandboxStashEntry[];
  reflog: SandboxReflogEntry[];
  origHead: string | null;
  mergeHead: string | null;
  mergeMsg: string | null;
  conflicts: Record<string, SandboxConflictEntry>;
  paused: GitPausedOperation | null;
}

const IDB_NAME = 'spectre_git_sandbox_v1';
const IDB_STORE = 'repos';
const memoryFallback = new Map<string, SandboxRepoState>();

function rotl(n: number, s: number): number {
  return (n << s) | (n >>> (32 - s));
}

/**
 * Pure-JS SHA-1 hash for deterministic Git-style 40-char object IDs in Sandbox mode.
 */
export function sha1Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const ml = bytes.length * 8;
  const padLen = ((56 - ((bytes.length + 1) % 64)) + 64) % 64;
  const buf = new Uint8Array(bytes.length + 1 + padLen + 8);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(buf.length - 8, Math.floor(ml / 0x100000000), false);
  view.setUint32(buf.length - 4, ml >>> 0, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Int32Array(80);

  for (let i = 0; i < buf.length; i += 64) {
    for (let j = 0; j < 16; j++) w[j] = view.getInt32(i + j * 4, false);
    for (let j = 16; j < 80; j++) w[j] = rotl(w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16], 1);

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let j = 0; j < 80; j++) {
      let f = 0;
      let k = 0;
      if (j < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rotl(a, 5) + f + e + k + w[j]) | 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  return [h0, h1, h2, h3, h4]
    .map((h) => (h >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

function defaultState(): SandboxRepoState {
  return {
    initialized: false,
    currentBranch: 'main',
    detachedSha: null,
    detachedPrevBranch: null,
    branches: {},
    commits: {},
    index: {},
    tags: [],
    stashes: [],
    reflog: [],
    origHead: null,
    mergeHead: null,
    mergeMsg: null,
    conflicts: {},
    paused: null
  };
}

function openSandboxDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function loadState(projectKey: string): Promise<SandboxRepoState> {
  const db = await openSandboxDb();
  if (!db) {
    const existing = memoryFallback.get(projectKey);
    return existing ? JSON.parse(JSON.stringify(existing)) : defaultState();
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(projectKey);
      req.onsuccess = () => resolve((req.result as SandboxRepoState) || defaultState());
      req.onerror = () => resolve(defaultState());
    } catch {
      resolve(defaultState());
    }
  });
}

async function saveState(projectKey: string, state: SandboxRepoState): Promise<void> {
  const cloned: SandboxRepoState = JSON.parse(JSON.stringify(state));
  const db = await openSandboxDb();
  if (!db) {
    memoryFallback.set(projectKey, cloned);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(cloned, projectKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function parseGitignore(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

function isIgnored(path: string, patterns: string[]): boolean {
  for (const pat of patterns) {
    if (pat.endsWith('/')) {
      const dir = pat.slice(0, -1);
      if (path === dir || path.startsWith(`${dir}/`)) return true;
    } else if (pat.startsWith('*.')) {
      if (path.endsWith(pat.slice(1))) return true;
    } else {
      const base = path.split('/').pop() || path;
      if (path === pat || base === pat) return true;
    }
  }
  return false;
}

function diffSnapshotsSummary(
  baseSnap: Record<string, string>,
  targetSnap: Record<string, string>
): { files: GitCommitFile[]; totalAdditions: number; totalDeletions: number } {
  const paths = new Set([...Object.keys(baseSnap), ...Object.keys(targetSnap)]);
  const files: GitCommitFile[] = [];
  let totalAdditions = 0;
  let totalDeletions = 0;
  for (const path of Array.from(paths).sort()) {
    const a = baseSnap[path];
    const b = targetSnap[path];
    if (a === b) continue;
    const hunks = buildUnifiedHunks(a ?? '', b ?? '');
    const totals = countHunkTotals(hunks);
    totalAdditions += totals.additions;
    totalDeletions += totals.deletions;
    files.push({
      path,
      status: a === undefined ? 'A' : b === undefined ? 'D' : 'M',
      ...totals
    });
  }
  return { files, totalAdditions, totalDeletions };
}

function findMergeBase(state: SandboxRepoState, shaA: string, shaB: string): string | null {
  const ancestorsA = new Set<string>();
  const queueA = [shaA];
  while (queueA.length > 0) {
    const cur = queueA.shift()!;
    if (ancestorsA.has(cur)) continue;
    ancestorsA.add(cur);
    const commit = state.commits[cur];
    if (commit) queueA.push(...commit.parents);
  }
  const queueB = [shaB];
  const seenB = new Set<string>();
  while (queueB.length > 0) {
    const cur = queueB.shift()!;
    if (seenB.has(cur)) continue;
    seenB.add(cur);
    if (ancestorsA.has(cur)) return cur;
    const commit = state.commits[cur];
    if (commit) queueB.push(...commit.parents);
  }
  return null;
}

/**
 * Pure-TS local Git engine persisted in IndexedDB for Spectre Browser Sandbox.
 * Supports real init, diff, hunk/line-level staging & discarding, commits,
 * branches, 3-way merge conflicts, detached HEAD, stashes, tags, reflog,
 * blame, local CLI runner, and ZIP export with `.git/`.
 */
export class BrowserSandboxGitProvider implements GitProvider {
  readonly mode = 'sandbox' as const;
  readonly capabilities: GitCapabilities = {
    remotes: false,
    hooks: false,
    nativeTerminal: false,
    interactiveRebase: false,
    lineStage: true,
    blame: true,
    realReflog: false,
    exportZipWithGit: true
  };
  readonly cwd: string;

  private readonly adapter: SandboxProjectAdapter;
  private listeners = new Set<GitLogListener>();
  private logSeq = 0;

  constructor(adapter: SandboxProjectAdapter) {
    this.adapter = adapter;
    this.cwd = `/indexeddb/${adapter.projectKey}`;
  }

  onLog(listener: GitLogListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitLog(
    cmd: string,
    out: string,
    exitCode = 0,
    durationMs = 8,
    kind: GitLogEntry['kind'] = 'git'
  ): void {
    const entry: GitLogEntry = {
      id: ++this.logSeq,
      ts: formatNowTime(),
      cmd,
      out,
      exitCode,
      durationMs,
      kind: exitCode !== 0 && kind === 'git' ? 'error' : kind,
      expanded: exitCode !== 0
    };
    for (const l of this.listeners) l(entry);
  }

  private async workingMap(): Promise<Record<string, string>> {
    const all = await this.adapter.getFiles();
    const map: Record<string, string> = {};
    for (const f of all) {
      if (f.type === 'file' && !f.path.startsWith('.git/')) {
        map[f.path] = f.content;
      }
    }
    return map;
  }

  private headSha(state: SandboxRepoState): string | null {
    return state.detachedSha || state.branches[state.currentBranch] || null;
  }

  private headSnapshot(state: SandboxRepoState): Record<string, string> {
    const sha = this.headSha(state);
    return sha && state.commits[sha] ? { ...state.commits[sha].snapshot } : {};
  }

  private pushReflog(state: SandboxRepoState, sha: string, action: string, message: string): void {
    state.reflog.unshift({ sha, action, message, timestampMs: Date.now() });
    if (state.reflog.length > 30) state.reflog.pop();
  }

  async isRepo(): Promise<boolean> {
    const state = await loadState(this.adapter.projectKey);
    return state.initialized;
  }

  async initRepo(gitignorePreset: GitignorePreset = 'spectre'): Promise<void> {
    const state = defaultState();
    state.initialized = true;
    state.currentBranch = 'main';

    const template = GITIGNORE_TEMPLATES[gitignorePreset];
    if (template) {
      await this.adapter.writeFile('.gitignore', template);
    }

    const work = await this.workingMap();
    const patterns = parseGitignore(work['.gitignore'] || '');
    const initialSnap: Record<string, string> = {};
    for (const [path, content] of Object.entries(work)) {
      if (!isIgnored(path, patterns)) initialSnap[path] = content;
    }
    state.index = { ...initialSnap };

    const ts = Date.now();
    const sha = sha1Hex(`init:${this.adapter.projectKey}:${ts}:${Object.keys(initialSnap).length}`);
    state.commits[sha] = {
      sha,
      subject: 'Initial commit',
      body: 'Created in Spectre Browser Sandbox',
      author: 'Spectre User',
      authorEmail: 'user@local.spectre',
      timestampMs: ts,
      parents: [],
      snapshot: initialSnap
    };
    state.branches['main'] = sha;
    this.pushReflog(state, sha, 'commit (initial)', 'Initial commit');
    await saveState(this.adapter.projectKey, state);
    this.emitLog('git init -b main', `Initialized local Sandbox repository at ${sha.slice(0, 7)}`);
  }

  async cloneRepo(_opts: GitCloneOptions): Promise<void> {
    const msg = 'Browser Sandbox (local-only IndexedDB) cannot clone remote repositories. Switch to Desktop or VS Code.';
    this.emitLog('git clone', msg, 1, 2, 'error');
    throw new Error(msg);
  }

  async getStatus(): Promise<GitStatus> {
    const state = await loadState(this.adapter.projectKey);
    if (!state.initialized) {
      return {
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
    }

    const headSnap = this.headSnapshot(state);
    const work = await this.workingMap();
    const patterns = parseGitignore(work['.gitignore'] || '');
    const allPaths = new Set([
      ...Object.keys(headSnap),
      ...Object.keys(state.index),
      ...Object.keys(work),
      ...Object.keys(state.conflicts)
    ]);

    const files: GitFileEntry[] = [];
    for (const path of Array.from(allPaths).sort()) {
      const conflict = state.conflicts[path];
      if (conflict && !conflict.resolved) {
        files.push({
          path,
          status: conflict.code,
          staged: false,
          unstaged: false,
          conflicted: true
        });
        continue;
      }

      const inHead = Object.prototype.hasOwnProperty.call(headSnap, path);
      const inIdx = Object.prototype.hasOwnProperty.call(state.index, path);
      const inWork = Object.prototype.hasOwnProperty.call(work, path);

      if (!inHead && !inIdx && inWork && isIgnored(path, patterns)) continue;

      const staged = inHead !== inIdx || (inHead && inIdx && headSnap[path] !== state.index[path]);
      const unstaged = inIdx !== inWork || (inIdx && inWork && state.index[path] !== work[path]);

      if (!staged && !unstaged) continue;

      let status: GitFileEntry['status'] = 'M';
      if (!inHead && !inIdx && inWork) status = 'U';
      else if (!inHead && inIdx) status = 'A';
      else if ((inHead && !inIdx) || (inIdx && !inWork && !staged)) status = 'D';

      files.push({ path, status, staged, unstaged, conflicted: false });
    }

    const headSha = this.headSha(state);
    const headCommit = headSha ? state.commits[headSha] : null;

    return {
      isRepo: true,
      branch: state.detachedSha ? 'HEAD' : state.currentBranch,
      ahead: 0,
      behind: 0,
      diverged: false,
      detachedHead: state.detachedSha
        ? {
            sha: state.detachedSha,
            shortSha: state.detachedSha.slice(0, 7),
            commitMessage: headCommit?.subject,
            prevBranch: state.detachedPrevBranch || undefined
          }
        : null,
      paused: state.paused,
      mergeMsg: state.mergeMsg || undefined,
      files,
      dirtyCount: files.length,
      stagedCount: files.filter((f) => f.staged).length,
      unstagedCount: files.filter((f) => f.unstaged).length,
      conflictedCount: files.filter((f) => f.conflicted).length
    };
  }

  async getDiff(rawPath: string, opts: GitDiffOptions = {}): Promise<GitDiffFile> {
    const path = normalizeRepoPath(rawPath) || rawPath;
    const state = await loadState(this.adapter.projectKey);
    const headSnap = this.headSnapshot(state);
    const work = await this.workingMap();

    const oldText = opts.staged ? (headSnap[path] ?? '') : (state.index[path] ?? '');
    const newText = opts.staged ? (state.index[path] ?? '') : (work[path] ?? '');

    if (isBinaryPath(path)) {
      return {
        path,
        status: headSnap[path] === undefined ? 'A' : 'M',
        binary: {
          mime: isImagePath(path) ? 'image' : 'application/octet-stream',
          oldSizeBytes: oldText.length,
          newSizeBytes: newText.length,
          oldDataUrl: oldText.startsWith('data:') ? oldText : undefined,
          newDataUrl: newText.startsWith('data:') ? newText : undefined
        },
        hunks: [],
        additions: 0,
        deletions: 0
      };
    }

    const largest = oldText.length >= newText.length ? oldText : newText;
    if (!opts.revealLarge && isLargeFileText(largest)) {
      return {
        path,
        status: 'M',
        largeFile: {
          sizeBytes: largest.length,
          lineCount: splitLines(largest).length,
          sizeLabel: formatBytesLabel(largest.length)
        },
        hunks: [],
        additions: 0,
        deletions: 0
      };
    }

    const hunks = buildUnifiedHunks(oldText, newText, {
      context: opts.context ?? 3,
      ignoreWhitespace: opts.ignoreWhitespace,
      entireFile: opts.entireFile,
      staged: Boolean(opts.staged)
    });
    const totals = countHunkTotals(hunks);
    const inHead = Object.prototype.hasOwnProperty.call(headSnap, path);
    const inIdx = Object.prototype.hasOwnProperty.call(state.index, path);
    const status = !inHead && !inIdx ? 'U' : !inHead ? 'A' : newText === '' && !work[path] ? 'D' : 'M';

    return { path, status, hunks, ...totals };
  }

  async getFileBlob(ref: string, rawPath: string): Promise<string | null> {
    const path = normalizeRepoPath(rawPath) || rawPath;
    if (ref === 'WORKING') {
      const work = await this.workingMap();
      return Object.prototype.hasOwnProperty.call(work, path) ? work[path] : null;
    }
    const state = await loadState(this.adapter.projectKey);
    if (ref === 'INDEX') {
      return Object.prototype.hasOwnProperty.call(state.index, path) ? state.index[path] : null;
    }
    const sha = ref === 'HEAD' ? this.headSha(state) : (state.branches[ref] || ref);
    const commit = sha ? state.commits[sha] : undefined;
    if (!commit) return null;
    return Object.prototype.hasOwnProperty.call(commit.snapshot, path) ? commit.snapshot[path] : null;
  }

  async stageFile(rawPath: string): Promise<void> {
    const path = normalizeRepoPath(rawPath);
    if (!path) throw new Error(`Invalid path: ${rawPath}`);
    const state = await loadState(this.adapter.projectKey);
    const work = await this.workingMap();
    if (Object.prototype.hasOwnProperty.call(work, path)) state.index[path] = work[path];
    else delete state.index[path];
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git add -- ${path}`, 'staged');
  }

  async unstageFile(rawPath: string): Promise<void> {
    const path = normalizeRepoPath(rawPath);
    if (!path) throw new Error(`Invalid path: ${rawPath}`);
    const state = await loadState(this.adapter.projectKey);
    const headSnap = this.headSnapshot(state);
    if (Object.prototype.hasOwnProperty.call(headSnap, path)) state.index[path] = headSnap[path];
    else delete state.index[path];
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git restore --staged -- ${path}`, 'unstaged');
  }

  async stageFolder(prefix: string): Promise<void> {
    const clean = normalizeRepoPath(prefix);
    if (!clean) return;
    const status = await this.getStatus();
    for (const f of status.files) {
      if (f.path === clean || f.path.startsWith(`${clean}/`)) {
        await this.stageFile(f.path);
      }
    }
  }

  async unstageFolder(prefix: string): Promise<void> {
    const clean = normalizeRepoPath(prefix);
    if (!clean) return;
    const status = await this.getStatus();
    for (const f of status.files) {
      if (f.staged && (f.path === clean || f.path.startsWith(`${clean}/`))) {
        await this.unstageFile(f.path);
      }
    }
  }

  async stageAll(): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    const work = await this.workingMap();
    const patterns = parseGitignore(work['.gitignore'] || '');
    const next: Record<string, string> = {};
    for (const [path, content] of Object.entries(work)) {
      if (!isIgnored(path, patterns) || Object.prototype.hasOwnProperty.call(state.index, path)) {
        next[path] = content;
      }
    }
    state.index = next;
    await saveState(this.adapter.projectKey, state);
    this.emitLog('git add -A', 'staged all changes');
  }

  async unstageAll(): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    state.index = this.headSnapshot(state);
    await saveState(this.adapter.projectKey, state);
    this.emitLog('git restore --staged .', 'unstaged all changes');
  }

  async stageLines(rawPath: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void> {
    const path = normalizeRepoPath(rawPath);
    if (!path) return;
    const state = await loadState(this.adapter.projectKey);
    const base = state.index[path] ?? '';
    state.index[path] = applyHunkToText(base, hunk, lineIndices.length ? lineIndices : undefined, false);
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git apply --cached --unidiff-zero (${path})`, `staged ${lineIndices.length || 'hunk'} line(s)`);
  }

  async unstageLines(rawPath: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void> {
    const path = normalizeRepoPath(rawPath);
    if (!path) return;
    const state = await loadState(this.adapter.projectKey);
    const base = state.index[path] ?? '';
    state.index[path] = applyHunkToText(base, hunk, lineIndices.length ? lineIndices : undefined, true);
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git apply --cached -R --unidiff-zero (${path})`, `unstaged ${lineIndices.length || 'hunk'} line(s)`);
  }

  async discardFile(rawPath: string, untracked = false): Promise<void> {
    const path = normalizeRepoPath(rawPath);
    if (!path) return;
    if (untracked) {
      await this.adapter.deleteFile(path);
      this.emitLog(`rm -- ${path}`, 'removed untracked file');
      return;
    }
    const state = await loadState(this.adapter.projectKey);
    if (Object.prototype.hasOwnProperty.call(state.index, path)) {
      await this.adapter.writeFile(path, state.index[path]);
    } else {
      await this.adapter.deleteFile(path);
    }
    this.emitLog(`git checkout -- ${path}`, 'discarded working tree changes');
  }

  async discardLines(rawPath: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void> {
    const path = normalizeRepoPath(rawPath);
    if (!path) return;
    const work = await this.workingMap();
    const next = applyHunkToText(work[path] ?? '', hunk, lineIndices.length ? lineIndices : undefined, true);
    await this.adapter.writeFile(path, next);
    this.emitLog(`git apply -R --unidiff-zero (${path})`, `discarded ${lineIndices.length || 'hunk'} line(s)`);
  }

  async addToGitignore(pattern: string): Promise<void> {
    const work = await this.workingMap();
    const existing = work['.gitignore'] || '';
    const lines = existing.split(/\r?\n/);
    if (!lines.includes(pattern.trim())) {
      const next = `${existing.trimEnd()}\n${pattern.trim()}\n`.replace(/^\n+/, '');
      await this.adapter.writeFile('.gitignore', next);
    }
    this.emitLog(`gitignore += ${pattern.trim()}`, 'updated .gitignore');
  }

  async commit(subject: string, body = '', amend = false): Promise<{ sha: string }> {
    const trimmed = subject.trim();
    if (!trimmed) throw new Error('Enter a commit subject line.');
    const state = await loadState(this.adapter.projectKey);
    const unresolved = Object.values(state.conflicts).filter((c) => !c.resolved);
    if (unresolved.length > 0) {
      throw new Error(`Resolve ${unresolved.length} conflicted file(s) before committing.`);
    }

    const head = this.headSha(state);
    const headCommit = head ? state.commits[head] : null;
    const parents: string[] = [];
    if (amend && headCommit) {
      parents.push(...headCommit.parents);
    } else if (head) {
      parents.push(head);
    }
    if (state.mergeHead && !parents.includes(state.mergeHead)) {
      parents.push(state.mergeHead);
    }

    const ts = Date.now();
    const sha = sha1Hex(`${trimmed}:${body}:${ts}:${parents.join(',')}:${JSON.stringify(state.index).length}`);
    state.commits[sha] = {
      sha,
      subject: trimmed,
      body: body.trim(),
      author: 'Spectre User',
      authorEmail: 'user@local.spectre',
      timestampMs: ts,
      parents,
      snapshot: { ...state.index }
    };
    state.origHead = head;
    if (state.detachedSha) state.detachedSha = sha;
    else state.branches[state.currentBranch] = sha;

    state.mergeHead = null;
    state.mergeMsg = null;
    state.conflicts = {};
    state.paused = null;

    this.pushReflog(state, sha, amend ? 'commit (amend)' : 'commit', trimmed);
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git commit -m "${trimmed}"`, `[${state.detachedSha ? 'detached' : state.currentBranch} ${sha.slice(0, 7)}] ${trimmed}`);
    return { sha };
  }

  private toPublicCommit(state: SandboxRepoState, c: SandboxCommit): GitCommit {
    const refs: GitRefBadge[] = [];
    for (const [bName, bSha] of Object.entries(state.branches)) {
      if (bSha === c.sha) {
        refs.push({ label: bName, kind: bName === 'main' ? 'main' : 'branch' });
      }
    }
    for (const t of state.tags) {
      if (t.sha === c.sha) refs.push({ label: t.name, kind: 'tag' });
    }
    return {
      id: c.sha,
      sha: c.sha,
      shortSha: c.sha.slice(0, 7),
      subject: c.subject,
      body: c.body,
      author: c.author,
      authorEmail: c.authorEmail,
      initials: makeInitials(c.author),
      timestampMs: c.timestampMs,
      relativeTime: formatRelativeTime(c.timestampMs),
      dateLabel: formatDateLabel(c.timestampMs),
      parents: c.parents,
      refs
    };
  }

  async getCommits(opts: { limit?: number; skip?: number; branch?: string } = {}): Promise<GitCommit[]> {
    const state = await loadState(this.adapter.projectKey);
    const roots: string[] = [];
    if (opts.branch) {
      if (state.branches[opts.branch]) roots.push(state.branches[opts.branch]);
    } else {
      roots.push(...Object.values(state.branches));
      if (state.detachedSha) roots.push(state.detachedSha);
      for (const t of state.tags) roots.push(t.sha);
    }
    const reachable = new Set<string>();
    const queue = [...roots];
    while (queue.length > 0) {
      const sha = queue.shift()!;
      if (reachable.has(sha)) continue;
      reachable.add(sha);
      const c = state.commits[sha];
      if (c) queue.push(...c.parents);
    }
    const reachableCommits = Object.values(state.commits).filter((c) => reachable.has(c.sha));
    const bySha = new Map(reachableCommits.map((c) => [c.sha, c]));
    const childCount = new Map<string, number>();
    for (const c of reachableCommits) {
      if (!childCount.has(c.sha)) childCount.set(c.sha, 0);
      for (const p of c.parents) {
        if (reachable.has(p)) {
          childCount.set(p, (childCount.get(p) ?? 0) + 1);
        }
      }
    }
    const headSha = this.headSha(state);
    const compareReady = (a: (typeof reachableCommits)[number], b: (typeof reachableCommits)[number]): number => {
      if (b.timestampMs !== a.timestampMs) return b.timestampMs - a.timestampMs;
      if (a.sha === headSha && b.sha !== headSha) return -1;
      if (b.sha === headSha && a.sha !== headSha) return 1;
      return b.sha.localeCompare(a.sha);
    };
    const ready = reachableCommits.filter((c) => (childCount.get(c.sha) ?? 0) === 0);
    const emitted = new Set<string>();
    const filtered: typeof reachableCommits = [];
    while (ready.length > 0) {
      ready.sort(compareReady);
      const next = ready.shift()!;
      if (emitted.has(next.sha)) continue;
      emitted.add(next.sha);
      filtered.push(next);
      for (const p of next.parents) {
        const parent = bySha.get(p);
        if (!parent) continue;
        const remaining = (childCount.get(p) ?? 0) - 1;
        childCount.set(p, remaining);
        if (remaining === 0) ready.push(parent);
      }
    }
    if (filtered.length < reachableCommits.length) {
      filtered.push(...reachableCommits.filter((c) => !emitted.has(c.sha)).sort(compareReady));
    }
    const start = opts.skip ?? 0;
    const end = opts.limit ? start + opts.limit : filtered.length;
    return filtered.slice(start, end).map((c) => this.toPublicCommit(state, c));
  }

  async getCommitDetail(sha: string): Promise<GitCommitDetail | null> {
    const state = await loadState(this.adapter.projectKey);
    const c = state.commits[sha];
    if (!c) return null;
    const parentSnap = c.parents[0] && state.commits[c.parents[0]] ? state.commits[c.parents[0]].snapshot : {};
    const summary = diffSnapshotsSummary(parentSnap, c.snapshot);
    return {
      commit: this.toPublicCommit(state, c),
      ...summary
    };
  }

  async compareCommits(baseSha: string, targetSha: string): Promise<GitCommitDetail | null> {
    const state = await loadState(this.adapter.projectKey);
    const base = state.commits[baseSha];
    const target = state.commits[targetSha];
    if (!base || !target) return null;
    const summary = diffSnapshotsSummary(base.snapshot, target.snapshot);
    return {
      commit: this.toPublicCommit(state, target),
      ...summary
    };
  }

  async getCommitFileDiff(
    sha: string,
    rawPath: string,
    opts: { baseSha?: string; context?: number; ignoreWhitespace?: boolean; entireFile?: boolean } = {}
  ): Promise<GitDiffFile> {
    const path = normalizeRepoPath(rawPath) || rawPath;
    const state = await loadState(this.adapter.projectKey);
    const target = state.commits[sha];
    if (!target) {
      return { path, status: 'M', hunks: [], additions: 0, deletions: 0 };
    }
    const baseSnap = opts.baseSha
      ? (state.commits[opts.baseSha]?.snapshot ?? {})
      : (target.parents[0] ? (state.commits[target.parents[0]]?.snapshot ?? {}) : {});
    const oldText = baseSnap[path];
    const newText = target.snapshot[path];
    const status = oldText === undefined ? 'A' : newText === undefined ? 'D' : 'M';
    if (isBinaryPath(path)) {
      return {
        path,
        status,
        binary: {
          mime: isImagePath(path) ? 'image' : 'application/octet-stream',
          oldSizeBytes: oldText?.length ?? 0,
          newSizeBytes: newText?.length ?? 0
        },
        hunks: [],
        additions: 0,
        deletions: 0
      };
    }
    const combined = `${oldText ?? ''}\n${newText ?? ''}`;
    if (isLargeFileText(combined)) {
      return {
        path,
        status,
        largeFile: {
          sizeBytes: Math.max(oldText?.length ?? 0, newText?.length ?? 0),
          lineCount: splitLines(newText ?? oldText ?? '').length,
          sizeLabel: formatBytesLabel(Math.max(oldText?.length ?? 0, newText?.length ?? 0))
        },
        hunks: [],
        additions: 0,
        deletions: 0
      };
    }
    const hunks = buildUnifiedHunks(oldText ?? '', newText ?? '', {
      context: opts.context ?? 3,
      ignoreWhitespace: opts.ignoreWhitespace,
      entireFile: opts.entireFile
    });
    const totals = countHunkTotals(hunks);
    return { path, status, hunks, ...totals };
  }

  async getCommitTreePaths(sha: string): Promise<string[]> {
    const state = await loadState(this.adapter.projectKey);
    return Object.keys(state.commits[sha]?.snapshot || {}).sort();
  }

  async getBranches(): Promise<GitBranch[]> {
    const state = await loadState(this.adapter.projectKey);
    return Object.entries(state.branches).map(([name, sha]) => ({
      name,
      sha,
      shortSha: sha.slice(0, 7),
      subject: state.commits[sha]?.subject || '',
      isCurrent: !state.detachedSha && name === state.currentBranch,
      isRemote: false,
      ahead: 0,
      behind: 0,
      diverged: false
    }));
  }

  async createBranch(name: string, startRef?: string, checkout = true): Promise<void> {
    const err = validateRefName(name);
    if (err) throw new Error(err);
    const state = await loadState(this.adapter.projectKey);
    if (state.branches[name]) throw new Error(`Branch "${name}" already exists.`);
    const targetSha =
      (startRef && (state.branches[startRef] || (state.commits[startRef] ? startRef : null))) ||
      this.headSha(state);
    if (!targetSha) throw new Error('Cannot create branch without a target commit.');
    state.branches[name] = targetSha;
    if (checkout) {
      state.currentBranch = name;
      state.detachedSha = null;
      state.detachedPrevBranch = null;
      this.pushReflog(state, targetSha, 'checkout', `moving to ${name}`);
    }
    await saveState(this.adapter.projectKey, state);
    this.emitLog(checkout ? `git switch -c ${name}` : `git branch ${name}`, `at ${targetSha.slice(0, 7)}`);
  }

  private async syncWorkingToSnapshot(snap: Record<string, string>): Promise<void> {
    const work = await this.workingMap();
    for (const path of Object.keys(work)) {
      if (!Object.prototype.hasOwnProperty.call(snap, path)) {
        await this.adapter.deleteFile(path);
      }
    }
    for (const [path, content] of Object.entries(snap)) {
      if (work[path] !== content) {
        await this.adapter.writeFile(path, content);
      }
    }
  }

  async switchBranch(name: string): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    const targetSha = state.branches[name];
    if (!targetSha) throw new Error(`Branch "${name}" does not exist.`);
    const snap = state.commits[targetSha]?.snapshot || {};
    state.currentBranch = name;
    state.detachedSha = null;
    state.detachedPrevBranch = null;
    state.index = { ...snap };
    await this.syncWorkingToSnapshot(snap);
    this.pushReflog(state, targetSha, 'checkout', `moving to ${name}`);
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git switch ${name}`, `Switched to branch '${name}'`);
  }

  async renameBranch(oldName: string, newName: string): Promise<void> {
    const err = validateRefName(newName);
    if (err) throw new Error(err);
    const state = await loadState(this.adapter.projectKey);
    if (!state.branches[oldName]) throw new Error(`Branch "${oldName}" does not exist.`);
    if (state.branches[newName]) throw new Error(`Branch "${newName}" already exists.`);
    state.branches[newName] = state.branches[oldName];
    delete state.branches[oldName];
    if (state.currentBranch === oldName) state.currentBranch = newName;
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git branch -m ${oldName} ${newName}`, 'renamed');
  }

  async deleteBranch(name: string, _force = false): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    if (name === state.currentBranch && !state.detachedSha) {
      throw new Error('Cannot delete the checked-out branch.');
    }
    if (!state.branches[name]) throw new Error(`Branch "${name}" not found.`);
    delete state.branches[name];
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git branch -d ${name}`, `Deleted branch ${name}`);
  }

  async checkoutDetached(sha: string): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    const commit = state.commits[sha];
    if (!commit) throw new Error(`Commit ${sha} not found.`);
    if (!state.detachedSha) state.detachedPrevBranch = state.currentBranch;
    state.detachedSha = sha;
    state.index = { ...commit.snapshot };
    await this.syncWorkingToSnapshot(commit.snapshot);
    this.pushReflog(state, sha, 'checkout', `moving to ${sha.slice(0, 7)} (detached)`);
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git checkout --detach ${sha.slice(0, 7)}`, `HEAD detached at ${sha.slice(0, 7)}`);
  }

  async mergeBranch(branch: string): Promise<GitMergeResult> {
    const state = await loadState(this.adapter.projectKey);
    const theirsSha = state.branches[branch];
    const oursSha = this.headSha(state);
    if (!theirsSha || !oursSha) throw new Error(`Cannot merge "${branch}".`);
    if (oursSha === theirsSha) return { conflicted: false, message: 'Already up to date.' };

    const baseSha = findMergeBase(state, oursSha, theirsSha);
    const baseSnap = baseSha ? state.commits[baseSha]?.snapshot || {} : {};
    const oursSnap = state.commits[oursSha]?.snapshot || {};
    const theirsSnap = state.commits[theirsSha]?.snapshot || {};

    const paths = new Set([...Object.keys(baseSnap), ...Object.keys(oursSnap), ...Object.keys(theirsSnap)]);
    const conflicts: Record<string, SandboxConflictEntry> = {};
    const nextIndex: Record<string, string> = {};

    for (const path of paths) {
      const b = baseSnap[path];
      const o = oursSnap[path];
      const t = theirsSnap[path];
      if (o === t) {
        if (o !== undefined) nextIndex[path] = o;
      } else if (o === b) {
        if (t !== undefined) nextIndex[path] = t;
      } else if (t === b) {
        if (o !== undefined) nextIndex[path] = o;
      } else if (o !== undefined && t === undefined) {
        conflicts[path] = { path, code: 'UD', baseText: b ?? '', oursText: o, theirsText: '', resolved: false };
        nextIndex[path] = o;
      } else if (o === undefined && t !== undefined) {
        conflicts[path] = { path, code: 'DU', baseText: b ?? '', oursText: '', theirsText: t, resolved: false };
        nextIndex[path] = t;
      } else {
        const res = computeThreeWayMerge(b ?? '', o ?? '', t ?? '');
        if (!res.hasConflicts) {
          nextIndex[path] = res.mergedText;
        } else {
          conflicts[path] = {
            path,
            code: b === undefined ? 'AA' : 'UU',
            baseText: b ?? '',
            oursText: o ?? '',
            theirsText: t ?? '',
            resolved: false
          };
          nextIndex[path] = res.mergedText;
        }
      }
    }

    state.origHead = oursSha;
    state.index = nextIndex;
    await this.syncWorkingToSnapshot(nextIndex);
    state.mergeMsg = `Merge branch '${branch}' into ${state.currentBranch}`;

    if (Object.keys(conflicts).length > 0) {
      state.conflicts = conflicts;
      state.mergeHead = theirsSha;
      state.paused = { kind: 'merge', target: branch, branch: state.currentBranch };
      await saveState(this.adapter.projectKey, state);
      const msg = `Merge paused — ${Object.keys(conflicts).length} conflicted file(s).`;
      this.emitLog(`git merge ${branch}`, msg, 1, 22, 'error');
      return { conflicted: true, message: msg };
    }

    state.mergeHead = theirsSha;
    await saveState(this.adapter.projectKey, state);
    await this.commit(state.mergeMsg, '', false);
    return { conflicted: false, message: `Merged ${branch} cleanly.` };
  }

  async getConflictData(rawPath: string): Promise<GitConflictData | null> {
    const path = normalizeRepoPath(rawPath) || rawPath;
    const state = await loadState(this.adapter.projectKey);
    const entry = state.conflicts[path];
    if (!entry) return null;
    const merge = computeThreeWayMerge(entry.baseText, entry.oursText, entry.theirsText);
    return {
      path,
      code: entry.code,
      oursLabel: state.currentBranch,
      theirsLabel: state.paused?.target || 'incoming',
      baseText: entry.baseText,
      oursText: entry.oursText,
      theirsText: entry.theirsText,
      blocks: merge.blocks,
      segments: merge.segments
    };
  }

  async resolveConflictFile(rawPath: string, resolution: string | 'keep' | 'delete'): Promise<void> {
    const path = normalizeRepoPath(rawPath) || rawPath;
    const state = await loadState(this.adapter.projectKey);
    const entry = state.conflicts[path];
    if (!entry) return;
    if (resolution === 'delete') {
      delete state.index[path];
      await this.adapter.deleteFile(path);
      entry.choice = 'delete';
    } else if (resolution === 'keep') {
      state.index[path] = entry.oursText;
      await this.adapter.writeFile(path, entry.oursText);
      entry.choice = 'keep';
    } else {
      state.index[path] = resolution;
      await this.adapter.writeFile(path, resolution);
      entry.choice = 'merged';
    }
    entry.resolved = true;
    await saveState(this.adapter.projectKey, state);
    this.emitLog(resolution === 'delete' ? `git rm -- ${path}` : `git add -- ${path}`, 'conflict resolved');
  }

  async abortMerge(): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    const snap = this.headSnapshot(state);
    state.conflicts = {};
    state.mergeHead = null;
    state.mergeMsg = null;
    state.paused = null;
    state.index = snap;
    await this.syncWorkingToSnapshot(snap);
    await saveState(this.adapter.projectKey, state);
    this.emitLog('git merge --abort', 'Merge aborted');
  }

  async cherryPick(sha: string): Promise<GitMergeResult> {
    const state = await loadState(this.adapter.projectKey);
    const target = state.commits[sha];
    if (!target) throw new Error(`Commit ${sha} not found.`);
    state.index = { ...target.snapshot };
    await this.syncWorkingToSnapshot(target.snapshot);
    await saveState(this.adapter.projectKey, state);
    await this.commit(target.subject, target.body, false);
    return { conflicted: false, message: `Cherry-picked ${sha.slice(0, 7)}.` };
  }

  async revertCommit(sha: string): Promise<GitMergeResult> {
    const state = await loadState(this.adapter.projectKey);
    const target = state.commits[sha];
    if (!target || !target.parents[0]) throw new Error('Cannot revert this commit.');
    const parent = state.commits[target.parents[0]];
    if (!parent) throw new Error('Parent commit missing.');
    state.index = { ...parent.snapshot };
    await this.syncWorkingToSnapshot(parent.snapshot);
    await saveState(this.adapter.projectKey, state);
    await this.commit(`Revert "${target.subject}"`, `This reverts commit ${sha}.`, false);
    return { conflicted: false, message: `Reverted ${sha.slice(0, 7)}.` };
  }

  async resetBranch(targetSha: string, mode: GitResetMode): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    const target = state.commits[targetSha];
    if (!target) throw new Error(`Commit ${targetSha} not found.`);
    state.origHead = this.headSha(state);
    if (state.detachedSha) state.detachedSha = targetSha;
    else state.branches[state.currentBranch] = targetSha;
    if (mode === 'mixed' || mode === 'hard') {
      state.index = { ...target.snapshot };
    }
    if (mode === 'hard') {
      await this.syncWorkingToSnapshot(target.snapshot);
    }
    this.pushReflog(state, targetSha, `reset --${mode}`, `moving to ${targetSha.slice(0, 7)}`);
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git reset --${mode} ${targetSha.slice(0, 7)}`, `HEAD is now at ${targetSha.slice(0, 7)}`);
  }

  async getTags(): Promise<GitTag[]> {
    const state = await loadState(this.adapter.projectKey);
    return state.tags.map((t) => ({
      name: t.name,
      sha: t.sha,
      shortSha: t.sha.slice(0, 7),
      annotated: t.annotated,
      message: t.message,
      pushed: false
    }));
  }

  async createTag(name: string, targetSha?: string, message?: string): Promise<void> {
    const err = validateRefName(name);
    if (err) throw new Error(err);
    const state = await loadState(this.adapter.projectKey);
    if (state.tags.some((t) => t.name === name)) throw new Error(`Tag "${name}" already exists.`);
    const sha = targetSha || this.headSha(state);
    if (!sha) throw new Error('No commit to tag.');
    state.tags.push({ name, sha, message: message?.trim() || undefined, annotated: Boolean(message?.trim()) });
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git tag ${name}`, `Created local tag at ${sha.slice(0, 7)}`);
  }

  async deleteTag(name: string): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    state.tags = state.tags.filter((t) => t.name !== name);
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git tag -d ${name}`, `Deleted tag ${name}`);
  }

  async getStashes(): Promise<GitStash[]> {
    const state = await loadState(this.adapter.projectKey);
    return state.stashes.map((s, idx) => ({
      index: idx,
      id: `stash@{${idx}}`,
      branch: s.branch,
      message: s.message,
      relativeTime: formatRelativeTime(s.timestampMs),
      files: Object.keys(s.files)
    }));
  }

  async saveStash(message = '', _includeUntracked = true): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    const work = await this.workingMap();
    const headSnap = this.headSnapshot(state);
    state.stashes.unshift({
      id: `stash@{0}`,
      branch: state.currentBranch,
      message: message.trim() || `WIP on ${state.currentBranch}`,
      timestampMs: Date.now(),
      files: work
    });
    state.index = { ...headSnap };
    await this.syncWorkingToSnapshot(headSnap);
    await saveState(this.adapter.projectKey, state);
    this.emitLog('git stash push', `Saved working state (${Object.keys(work).length} file(s))`);
  }

  async popStash(index = 0): Promise<void> {
    await this.applyStash(index);
    await this.dropStash(index);
  }

  async applyStash(index = 0): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    const st = state.stashes[index];
    if (!st) throw new Error(`stash@{${index}} not found.`);
    await this.syncWorkingToSnapshot(st.files);
    this.emitLog(`git stash apply stash@{${index}}`, 'Applied stash snapshot');
  }

  async dropStash(index = 0): Promise<void> {
    const state = await loadState(this.adapter.projectKey);
    state.stashes.splice(index, 1);
    await saveState(this.adapter.projectKey, state);
    this.emitLog(`git stash drop stash@{${index}}`, 'Dropped stash');
  }

  async getReflog(limit = 15): Promise<GitReflogEntry[]> {
    const state = await loadState(this.adapter.projectKey);
    return state.reflog.slice(0, limit).map((r, idx) => ({
      index: idx,
      sha: r.sha,
      shortSha: r.sha.slice(0, 7),
      action: r.action,
      message: r.message,
      relativeTime: formatRelativeTime(r.timestampMs)
    }));
  }

  async getFileHistory(rawPath: string, limit = 50): Promise<GitCommit[]> {
    const path = normalizeRepoPath(rawPath) || rawPath;
    const state = await loadState(this.adapter.projectKey);
    const ordered = Object.values(state.commits).sort((a, b) => b.timestampMs - a.timestampMs);
    const hits: GitCommit[] = [];
    for (const c of ordered) {
      const parent = c.parents[0] ? state.commits[c.parents[0]] : undefined;
      if ((parent?.snapshot[path] ?? null) !== (c.snapshot[path] ?? null)) {
        hits.push(this.toPublicCommit(state, c));
        if (hits.length >= limit) break;
      }
    }
    return hits;
  }

  async getFileBlame(rawPath: string): Promise<GitBlameLine[]> {
    const path = normalizeRepoPath(rawPath) || rawPath;
    const state = await loadState(this.adapter.projectKey);
    const headSha = this.headSha(state);
    const headCommit = headSha ? state.commits[headSha] : null;
    const work = await this.workingMap();
    const lines = splitLines(work[path] ?? headCommit?.snapshot[path] ?? '');
    const sha = headCommit?.sha || '0000000000000000000000000000000000000000';
    return lines.map((content, i) => ({
      lineNumber: i + 1,
      sha,
      shortSha: sha.slice(0, 7),
      author: headCommit?.author || 'Spectre User',
      dateLabel: headCommit ? formatDateLabel(headCommit.timestampMs).slice(0, 10) : '',
      content,
      groupStart: i === 0
    }));
  }

  async getRemotes(): Promise<GitRemoteInfo[]> {
    return [];
  }

  async fetchRemote(): Promise<string> {
    throw new Error('Remotes are disabled in Browser Sandbox (local-only IndexedDB mode).');
  }

  async pullRemote(_opts: GitPullOptions): Promise<string> {
    throw new Error('Remotes are disabled in Browser Sandbox (local-only IndexedDB mode).');
  }

  async pushRemote(_opts: GitPushOptions): Promise<string> {
    throw new Error('Remotes are disabled in Browser Sandbox (local-only IndexedDB mode).');
  }

  async startInteractiveRebase(_baseRef: string, _items: GitRebaseTodoItem[]): Promise<GitMergeResult> {
    throw new Error('Interactive rebase is available on Desktop and VS Code.');
  }

  async continueRebase(): Promise<void> {
    throw new Error('Interactive rebase is available on Desktop and VS Code.');
  }

  async abortRebase(): Promise<void> {
    throw new Error('Interactive rebase is available on Desktop and VS Code.');
  }

  async skipRebaseStep(): Promise<void> {
    throw new Error('Interactive rebase is available on Desktop and VS Code.');
  }

  async runConsoleCommand(rawCmd: string): Promise<GitExecResult> {
    const trimmed = rawCmd.trim();
    const tokens = parseConsoleCommandTokens(trimmed);
    const args = tokens[0]?.toLowerCase() === 'git' ? tokens.slice(1) : tokens;
    const sub = (args[0] || '').toLowerCase();

    const respond = (stdout: string, stderr = '', exitCode = 0): GitExecResult => {
      this.emitLog(trimmed, stderr || stdout, exitCode, 6, exitCode ? 'error' : 'console');
      return { stdout, stderr, exitCode, durationMs: 6 };
    };

    if (sub === 'help' || trimmed === '?') {
      return respond(
        [
          'Spectre Browser Sandbox (local-only IndexedDB):',
          '  status, branch [-vv], log [--oneline] [-N], reflog, diff --stat, stash list, tag, rev-parse, help',
          'Note: Remote commands (fetch, pull, push, remote) are disabled in Browser Sandbox.'
        ].join('\n')
      );
    }

    if (['fetch', 'pull', 'push', 'remote'].includes(sub)) {
      return respond(
        '',
        `fatal: "${sub}" is disabled in Browser Sandbox (local-only mode).\nExport ZIP (.git/) or open this workspace in Desktop / VS Code for remotes.`,
        1
      );
    }

    if (sub === 'status') {
      const st = await this.getStatus();
      if (!st.isRepo) return respond('', 'fatal: not a git repository', 128);
      const lines = [st.detachedHead ? `HEAD detached at ${st.detachedHead.shortSha}` : `On branch ${st.branch}`];
      if (st.files.length === 0) lines.push('', 'nothing to commit, working tree clean');
      else {
        for (const f of st.files) lines.push(`  ${f.status}\t${f.path}`);
      }
      return respond(lines.join('\n'));
    }

    if (sub === 'branch') {
      const branches = await this.getBranches();
      return respond(branches.map((b) => `${b.isCurrent ? '* ' : '  '}${b.name} ${b.shortSha} ${b.subject}`).join('\n'));
    }

    if (sub === 'log') {
      const commits = await this.getCommits({ limit: 8 });
      return respond(commits.map((c) => `${c.shortSha} ${c.subject}`).join('\n'));
    }

    if (sub === 'reflog') {
      const entries = await this.getReflog(10);
      return respond(entries.map((r) => `${r.shortSha} HEAD@{${r.index}}: ${r.action}: ${r.message}`).join('\n'));
    }

    if (sub === 'diff') {
      const st = await this.getStatus();
      if (st.files.length === 0) return respond('(working tree clean)');
      const rows: string[] = [];
      for (const f of st.files) {
        const d = await this.getDiff(f.path, { staged: f.staged && !f.unstaged });
        rows.push(` ${f.path} (+${d.additions} -${d.deletions})`);
      }
      return respond(rows.join('\n'));
    }

    if (sub === 'stash') {
      const stashes = await this.getStashes();
      return respond(stashes.map((s) => `${s.id}: On ${s.branch}: ${s.message}`).join('\n') || '(no stashes)');
    }

    if (sub === 'tag') {
      const tags = await this.getTags();
      return respond(tags.map((t) => `${t.name} (local)`).join('\n') || '(no tags)');
    }

    if (sub === 'rev-parse') {
      const st = await this.getStatus();
      if (args.includes('--show-toplevel')) return respond(this.cwd);
      if (args.includes('--abbrev-ref')) return respond(st.detachedHead ? 'HEAD' : st.branch);
      const commits = await this.getCommits({ limit: 1 });
      return respond(st.detachedHead?.sha || commits[0]?.sha || '');
    }

    return respond('', `git: '${sub || trimmed}' is not supported in Browser Sandbox. Type 'help'.`, 1);
  }

  /**
   * Packages all working files plus a real `.git/` metadata skeleton into a downloadable ZIP.
   */
  async exportZipWithGit(): Promise<Blob> {
    const state = await loadState(this.adapter.projectKey);
    const work = await this.workingMap();
    const zip = new JSZip();

    for (const [path, content] of Object.entries(work)) {
      zip.file(path, content);
    }

    zip.file(
      '.git/HEAD',
      state.detachedSha ? `${state.detachedSha}\n` : `ref: refs/heads/${state.currentBranch}\n`
    );
    zip.file(
      '.git/config',
      ['[core]', '\trepositoryformatversion = 0', '\tfilemode = false', '\tbare = false', ''].join('\n')
    );
    for (const [branch, sha] of Object.entries(state.branches)) {
      zip.file(`.git/refs/heads/${branch}`, `${sha}\n`);
    }
    for (const tag of state.tags) {
      zip.file(`.git/refs/tags/${tag.name}`, `${tag.sha}\n`);
    }
    const logLines = state.reflog
      .slice()
      .reverse()
      .map((r) => `0000000000000000000000000000000000000000 ${r.sha} Spectre User <user@local.spectre> ${Math.floor(r.timestampMs / 1000)} +0000\t${r.action}: ${r.message}`);
    zip.file('.git/logs/HEAD', logLines.join('\n') + '\n');
    zip.file('.git/spectre-sandbox.json', JSON.stringify(state, null, 2));

    this.emitLog('zip export (with .git/)', 'Packaged workspace + .git/ metadata into ZIP');
    return zip.generateAsync({ type: 'blob' });
  }
}
