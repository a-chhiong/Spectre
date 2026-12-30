import { describe, expect, it } from 'vitest';
import {
  buildUnifiedHunks,
  computeLineDiff,
  formatUnifiedDiff,
  isBinaryPath,
  isLargeFileText,
  parseUnifiedDiff,
  LARGE_FILE_BYTES
} from '../packages/core/git/diff';
import {
  applyHunkToText,
  buildHunkPatch,
  buildSelectedLinesPatch
} from '../packages/core/git/patch';
import {
  assembleMergedOutput,
  computeThreeWayMerge,
  isConflictBlockResolved
} from '../packages/core/git/merge';
import type { GitCommit } from '../packages/core/git/types';
import {
  computeGraphLanes,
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
} from '../packages/core/git/parsers';

describe('packages/core/git diff & patch', () => {
  it('computes line diffs and builds unified hunks', () => {
    const oldText = 'a\nb\nc\nd\ne\n';
    const newText = 'a\nb\nC\nd\ne\nf\n';
    const ops = computeLineDiff(['a', 'b', 'c'], ['a', 'b', 'C']);
    expect(ops.filter((o) => o.kind === 'del')).toHaveLength(1);
    expect(ops.filter((o) => o.kind === 'add')).toHaveLength(1);

    const hunks = buildUnifiedHunks(oldText, newText, { context: 1 });
    expect(hunks.length).toBeGreaterThanOrEqual(1);
    const formatted = formatUnifiedDiff('demo.txt', hunks);
    expect(formatted).toContain('diff --git a/demo.txt b/demo.txt');
    const reparsed = parseUnifiedDiff(formatted, 'demo.txt');
    expect(reparsed.additions).toBe(2);
    expect(reparsed.deletions).toBe(1);
  });

  it('detects binary paths and large file thresholds', () => {
    expect(isBinaryPath('assets/logo.png')).toBe(true);
    expect(isBinaryPath('schema.dbml')).toBe(false);
    expect(isLargeFileText('x'.repeat(LARGE_FILE_BYTES + 1))).toBe(true);
    expect(isLargeFileText('line\n'.repeat(5002))).toBe(true);
    expect(isLargeFileText('small\nfile\n')).toBe(false);
  });

  it('parses rename, mode change, and binary unified diff headers', () => {
    const raw = [
      'diff --git a/old.sh b/new.sh',
      'similarity index 100%',
      'rename from old.sh',
      'rename to new.sh',
      'old mode 100644',
      'new mode 100755'
    ].join('\n');
    const parsed = parseUnifiedDiff(raw, 'new.sh');
    expect(parsed.status).toBe('R');
    expect(parsed.renamedFrom).toBe('old.sh');
    expect(parsed.similarity).toBe(100);
    expect(parsed.modeChange).toBe('100644 → 100755');

    const binParsed = parseUnifiedDiff('Binary files a/img.png and b/img.png differ', 'img.png');
    expect(binParsed.binary).not.toBeNull();
  });

  it('synthesizes complete and partial line-level patches accurately', () => {
    const hunks = buildUnifiedHunks('a\nb\nc\n', 'a\nB1\nB2\nc\n');
    expect(hunks).toHaveLength(1);
    const hk = hunks[0];
    const full = buildHunkPatch('f.txt', hk);
    expect(full).toContain('@@ -1,3 +1,4 @@');

    // Stage only the first added line (find its index)
    const firstAddIdx = hk.lines.findIndex((l) => l.kind === 'add' && l.content === 'B1');
    const partial = buildSelectedLinesPatch('f.txt', hk, [firstAddIdx], false);
    expect(partial).not.toBeNull();
    expect(partial).toContain('+B1');
    expect(partial).not.toContain('+B2');
    expect(partial).toContain(' b'); // unselected del becomes ctx when forward applying

    const applied = applyHunkToText('a\nb\nc\n', hk, [firstAddIdx], false);
    expect(applied).toBe('a\nb\nB1\nc\n');

    const reverted = applyHunkToText('a\nB1\nB2\nc\n', hk, [firstAddIdx], true);
    expect(reverted).toBe('a\nB2\nc\n');
  });
});

