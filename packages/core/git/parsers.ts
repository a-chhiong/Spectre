import type {
  GitBlameLine,
  GitBranch,
  GitCommit,
  GitFileEntry,
  GitFileStatusCode,
  GitGraphLaneRow,
  GitRefBadge,
  GitReflogEntry,
  GitRemoteInfo,
  GitStash,
  GitStatus,
  GitTag
} from './types';

// ── Security allow-lists & validators ────────────────────────────────

export const ALLOWED_GIT_SUBCOMMANDS = new Set([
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
  'apply',
  'config',
  'ls-files',
  'ls-tree',
  'version',
  'check-ignore'
]);

export const FORBIDDEN_GIT_FLAGS = new Set([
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

export function validateGitArgs(args: string[]): string | null {
  if (!Array.isArray(args) || args.length === 0) {
    return 'Git command arguments must be a non-empty array.';
  }
  for (const arg of args) {
    if (typeof arg !== 'string') return 'Git arguments must be strings.';
    if (arg.includes('\0')) return 'Git arguments must not contain null bytes.';
  }

  let subcmdIdx = 0;
  while (subcmdIdx < args.length && args[subcmdIdx] === '--no-pager') {
    subcmdIdx++;
  }
  const subcmd = args[subcmdIdx];
  if (!subcmd || !ALLOWED_GIT_SUBCOMMANDS.has(subcmd)) {
    return `Disallowed git subcommand: "${subcmd ?? ''}".`;
  }

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '--') break;
    if (FORBIDDEN_GIT_FLAGS.has(token)) {
      return `Disallowed git flag: "${token}".`;
    }
    const eqIdx = token.indexOf('=');
    if (eqIdx > 0 && FORBIDDEN_GIT_FLAGS.has(token.slice(0, eqIdx))) {
      return `Disallowed git flag: "${token.slice(0, eqIdx)}".`;
    }
    if (i < subcmdIdx && (token === '-c' || /^-c.+/.test(token))) {
      return 'Disallowed git config override flag (-c).';
    }
  }
  return null;
}

export function validateRefName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Name cannot be empty.';
  if (trimmed.startsWith('-')) return 'Ref name cannot start with "-".';
  if (trimmed.includes('\0')) return 'Ref name cannot contain null bytes.';
  if (
    /\s|\.\.|[~^:?*[\\]/.test(trimmed) ||
    trimmed.startsWith('/') ||
    trimmed.endsWith('/') ||
    trimmed.endsWith('.lock') ||
    trimmed.includes('//') ||
    trimmed.includes('@{') ||
    trimmed.endsWith('.')
  ) {
    return 'Invalid Git ref name (no spaces, "..", "@{", control chars, or leading/trailing slashes).';
  }
  return null;
}

export function validateCloneUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return 'Enter a repository URL.';
  if (trimmed.includes('\0') || trimmed.startsWith('-')) {
    return 'Invalid repository URL.';
  }
  if (/^(ext|fd)::/i.test(trimmed)) {
    return 'Unsupported Git transport protocol.';
  }
  if (!/^(https?:\/\/|ssh:\/\/|git@[^:\s]+:|\/|[A-Za-z]:[\\/])/.test(trimmed)) {
    return 'Use an https://, ssh://, git@, or local folder path.';
  }
  return null;
}

export function normalizeRepoPath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes('\0')) return null;
  const slash = rawPath.replace(/\\/g, '/').replace(/^\.\//, '');
  if (slash.startsWith('/') || /^[A-Za-z]:/.test(slash)) return null;
  const parts = slash.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  for (const part of parts) {
    if (part === '..' || part === '.') return null;
  }
  if (parts[0] === '.git') return null;
  return parts.join('/');
}

export function redactSecretsInCommand(cmd: string): string {
  return cmd
    .replace(/(https?:\/\/)([^/\s:@]+):([^/\s@]+)@/gi, '$1***:***@')
    .replace(/\b(ghp_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{12,}|glpat-[A-Za-z0-9_-]{12,})\b/g, '[REDACTED]');
}

