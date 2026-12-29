import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

export interface HostGitExecRequest {
  cwd: string;
  args: string[];
  stdin?: string;
  optionalLocks?: boolean;
}

export interface HostGitExecResponse {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

const ALLOWED_SUBCOMMANDS = new Set([
  'status',
  'diff',
  'add',
  'restore',
  'reset',
  'commit',
  'branch',
  'switch',
  'checkout',
  'merge',
  'rebase',
  'cherry-pick',
  'revert',
  'stash',
  'tag',
  'log',
  'show',
  'blame',
  'reflog',
  'rev-parse',
  'remote',
  'fetch',
  'pull',
  'push',
  'init',
  'clone',
  'rm',
  'clean',
  'apply',
  'config',
  'ls-files',
  'ls-tree',
  'version',
  'check-ignore'
]);

const FORBIDDEN_FLAGS = new Set([
  '--exec-path',
  '--git-dir',
  '--work-tree',
  '--upload-pack',
  '--receive-pack',
  '--config-env',
  '--ext-diff',
  '--pager',
  '--super-prefix'
]);

const READ_ONLY_SUBCOMMANDS = new Set([
  'status',
  'diff',
  'log',
  'show',
  'blame',
  'reflog',
  'rev-parse',
  'remote',
  'ls-files',
  'ls-tree',
  'version',
  'check-ignore'
]);

const writeQueues = new Map<string, Promise<unknown>>();

export function validateHostGitArgs(args: string[]): { readOnly: boolean; error: string | null } {
  if (!Array.isArray(args) || args.length === 0) {
    return { readOnly: false, error: 'Git arguments must be a non-empty array.' };
  }
  for (const arg of args) {
    if (typeof arg !== 'string' || arg.includes('\0')) {
      return { readOnly: false, error: 'Invalid git argument.' };
    }
  }
  let subcmdIdx = 0;
  while (subcmdIdx < args.length && args[subcmdIdx] === '--no-pager') {
    subcmdIdx++;
  }
  const subcmd = args[subcmdIdx];
  if (!subcmd || !ALLOWED_SUBCOMMANDS.has(subcmd)) {
    return { readOnly: false, error: `Disallowed git subcommand: "${subcmd ?? ''}".` };
  }
  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '--') break;
    if (FORBIDDEN_FLAGS.has(token)) {
      return { readOnly: false, error: `Disallowed git flag: "${token}".` };
    }
    const eqIdx = token.indexOf('=');
    if (eqIdx > 0 && FORBIDDEN_FLAGS.has(token.slice(0, eqIdx))) {
      return { readOnly: false, error: `Disallowed git flag: "${token.slice(0, eqIdx)}".` };
    }
    if (i < subcmdIdx && (token === '-c' || token.startsWith('-c'))) {
      return { readOnly: false, error: 'Disallowed git config override flag (-c).' };
    }
  }
  return { readOnly: READ_ONLY_SUBCOMMANDS.has(subcmd), error: null };
}

function runProcess(
  cwd: string,
  args: string[],
  stdin: string | undefined,
  optionalLocks: boolean
): Promise<HostGitExecResponse> {
  const started = Date.now();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_PAGER: 'cat',
    LC_ALL: 'C'
  };
  if (optionalLocks) env.GIT_OPTIONAL_LOCKS = '0';

  return new Promise((resolve) => {
    const child = execFile(
      'git',
      args,
      {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024
      },
      (err, stdout, stderr) => {
        const durationMs = Date.now() - started;
        const exitCode =
          err && typeof (err as NodeJS.ErrnoException & { code?: number | string }).code === 'number'
            ? ((err as unknown as { code: number }).code)
            : err
              ? 1
              : 0;
        resolve({
          stdout: String(stdout ?? ''),
          stderr: String(stderr ?? (err && !stderr ? err.message : '')),
          exitCode,
          durationMs
        });
      }
    );

    if (stdin !== undefined && child.stdin) {
      child.stdin.write(stdin);
      child.stdin.end();
    }
  });
}

export async function runHostGit(req: HostGitExecRequest): Promise<HostGitExecResponse> {
  const check = validateHostGitArgs(req.args);
  if (check.error) {
    return { stdout: '', stderr: check.error, exitCode: 1, durationMs: 0 };
  }
  let resolvedCwd: string;
  try {
    resolvedCwd = fs.realpathSync(path.resolve(req.cwd));
    if (!fs.statSync(resolvedCwd).isDirectory()) {
      return { stdout: '', stderr: 'Repository cwd is not a directory.', exitCode: 1, durationMs: 0 };
    }
  } catch {
    return { stdout: '', stderr: 'Repository directory does not exist.', exitCode: 1, durationMs: 0 };
  }

  const execute = () => runProcess(resolvedCwd, req.args, req.stdin, Boolean(req.optionalLocks));
  if (check.readOnly) {
    return execute();
  }
  const prev = writeQueues.get(resolvedCwd) ?? Promise.resolve();
  const next = prev.then(execute, execute);
  writeQueues.set(resolvedCwd, next.catch(() => {}));
  return next;
}

export function openHostGitTerminal(cwd: string): void {
  const term = vscode.window.createTerminal({ name: 'Spectre Git', cwd });
  term.show();
}