describe('packages/core/git merge engine', () => {
  it('auto-merges non-overlapping edits and flags overlapping conflicts', () => {
    const base = 'line1\nline2\nline3\nline4\nline5\n';
    const ours = 'LINE1\nline2\nline3\nline4\nline5\n';
    const theirs = 'line1\nline2\nline3\nline4\nLINE5\n';
    const clean = computeThreeWayMerge(base, ours, theirs);
    expect(clean.hasConflicts).toBe(false);
    expect(clean.mergedText).toBe('LINE1\nline2\nline3\nline4\nLINE5\n');

    const conflictOurs = 'line1\nOURS\nline3\n';
    const conflictTheirs = 'line1\nTHEIRS\nline3\n';
    const conflicted = computeThreeWayMerge('line1\nbase\nline3\n', conflictOurs, conflictTheirs);
    expect(conflicted.hasConflicts).toBe(true);
    expect(conflicted.blocks).toHaveLength(1);
    expect(isConflictBlockResolved(conflicted.blocks[0])).toBe(false);

    // Order-preserving B -> A assembly
    conflicted.blocks[0].pickOrder = ['B', 'A'];
    const assembled = assembleMergedOutput({
      path: 'demo.txt',
      code: 'UU',
      oursLabel: 'feat',
      theirsLabel: 'main',
      baseText: '',
      oursText: conflictOurs,
      theirsText: conflictTheirs,
      blocks: conflicted.blocks,
      segments: conflicted.segments
    });
    expect(assembled).toBe('line1\nTHEIRS\nOURS\nline3\n');
  });
});

