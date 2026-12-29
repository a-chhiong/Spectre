import * as path from 'node:path';
import * as vscode from 'vscode';
import { runHostGit } from './gitRunner';

export interface GitSidebarChange {
  status: string;
  path: string;
  staged: boolean;
  unstaged: boolean;
  conflicted?: boolean;
}

export interface GitSidebarBranch {
  name: string;
  current: boolean;
  remote: boolean;
  upstream?: string;
}

export interface GitSidebarStash {
  index: number;
  selector: string;
  message: string;
}

export interface GitSidebarSummary {
  isRepo: boolean;
  hasFolder: boolean;
  branch: string;
  detached: boolean;
  ahead: number;
  behind: number;
  dirtyCount: number;
  changes: GitSidebarChange[];
  staged: GitSidebarChange[];
  unstaged: GitSidebarChange[];
  conflicts: GitSidebarChange[];
  commits: Array<{ shortSha: string; subject: string }>;
  branches: GitSidebarBranch[];
  tags: string[];
  stashes: GitSidebarStash[];
}

export class GitSidebarItem extends vscode.TreeItem {
  public readonly children?: GitSidebarItem[];
  public filePath?: string;
  public staged?: boolean;
  public conflicted?: boolean;
  public branchName?: string;
  public stashIndex?: number;
  public stashSelector?: string;
  public refKey?: string;

  constructor(
    label: string,
    collapsibleState: vscode.TreeItemCollapsibleState,
    options: {
      description?: string;
      tooltip?: string;
      icon?: vscode.ThemeIcon;
      command?: vscode.Command;
      children?: GitSidebarItem[];
      contextValue?: string;
      id?: string;
      filePath?: string;
      staged?: boolean;
      conflicted?: boolean;
      branchName?: string;
      stashIndex?: number;
      stashSelector?: string;
      refKey?: string;
    } = {}
  ) {
    super(label, collapsibleState);
    this.description = options.description;
    this.tooltip = options.tooltip ?? label;
    this.iconPath = options.icon;
    this.command = options.command;
    this.children = options.children;
    this.contextValue = options.contextValue;
    if (options.id) this.id = options.id;
    this.filePath = options.filePath;
    this.staged = options.staged;
    this.conflicted = options.conflicted;
    this.branchName = options.branchName;
    this.stashIndex = options.stashIndex;
    this.stashSelector = options.stashSelector;
    this.refKey = options.refKey;
  }
}

export function resolveActiveWorkspaceCwd(): string | null {
  const activeUri = vscode.window.activeTextEditor?.document.uri;
  if (activeUri) {
    const folder = vscode.workspace.getWorkspaceFolder(activeUri);
    if (folder) return folder.uri.fsPath;
  }
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? null;
}

export function parsePorcelainSummary(raw: string): {
  branch: string;
  detached: boolean;
  ahead: number;
  behind: number;
  changes: GitSidebarChange[];
} {
  let branch = '';
  let detached = false;
  let ahead = 0;
  let behind = 0;
  const changes: GitSidebarChange[] = [];

  for (const line of raw.split(/\r?\n/)) {
    if (!line) continue;
    if (line.startsWith('# branch.head ')) {
      const head = line.slice('# branch.head '.length).trim();
      if (head === '(detached)') detached = true;
      else if (head !== '(initial)') branch = head;
      else branch = 'main';
      continue;
    }
    if (line.startsWith('# branch.ab ')) {
      const match = /\+(\d+)\s+-(\d+)/.exec(line);
      if (match) {
        ahead = Number.parseInt(match[1], 10) || 0;
        behind = Number.parseInt(match[2], 10) || 0;
      }
      continue;
    }
    if (line.startsWith('1 ') || line.startsWith('2 ')) {
      const parts = line.split(' ');
      const xy = parts[1] ?? '..';
      const staged = xy[0] !== '.';
      const unstaged = xy[1] !== '.';
      const status = staged ? xy[0] : unstaged ? xy[1] : 'M';
      const rawPath = line.startsWith('2 ')
        ? parts.slice(9).join(' ').split('\t')[0]
        : parts.slice(8).join(' ');
      const filePath = rawPath?.trim();
      if (filePath) changes.push({ status, path: filePath, staged, unstaged });
      continue;
    }
    if (line.startsWith('u ')) {
      const parts = line.split(' ');
      const xy = parts[1] ?? 'UU';
      const filePath = parts.slice(10).join(' ').trim();
      if (filePath) {
        changes.push({ status: xy, path: filePath, staged: false, unstaged: false, conflicted: true });
      }
      continue;
    }
    if (line.startsWith('? ')) {
      const filePath = line.slice(2).trim();
      if (filePath) changes.push({ status: '?', path: filePath, staged: false, unstaged: true });
    }
  }

  return { branch, detached, ahead, behind, changes };
}

