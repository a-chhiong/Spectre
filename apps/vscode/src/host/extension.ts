import * as vscode from 'vscode';
import { GitPanel } from './gitPanel';
import { runHostGit } from './gitRunner';
import { GitSidebarItem, GitSidebarProvider, resolveActiveWorkspaceCwd } from './gitSidebarView';
import { PreviewPanel } from './previewPanel';
import { SpectreEditorProvider } from './spectreEditorProvider';
import { UpdateNotice } from './updateNotice';

export function activate(context: vscode.ExtensionContext): void {
  const gitSidebar = new GitSidebarProvider();
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 95);
  statusBarItem.command = 'spectre.openGit';
  statusBarItem.tooltip = 'Open Spectre Git Workspace (Ctrl+Alt+G / Cmd+Alt+G)';

  let refreshTimer: ReturnType<typeof setTimeout> | undefined;

  const updateStatusAndSidebar = async (notifyPanel: boolean): Promise<void> => {
    gitSidebar.refresh();
    if (notifyPanel) {
      GitPanel.notifyRefresh();
    }
    if (!vscode.workspace.workspaceFolders?.length) {
      statusBarItem.hide();
      return;
    }
    try {
      const summary = await gitSidebar.getStatusSummary();
      if (!summary.hasFolder) {
        statusBarItem.hide();
        return;
      }
      if (!summary.isRepo) {
        statusBarItem.text = '$(git-branch) Spectre Git';
      } else {
        const label = summary.detached ? 'detached' : summary.branch || 'HEAD';
        const dirty = summary.dirtyCount > 0 ? ` \u2022${summary.dirtyCount}` : '';
        statusBarItem.text = `$(git-branch) ${label}${dirty}`;
      }
      statusBarItem.show();
    } catch {
      statusBarItem.text = '$(git-branch) Spectre Git';
      statusBarItem.show();
    }
  };

  const scheduleRefresh = (notifyPanel: boolean): void => {
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = undefined;
      void updateStatusAndSidebar(notifyPanel);
    }, 300);
  };

  const openGitWith = (message?: Record<string, unknown>): GitPanel | undefined => {
    const panel = GitPanel.createOrShow(context.extensionUri);
    if (panel && message) panel.post(message);
    return panel;
  };

  const runGitMutation = async (args: string[], label: string): Promise<boolean> => {
    const cwd = resolveActiveWorkspaceCwd();
    if (!cwd) {
      void vscode.window.showWarningMessage('Open a folder in VS Code first.');
      return false;
    }
    const res = await runHostGit({ cwd, args, optionalLocks: false });
    if (res.exitCode !== 0) {
      const detail = (res.stderr || res.stdout || 'Git command failed.').trim();
      void vscode.window.showErrorMessage(`${label}: ${detail}`);
      return false;
    }
    await updateStatusAndSidebar(true);
    return true;
  };

  const itemArg = (arg: unknown): GitSidebarItem | undefined =>
    arg instanceof GitSidebarItem ? arg : undefined;

  GitPanel.setMutationListener(() => scheduleRefresh(false));

  const updateNotice = new UpdateNotice(context);
  updateNotice.start();

  context.subscriptions.push(
    statusBarItem,
    updateNotice,
    vscode.commands.registerCommand('spectre.checkForUpdates', async () => {
      await updateNotice.check({ manual: true });
    }),
    vscode.commands.registerCommand('spectre.openReleasePage', async () => {
      await updateNotice.openReleasePage();
    }),
    {
      dispose: () => {
        if (refreshTimer) clearTimeout(refreshTimer);
        GitPanel.setMutationListener(undefined);
      }
    },
    vscode.window.registerTreeDataProvider('spectre.gitSidebar', gitSidebar),
    vscode.commands.registerCommand('spectre.openPreview', async (resourceUri?: vscode.Uri) => {
      await PreviewPanel.createOrShow(context.extensionUri, resourceUri);
    }),
    vscode.commands.registerCommand('spectre.openGit', () => {
      openGitWith();
    }),
    vscode.commands.registerCommand('spectre.refreshGitSidebar', () => {
      void updateStatusAndSidebar(true);
    }),
    vscode.commands.registerCommand('spectre.git.showView', (view?: string) => {
      if (typeof view === 'string' && view) {
        openGitWith({ type: 'git-select-view', view });
      } else {
        openGitWith();
      }
    }),
    vscode.commands.registerCommand(
      'spectre.git.openChange',
      (target?: unknown, stagedArg?: boolean) => {
        const item = itemArg(target);
        const filePath = item?.filePath ?? (typeof target === 'string' ? target : '');
        if (!filePath) return;
        const staged = item?.staged ?? Boolean(stagedArg);
        openGitWith({ type: 'git-select-file', path: filePath, staged, view: 'changes' });
      }
    ),
    vscode.commands.registerCommand('spectre.git.revealCommit', (shaArg?: unknown) => {
      const item = itemArg(shaArg);
      const sha = item?.description ?? (typeof shaArg === 'string' ? shaArg : '');
      if (!sha) return;
      openGitWith({ type: 'git-select-commit', sha });
    }),
    vscode.commands.registerCommand('spectre.git.filterRef', (target?: unknown, keyArg?: string) => {
      const item = itemArg(target);
      const key = item?.refKey ?? (typeof target === 'string' ? target : keyArg);
      if (!key) return;
      openGitWith({ type: 'git-filter', key });
    }),
    vscode.commands.registerCommand('spectre.git.stageFile', async (target?: unknown) => {
      const item = itemArg(target);
      const filePath = item?.filePath ?? (typeof target === 'string' ? target : '');
      if (!filePath) return;
      await runGitMutation(['add', '--', filePath], 'Stage file');
    }),
    vscode.commands.registerCommand('spectre.git.unstageFile', async (target?: unknown) => {
      const item = itemArg(target);
      const filePath = item?.filePath ?? (typeof target === 'string' ? target : '');
      if (!filePath) return;
      await runGitMutation(['reset', '-q', 'HEAD', '--', filePath], 'Unstage file');
    }),
    vscode.commands.registerCommand('spectre.git.stageAll', async () => {
      await runGitMutation(['add', '-A'], 'Stage all changes');
    }),
    vscode.commands.registerCommand('spectre.git.unstageAll', async () => {
      await runGitMutation(['reset', '-q', 'HEAD', '--', '.'], 'Unstage all changes');
    }),
    vscode.commands.registerCommand('spectre.git.discardFile', async (target?: unknown) => {
      const item = itemArg(target);
      const filePath = item?.filePath ?? (typeof target === 'string' ? target : '');
      if (!filePath) return;
      const choice = await vscode.window.showWarningMessage(
        `Discard changes in ${filePath}? This cannot be undone.`,
        { modal: true },
        'Discard'
      );
      if (choice !== 'Discard') return;
      if (item?.staged) {
        await runGitMutation(['restore', '--staged', '--', filePath], 'Discard staged changes');
      } else {
        const ok = await runGitMutation(['restore', '--', filePath], 'Discard changes');
        if (!ok) {
          await runGitMutation(['clean', '-fd', '--', filePath], 'Remove untracked file');
        }
      }
    }),
    vscode.commands.registerCommand(
      'spectre.git.checkoutBranch',
      async (nameArg?: unknown, currentArg?: boolean) => {
        const item = itemArg(nameArg);
        const name = item?.branchName ?? (typeof nameArg === 'string' ? nameArg : '');
        if (!name || currentArg === true || item?.contextValue === 'spectreBranch:current') return;
        if (item?.contextValue === 'spectreRemote') {
          await runGitMutation(['switch', '--track', name], `Checkout ${name}`);
        } else {
          await runGitMutation(['checkout', name], `Checkout ${name}`);
        }
      }
    ),
    vscode.commands.registerCommand('spectre.git.filterBranch', (target?: unknown) => {
      const item = itemArg(target);
      const name = item?.branchName ?? (typeof target === 'string' ? target : '');
      if (!name) return;
      openGitWith({ type: 'git-filter', key: `branch:${name}` });
    }),
    vscode.commands.registerCommand('spectre.git.createBranch', async () => {
      const name = await vscode.window.showInputBox({
        prompt: 'New branch name',
        placeHolder: 'feature/my-branch'
      });
      if (!name?.trim()) return;
      await runGitMutation(['switch', '-c', name.trim()], 'Create branch');
    }),
    vscode.commands.registerCommand('spectre.git.deleteBranch', async (target?: unknown) => {
      const item = itemArg(target);
      const name = item?.branchName ?? (typeof target === 'string' ? target : '');
      if (!name) return;
      const choice = await vscode.window.showWarningMessage(
        `Delete branch ${name}?`,
        { modal: true },
        'Delete'
      );
      if (choice !== 'Delete') return;
      await runGitMutation(['branch', '-d', name], 'Delete branch');
    }),
    vscode.commands.registerCommand('spectre.git.deleteTag', async (target?: unknown) => {
      const item = itemArg(target);
      const name = (item?.refKey || '').replace(/^tag:/, '') || (typeof target === 'string' ? target : '');
      if (!name) return;
      const choice = await vscode.window.showWarningMessage(
        `Delete tag ${name}?`,
        { modal: true },
        'Delete'
      );
      if (choice !== 'Delete') return;
      await runGitMutation(['tag', '-d', name], 'Delete tag');
    }),
    vscode.commands.registerCommand('spectre.git.stashSave', async () => {
      const message = await vscode.window.showInputBox({
        prompt: 'Stash message',
        placeHolder: 'WIP changes'
      });
      if (message === undefined) return;
      await runGitMutation(
        message.trim() ? ['stash', 'push', '-u', '-m', message.trim()] : ['stash', 'push', '-u'],
        'Save stash'
      );
    }),
    vscode.commands.registerCommand('spectre.git.stashApply', async (target?: unknown) => {
      const item = itemArg(target);
      const selector = item?.stashSelector ?? 'stash@{0}';
      await runGitMutation(['stash', 'apply', selector], 'Apply stash');
    }),
    vscode.commands.registerCommand('spectre.git.stashPop', async (target?: unknown) => {
      const item = itemArg(target);
      const selector = item?.stashSelector ?? 'stash@{0}';
      await runGitMutation(['stash', 'pop', selector], 'Pop stash');
    }),
    vscode.commands.registerCommand('spectre.git.stashDrop', async (target?: unknown) => {
      const item = itemArg(target);
      const selector = item?.stashSelector ?? 'stash@{0}';
      const choice = await vscode.window.showWarningMessage(
        `Drop ${selector}? This cannot be undone.`,
        { modal: true },
        'Drop'
      );
      if (choice !== 'Drop') return;
      await runGitMutation(['stash', 'drop', selector], 'Drop stash');
    }),
    vscode.workspace.onDidSaveTextDocument(() => scheduleRefresh(true)),
    vscode.workspace.onDidChangeWorkspaceFolders(() => scheduleRefresh(true)),
    vscode.window.onDidChangeActiveTextEditor(() => scheduleRefresh(false)),
    vscode.window.registerCustomEditorProvider(
      SpectreEditorProvider.viewType,
      new SpectreEditorProvider(context.extensionUri),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: true
      }
    )
  );

  void updateStatusAndSidebar(false);
}

export function deactivate(): void {
  PreviewPanel.current?.dispose();
  GitPanel.current?.dispose();
}