describe('packages/core/git parsers & security validators', () => {
  it('parses porcelain v2 status including detached HEAD, renames, and conflicts', () => {
    const raw = [
      '# branch.oid 0123456789abcdef0123456789abcdef01234567',
      '# branch.head feat/git-ui',
      '# branch.upstream origin/feat/git-ui',
      '# branch.ab +2 -1',
      '1 M. N... 100644 100644 100644 aaa bbb src/a.ts',
      '2 R. N... 100644 100644 100644 aaa bbb R100 new.sh',
      'old.sh',
      'u UU N... 100644 100644 100644 100644 aaa bbb ccc schema.dbml',
      '? README.md',
      ''
    ].join('\0');

    const st = parseStatusPorcelainV2(raw);
    expect(st.branch).toBe('feat/git-ui');
    expect(st.ahead).toBe(2);
    expect(st.behind).toBe(1);
    expect(st.diverged).toBe(true);
    expect(st.files).toHaveLength(4);
    expect(st.files.find((f) => f.path === 'new.sh')?.renamedFrom).toBe('old.sh');
    expect(st.files.find((f) => f.path === 'schema.dbml')?.conflicted).toBe(true);
    expect(st.conflictedCount).toBe(1);
  });

  it('parses log, branches, tags, stashes, reflog, remotes, blame, and graph lanes', () => {
    const logRaw =
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\x1fbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\x1fAlice Smith\x1falice@example.com\x1f1700000000\x1fHEAD -> main, tag: v0.3.0\x1ffeat: init\x1fbody line\x00' +
      'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\x1f\x1fBob\x1fbob@example.com\x1f1699990000\x1f\x1froot\x1f\x00';
    const commits = parseLogNullDelimited(logRaw);
    expect(commits).toHaveLength(2);
    expect(commits[0].initials).toBe('AS');
    expect(commits[0].refs.map((r) => r.label)).toEqual(['main', 'v0.3.0']);

    const lanes = computeGraphLanes(commits);
    expect(lanes).toHaveLength(2);
    expect(lanes[0].lane).toBe(0);
    expect(lanes[0].topLanes).toEqual([]);
    expect(lanes[0].bottomLanes).toEqual([0]);
    expect(lanes[1].topLanes).toEqual([0]);
    expect(lanes[1].bottomLanes).toEqual([]);

    const commit = (sha: string, parents: string[]) =>
      ({ sha, shortSha: sha, parents, subject: sha, body: '', author: 'A', authorEmail: 'a@x', initials: 'A', timestampMs: 0, relativeTime: '', dateLabel: '', refs: [] }) as unknown as GitCommit;
    const mergeLanes = computeGraphLanes([
      commit('a', ['m']),
      commit('m', ['x', 'f']),
      commit('f', ['r']),
      commit('x', ['y']),
      commit('y', ['r']),
      commit('r', [])
    ]);
    expect(mergeLanes.map((row) => row.lane)).toEqual([0, 0, 1, 0, 0, 0]);
    expect(mergeLanes[1].outgoingEdges).toEqual([{ fromLane: 0, toLane: 1, colorIndex: 1 }]);
    expect(mergeLanes[1].bottomLanes).toEqual([0, 1]);
    expect(mergeLanes[2].topLanes).toEqual([0, 1]);
    expect(mergeLanes[5].topLanes).toEqual([0, 1]);
    expect(mergeLanes[5].incomingEdges).toEqual([{ fromLane: 1, toLane: 0, colorIndex: 1 }]);
    expect(mergeLanes[5].bottomLanes).toEqual([]);

    const branches = parseBranches(
      '*\x1fmain\x1faaaa\x1forigin/main\x1f[ahead 2]\x1finit\x1frefs/heads/main\x1f\n' +
      ' \x1forigin\x1faaaa\x1f\x1f\x1finit\x1frefs/remotes/origin/HEAD\x1frefs/remotes/origin/main\n' +
      ' \x1ffork/main\x1faaaa\x1f\x1f\x1finit\x1frefs/remotes/fork/main\x1f\n'
    );
    expect(branches).toHaveLength(2);
    expect(branches[0].isCurrent).toBe(true);
    expect(branches[0].ahead).toBe(2);
    expect(branches[0].isRemote).toBe(false);
    expect(branches[1].name).toBe('fork/main');
    expect(branches[1].isRemote).toBe(true);

    const tags = parseTags('v0.3.0\x1faaaa\x1ftag\x1fRelease 0.3\n');
    expect(tags[0].annotated).toBe(true);
    expect(tags[0].sha).toBe('aaaa');
    const peeledTags = parseTags(
      'v0.3.5\x1ftag-object-sha\x1ftag\x1fRelease 0.3.5\x1f3e1b7198cfb411542d48044fd5f14f792f66d0fb\n'
    );
    expect(peeledTags[0].sha).toBe('3e1b7198cfb411542d48044fd5f14f792f66d0fb');
    expect(peeledTags[0].shortSha).toBe('3e1b719');
    expect(peeledTags[0].annotated).toBe(true);
    const lightweightTags = parseTags(
      'v0.3.8\x1fae0d91b8366a96980ade9c53f0646e93650166f2\x1fcommit\x1fRelease 0.3.8\x1f\n'
    );
    expect(lightweightTags[0].sha).toBe('ae0d91b8366a96980ade9c53f0646e93650166f2');
    expect(lightweightTags[0].annotated).toBe(false);

    const stashes = parseStashes('stash@{0}\x1fOn main: wip\x1f2m ago\n');
    expect(stashes[0].branch).toBe('main');

    const reflog = parseReflog('aaaa\x1fcommit: init\x1f1m ago\n');
    expect(reflog[0].action).toBe('commit');

    const remotes = parseRemotes('origin\thttps://github.com/a/b.git (fetch)\norigin\thttps://github.com/a/b.git (push)\n');
    expect(remotes[0].name).toBe('origin');

    const blameRaw = [
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa 1 1 1',
      'author Alice',
      'author-time 1700000000',
      '\tconst x = 1;'
    ].join('\n');
    const blame = parseBlamePorcelain(blameRaw);
    expect(blame[0].content).toBe('const x = 1;');
    expect(blame[0].groupStart).toBe(true);
  });

  it('enforces security allow-lists, path guards, ref validation, and secret redaction', () => {
    expect(validateGitArgs(['status'])).toBeNull();
    expect(validateGitArgs(['--no-pager', 'log', '-n', '5'])).toBeNull();
    expect(validateGitArgs(['alias'])).not.toBeNull();
    expect(validateGitArgs(['-c', 'core.pager=sh', 'status'])).not.toBeNull();
    expect(validateGitArgs(['status', '--exec-path=/bin'])).not.toBeNull();
    expect(validateGitArgs(['clone', '--upload-pack=sh', 'u'])).not.toBeNull();
    expect(validateGitArgs(['status\0bad'])).not.toBeNull();

    expect(validateRefName('feat/git-ui')).toBeNull();
    expect(validateRefName('bad name')).not.toBeNull();
    expect(validateRefName('..evil')).not.toBeNull();
    expect(validateRefName('-flag')).not.toBeNull();

    expect(validateCloneUrl('https://github.com/a/b.git')).toBeNull();
    expect(validateCloneUrl('git@github.com:a/b.git')).toBeNull();
    expect(validateCloneUrl('ext::sh -c id')).not.toBeNull();
    expect(validateCloneUrl('--upload-pack=x')).not.toBeNull();

    expect(normalizeRepoPath('docs/schema.dbml')).toBe('docs/schema.dbml');
    expect(normalizeRepoPath('../etc/passwd')).toBeNull();
    expect(normalizeRepoPath('.git/config')).toBeNull();
    expect(normalizeRepoPath('/abs/path')).toBeNull();

    expect(redactSecretsInCommand('git clone https://user:secretpass@github.com/org/repo.git')).toBe(
      'git clone https://***:***@github.com/org/repo.git'
    );
    expect(parseConsoleCommandTokens('commit -m "hello world"')).toEqual([
      'commit',
      '-m',
      'hello world'
    ]);
  });
});
