import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CliGitProvider } from '../packages/state/git/cli-git-provider';
import type { GitCliTransport } from '../packages/state/git/git-provider';
import { assembleMergedOutput } from '../packages/core/git/merge';

function makeNodeTransport(extraEnv?: Record<string, string>): GitCliTransport {
  return {
    async exec(cwd, args, opts = {}) {
      const started = Date.now();
      return new Promise((resolve) => {
        const child = execFile(
          'git',
          args,
          {
            cwd,
            env: {
              ...process.env,
              GIT_TERMINAL_PROMPT: '0',
              GIT_PAGER: 'cat',
              LC_ALL: 'C',
              ...(opts.optionalLocks ? { GIT_OPTIONAL_LOCKS: '0' } : {}),
              ...extraEnv
            },
            shell: false,
            windowsHide: true
          },
          (err, stdout, stderr) => {
            resolve({
              stdout: String(stdout ?? ''),
              stderr: String(stderr ?? ''),
              exitCode: err ? 1 : 0,
              durationMs: Date.now() - started
            });
          }
        );
        if (opts.stdin !== undefined && child.stdin) {
          child.stdin.write(opts.stdin);
          child.stdin.end();
        }
      });
    }
  };
}

describe('CliGitProvider real git integration', () => {
  let tmpDir: string;
  let provider: CliGitProvider;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spectre-git-int-'));
    provider = new CliGitProvider(makeNodeTransport(), tmpDir, {
      readText: async (rel) => {
        const full = path.join(tmpDir, rel);
        return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
      },
      writeText: async (rel, content) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf8');
      },
      deletePath: async (rel) => {
        const full = path.join(tmpDir, rel);
        if (fs.existsSync(full)) fs.rmSync(full, { force: true });
      }
    });
  });

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
    } catch {
      // ignore transient Windows handle release
    }
  });

  async function configureIdentity() {
    const t = makeNodeTransport();
    await t.exec(tmpDir, ['config', 'user.name', 'Spectre Test']);
    await t.exec(tmpDir, ['config', 'user.email', 'test@spectre.local']);
    await t.exec(tmpDir, ['config', 'core.autocrlf', 'false']);
  }

  it('runs init, staging, line-level staging, commit, amend, branches, detached HEAD, stash, tag, history, blame, and console', async () => {
    expect(await provider.isRepo()).toBe(false);
    await provider.initRepo('spectre');
    await configureIdentity();
    expect(await provider.isRepo()).toBe(true);

    // Initial commit
    fs.writeFileSync(path.join(tmpDir, 'notes.md'), 'line1\nline2\nline3\n', 'utf8');
    await provider.stageAll();
    const c1 = await provider.commit('chore: initial commit');
    expect(c1.sha.length).toBe(40);

    // Modify two lines and stage ONLY one via real `git apply --cached --unidiff-zero`
    fs.writeFileSync(path.join(tmpDir, 'notes.md'), 'line1\nline2-edited\nline3-edited\n', 'utf8');
    const diff = await provider.getDiff('notes.md', { staged: false });
    expect(diff.hunks).toHaveLength(1);
    const firstAddIdx = diff.hunks[0].lines.findIndex((l) => l.content === 'line2-edited');
    await provider.stageLines('notes.md', diff.hunks[0], [firstAddIdx]);

    const stagedDiff = await provider.getDiff('notes.md', { staged: true });
    expect(stagedDiff.hunks[0].lines.some((l) => l.kind === 'add' && l.content === 'line2-edited')).toBe(true);
    expect(stagedDiff.hunks[0].lines.some((l) => l.kind === 'add' && l.content === 'line3-edited')).toBe(false);

    // Commit staged line, then amend
    await provider.commit('feat: edit line2');
    await provider.commit('feat: edit line2 (amended)', '', true);

    // Stash remaining line3 edit and pop back
    await provider.saveStash('wip line3', false);
    expect((await provider.getStashes())).toHaveLength(1);
    await provider.popStash(0);
    expect((await provider.getStashes())).toHaveLength(0);

    // Commit remaining line3 edit
    await provider.stageFile('notes.md');
    await provider.commit('feat: edit line3');

    // Commit detail real status + file diff + tree paths
    const detail = await provider.getCommitDetail(c1.sha);
    expect(detail?.files.find((f) => f.path === 'notes.md')?.status).toBe('A');
    const c1FileDiff = await provider.getCommitFileDiff(c1.sha, 'notes.md');
    expect(c1FileDiff.hunks.length).toBeGreaterThanOrEqual(1);
    expect(c1FileDiff.additions).toBe(3);
    const treePaths = await provider.getCommitTreePaths(c1.sha);
    expect(treePaths).toContain('notes.md');

    // Tags, history, blame, reflog
    await provider.createTag('v0.3.0', undefined, 'Release 0.3.0');
    const tags = await provider.getTags();
    expect(tags.map((t) => t.name)).toContain('v0.3.0');
    expect((await provider.getFileHistory('notes.md')).length).toBeGreaterThanOrEqual(2);
    expect((await provider.getFileBlame('notes.md')).length).toBe(3);
    expect((await provider.getReflog(10)).length).toBeGreaterThanOrEqual(2);

    // Detached HEAD & return
    await provider.checkoutDetached(c1.sha);
    const detachedStatus = await provider.getStatus();
    expect(detachedStatus.detachedHead).not.toBeNull();
    await provider.switchBranch('main');
    expect((await provider.getStatus()).detachedHead).toBeNull();

    // Console runner guards
    const ttyRes = await provider.runConsoleCommand('rebase -i HEAD~1');
    expect(ttyRes.exitCode).toBe(1);
    expect(ttyRes.stderr).toContain('native terminal');

    const statusRes = await provider.runConsoleCommand('status');
    expect(statusRes.exitCode).toBe(0);
    expect(statusRes.stdout).toContain('On branch main');
  }, 30000);

  it('handles real UU merge conflicts with 3-pane resolution and 2-parent merge commit', async () => {
    await provider.initRepo('none');
    await configureIdentity();

    fs.writeFileSync(path.join(tmpDir, 'schema.dbml'), 'header\nbase\nfooter\n', 'utf8');
    await provider.stageAll();
    await provider.commit('base');

    await provider.createBranch('feat/ui', undefined, true);
    fs.writeFileSync(path.join(tmpDir, 'schema.dbml'), 'header\nours\nfooter\n', 'utf8');
    await provider.stageAll();
    await provider.commit('ours change');

    await provider.switchBranch('main');
    fs.writeFileSync(path.join(tmpDir, 'schema.dbml'), 'header\ntheirs\nfooter\n', 'utf8');
    await provider.stageAll();
    await provider.commit('theirs change');

    const mergeRes = await provider.mergeBranch('feat/ui');
    expect(mergeRes.conflicted).toBe(true);

    const status = await provider.getStatus();
    expect(status.conflictedCount).toBe(1);
    expect(status.paused?.kind).toBe('merge');

    const cf = await provider.getConflictData('schema.dbml');
    expect(cf).not.toBeNull();
    expect(cf!.blocks.length).toBeGreaterThanOrEqual(1);
    cf!.blocks[0].pickOrder = ['A', 'B'];
    const mergedText = assembleMergedOutput(cf!);
    await provider.resolveConflictFile('schema.dbml', mergedText);

    const afterResolve = await provider.getStatus();
    expect(afterResolve.conflictedCount).toBe(0);
    const mergeCommit = await provider.commit("Merge branch 'feat/ui'");
    const commits = await provider.getCommits({ limit: 5 });
    expect(commits[0].sha).toBe(mergeCommit.sha);
    expect(commits[0].parents).toHaveLength(2);
    expect(fs.readFileSync(path.join(tmpDir, 'schema.dbml'), 'utf8')).toBe('header\ntheirs\nours\nfooter\n');
  }, 30000);

  it('orders merge commit before merged branch tip even with identical timestamps', async () => {
    const fixedDateEnv = {
      GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
      GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z'
    };
    const fixedProvider = new CliGitProvider(makeNodeTransport(fixedDateEnv), tmpDir, {
      readText: async (rel) => {
        const full = path.join(tmpDir, rel);
        return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : null;
      },
      writeText: async (rel, content) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, 'utf8');
      },
      deletePath: async (rel) => {
        const full = path.join(tmpDir, rel);
        if (fs.existsSync(full)) fs.rmSync(full, { force: true });
      }
    });

    await fixedProvider.initRepo('none');
    await configureIdentity();

    fs.writeFileSync(path.join(tmpDir, 'schema.dbml'), 'header\nbase\nfooter\n', 'utf8');
    await fixedProvider.stageAll();
    const base = await fixedProvider.commit('base');

    // Alphabetically before `main` so ref-order tie-breaking would put it first without --topo-order
    await fixedProvider.createBranch('feat/ui', undefined, true);
    fs.writeFileSync(path.join(tmpDir, 'schema.dbml'), 'header\nours\nfooter\n', 'utf8');
    await fixedProvider.stageAll();
    const feat = await fixedProvider.commit('ours change');

    await fixedProvider.switchBranch('main');
    fs.writeFileSync(path.join(tmpDir, 'schema.dbml'), 'header\ntheirs\nfooter\n', 'utf8');
    await fixedProvider.stageAll();
    const mainCommit = await fixedProvider.commit('theirs change');

    const mergeRes = await fixedProvider.mergeBranch('feat/ui');
    expect(mergeRes.conflicted).toBe(true);
    const cf = await fixedProvider.getConflictData('schema.dbml');
    expect(cf).not.toBeNull();
    cf!.blocks[0].pickOrder = ['A', 'B'];
    await fixedProvider.resolveConflictFile('schema.dbml', assembleMergedOutput(cf!));
    const mergeCommit = await fixedProvider.commit("Merge branch 'feat/ui'");

    const commits = await fixedProvider.getCommits({ limit: 10 });
    expect(commits).toHaveLength(4);
    expect(commits[0].sha).toBe(mergeCommit.sha);
    expect(commits[0].parents).toHaveLength(2);
    expect(commits[commits.length - 1].sha).toBe(base.sha);
    const idxMerge = commits.findIndex((c) => c.sha === mergeCommit.sha);
    expect(idxMerge).toBeLessThan(commits.findIndex((c) => c.sha === feat.sha));
    expect(idxMerge).toBeLessThan(commits.findIndex((c) => c.sha === mainCommit.sha));
  }, 30000);

  it('blocks disallowed subcommands and dangerous flags', async () => {
    await provider.initRepo('none');
    const bad = await provider.runConsoleCommand('-c core.editor=evil status');
    expect(bad.exitCode).toBe(1);
    await expect(provider.stageFile('../escape.txt')).rejects.toThrow();
    await expect(provider.createBranch('bad branch')).rejects.toThrow();
  });

  it('does not log expected non-zero probe commands as errors during getStatus', async () => {
    await provider.initRepo('none');
    await configureIdentity();
    fs.writeFileSync(path.join(tmpDir, 'README.md'), '# hello\n', 'utf8');
    await provider.stageAll();
    await provider.commit('initial');

    const errorLogs: number[] = [];
    const unsubscribe = provider.onLog((entry) => {
      if (entry.exitCode !== 0) errorLogs.push(entry.exitCode);
    });
    try {
      const status = await provider.getStatus();
      expect(status.isRepo).toBe(true);
      expect(status.paused).toBeNull();
      expect(errorLogs).toHaveLength(0);
    } finally {
      unsubscribe();
    }
  });
});
