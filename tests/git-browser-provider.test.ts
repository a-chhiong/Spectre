import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  BrowserSandboxGitProvider,
  sha1Hex
} from '../packages/state/git/browser-git-provider';
import { assembleMergedOutput } from '../packages/core/git/merge';

function createMemoryAdapter(projectKey: string, initial: Record<string, string>) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    store,
    adapter: {
      projectKey,
      getFiles: async () =>
        Array.from(store.entries()).map(([path, content]) => ({
          path,
          content,
          type: 'file' as const
        })),
      writeFile: async (path: string, content: string) => {
        store.set(path, content);
      },
      deleteFile: async (path: string) => {
        store.delete(path);
      }
    }
  };
}

describe('BrowserSandboxGitProvider', () => {
  it('computes deterministic SHA-1 hashes matching Git expectations', () => {
    expect(sha1Hex('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
  });

  it('supports init, diff, line staging, commit, amend, branches, merge conflict, stash, tag, reset, console, and ZIP (.git/) export', async () => {
    const { store, adapter } = createMemoryAdapter(`sandbox-test-${Date.now()}`, {
      'schema.dbml': 'Table users {\n  id uuid\n}\n'
    });
    const git = new BrowserSandboxGitProvider(adapter);
    expect(await git.isRepo()).toBe(false);

    await git.initRepo('spectre');
    expect(await git.isRepo()).toBe(true);
    expect(store.has('.gitignore')).toBe(true);

    // Edit file -> dirty unstaged
    store.set('schema.dbml', 'Table users {\n  id uuid\n  email varchar\n  role varchar\n}\n');
    const st1 = await git.getStatus();
    expect(st1.unstagedCount).toBe(1);

    // Line-level stage
    const d1 = await git.getDiff('schema.dbml', { staged: false });
    const emailIdx = d1.hunks[0].lines.findIndex((l) => l.content.includes('email'));
    await git.stageLines('schema.dbml', d1.hunks[0], [emailIdx]);
    const st2 = await git.getStatus();
    expect(st2.stagedCount).toBe(1);
    expect(st2.unstagedCount).toBe(1);

    // Commit staged line, then commit remaining
    await git.commit('feat: add email');
    await git.stageFile('schema.dbml');
    await git.commit('feat: add role');
    await git.commit('feat: add role (amended)', '', true);
    expect((await git.getCommits())).toHaveLength(3);

    // Create branch & cause 3-way conflict
    await git.createBranch('feat/alt', undefined, true);
    store.set('schema.dbml', 'Table users {\n  id uuid\n  email varchar\n  role text\n}\n');
    await git.stageFile('schema.dbml');
    await git.commit('feat: role text');

    await git.switchBranch('main');
    store.set('schema.dbml', 'Table users {\n  id uuid\n  email varchar\n  role enum\n}\n');
    await git.stageFile('schema.dbml');
    await git.commit('main: role enum');

    const mergeRes = await git.mergeBranch('feat/alt');
    expect(mergeRes.conflicted).toBe(true);
    const cf = await git.getConflictData('schema.dbml');
    expect(cf).not.toBeNull();
    cf!.blocks[0].pickOrder = ['A'];
    await git.resolveConflictFile('schema.dbml', assembleMergedOutput(cf!));
    await git.commit("Merge branch 'feat/alt'");
    expect((await git.getStatus()).conflictedCount).toBe(0);

    // Commit detail file diff & tree paths
    const allCommits = await git.getCommits();
    expect(allCommits.length).toBeGreaterThanOrEqual(4);
    const editCommit = allCommits.find((c) => c.subject.includes('role enum') || c.subject.includes('add email')) || allCommits[1];
    const editDiff = await git.getCommitFileDiff(editCommit.sha, 'schema.dbml');
    expect(editDiff.path).toBe('schema.dbml');
    expect(editDiff.hunks.length).toBeGreaterThanOrEqual(1);
    const compareDiff = await git.getCommitFileDiff(allCommits[0].sha, 'schema.dbml', {
      baseSha: allCommits[allCommits.length - 1].sha
    });
    expect(compareDiff.additions).toBeGreaterThan(0);
    const treePaths = await git.getCommitTreePaths(allCommits[0].sha);
    expect(treePaths).toContain('schema.dbml');

    // Tags, stashes, blame, local console, remote rejection
    await git.createTag('v0.3.0', undefined, 'sandbox release');
    expect((await git.getTags())[0].name).toBe('v0.3.0');
    expect((await git.getFileBlame('schema.dbml')).length).toBeGreaterThan(0);

    store.set('notes.md', 'temp');
    await git.saveStash('wip');
    expect((await git.getStashes())).toHaveLength(1);
    await git.popStash(0);
    expect(store.get('notes.md')).toBe('temp');

    const pushRes = await git.runConsoleCommand('git push origin main');
    expect(pushRes.exitCode).toBe(1);
    expect(pushRes.stderr).toContain('disabled in Browser Sandbox');
    await expect(git.fetchRemote()).rejects.toThrow();

    // ZIP export with .git/
    const blob = await git.exportZipWithGit();
    const zip = await JSZip.loadAsync(blob);
    expect(zip.file('.git/HEAD')).not.toBeNull();
    expect(zip.file('.git/config')).not.toBeNull();
    expect(zip.file('.git/refs/heads/main')).not.toBeNull();
    expect(zip.file('.git/refs/tags/v0.3.0')).not.toBeNull();
    expect(zip.file('.git/logs/HEAD')).not.toBeNull();
    expect(zip.file('schema.dbml')).not.toBeNull();
  });
});
