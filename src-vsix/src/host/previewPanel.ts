import * as vscode from 'vscode';
import { getWebviewLocalResourceRoots, PreviewSession } from './previewSession';
import { isSupportedDocument, resolveActiveDocument } from './utils';

export class PreviewPanel {
  public static current: PreviewPanel | undefined;
  private static readonly viewType = 'spectre.preview';

  private readonly panel: vscode.WebviewPanel;
  private readonly session: PreviewSession;
  private readonly panelDisposables: vscode.Disposable[] = [];
  private disposed = false;

  public static async createOrShow(
    extensionUri: vscode.Uri,
    resourceUri?: vscode.Uri
  ): Promise<void> {
    const resolvedDocument = await resolveActiveDocument(resourceUri);
    const activeEditor = vscode.window.activeTextEditor;
    if (PreviewPanel.current) {
      const column = activeEditor?.viewColumn ?? vscode.ViewColumn.Beside;
      PreviewPanel.current.panel.reveal(column, true);
      await PreviewPanel.current.session.showActiveDocument(resolvedDocument);
      return;
    }

    const initialDocument =
      resolvedDocument && isSupportedDocument(resolvedDocument)
        ? resolvedDocument
        : activeEditor && isSupportedDocument(activeEditor.document)
          ? activeEditor.document
          : undefined;
    const panel = vscode.window.createWebviewPanel(
      PreviewPanel.viewType,
      'Spectre Preview',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        localResourceRoots: getWebviewLocalResourceRoots(extensionUri, initialDocument),
        retainContextWhenHidden: true
      }
    );

    PreviewPanel.current = new PreviewPanel(panel, extensionUri, initialDocument);
  }

  private constructor(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    initialDocument?: vscode.TextDocument
  ) {
    this.panel = panel;
    this.session = new PreviewSession({
      webview: panel.webview,
      extensionUri,
      initialDocument,
      followActiveEditor: true
    });
    this.panel.onDidDispose(() => this.cleanup(false), null, this.panelDisposables);
  }

  public dispose(): void {
    this.cleanup(true);
  }

  private cleanup(disposePanel: boolean): void {
    if (this.disposed) return;
    this.disposed = true;
    if (PreviewPanel.current === this) PreviewPanel.current = undefined;
    this.session.dispose();
    for (const disposable of this.panelDisposables) {
      try {
        disposable.dispose();
      } catch {
        // ignore disposal errors
      }
    }
    this.panelDisposables.length = 0;
    if (disposePanel) {
      try {
        this.panel.dispose();
      } catch {
        // ignore
      }
    }
  }
}
