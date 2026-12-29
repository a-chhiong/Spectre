import * as vscode from 'vscode';
import { runHostGit } from './gitRunner';

export interface WorkspaceGitSummary {
  hasFolder: boolean;
  isRepo: boolean;
  branch: string;
  detached: boolean;
  ahead: number;
  behind: number;
  dirtyCount: number;
}

export function resolveActiveWorkspaceCwd(): string | null {
  const activeUri = vscode.window.activeTextEditor?.document.uri;
  if (activeUri) {
    const folder = vscode.workspace.getWorkspaceFolder(activeUri);
    if (folder) return folder.uri.fsPath;
  }
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? null;
}

export function parseWorkspaceGitStatus(raw: string): {
  branch: string;
  detached: boolean;
  ahead: number;
  behind: number;
  dirtyCount: number;
} {
  let branch = '';
  let detached = false;
  let ahead = 0;
  let behind = 0;
  let dirtyCount = 0;

  for (const line of raw.split(/\r?\n/)) {
    if (!line) continue;
    if (line.startsWith('# branch.head ')) {
      const head = line.slice('# branch.head '.length).trim();
      if (head === '(detached)') {
        detached = true;
      } else if (head === '(initial)') {
        branch = 'main';
      } else {
        branch = head;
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
    if (
      line.startsWith('1 ') ||
      line.startsWith('2 ') ||
      line.startsWith('u ') ||
      line.startsWith('? ')
    ) {
      dirtyCount += 1;
    }
  }

  return { branch, detached, ahead, behind, dirtyCount };
}

export async function getWorkspaceGitSummary(): Promise<WorkspaceGitSummary> {
  const cwd = resolveActiveWorkspaceCwd();
  if (!cwd) {
    return {
      hasFolder: false,
      isRepo: false,
      branch: '',
      detached: false,
      ahead: 0,
      behind: 0,
      dirtyCount: 0
    };
  }

  const repoCheck = await runHostGit({
    cwd,
    args: ['rev-parse', '--is-inside-work-tree'],
    optionalLocks: true
  });
  if (repoCheck.exitCode !== 0 || repoCheck.stdout.trim() !== 'true') {
    return {
      hasFolder: true,
      isRepo: false,
      branch: '',
      detached: false,
      ahead: 0,
      behind: 0,
      dirtyCount: 0
    };
  }

  const statusRes = await runHostGit({
    cwd,
    args: ['status', '--porcelain=v2', '--branch'],
    optionalLocks: true
  });
  const parsed = parseWorkspaceGitStatus(statusRes.stdout);
  return {
    hasFolder: true,
    isRepo: true,
    ...parsed
  };
}
