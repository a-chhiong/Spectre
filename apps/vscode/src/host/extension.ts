import * as vscode from 'vscode';
import { GitPanel } from './gitPanel';
import { getWorkspaceGitSummary } from './gitStatus';
import { PreviewPanel } from './previewPanel';
import { SpectreEditorProvider } from './spectreEditorProvider';
import { UpdateNotice } from './updateNotice';

export function activate(context: vscode.ExtensionContext): void {
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 95);
  statusBarItem.command = 'spectre.openGit';
  statusBarItem.tooltip = 'Open Spectre Git Workspace (Ctrl+Alt+G / Cmd+Alt+G)';

  let refreshTimer: ReturnType<typeof setTimeout> | undefined;

  const updateStatus = async (notifyPanel: boolean): Promise<void> => {
    if (notifyPanel) {
      GitPanel.notifyRefresh();
    }
    if (!vscode.workspace.workspaceFolders?.length) {
      statusBarItem.hide();
      return;
    }
    try {
      const summary = await getWorkspaceGitSummary();
      if (!summary.hasFolder) {
        statusBarItem.hide();
        return;
      }
      if (!summary.isRepo) {
        statusBarItem.text = '$(git-branch) Spectre Git';
      } else {
        const label = summary.detached ? 'detached' : summary.branch || 'HEAD';
        const dirty = summary.dirtyCount > 0 ? ` • ${summary.dirtyCount}` : '';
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
      void updateStatus(notifyPanel);
    }, 300);
  };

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
    vscode.commands.registerCommand('spectre.openPreview', async (resourceUri?: vscode.Uri) => {
      await PreviewPanel.createOrShow(context.extensionUri, resourceUri);
    }),
    vscode.commands.registerCommand('spectre.openGit', () => {
      GitPanel.createOrShow(context.extensionUri, context.secrets);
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

  void updateStatus(false);
}

export function deactivate(): void {
  PreviewPanel.current?.dispose();
  GitPanel.current?.dispose();
}