export function parseConsoleCommandTokens(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < raw.length) {
        current += raw[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

// ── Formatting helpers ───────────────────────────────────────────────

export function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(timestampMs).toISOString().slice(0, 10);
}

export function formatDateLabel(timestampMs: number): string {
  const d = new Date(timestampMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatNowTime(): string {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

// ── Porcelain v2 status parser (`git status --porcelain=v2 --branch -z`) ──

export function parseStatusPorcelainV2(raw: string): GitStatus {
  const records = raw.split('\0').filter((r) => r.length > 0);
  let branch = 'main';
  let headOid = '';
  let upstream: string | undefined;
  let ahead = 0;
  let behind = 0;
  const files: GitFileEntry[] = [];

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (rec.startsWith('# branch.oid ')) {
      headOid = rec.slice('# branch.oid '.length).trim();
    } else if (rec.startsWith('# branch.head ')) {
      branch = rec.slice('# branch.head '.length).trim();
    } else if (rec.startsWith('# branch.upstream ')) {
      upstream = rec.slice('# branch.upstream '.length).trim();
    } else if (rec.startsWith('# branch.ab ')) {
      const m = /\+(\d+)\s+-(\d+)/.exec(rec);
      if (m) {
        ahead = parseInt(m[1], 10);
        behind = parseInt(m[2], 10);
      }
    } else if (rec.startsWith('1 ')) {
      const parts = rec.split(' ');
      const xy = parts[1] || '..';
      const path = parts.slice(8).join(' ');
      const staged = xy[0] !== '.';
      const unstaged = xy[1] !== '.';
      const code = (xy[0] === 'A' || xy[1] === 'A'
        ? 'A'
        : xy[0] === 'D' || xy[1] === 'D'
          ? 'D'
          : 'M') as GitFileStatusCode;
      files.push({ path, status: code, staged, unstaged, conflicted: false });
    } else if (rec.startsWith('2 ')) {
      const parts = rec.split(' ');
      const xy = parts[1] || '..';
      const scoreRaw = parts[8] || '';
      const sim = parseInt(scoreRaw.slice(1), 10);
      const newPath = parts.slice(9).join(' ');
      const origPath = records[++i] || '';
      files.push({
        path: newPath,
        renamedFrom: origPath || undefined,
        similarity: Number.isFinite(sim) ? sim : undefined,
        status: 'R',
        staged: xy[0] !== '.',
        unstaged: xy[1] !== '.',
        conflicted: false
      });
    } else if (rec.startsWith('u ')) {
      const parts = rec.split(' ');
      const xy = parts[1] || 'UU';
      const path = parts.slice(10).join(' ');
      const code: GitFileStatusCode =
        xy === 'UD' || xy === 'DU' || xy === 'AA' || xy === 'UU' ? xy : 'UU';
      files.push({ path, status: code, staged: false, unstaged: false, conflicted: true });
    } else if (rec.startsWith('? ')) {
      const path = rec.slice(2);
      files.push({ path, status: 'U', staged: false, unstaged: true, conflicted: false });
    }
  }

  const isDetached = branch === '(detached)' && headOid && headOid !== '(initial)';
  const stagedCount = files.filter((f) => f.staged).length;
  const unstagedCount = files.filter((f) => f.unstaged).length;
  const conflictedCount = files.filter((f) => f.conflicted).length;

  return {
    isRepo: true,
    branch: isDetached ? 'HEAD' : branch === '(initial)' ? 'main' : branch,
    upstream,
    ahead,
    behind,
    diverged: ahead > 0 && behind > 0,
    detachedHead: isDetached
      ? { sha: headOid, shortSha: headOid.slice(0, 7) }
      : null,
    paused: null,
    files,
    dirtyCount: files.length,
    stagedCount,
    unstagedCount,
    conflictedCount
  };
}

// ── Log parser (`git log --format=%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%D%x1f%s%x1f%b%x00`) ──

export function parseRefDecorations(raw: string): GitRefBadge[] {
  if (!raw.trim()) return [];
  const badges: GitRefBadge[] = [];
  for (const part of raw.split(',')) {
    let token = part.trim();
    if (!token) continue;
    if (token.startsWith('HEAD -> ')) {
      token = token.slice('HEAD -> '.length).trim();
    } else if (token === 'HEAD') {
      continue;
    }
    if (token.startsWith('tag: ')) {
      badges.push({ label: token.slice(5).trim(), kind: 'tag' });
    } else if (token.includes('/HEAD')) {
      continue;
    } else if (/^(origin|upstream)\//.test(token)) {
      badges.push({ label: token, kind: 'remote' });
    } else if (token === 'main' || token === 'master') {
      badges.push({ label: token, kind: 'main' });
    } else {
      badges.push({ label: token, kind: 'branch' });
    }
  }
  return badges;
}

export function parseLogNullDelimited(raw: string): GitCommit[] {
  const entries = raw.split('\0').map((s) => s.trim()).filter(Boolean);
  return entries.map((entry) => {
    const fields = entry.split('\x1f');
    const sha = fields[0] || '';
    const parents = (fields[1] || '').split(' ').filter(Boolean);
    const author = fields[2] || 'Unknown';
    const authorEmail = fields[3] || '';
    const timestampMs = (parseInt(fields[4] || '0', 10) || 0) * 1000;
    const refs = parseRefDecorations(fields[5] || '');
    const subject = fields[6] || '(no subject)';
    const body = (fields[7] || '').trim();
    return {
      id: sha,
      sha,
      shortSha: sha.slice(0, 7),
      subject,
      body,
      author,
      authorEmail,
      initials: makeInitials(author),
      timestampMs,
      relativeTime: timestampMs ? formatRelativeTime(timestampMs) : '',
      dateLabel: timestampMs ? formatDateLabel(timestampMs) : '',
      parents,
      refs
    };
  });
}

// ── Branch, Tag, Stash, Reflog, Remote & Blame parsers ───────────────

export function parseBranches(raw: string): GitBranch[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n').filter(Boolean);
  const out: GitBranch[] = [];
  for (const line of lines) {
    const [headFlag, name, sha, upstream, track, subject, fullRef, symref] = line.split('\x1f');
    if (!name || symref?.trim() || name.endsWith('/HEAD') || fullRef?.endsWith('/HEAD')) continue;
    let ahead = 0;
    let behind = 0;
    if (track) {
      const am = /ahead (\d+)/.exec(track);
      const bm = /behind (\d+)/.exec(track);
      if (am) ahead = parseInt(am[1], 10);
      if (bm) behind = parseInt(bm[1], 10);
    }
    const isRemote = fullRef
      ? fullRef.startsWith('refs/remotes/')
      : (name.startsWith('origin/') || name.startsWith('upstream/'));
    out.push({
      name,
      sha: sha || '',
      shortSha: (sha || '').slice(0, 7),
      subject: subject || '',
      isCurrent: headFlag === '*',
      isRemote,
      upstream: upstream || undefined,
      ahead,
      behind,
      diverged: ahead > 0 && behind > 0
    });
  }
  return out;
}

export function parseTags(raw: string): GitTag[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n').filter(Boolean);
  const tags: GitTag[] = [];
  for (const line of lines) {
    const [name, rawSha, objType, msg, peeled] = line.split('\x1f');
    if (!name) continue;
    const annotated = objType === 'tag';
    // Annotated tags point at a tag object; use the peeled commit SHA so the
    // graph can select and highlight the tagged commit.
    const sha = (annotated && peeled ? peeled : rawSha) || '';
    tags.push({
      name,
      sha,
      shortSha: sha.slice(0, 7),
      annotated,
      message: msg ? msg.trim() : undefined,
      pushed: true
    });
  }
  return tags;
}

export function parseStashes(raw: string): GitStash[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n').filter(Boolean);
  return lines.map((line, idx) => {
    const [ref, msg, rel] = line.split('\x1f');
    const id = ref || `stash@{${idx}}`;
    const m = /^On ([^:]+):\s*(.*)$/.exec(msg || '');
    return {
      index: idx,
      id,
      branch: m ? m[1] : 'HEAD',
      message: m ? m[2] : (msg || 'WIP'),
      relativeTime: rel || '',
      files: []
    };
  });
}

export function parseReflog(raw: string): GitReflogEntry[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n').filter(Boolean);
  return lines.map((line, idx) => {
    const [sha, gs, rel] = line.split('\x1f');
    const colonIdx = (gs || '').indexOf(':');
    const action = colonIdx >= 0 ? gs.slice(0, colonIdx).trim() : 'move';
    const message = colonIdx >= 0 ? gs.slice(colonIdx + 1).trim() : (gs || '');
    return {
      index: idx,
      sha: sha || '',
      shortSha: (sha || '').slice(0, 7),
      action,
      message,
      relativeTime: rel || ''
    };
  });
}

export function parseRemotes(raw: string): GitRemoteInfo[] {
  const map = new Map<string, GitRemoteInfo>();
  for (const line of raw.replace(/\r\n/g, '\n').split('\n').filter(Boolean)) {
    const m = /^(\S+)\s+(\S+)\s+\((fetch|push)\)$/.exec(line);
    if (!m) continue;
    const [, name, url, kind] = m;
    const existing = map.get(name) || { name, fetchUrl: url, pushUrl: url };
    if (kind === 'fetch') existing.fetchUrl = url;
    else existing.pushUrl = url;
    map.set(name, existing);
  }
  return Array.from(map.values());
}

export function parseBlamePorcelain(raw: string): GitBlameLine[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const out: GitBlameLine[] = [];
  const meta = new Map<string, { author: string; dateLabel: string }>();

  let currentSha = '';
  let currentLineNo = 0;
  let prevSha = '';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const hdr = /^([0-9a-f]{40})\s+\d+\s+(\d+)/.exec(line);
    if (hdr) {
      currentSha = hdr[1];
      currentLineNo = parseInt(hdr[2], 10);
      if (!meta.has(currentSha)) {
        meta.set(currentSha, { author: 'Unknown', dateLabel: '' });
      }
      continue;
    }
    if (line.startsWith('author ')) {
      const m = meta.get(currentSha);
      if (m) m.author = line.slice(7).trim();
    } else if (line.startsWith('author-time ')) {
      const m = meta.get(currentSha);
      const ts = parseInt(line.slice(12).trim(), 10);
      if (m && Number.isFinite(ts)) m.dateLabel = new Date(ts * 1000).toISOString().slice(0, 10);
    } else if (line.startsWith('\t')) {
      const info = meta.get(currentSha) || { author: 'Unknown', dateLabel: '' };
      out.push({
        lineNumber: currentLineNo,
        sha: currentSha,
        shortSha: currentSha.slice(0, 7),
        author: info.author,
        dateLabel: info.dateLabel,
        content: line.slice(1),
        groupStart: currentSha !== prevSha
      });
      prevSha = currentSha;
    }
  }
  return out;
}

// ── Commit Graph Lane Layout ─────────────────────────────────────────

export function computeGraphLanes(commits: GitCommit[]): GitGraphLaneRow[] {
  const active: Array<string | null> = [];
  const rows: GitGraphLaneRow[] = [];

  for (const commit of commits) {
    const topLanes: number[] = [];
    for (let i = 0; i < active.length; i++) {
      if (active[i] !== null) topLanes.push(i);
    }

    let lane = active.indexOf(commit.sha);
    if (lane === -1) {
      lane = active.indexOf(null);
      if (lane === -1) {
        lane = active.length;
        active.push(commit.sha);
      } else {
        active[lane] = commit.sha;
      }
    }

    const activeLanes: number[] = [];
    for (let i = 0; i < active.length; i++) {
      if (active[i] !== null) activeLanes.push(i);
    }

    const incomingEdges: NonNullable<GitGraphLaneRow['incomingEdges']> = [];
    const outgoingEdges: NonNullable<GitGraphLaneRow['outgoingEdges']> = [];
    const mergeEdges: GitGraphLaneRow['mergeEdges'] = [];
    // Collapse duplicate active pointers targeting this commit.
    for (let i = 0; i < active.length; i++) {
      if (i !== lane && active[i] === commit.sha) {
        const edge = { fromLane: i, toLane: lane, colorIndex: i % 4 };
        incomingEdges.push(edge);
        mergeEdges.push(edge);
        active[i] = null;
      }
    }

    const firstParent = commit.parents[0] ?? null;
    active[lane] = firstParent;

    for (let p = 1; p < commit.parents.length; p++) {
      const parentSha = commit.parents[p];
      let pLane = active.indexOf(parentSha);
      if (pLane === -1) {
        pLane = active.indexOf(null);
        if (pLane === -1) {
          pLane = active.length;
          active.push(parentSha);
        } else {
          active[pLane] = parentSha;
        }
      }
      const edge = { fromLane: lane, toLane: pLane, colorIndex: pLane % 4 };
      outgoingEdges.push(edge);
      mergeEdges.push(edge);
    }

    while (active.length > 0 && active[active.length - 1] === null) {
      active.pop();
    }

    const bottomLanes: number[] = [];
    for (let i = 0; i < active.length; i++) {
      if (active[i] !== null) bottomLanes.push(i);
    }

    rows.push({
      sha: commit.sha,
      lane,
      colorIndex: lane % 4,
      activeLanes,
      mergeEdges,
      totalLanes: Math.max(active.length, lane + 1, ...activeLanes.map((l) => l + 1), ...topLanes.map((l) => l + 1), ...bottomLanes.map((l) => l + 1), 1),
      topLanes,
      bottomLanes,
      incomingEdges,
      outgoingEdges
    });
  }

  return rows;
}
