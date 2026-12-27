import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => ({
  window: {
    createTerminal: vi.fn(() => ({ show: vi.fn() }))
  }
}));

import { runHostGit, validateHostGitArgs } from '../src/host/gitRunner';

describe('VS Code host gitRunner', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spectre-vsix-git-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('validates subcommands and rejects dangerous flags', () => {
    expect(validateHostGitArgs(['status']).readOnly).toBe(true);
    expect(validateHostGitArgs(['status']).error).toBeNull();
    expect(validateHostGitArgs(['commit', '-m', 'msg']).readOnly).toBe(false);
    expect(validateHostGitArgs(['alias']).error).not.toBeNull();
    expect(validateHostGitArgs(['-c', 'core.editor=evil', 'status']).error).not.toBeNull();
    expect(validateHostGitArgs(['status', '--exec-path=/tmp']).error).not.toBeNull();
    expect(validateHostGitArgs(['clone', '--upload-pack=x', 'url']).error).not.toBeNull();
    expect(validateHostGitArgs(['log\0--all']).error).not.toBeNull();
  });

  it('runs git version and initializes a temp repository safely', async () => {
    const ver = await runHostGit({ cwd: tmpDir, args: ['version'], optionalLocks: true });
    expect(ver.exitCode).toBe(0);
    expect(ver.stdout).toContain('git version');

    const init = await runHostGit({ cwd: tmpDir, args: ['init', '-b', 'main'] });
    expect(init.exitCode).toBe(0);

    const status = await runHostGit({
      cwd: tmpDir,
      args: ['status', '--porcelain=v2', '--branch', '-z'],
      optionalLocks: true
    });
    expect(status.exitCode).toBe(0);
    expect(status.stdout).toContain('# branch.head main');
  });

  it('rejects missing directory safely without throwing', async () => {
    const bad = await runHostGit({ cwd: path.join(tmpDir, 'nonexistent'), args: ['status'] });
    expect(bad.exitCode).toBe(1);
    expect(bad.stderr).toContain('does not exist');
    expect(typeof execFile).toBe('function');
  });
});