function emptySummary(hasFolder: boolean): GitSidebarSummary {
  return {
    isRepo: false,
    hasFolder,
    branch: '',
    detached: false,
    ahead: 0,
    behind: 0,
    dirtyCount: 0,
    changes: [],
    staged: [],
    unstaged: [],
    conflicts: [],
    commits: [],
    branches: [],
    tags: [],
    stashes: []
  };
}

export class GitSidebarProvider implements vscode.TreeDataProvider<GitSidebarItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<GitSidebarItem | undefined | void>();
  public readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
  private cachedSummary: GitSidebarSummary | null = null;

  public refresh(): void {
    this.cachedSummary = null;
    this._onDidChangeTreeData.fire();
  }

  public async getStatusSummary(): Promise<GitSidebarSummary> {
    const cwd = resolveActiveWorkspaceCwd();
    if (!cwd) return emptySummary(false);

    const repoCheck = await runHostGit({
      cwd,
      args: ['rev-parse', '--is-inside-work-tree'],
      optionalLocks: true
    });
    if (repoCheck.exitCode !== 0 || repoCheck.stdout.trim() !== 'true') {
      return emptySummary(true);
    }

    const [statusRes, logRes, branchRes, tagRes, stashRes] = await Promise.all([
      runHostGit({
        cwd,
        args: ['status', '--porcelain=v2', '--branch'],
        optionalLocks: true
      }),
      runHostGit({
        cwd,
        args: ['log', '--topo-order', '-n', '12', '--format=%h%x1f%s'],
        optionalLocks: true
      }),
      runHostGit({
        cwd,
        args: ['branch', '-a', '--format=%(refname)%x1f%(HEAD)%x1f%(upstream:short)'],
        optionalLocks: true
      }),
      runHostGit({
        cwd,
        args: ['tag', '--list', '--sort=-creatordate'],
        optionalLocks: true
      }),
      runHostGit({
        cwd,
        args: ['stash', 'list', '--format=%gd%x1f%gs'],
        optionalLocks: true
      })
    ]);

    const parsed = parsePorcelainSummary(statusRes.stdout);
    const commits: Array<{ shortSha: string; subject: string }> = [];
    if (logRes.exitCode === 0) {
      for (const line of logRes.stdout.split(/\r?\n/).filter(Boolean)) {
        const [shortSha, ...rest] = line.split('\x1f');
        if (shortSha) commits.push({ shortSha, subject: rest.join('\x1f') || '(no subject)' });
      }
    }

    const branches: GitSidebarBranch[] = [];
    if (branchRes.exitCode === 0) {
      for (const line of branchRes.stdout.split(/\r?\n/).filter(Boolean)) {
        const [refName, head, upstream] = line.split('\x1f');
        if (!refName) continue;
        const remote = refName.startsWith('refs/remotes/');
        const prefix = remote ? 'refs/remotes/' : 'refs/heads/';
        if (!remote && !refName.startsWith('refs/heads/')) continue;
        const name = refName.slice(prefix.length);
        if (!name || (remote && name.endsWith('/HEAD'))) continue;
        branches.push({
          name,
          current: head?.trim() === '*',
          remote,
          upstream: upstream?.trim() || undefined
        });
      }
    }

    const tags =
      tagRes.exitCode === 0
        ? tagRes.stdout
            .split(/\r?\n/)
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 40)
        : [];

    const stashes: GitSidebarStash[] = [];
    if (stashRes.exitCode === 0) {
      for (const line of stashRes.stdout.split(/\r?\n/).filter(Boolean)) {
        const [selector, ...rest] = line.split('\x1f');
        const match = /stash@\{(\d+)\}/.exec(selector || '');
        if (!match) continue;
        stashes.push({
          index: Number.parseInt(match[1], 10),
          selector: selector.trim(),
          message: rest.join('\x1f') || selector.trim()
        });
      }
    }

    const conflicts = parsed.changes.filter((c) => c.conflicted);
    const staged = parsed.changes.filter((c) => !c.conflicted && c.staged);
    const unstaged = parsed.changes.filter((c) => !c.conflicted && c.unstaged);

    const summary: GitSidebarSummary = {
      isRepo: true,
      hasFolder: true,
      branch: parsed.branch,
      detached: parsed.detached,
      ahead: parsed.ahead,
      behind: parsed.behind,
      dirtyCount: parsed.changes.length,
      changes: parsed.changes,
      staged,
      unstaged,
      conflicts,
      commits,
      branches,
      tags,
      stashes
    };
    this.cachedSummary = summary;
    return summary;
  }

  public getTreeItem(element: GitSidebarItem): vscode.TreeItem {
    return element;
  }

  private buildChangeChildren(
    changes: GitSidebarChange[],
    openChangeCmd: (filePath: string, staged: boolean) => vscode.Command,
    stagedGroup: boolean
  ): GitSidebarItem[] {
    return changes.map((ch) => {
      const norm = ch.path.replace(/\\/g, '/');
      const base = path.posix.basename(norm);
      const dir = path.posix.dirname(norm);
      const kind = ch.conflicted ? 'conflicted' : stagedGroup ? 'staged' : 'unstaged';
      const icon =
        ch.conflicted || ch.status === 'U'
          ? new vscode.ThemeIcon('warning')
          : ch.status === 'A' || ch.status === '?'
            ? new vscode.ThemeIcon('diff-added')
            : ch.status === 'D'
              ? new vscode.ThemeIcon('diff-removed')
              : new vscode.ThemeIcon('diff-modified');
      return new GitSidebarItem(base, vscode.TreeItemCollapsibleState.None, {
        id: `spectre.change.${kind}.${ch.path}`,
        description: `${ch.conflicted ? ch.status : dir === '.' ? ch.status : `${ch.status} · ${dir}`}`,
        tooltip: `${ch.conflicted ? 'Conflicted' : stagedGroup ? 'Staged' : 'Unstaged'}: ${ch.path}`,
        icon,
        contextValue: `spectreChange:${kind}`,
        command: openChangeCmd(ch.path, stagedGroup),
        filePath: ch.path,
        staged: stagedGroup,
        conflicted: Boolean(ch.conflicted)
      });
    });
  }

  public async getChildren(element?: GitSidebarItem): Promise<GitSidebarItem[]> {
    if (element) {
      return element.children ?? [];
    }

    const summary = this.cachedSummary ?? (await this.getStatusSummary());
    const openGitCmd: vscode.Command = {
      command: 'spectre.openGit',
      title: 'Open Spectre Git Workspace'
    };
    const openPreviewCmd: vscode.Command = {
      command: 'spectre.openPreview',
      title: 'Open Spectre Preview'
    };
    const showViewCmd = (view: string): vscode.Command => ({
      command: 'spectre.git.showView',
      title: 'Open in Spectre Git',
      arguments: [view]
    });
    const openChangeCmd = (filePath: string, staged: boolean): vscode.Command => ({
      command: 'spectre.git.openChange',
      title: 'Open Change in Spectre Git',
      arguments: [filePath, staged]
    });

    const items: GitSidebarItem[] = [
      new GitSidebarItem('Open Git Workspace', vscode.TreeItemCollapsibleState.None, {
        description: 'Diffs, Graph & Merge',
        tooltip: 'Open Spectre Git Workspace (Ctrl+Alt+G / Cmd+Alt+G)',
        icon: new vscode.ThemeIcon('git-branch'),
        command: openGitCmd
      }),
      new GitSidebarItem('Open Active File Preview', vscode.TreeItemCollapsibleState.None, {
        description: 'MD / DBML / OpenAPI',
        tooltip: 'Open Spectre Preview for the active file',
        icon: new vscode.ThemeIcon('eye'),
        command: openPreviewCmd
      })
    ];

    if (!summary.hasFolder) {
      items.push(
        new GitSidebarItem('No folder open', vscode.TreeItemCollapsibleState.None, {
          description: 'Open a folder to use Git',
          icon: new vscode.ThemeIcon('folder')
        })
      );
      return items;
    }

    if (!summary.isRepo) {
      items.push(
        new GitSidebarItem('Not a Git repository', vscode.TreeItemCollapsibleState.None, {
          description: 'Click to initialize or clone',
          tooltip: 'Open Spectre Git Workspace to initialize or clone a repository',
          icon: new vscode.ThemeIcon('repo-create'),
          command: openGitCmd
        })
      );
      return items;
    }

    const branchLabel = summary.detached ? 'Detached HEAD' : summary.branch || 'HEAD';
    const syncParts: string[] = [];
    if (summary.ahead > 0) syncParts.push(`↑${summary.ahead}`);
    if (summary.behind > 0) syncParts.push(`↓${summary.behind}`);
    items.push(
      new GitSidebarItem(branchLabel, vscode.TreeItemCollapsibleState.None, {
        id: 'spectre.repo.header',
        description: [
          `${summary.dirtyCount} change${summary.dirtyCount === 1 ? '' : 's'}`,
          ...syncParts
        ].join(' · '),
        tooltip: `Active branch: ${branchLabel} · ${summary.dirtyCount} changed file(s)`,
        icon: new vscode.ThemeIcon(summary.detached ? 'git-commit' : 'repo'),
        contextValue: 'spectreRepo',
        command: showViewCmd('graph')
      })
    );

    const hasChanges = summary.dirtyCount > 0;
    if (!hasChanges) {
      items.push(
        new GitSidebarItem('Working tree clean', vscode.TreeItemCollapsibleState.None, {
          icon: new vscode.ThemeIcon('check'),
          contextValue: 'spectreClean'
        })
      );
    } else {
      if (summary.conflicts.length > 0) {
        items.push(
          new GitSidebarItem(
            `Merge Conflicts (${summary.conflicts.length})`,
            vscode.TreeItemCollapsibleState.Expanded,
            {
              icon: new vscode.ThemeIcon('warning'),
              contextValue: 'spectreGroup:conflicts',
              children: this.buildChangeChildren(summary.conflicts, openChangeCmd, false)
            }
          )
        );
      }
      if (summary.staged.length > 0) {
        items.push(
          new GitSidebarItem(
            `Staged Changes (${summary.staged.length})`,
            vscode.TreeItemCollapsibleState.Expanded,
            {
              icon: new vscode.ThemeIcon('diff'),
              contextValue: 'spectreGroup:staged',
              children: this.buildChangeChildren(summary.staged, openChangeCmd, true)
            }
          )
        );
      }
      if (summary.unstaged.length > 0) {
        items.push(
          new GitSidebarItem(
            `Changes (${summary.unstaged.length})`,
            vscode.TreeItemCollapsibleState.Expanded,
            {
              icon: new vscode.ThemeIcon('diff-modified'),
              contextValue: 'spectreGroup:unstaged',
              children: this.buildChangeChildren(summary.unstaged, openChangeCmd, false)
            }
          )
        );
      }
    }

    const commitChildren: GitSidebarItem[] = [
      new GitSidebarItem('Open Commit Graph', vscode.TreeItemCollapsibleState.None, {
        description: 'History, compare & review',
        icon: new vscode.ThemeIcon('graph'),
        command: showViewCmd('graph')
      }),
      ...summary.commits.map(
        (c) =>
          new GitSidebarItem(c.subject, vscode.TreeItemCollapsibleState.None, {
            id: `spectre.commit.${c.shortSha}`,
            description: c.shortSha,
            tooltip: `${c.shortSha} ${c.subject}`,
            icon: new vscode.ThemeIcon('git-commit'),
            contextValue: 'spectreCommit',
            command: {
              command: 'spectre.git.revealCommit',
              title: 'Reveal Commit in Spectre Git',
              arguments: [c.shortSha]
            }
          })
      )
    ];
    items.push(
      new GitSidebarItem('Recent Commits', vscode.TreeItemCollapsibleState.Expanded, {
        icon: new vscode.ThemeIcon('history'),
        contextValue: 'spectreGroup:commits',
        children: commitChildren
      })
    );

    const localBranches = summary.branches.filter((b) => !b.remote);
    if (localBranches.length > 0) {
      items.push(
        new GitSidebarItem(
          `Branches (${localBranches.length})`,
          vscode.TreeItemCollapsibleState.Collapsed,
          {
            icon: new vscode.ThemeIcon('git-branch'),
            contextValue: 'spectreGroup:branches',
            children: localBranches.map(
              (b) =>
                new GitSidebarItem(b.name, vscode.TreeItemCollapsibleState.None, {
                  id: `spectre.branch.${b.name}`,
                  description: b.current ? 'current' : b.upstream || '',
                  tooltip: b.current
                    ? `${b.name} · Current branch`
                    : `${b.name} · Click to checkout · Right-click for actions`,
                  icon: new vscode.ThemeIcon(b.current ? 'check' : 'git-branch'),
                  contextValue: b.current ? 'spectreBranch:current' : 'spectreBranch',
                  branchName: b.name,
                  command: {
                    command: 'spectre.git.checkoutBranch',
                    title: 'Checkout Branch',
                    arguments: [b.name, b.current]
                  }
                })
            )
          }
        )
      );
    }

    const remoteBranches = summary.branches.filter((b) => b.remote);
    if (remoteBranches.length > 0) {
      items.push(
        new GitSidebarItem(
          `Remotes (${remoteBranches.length})`,
          vscode.TreeItemCollapsibleState.Collapsed,
          {
            icon: new vscode.ThemeIcon('cloud'),
            contextValue: 'spectreGroup:remotes',
            children: remoteBranches.map(
              (b) =>
                new GitSidebarItem(b.name, vscode.TreeItemCollapsibleState.None, {
                  id: `spectre.remote.${b.name}`,
                  tooltip: `${b.name} · Remote branch`,
                  icon: new vscode.ThemeIcon('git-branch'),
                  contextValue: 'spectreRemote',
                  branchName: b.name,
                  command: {
                    command: 'spectre.git.checkoutBranch',
                    title: 'Checkout Remote Branch',
                    arguments: [b.name, false]
                  }
                })
            )
          }
        )
      );
    }

    if (summary.tags.length > 0) {
      items.push(
        new GitSidebarItem(
          `Tags (${summary.tags.length})`,
          vscode.TreeItemCollapsibleState.Collapsed,
          {
            icon: new vscode.ThemeIcon('tag'),
            contextValue: 'spectreGroup:tags',
            children: summary.tags.map(
              (tag) =>
                new GitSidebarItem(tag, vscode.TreeItemCollapsibleState.None, {
                  id: `spectre.tag.${tag}`,
                  tooltip: `${tag} · Click to filter commits`,
                  icon: new vscode.ThemeIcon('tag'),
                  contextValue: 'spectreTag',
                  refKey: `tag:${tag}`,
                  command: {
                    command: 'spectre.git.filterRef',
                    title: 'Filter Commits by Tag',
                    arguments: [`tag:${tag}`]
                  }
                })
            )
          }
        )
      );
    }

    if (summary.stashes.length > 0) {
      items.push(
        new GitSidebarItem(
          `Stashes (${summary.stashes.length})`,
          vscode.TreeItemCollapsibleState.Collapsed,
          {
            icon: new vscode.ThemeIcon('archive'),
            contextValue: 'spectreGroup:stashes',
            children: summary.stashes.map(
              (st) =>
                new GitSidebarItem(st.message, vscode.TreeItemCollapsibleState.None, {
                  id: `spectre.stash.${st.index}`,
                  description: st.selector,
                  tooltip: `${st.selector} · ${st.message}`,
                  icon: new vscode.ThemeIcon('archive'),
                  contextValue: 'spectreStash',
                  command: showViewCmd('stashes'),
                  stashIndex: st.index,
                  stashSelector: st.selector
                })
            )
          }
        )
      );
    }

    return items;
  }
}
