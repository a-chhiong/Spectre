import {
  buildUnifiedHunks,
  countHunkTotals,
  isBinaryPath,
  isImagePath,
  isLargeFileText,
  formatBytesLabel,
  parseUnifiedDiff,
  splitLines
} from '../../core/git/diff';
import { buildHunkPatch, buildSelectedLinesPatch } from '../../core/git/patch';
import { computeThreeWayMerge } from '../../core/git/merge';
import {
  formatNowTime,
  normalizeRepoPath,
  parseBlamePorcelain,
  parseBranches,
  parseConsoleCommandTokens,
  parseLogNullDelimited,
  parseReflog,
  parseRemotes,
  parseStashes,
  parseStatusPorcelainV2,
  parseTags,
  redactSecretsInCommand,
  validateCloneUrl,
  validateGitArgs,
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
  GitFileStatusCode,
  GitignorePreset,
  GitLogEntry,
  GitPausedOperation,
  GitPullOptions,
  GitPushOptions,
  GitRebaseTodoItem,
  GitReflogEntry,
  GitRemoteInfo,
  GitResetMode,
  GitStash,
  GitStatus,
  GitTag
} from '../../core/git/types';
import {
  GITIGNORE_TEMPLATES,
  type GitCliTransport,
  type GitLogListener,
  type GitMergeResult,
  type GitProvider
} from './git-provider';

const LOG_FORMAT = '%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s%x1f%b%x00';

export interface FileOpsHook {
  writeText?: (relPath: string, content: string) => Promise<void>;
  readText?: (relPath: string) => Promise<string | null>;
  deletePath?: (relPath: string) => Promise<void>;
}

export class CliGitProvider implements GitProvider {
  readonly mode = 'disk' as const;
  readonly capabilities: GitCapabilities = {
    remotes: true,
    hooks: true,
    nativeTerminal: true,
    interactiveRebase: true,
    lineStage: true,
    blame: true,
    realReflog: true,
    exportZipWithGit: false
  };
  readonly cwd: string;

  private readonly transport: GitCliTransport;
  private readonly fileOps?: FileOpsHook;
  private listeners = new Set<GitLogListener>();
  private writeQueue: Promise<unknown> = Promise.resolve();
  private logSeq = 0;

  constructor(transport: GitCliTransport, cwd: string, fileOps?: FileOpsHook) {
    this.transport = transport;
    this.cwd = cwd;
    this.fileOps = fileOps;
  }

