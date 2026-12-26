import * as vscode from 'vscode';
import { GitPanel } from './gitPanel';
import { PreviewPanel } from './previewPanel';
import { SpectreEditorProvider } from './spectreEditorProvider';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('spectre.openPreview', async (resourceUri?: vscode.Uri) => {
      await PreviewPanel.createOrShow(context.extensionUri, resourceUri);
    }),
    vscode.commands.registerCommand('spectre.openGit', () => {
      GitPanel.createOrShow(context.extensionUri);
    }),
    vscode.window.registerCustomEditorProvider(
      SpectreEditorProvider.viewType,
      new SpectreEditorProvider(context.extensionUri),
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: true
      }
    )
  );
}

export function deactivate(): void {
  PreviewPanel.current?.dispose();
  GitPanel.current?.dispose();
}
