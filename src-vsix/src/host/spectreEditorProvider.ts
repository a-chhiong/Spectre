import * as vscode from 'vscode';
import { getWebviewLocalResourceRoots, PreviewSession } from './previewSession';

export class SpectreEditorProvider implements vscode.CustomTextEditorProvider {
  public static readonly viewType = 'spectre.preview.editor';

  constructor(private readonly extensionUri: vscode.Uri) {}

  public resolveCustomTextEditor(
    document: vscode.TextDocument,
    webviewPanel: vscode.WebviewPanel,
    _token: vscode.CancellationToken
  ): void {
    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: getWebviewLocalResourceRoots(this.extensionUri, document)
    };
    const session = new PreviewSession({
      webview: webviewPanel.webview,
      extensionUri: this.extensionUri,
      initialDocument: document,
      followActiveEditor: false
    });
    webviewPanel.onDidDispose(() => session.dispose());
  }
}