  onLog(listener: GitLogListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emitLog(
    cmd: string,
    out: string,
    exitCode: number,
    durationMs: number,
    kind: GitLogEntry['kind'] = 'git'
  ): void {
    const safeCmd = redactSecretsInCommand(cmd);
    const safeOut = redactSecretsInCommand(out);
    const resolvedKind: GitLogEntry['kind'] =
      exitCode !== 0 && kind === 'git' ? 'error' : kind;
    const entry: GitLogEntry = {
      id: ++this.logSeq,
      ts: formatNowTime(),
      cmd: safeCmd,
      out: safeOut,
      exitCode,
      durationMs,
      kind: resolvedKind,
      expanded: exitCode !== 0
    };
    for (const listener of this.listeners) {
      listener(entry);
    }
  }

  private async runRead(
    args: string[],
    quiet = false,
    suppressNonZeroLog = false
  ): Promise<GitExecResult> {
    const validationErr = validateGitArgs(args);
    if (validationErr) {
      const res: GitExecResult = { stdout: '', stderr: validationErr, exitCode: 1, durationMs: 0 };
      this.emitLog(`git ${args.join(' ')}`, validationErr, 1, 0, 'error');
      return res;
    }
    const result = await this.transport.exec(this.cwd, args, { optionalLocks: true });
    if (!quiet || (!suppressNonZeroLog && result.exitCode !== 0)) {
      const combined = [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
      this.emitLog(`git ${args.join(' ')}`, combined, result.exitCode, result.durationMs, 'git');
    }
    return result;
  }

  private runWrite(
    args: string[],
    stdin?: string,
    kind: GitLogEntry['kind'] = 'git'
  ): Promise<GitExecResult> {
    const task = this.writeQueue.then(async () => {
      const validationErr = validateGitArgs(args);
      if (validationErr) {
        const res: GitExecResult = { stdout: '', stderr: validationErr, exitCode: 1, durationMs: 0 };
        this.emitLog(`git ${args.join(' ')}`, validationErr, 1, 0, 'error');
        return res;
      }
      const result = await this.transport.exec(this.cwd, args, { stdin, optionalLocks: false });
      const combined = [result.stdout, result.stderr].filter(Boolean).join('\n').trim();
      const detectedKind: GitLogEntry['kind'] =
        result.exitCode !== 0 && /hook|husky|pre-commit|lint-staged/i.test(combined)
          ? 'hook'
          : kind;
      this.emitLog(`git ${args.join(' ')}`, combined, result.exitCode, result.durationMs, detectedKind);
      return result;
    });
    this.writeQueue = task.catch(() => {});
    return task;
  }

  private assertOk(res: GitExecResult, fallbackMsg: string): void {
    if (res.exitCode !== 0) {
      throw new Error((res.stderr || res.stdout || fallbackMsg).trim());
    }
  }

  private requireSafePath(rawPath: string): string {
    const clean = normalizeRepoPath(rawPath);
    if (!clean) {
      throw new Error(`Unsafe repository path rejected: "${rawPath}"`);
    }
    return clean;
  }

  private requireSafeRef(name: string): string {
    const err = validateRefName(name);
    if (err) throw new Error(err);
    return name.trim();
  }

  async isRepo(): Promise<boolean> {
    const res = await this.runRead(['rev-parse', '--is-inside-work-tree'], true, true);
    return res.exitCode === 0 && res.stdout.trim() === 'true';
  }

  async initRepo(gitignorePreset: GitignorePreset = 'spectre'): Promise<void> {
    const res = await this.runWrite(['init', '-b', 'main']);
    this.assertOk(res, 'Failed to initialize repository.');
    const template = GITIGNORE_TEMPLATES[gitignorePreset];
    if (template && this.fileOps?.writeText) {
      await this.fileOps.writeText('.gitignore', template);
    }
  }

  async cloneRepo(opts: GitCloneOptions): Promise<void> {
    const urlErr = validateCloneUrl(opts.url);
    if (urlErr) throw new Error(urlErr);
    if (!opts.dir.trim()) throw new Error('Enter a destination folder.');
    const args = ['clone'];
    if (opts.shallow) args.push('--depth', '1');
    if (opts.submodules) args.push('--recurse-submodules');
    if (opts.branch?.trim()) {
      args.push('-b', this.requireSafeRef(opts.branch));
    }
    args.push('--', opts.url.trim(), opts.dir.trim());
    const res = await this.runWrite(args);
    this.assertOk(res, 'git clone failed.');
  }

  private async readGitStateFile(relPath: string): Promise<string | null> {
    if (!this.fileOps?.readText) return null;
    try {
      const content = await this.fileOps.readText(relPath);
      if (typeof content !== 'string') return null;
      const trimmed = content.trim();
      return trimmed.length > 0 ? trimmed : null;
    } catch {
      return null;
    }
  }

  private async detectPausedOperation(): Promise<{ paused: GitPausedOperation | null; mergeMsg?: string }> {
    const checks: Array<{ kind: GitPausedOperation['kind']; ref: string }> = [
      { kind: 'merge', ref: 'MERGE_HEAD' },
      { kind: 'rebase', ref: 'REBASE_HEAD' },
      { kind: 'cherry-pick', ref: 'CHERRY_PICK_HEAD' },
      { kind: 'revert', ref: 'REVERT_HEAD' }
    ];

    // Fast path: read the state files directly instead of spawning up to four
    // git processes on every status refresh. Falls back to parallel rev-parse
    // checks for worktrees/submodules where .git is a gitdir pointer file.
    if (this.fileOps?.readText) {
      const head = await this.readGitStateFile('.git/HEAD');
      if (head !== null) {
        const states = await Promise.all(
          checks.map((c) => this.readGitStateFile(`.git/${c.ref}`))
        );
        for (let i = 0; i < checks.length; i++) {
          const raw = states[i];
          if (!raw) continue;
          const c = checks[i];
          let mergeMsg: string | undefined;
          if (c.kind === 'merge') {
            const msg = await this.readGitStateFile('.git/MERGE_MSG');
            if (msg) mergeMsg = msg;
          }
          return {
            paused: {
              kind: c.kind,
              target: raw.split(/\r?\n/)[0].trim().slice(0, 7)
            },
            mergeMsg
          };
        }
        return { paused: null };
      }
    }

    const results = await Promise.all(
      checks.map(async (c) => ({
        c,
        res: await this.runRead(['rev-parse', '--verify', '--quiet', c.ref], true, true)
      }))
    );
    for (const { c, res } of results) {
      if (res.exitCode === 0 && res.stdout.trim()) {
        let mergeMsg: string | undefined;
        if (c.kind === 'merge' && this.fileOps?.readText) {
          const msg = await this.fileOps.readText('.git/MERGE_MSG').catch(() => null);
          if (msg) mergeMsg = msg.trim();
        }
        return {
          paused: {
            kind: c.kind,
            target: res.stdout.trim().slice(0, 7)
          },
          mergeMsg
        };
      }
    }
    return { paused: null };
  }

  async getStatus(): Promise<GitStatus> {
    // Single git spawn: status itself tells us whether cwd is a work tree.
    const res = await this.runRead(
      ['status', '--porcelain=v2', '--branch', '-z'],
      true,
      true
    );
    if (res.exitCode !== 0) {
      const err = `${res.stderr}\n${res.stdout}`.toLowerCase();
      if (
        err.includes('not a git repository') ||
        err.includes('must be run in a work tree') ||
        err.includes('not a working tree')
      ) {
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
      this.assertOk(res, 'Failed to read repository status.');
    }
    const status = parseStatusPorcelainV2(res.stdout);
    const { paused, mergeMsg } = await this.detectPausedOperation();
    status.paused = paused;
    status.mergeMsg = mergeMsg;
    return status;
  }

  async getDiff(rawPath: string, opts: GitDiffOptions = {}): Promise<GitDiffFile> {
    const path = this.requireSafePath(rawPath);
    if (isBinaryPath(path)) {
      return {
        path,
        status: 'M',
        binary: {
          mime: isImagePath(path) ? 'image' : 'application/octet-stream',
          oldSizeBytes: 0,
          newSizeBytes: 0
        },
        hunks: [],
        additions: 0,
        deletions: 0
      };
    }

    const context = opts.entireFile ? 99999 : (opts.context ?? 3);
    const args = ['diff', '--no-color', `--unified=${context}`, '-M'];
    if (opts.staged) args.push('--cached');
    if (opts.ignoreWhitespace) args.push('-w');
    args.push('--', path);

    const res = await this.runRead(args, true);
    if (res.stdout.trim()) {
      if (!opts.revealLarge && isLargeFileText(res.stdout)) {
        const lineCount = res.stdout.split('\n').length;
        return {
          path,
          status: 'M',
          largeFile: {
            sizeBytes: res.stdout.length,
            lineCount,
            sizeLabel: formatBytesLabel(res.stdout.length)
          },
          hunks: [],
          additions: 0,
          deletions: 0
        };
      }
      return parseUnifiedDiff(res.stdout, path, 'M', Boolean(opts.staged));
    }

    // Untracked file fallback: diff against empty string if readable via fileOps
    if (!opts.staged && this.fileOps?.readText) {
      const content = await this.fileOps.readText(path).catch(() => null);
      if (content !== null) {
        if (!opts.revealLarge && isLargeFileText(content)) {
          const lineCount = splitLines(content).length;
          return {
            path,
            status: 'U',
            largeFile: {
              sizeBytes: content.length,
              lineCount,
              sizeLabel: formatBytesLabel(content.length)
            },
            hunks: [],
            additions: 0,
            deletions: 0
          };
        }
        const hunks = buildUnifiedHunks('', content, {
          context: opts.context ?? 3,
          entireFile: opts.entireFile,
          ignoreWhitespace: opts.ignoreWhitespace
        });
        const totals = countHunkTotals(hunks);
        return { path, status: 'U', hunks, ...totals };
      }
    }

    return { path, status: 'M', hunks: [], additions: 0, deletions: 0 };
  }

  async getFileBlob(ref: string, rawPath: string): Promise<string | null> {
    const path = this.requireSafePath(rawPath);
    if (ref === 'WORKING') {
      if (!this.fileOps?.readText) return null;
      return this.fileOps.readText(path).catch(() => null);
    }
    const res = await this.runRead(['show', `${ref}:${path}`], true, true);
    if (res.exitCode !== 0) return null;
    return res.stdout;
  }

  async stageFile(rawPath: string): Promise<void> {
    const path = this.requireSafePath(rawPath);
    const res = await this.runWrite(['add', '--', path]);
    this.assertOk(res, `Failed to stage ${path}.`);
  }

  async unstageFile(rawPath: string): Promise<void> {
    const path = this.requireSafePath(rawPath);
    const res = await this.runWrite(['restore', '--staged', '--', path]);
    this.assertOk(res, `Failed to unstage ${path}.`);
  }

  async stageFolder(prefix: string): Promise<void> {
    const clean = this.requireSafePath(prefix);
    const res = await this.runWrite(['add', '--', clean]);
    this.assertOk(res, `Failed to stage ${clean}.`);
  }

  async unstageFolder(prefix: string): Promise<void> {
    const clean = this.requireSafePath(prefix);
    const res = await this.runWrite(['restore', '--staged', '--', clean]);
    this.assertOk(res, `Failed to unstage ${clean}.`);
  }

  async stageAll(): Promise<void> {
    const res = await this.runWrite(['add', '-A']);
    this.assertOk(res, 'Failed to stage all changes.');
  }

  async unstageAll(): Promise<void> {
    const res = await this.runWrite(['restore', '--staged', '.']);
    this.assertOk(res, 'Failed to unstage all changes.');
  }

  async stageLines(rawPath: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void> {
    const path = this.requireSafePath(rawPath);
    const patch =
      lineIndices.length === 0
        ? buildHunkPatch(path, hunk)
        : buildSelectedLinesPatch(path, hunk, lineIndices, false);
    if (!patch) return;
    const res = await this.runWrite(['apply', '--cached', '--unidiff-zero', '-'], patch);
    this.assertOk(res, `Failed to stage selected lines in ${path}.`);
  }

  async unstageLines(rawPath: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void> {
    const path = this.requireSafePath(rawPath);
    const patch =
      lineIndices.length === 0
        ? buildHunkPatch(path, hunk)
        : buildSelectedLinesPatch(path, hunk, lineIndices, true);
    if (!patch) return;
    const res = await this.runWrite(['apply', '--cached', '-R', '--unidiff-zero', '-'], patch);
    this.assertOk(res, `Failed to unstage selected lines in ${path}.`);
  }

  async discardFile(rawPath: string, untracked = false): Promise<void> {
    const path = this.requireSafePath(rawPath);
    if (untracked && this.fileOps?.deletePath) {
      await this.fileOps.deletePath(path);
      return;
    }
    const res = await this.runWrite(['checkout', '--', path]);
    this.assertOk(res, `Failed to discard changes in ${path}.`);
  }

  async discardLines(rawPath: string, hunk: GitDiffHunk, lineIndices: number[]): Promise<void> {
    const path = this.requireSafePath(rawPath);
    const patch =
      lineIndices.length === 0
        ? buildHunkPatch(path, hunk)
        : buildSelectedLinesPatch(path, hunk, lineIndices, true);
    if (!patch) return;
    const res = await this.runWrite(['apply', '-R', '--unidiff-zero', '-'], patch);
    this.assertOk(res, `Failed to discard selected lines in ${path}.`);
  }

  async addToGitignore(pattern: string): Promise<void> {
    if (!this.fileOps?.writeText || !this.fileOps.readText) {
      throw new Error('File operations unavailable for .gitignore update.');
    }
    const existing = (await this.fileOps.readText('.gitignore').catch(() => '')) || '';
    const lines = existing.split(/\r?\n/);
    if (!lines.includes(pattern.trim())) {
      const next = `${existing.trimEnd()}\n${pattern.trim()}\n`.replace(/^\n+/, '');
      await this.fileOps.writeText('.gitignore', next);
    }
  }

  async commit(subject: string, body = '', amend = false): Promise<{ sha: string }> {
    const trimmed = subject.trim();
    if (!trimmed) throw new Error('Enter a commit subject line.');
    const message = body.trim() ? `${trimmed}\n\n${body.trim()}\n` : `${trimmed}\n`;
    const args = ['commit', '-F', '-'];
    if (amend) args.push('--amend');
    const res = await this.runWrite(args, message);
    this.assertOk(res, 'Commit failed.');
    const head = await this.runRead(['rev-parse', 'HEAD'], true);
    return { sha: head.stdout.trim() };
  }

  async getCommits(opts: { limit?: number; skip?: number; branch?: string } = {}): Promise<GitCommit[]> {
    const args = ['log', '--topo-order', `--format=${LOG_FORMAT}`, `--max-count=${opts.limit ?? 100}`];
    if (opts.skip) args.push(`--skip=${opts.skip}`);
    if (opts.branch) args.push(this.requireSafeRef(opts.branch));
    else args.push('--all');
    const res = await this.runRead(args, true, true);
    if (res.exitCode !== 0) return [];
    return parseLogNullDelimited(res.stdout);
  }

  private parseNameStatusMap(raw: string): Map<string, { status: GitFileStatusCode; renamedFrom?: string }> {
    const map = new Map<string, { status: GitFileStatusCode; renamedFrom?: string }>();
    for (const line of raw.replace(/\r\n/g, '\n').split('\n').filter(Boolean)) {
      const cols = line.split('\t');
      const codeRaw = (cols[0] || 'M').trim();
      if (codeRaw.startsWith('R') && cols[2]) {
        map.set(cols[2], { status: 'R', renamedFrom: cols[1] });
      } else if (cols[1]) {
        const letter = codeRaw[0];
        const status: GitFileStatusCode =
          letter === 'A' ? 'A' : letter === 'D' ? 'D' : letter === 'R' ? 'R' : 'M';
        map.set(cols[1], { status });
      }
    }
    return map;
  }

  private parseNumstatFiles(
    numstatRaw: string,
    statusMap: Map<string, { status: GitFileStatusCode; renamedFrom?: string }>
  ): { files: GitCommitFile[]; totalAdditions: number; totalDeletions: number } {
    const files: GitCommitFile[] = [];
    let totalAdditions = 0;
    let totalDeletions = 0;
    for (const line of numstatRaw.replace(/\r\n/g, '\n').split('\n').filter(Boolean)) {
      const [addRaw, delRaw, path] = line.split('\t');
      if (!path) continue;
      const additions = addRaw === '-' ? 0 : parseInt(addRaw, 10) || 0;
      const deletions = delRaw === '-' ? 0 : parseInt(delRaw, 10) || 0;
      totalAdditions += additions;
      totalDeletions += deletions;
      const meta = statusMap.get(path);
      files.push({
        path,
        status: meta?.status ?? 'M',
        renamedFrom: meta?.renamedFrom,
        additions,
        deletions
      });
    }
    return { files, totalAdditions, totalDeletions };
  }

  async getCommitDetail(sha: string): Promise<GitCommitDetail | null> {
    if (!/^[0-9a-f]{4,40}$/i.test(sha)) return null;
    const logRes = await this.runRead(['log', '-n', '1', `--format=${LOG_FORMAT}`, sha], true);
    if (logRes.exitCode !== 0) return null;
    const commit = parseLogNullDelimited(logRes.stdout)[0];
    if (!commit) return null;

    const [numRes, statusRes] = await Promise.all([
      this.runRead(['show', '--numstat', '--format=', sha], true),
      this.runRead(['show', '--name-status', '--format=', '-M', sha], true)
    ]);
    const statusMap = this.parseNameStatusMap(statusRes.stdout);
    const { files, totalAdditions, totalDeletions } = this.parseNumstatFiles(numRes.stdout, statusMap);
    return { commit, files, totalAdditions, totalDeletions };
  }

  async compareCommits(baseSha: string, targetSha: string): Promise<GitCommitDetail | null> {
    if (!/^[0-9a-f]{4,40}$/i.test(baseSha) || !/^[0-9a-f]{4,40}$/i.test(targetSha)) return null;
    const target = await this.getCommitDetail(targetSha);
    if (!target) return null;
    const [numRes, statusRes] = await Promise.all([
      this.runRead(['diff', '--numstat', `${baseSha}..${targetSha}`], true),
      this.runRead(['diff', '--name-status', '-M', `${baseSha}..${targetSha}`], true)
    ]);
    const statusMap = this.parseNameStatusMap(statusRes.stdout);
    const { files, totalAdditions, totalDeletions } = this.parseNumstatFiles(numRes.stdout, statusMap);
    return { commit: target.commit, files, totalAdditions, totalDeletions };
  }

  async getCommitFileDiff(
    sha: string,
    rawPath: string,
    opts: { baseSha?: string; context?: number; ignoreWhitespace?: boolean; entireFile?: boolean } = {}
  ): Promise<GitDiffFile> {
    if (!/^[0-9a-f]{4,40}$/i.test(sha)) {
      return { path: rawPath, status: 'M', hunks: [], additions: 0, deletions: 0 };
    }
    if (opts.baseSha && !/^[0-9a-f]{4,40}$/i.test(opts.baseSha)) {
      return { path: rawPath, status: 'M', hunks: [], additions: 0, deletions: 0 };
    }
    const path = this.requireSafePath(rawPath);
    if (isBinaryPath(path)) {
      return {
        path,
        status: 'M',
        binary: {
          mime: isImagePath(path) ? 'image' : 'application/octet-stream',
          oldSizeBytes: 0,
          newSizeBytes: 0
        },
        hunks: [],
        additions: 0,
        deletions: 0
      };
    }
    const context = opts.entireFile ? 99999 : (opts.context ?? 3);
    const args = opts.baseSha
      ? ['diff', '--no-color', `--unified=${context}`, '-M', ...(opts.ignoreWhitespace ? ['-w'] : []), `${opts.baseSha}..${sha}`, '--', path]
      : ['show', '--no-color', '--format=', `--unified=${context}`, '-M', ...(opts.ignoreWhitespace ? ['-w'] : []), sha, '--', path];
    const res = await this.runRead(args, true);
    if (!res.stdout.trim()) {
      return { path, status: 'M', hunks: [], additions: 0, deletions: 0 };
    }
    if (isLargeFileText(res.stdout)) {
      const lineCount = res.stdout.split('\n').length;
      return {
        path,
        status: 'M',
        largeFile: {
          sizeBytes: res.stdout.length,
          lineCount,
          sizeLabel: formatBytesLabel(res.stdout.length)
        },
        hunks: [],
        additions: 0,
        deletions: 0
      };
    }
    return parseUnifiedDiff(res.stdout, path, 'M', false);
  }

  async getCommitTreePaths(sha: string): Promise<string[]> {
    if (!/^[0-9a-f]{4,40}$/i.test(sha)) return [];
    const res = await this.runRead(['ls-tree', '-r', '--name-only', sha], true);
    if (res.exitCode !== 0) return [];
    return res.stdout.replace(/\r\n/g, '\n').split('\n').map((s) => s.trim()).filter(Boolean).sort();
  }

  async getBranches(): Promise<GitBranch[]> {
    const res = await this.runRead(
      [
        'branch',
        '-a',
        '--format=%(HEAD)\x1f%(refname:short)\x1f%(objectname)\x1f%(upstream:short)\x1f%(upstream:track)\x1f%(contents:subject)\x1f%(refname)\x1f%(symref)'
      ],
      true
    );
    if (res.exitCode !== 0) return [];
    return parseBranches(res.stdout);
  }

  async createBranch(name: string, startRef?: string, checkout = true): Promise<void> {
    const safeName = this.requireSafeRef(name);
    const args = checkout ? ['switch', '-c', safeName] : ['branch', safeName];
    if (startRef) args.push(startRef);
    const res = await this.runWrite(args);
    this.assertOk(res, `Failed to create branch ${safeName}.`);
  }

  async switchBranch(name: string): Promise<void> {
    const safeName = this.requireSafeRef(name);
    const res = await this.runWrite(['switch', safeName]);
    this.assertOk(res, `Failed to switch to branch ${safeName}.`);
  }

  async renameBranch(oldName: string, newName: string): Promise<void> {
    const res = await this.runWrite(['branch', '-m', this.requireSafeRef(oldName), this.requireSafeRef(newName)]);
    this.assertOk(res, `Failed to rename branch ${oldName}.`);
  }

  async deleteBranch(name: string, force = false): Promise<void> {
    const res = await this.runWrite(['branch', force ? '-D' : '-d', this.requireSafeRef(name)]);
    this.assertOk(res, `Failed to delete branch ${name}.`);
  }

  async checkoutDetached(sha: string): Promise<void> {
    const res = await this.runWrite(['checkout', '--detach', sha]);
    this.assertOk(res, `Failed to detach HEAD at ${sha}.`);
  }

  async mergeBranch(branch: string): Promise<GitMergeResult> {
    const res = await this.runWrite(['merge', this.requireSafeRef(branch)]);
    if (res.exitCode === 0) {
      return { conflicted: false, message: res.stdout.trim() || `Merged ${branch}.` };
    }
    const combined = `${res.stdout}\n${res.stderr}`;
    if (/CONFLICT|Automatic merge failed/i.test(combined)) {
      return { conflicted: true, message: `Merge conflicts while merging ${branch}.` };
    }
    throw new Error(combined.trim() || `Failed to merge ${branch}.`);
  }

  async getConflictData(rawPath: string): Promise<GitConflictData | null> {
    const path = this.requireSafePath(rawPath);
    const baseRes = await this.runRead(['show', `:1:${path}`], true, true);
    const oursRes = await this.runRead(['show', `:2:${path}`], true, true);
    const theirsRes = await this.runRead(['show', `:3:${path}`], true, true);

    const hasOurs = oursRes.exitCode === 0;
    const hasTheirs = theirsRes.exitCode === 0;
    const baseText = baseRes.exitCode === 0 ? baseRes.stdout : '';
    const oursText = hasOurs ? oursRes.stdout : '';
    const theirsText = hasTheirs ? theirsRes.stdout : '';

    let code: GitConflictData['code'] = 'UU';
    if (hasOurs && !hasTheirs) code = 'UD';
    else if (!hasOurs && hasTheirs) code = 'DU';
    else if (baseRes.exitCode !== 0 && hasOurs && hasTheirs) code = 'AA';

    const merge = computeThreeWayMerge(baseText, oursText, theirsText);
    const status = await this.getStatus();

    return {
      path,
      code,
      oursLabel: status.branch || 'HEAD',
      theirsLabel: 'MERGE_HEAD',
      baseText,
      oursText,
      theirsText,
      blocks: merge.blocks,
      segments: merge.segments
    };
  }

  async resolveConflictFile(rawPath: string, resolution: string | 'keep' | 'delete'): Promise<void> {
    const path = this.requireSafePath(rawPath);
    if (resolution === 'delete') {
      const res = await this.runWrite(['rm', '--', path]);
      this.assertOk(res, `Failed to remove conflicted file ${path}.`);
      return;
    }
    if (resolution !== 'keep' && this.fileOps?.writeText) {
      await this.fileOps.writeText(path, resolution);
    }
    const res = await this.runWrite(['add', '--', path]);
    this.assertOk(res, `Failed to mark ${path} resolved.`);
  }

  async abortMerge(): Promise<void> {
    const res = await this.runWrite(['merge', '--abort']);
    this.assertOk(res, 'Failed to abort merge.');
  }

  async cherryPick(sha: string): Promise<GitMergeResult> {
    const res = await this.runWrite(['cherry-pick', sha]);
    if (res.exitCode === 0) {
      return { conflicted: false, message: `Cherry-picked ${sha.slice(0, 7)}.` };
    }
    const combined = `${res.stdout}\n${res.stderr}`;
    if (/CONFLICT/i.test(combined)) {
      return { conflicted: true, message: `Conflicts while cherry-picking ${sha.slice(0, 7)}.` };
    }
    throw new Error(combined.trim() || 'Cherry-pick failed.');
  }

  async revertCommit(sha: string): Promise<GitMergeResult> {
    const res = await this.runWrite(['revert', '--no-edit', sha]);
    if (res.exitCode === 0) {
      return { conflicted: false, message: `Reverted ${sha.slice(0, 7)}.` };
    }
    const combined = `${res.stdout}\n${res.stderr}`;
    if (/CONFLICT/i.test(combined)) {
      return { conflicted: true, message: `Conflicts while reverting ${sha.slice(0, 7)}.` };
    }
    throw new Error(combined.trim() || 'Revert failed.');
  }

  async resetBranch(targetSha: string, mode: GitResetMode): Promise<void> {
    const res = await this.runWrite(['reset', `--${mode}`, targetSha]);
    this.assertOk(res, `Failed to reset (${mode}) to ${targetSha}.`);
  }

  async getTags(): Promise<GitTag[]> {
    const res = await this.runRead(
      [
        'tag',
        '-l',
        '--sort=-creatordate',
        '--format=%(refname:short)\x1f%(objectname)\x1f%(objecttype)\x1f%(contents:subject)\x1f%(*objectname)'
      ],
      true
    );
    if (res.exitCode !== 0) return [];
    return parseTags(res.stdout);
  }

  async createTag(name: string, targetSha?: string, message?: string): Promise<void> {
    const safeName = this.requireSafeRef(name);
    const args = message?.trim()
      ? ['tag', '-a', safeName, '-m', message.trim()]
      : ['tag', safeName];
    if (targetSha) args.push(targetSha);
    const res = await this.runWrite(args);
    this.assertOk(res, `Failed to create tag ${safeName}.`);
  }

  async deleteTag(name: string): Promise<void> {
    const res = await this.runWrite(['tag', '-d', this.requireSafeRef(name)]);
    this.assertOk(res, `Failed to delete tag ${name}.`);
  }

  async getStashes(): Promise<GitStash[]> {
    const res = await this.runRead(['stash', 'list', '--format=%gd\x1f%gs\x1f%cr'], true);
    if (res.exitCode !== 0) return [];
    return parseStashes(res.stdout);
  }

  async saveStash(message = '', includeUntracked = false): Promise<void> {
    const args = ['stash', 'push'];
    if (includeUntracked) args.push('--include-untracked');
    if (message.trim()) args.push('-m', message.trim());
    const res = await this.runWrite(args);
    this.assertOk(res, 'Failed to save stash.');
  }

  async popStash(index = 0): Promise<void> {
    const res = await this.runWrite(['stash', 'pop', `stash@{${index}}`]);
    this.assertOk(res, `Failed to pop stash@{${index}}.`);
  }

  async applyStash(index = 0): Promise<void> {
    const res = await this.runWrite(['stash', 'apply', `stash@{${index}}`]);
    this.assertOk(res, `Failed to apply stash@{${index}}.`);
  }

  async dropStash(index = 0): Promise<void> {
    const res = await this.runWrite(['stash', 'drop', `stash@{${index}}`]);
    this.assertOk(res, `Failed to drop stash@{${index}}.`);
  }

  async getReflog(limit = 15): Promise<GitReflogEntry[]> {
    const res = await this.runRead(['reflog', '-n', String(limit), '--format=%H\x1f%gs\x1f%cr'], true, true);
    if (res.exitCode !== 0) return [];
    return parseReflog(res.stdout);
  }

  async getFileHistory(rawPath: string, limit = 50): Promise<GitCommit[]> {
    const path = this.requireSafePath(rawPath);
    const res = await this.runRead(
      ['log', '--follow', `--max-count=${limit}`, `--format=${LOG_FORMAT}`, '--', path],
      true
    );
    if (res.exitCode !== 0) return [];
    return parseLogNullDelimited(res.stdout);
  }

  async getFileBlame(rawPath: string): Promise<GitBlameLine[]> {
    const path = this.requireSafePath(rawPath);
    const res = await this.runRead(['blame', '--porcelain', '--', path], true, true);
    if (res.exitCode !== 0) return [];
    return parseBlamePorcelain(res.stdout);
  }

  async getRemotes(): Promise<GitRemoteInfo[]> {
    const res = await this.runRead(['remote', '-v'], true);
    if (res.exitCode !== 0) return [];
    return parseRemotes(res.stdout);
  }

  async fetchRemote(remote = 'origin', all = false, prune = false): Promise<string> {
    const args = ['fetch'];
    if (all) args.push('--all');
    else args.push(remote);
    if (prune) args.push('--prune');
    const res = await this.runWrite(args);
    this.assertOk(res, 'Fetch failed.');
    return [res.stdout, res.stderr].filter(Boolean).join('\n').trim() || 'Fetched.';
  }

  async pullRemote(opts: GitPullOptions): Promise<string> {
    const args = ['pull'];
    if (opts.rebase) args.push('--rebase');
    if (opts.autostash) args.push('--autostash');
    args.push(opts.remote);
    if (opts.branch) args.push(this.requireSafeRef(opts.branch));
    const res = await this.runWrite(args);
    this.assertOk(res, 'Pull failed.');
    return [res.stdout, res.stderr].filter(Boolean).join('\n').trim() || 'Already up to date.';
  }

  async pushRemote(opts: GitPushOptions): Promise<string> {
    const args = ['push'];
    if (opts.forceWithLease) args.push('--force-with-lease');
    args.push(opts.remote);
    const refspec =
      opts.targetBranch && opts.targetBranch !== opts.branch
        ? `${this.requireSafeRef(opts.branch)}:${this.requireSafeRef(opts.targetBranch)}`
        : this.requireSafeRef(opts.branch);
    args.push(refspec);
    const res = await this.runWrite(args);
    this.assertOk(res, 'Push failed.');
    if (opts.pushTags) {
      const tagRes = await this.runWrite(['push', opts.remote, '--tags']);
      this.assertOk(tagRes, 'Tag push failed.');
    }
    return [res.stdout, res.stderr].filter(Boolean).join('\n').trim() || 'Pushed.';
  }

  /**
   * Executes a structured rebase plan non-interactively without requiring a TTY editor.
   */
  async startInteractiveRebase(baseRef: string, items: GitRebaseTodoItem[]): Promise<GitMergeResult> {
    const activeItems = items.filter((item) => item.action !== 'drop');
    const resetRes = await this.runWrite(['reset', '--hard', baseRef]);
    this.assertOk(resetRes, `Failed to move base to ${baseRef}.`);

    for (let i = 0; i < activeItems.length; i++) {
      const item = activeItems[i];
      if (item.action === 'squash' || item.action === 'fixup') {
        const cpRes = await this.runWrite(['cherry-pick', '--no-commit', item.sha]);
        if (cpRes.exitCode !== 0) {
          return { conflicted: true, message: `Conflict while applying ${item.shortSha}.` };
        }
        const prevMsgRes = await this.runRead(['log', '-n', '1', '--format=%B', 'HEAD'], true);
        const combinedMsg =
          item.action === 'squash'
            ? `${prevMsgRes.stdout.trim()}\n\n${item.newMessage || item.subject}\n`
            : `${prevMsgRes.stdout.trim()}\n`;
        const amendRes = await this.runWrite(['commit', '--amend', '-F', '-'], combinedMsg);
        this.assertOk(amendRes, `Failed to ${item.action} ${item.shortSha}.`);
      } else {
        const cpRes = await this.runWrite(['cherry-pick', item.sha]);
        if (cpRes.exitCode !== 0) {
          return { conflicted: true, message: `Conflict while applying ${item.shortSha}.` };
        }
        if (item.action === 'reword' && item.newMessage?.trim()) {
          const amendRes = await this.runWrite(['commit', '--amend', '-F', '-'], `${item.newMessage.trim()}\n`);
          this.assertOk(amendRes, `Failed to reword ${item.shortSha}.`);
        }
        if (item.action === 'edit') {
          return { conflicted: false, message: `Paused after ${item.shortSha} for edit.` };
        }
      }
    }
    return { conflicted: false, message: `Rebased ${activeItems.length} commit(s) onto ${baseRef}.` };
  }

  async continueRebase(): Promise<void> {
    const res = await this.runWrite(['rebase', '--continue']);
    this.assertOk(res, 'Failed to continue rebase.');
  }

  async abortRebase(): Promise<void> {
    const res = await this.runWrite(['rebase', '--abort']);
    this.assertOk(res, 'Failed to abort rebase.');
  }

  async skipRebaseStep(): Promise<void> {
    const res = await this.runWrite(['rebase', '--skip']);
    this.assertOk(res, 'Failed to skip rebase commit.');
  }

  async runConsoleCommand(rawCmd: string): Promise<GitExecResult> {
    const trimmed = rawCmd.trim();
    if (!trimmed) {
      return { stdout: '', stderr: '', exitCode: 0, durationMs: 0 };
    }
    if (trimmed.toLowerCase() === 'help') {
      const out = [
        'Supported non-interactive git --no-pager commands:',
        '  status, diff, log, reflog, branch, tag, stash list, remote -v, rev-parse, show, blame',
        'Interactive TTY commands (e.g. rebase -i, add -p, vim) require "Open native terminal".'
      ].join('\n');
      return { stdout: out, stderr: '', exitCode: 0, durationMs: 1 };
    }
    const tokens = parseConsoleCommandTokens(trimmed);
    const args = tokens[0]?.toLowerCase() === 'git' ? tokens.slice(1) : tokens;
    const sub = (args[0] || '').toLowerCase();

    const isInteractive =
      (sub === 'rebase' && (args.includes('-i') || args.includes('--interactive'))) ||
      (sub === 'add' && (args.includes('-p') || args.includes('--patch'))) ||
      (sub === 'commit' && !args.includes('-m') && !args.includes('--message') && !args.includes('--no-edit')) ||
      ['vim', 'nvim', 'nano', 'less', 'emacs'].includes(sub);

    if (isInteractive) {
      const msg = `Interactive command "${trimmed}" requires a PTY terminal.\nUse "Open native terminal" to launch your OS shell in ${this.cwd}.`;
      this.emitLog(trimmed, msg, 1, 2, 'console');
      return { stdout: '', stderr: msg, exitCode: 1, durationMs: 2 };
    }

    const withNoPager = args[0] === '--no-pager' ? args : ['--no-pager', ...args];
    const validationErr = validateGitArgs(withNoPager);
    if (validationErr) {
      this.emitLog(trimmed, validationErr, 1, 1, 'error');
      return { stdout: '', stderr: validationErr, exitCode: 1, durationMs: 1 };
    }
    const isRead = ['status', 'diff', 'log', 'reflog', 'show', 'blame', 'rev-parse', 'remote', 'ls-files'].includes(sub);
    const res = isRead
      ? await this.runRead(withNoPager, false)
      : await this.runWrite(withNoPager, undefined, 'console');
    return res;
  }

  async openNativeTerminal(): Promise<void> {
    if (!this.transport.openNativeTerminal) {
      throw new Error('Native terminal launch is not available on this host.');
    }
    await this.transport.openNativeTerminal(this.cwd);
  }
}
