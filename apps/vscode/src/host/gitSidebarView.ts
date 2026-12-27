import * as path from 'node:path';
import * as vscode from 'vscode';
import { runHostGit } from './gitRunner';

export interface GitSidebarSummary {
  isRepo: boolean;
  hasFolder: boolean;
  branch: string;
  detached: boolean;
  ahead: number;
  behind: number;
  dirtyCount: number;
  changes: Array<{ status: string; path: string }>;
  commits: Array<{ shortSha: string; subject: string }>;
}

export class GitSidebarItem extends vscode.TreeItem {
  public readonly children?: GitSidebarItem[];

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
    } = {}
  ) {
    super(label, collapsibleState);
    this.description = options.description;
    this.tooltip = options.tooltip ?? label;
    this.iconPath = options.icon;
    this.command = options.command;
    this.children = options.children;
    this.contextValue = options.contextValue;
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

function parsePorcelainSummary(raw: string): {
  branch: string;
  detached: boolean;
  ahead: number;
  behind: number;
  changes: Array<{ status: string; path: string }>;
} {
  let branch = '';
  let detached = false;
  let ahead = 0;
  let behind = 0;
  const changes: Array<{ status: string; path: string }> = [];

  for (const line of raw.split(/\r?\n/)) {
    if (!line) continue;
    if (line.startsWith('# branch.head ')) {
      const head = line.slice('# branch.head '.length).trim();
      if (head === '(detached)') {
        detached = true;
      } else if (head !== '(initial)') {
        branch = head;
      } else {
        branch = 'main';
      }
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
      const xy = parts[1] ?? '??';
      const status = xy[0] !== '.' ? xy[0] : xy[1] !== '.' ? xy[1] : 'M';
      const filePath = line.startsWith('2 ')
        ? parts.slice(9).join(' ').split('\t')[0]
        : parts.slice(8).join(' ');
      if (filePath) changes.push({ status, path: filePath });
      continue;
    }
    if (line.startsWith('u ')) {
      const parts = line.split(' ');
      const filePath = parts.slice(10).join(' ');
      if (filePath) changes.push({ status: 'U', path: filePath });
      continue;
    }
    if (line.startsWith('? ')) {
      const filePath = line.slice(2).trim();
      if (filePath) changes.push({ status: '?', path: filePath });
    }
  }

  return { branch, detached, ahead, behind, changes };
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
    if (!cwd) {
      return {
        isRepo: false,
        hasFolder: false,
        branch: '',
        detached: false,
        ahead: 0,
        behind: 0,
        dirtyCount: 0,
        changes: [],
        commits: []
      };
    }

    const repoCheck = await runHostGit({
      cwd,
      args: ['rev-parse', '--is-inside-work-tree'],
      optionalLocks: true
    });
    if (repoCheck.exitCode !== 0 || repoCheck.stdout.trim() !== 'true') {
      return {
        isRepo: false,
        hasFolder: true,
        branch: '',
        detached: false,
        ahead: 0,
        behind: 0,
        dirtyCount: 0,
        changes: [],
        commits: []
      };
    }

    const [statusRes, logRes] = await Promise.all([
      runHostGit({
        cwd,
        args: ['status', '--porcelain=v2', '--branch'],
        optionalLocks: true
      }),
      runHostGit({
        cwd,
        args: ['log', '--topo-order', '-n', '5', '--format=%h%x1f%s'],
        optionalLocks: true
      })
    ]);

    const parsed = parsePorcelainSummary(statusRes.stdout);
    const commits: Array<{ shortSha: string; subject: string }> = [];
    if (logRes.exitCode === 0) {
      for (const line of logRes.stdout.split(/\r?\n/).filter(Boolean)) {
        const [shortSha, ...rest] = line.split('\x1f');
        if (shortSha) {
          commits.push({ shortSha, subject: rest.join('\x1f') || '(no subject)' });
        }
      }
    }

    const summary: GitSidebarSummary = {
      isRepo: true,
      hasFolder: true,
      branch: parsed.branch,
      detached: parsed.detached,
      ahead: parsed.ahead,
      behind: parsed.behind,
      dirtyCount: parsed.changes.length,
      changes: parsed.changes,
      commits
    };
    this.cachedSummary = summary;
    return summary;
  }

  public getTreeItem(element: GitSidebarItem): vscode.TreeItem {
    return element;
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
      new GitSidebarItem('Repository', vscode.TreeItemCollapsibleState.None, {
        description: syncParts.length > 0 ? `${branchLabel}  ${syncParts.join(' ')}` : branchLabel,
        tooltip: `Active branch: ${branchLabel}`,
        icon: new vscode.ThemeIcon(summary.detached ? 'git-commit' : 'repo'),
        command: openGitCmd
      })
    );

    const changeChildren =
      summary.changes.length === 0
        ? [
            new GitSidebarItem('Working tree clean', vscode.TreeItemCollapsibleState.None, {
              icon: new vscode.ThemeIcon('check')
            })
          ]
        : summary.changes.slice(0, 25).map(
            (ch) =>
              new GitSidebarItem(path.posix.basename(ch.path.replace(/\\/g, '/')), vscode.TreeItemCollapsibleState.None, {
                description: `${ch.status} · ${ch.path}`,
                tooltip: `${ch.status}: ${ch.path} — click to open in Spectre Git`,
                icon: new vscode.ThemeIcon(ch.status === 'U' ? 'warning' : 'diff'),
                command: openGitCmd
              })
          );

    items.push(
      new GitSidebarItem(`Changes (${summary.dirtyCount})`, vscode.TreeItemCollapsibleState.Expanded, {
        icon: new vscode.ThemeIcon('diff-modified'),
        children: changeChildren
      })
    );

    if (summary.commits.length > 0) {
      const commitChildren = summary.commits.map(
        (c) =>
          new GitSidebarItem(c.subject, vscode.TreeItemCollapsibleState.None, {
            description: c.shortSha,
            tooltip: `${c.shortSha} ${c.subject}`,
            icon: new vscode.ThemeIcon('git-commit'),
            command: openGitCmd
          })
      );
      items.push(
        new GitSidebarItem('Recent Commits', vscode.TreeItemCollapsibleState.Expanded, {
          icon: new vscode.ThemeIcon('history'),
          children: commitChildren
        })
      );
    }

    return items;
  }
}
