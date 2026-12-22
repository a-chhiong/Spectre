import * as path from 'path';
import * as vscode from 'vscode';
import { getSpectreSettings } from './config';
import { buildWebviewHtml } from './html';
import { rewriteMarkdownAssets } from './markdownAssets';
import {
  getErrorMessage,
  getProjectName,
  getRelativePath,
  getTheme,
  isMarkdownDocument,
  isSupportedDocument,
  resolveActiveDocument,
  toPosixPath
} from './utils';
import { WorkspaceFilesProvider } from './workspaceFiles';

export interface PreviewSessionOptions {
  webview: vscode.Webview;
  extensionUri: vscode.Uri;
  initialDocument?: vscode.TextDocument;
  followActiveEditor: boolean;
}

interface WebviewMessage {
  type?: string;
  [key: string]: unknown;
}

interface ActiveFilePayload {
  projectKey: string;
  path: string;
  content: string;
  type: 'file';
}

interface WorkspaceResult {
  files: { projectKey: string; path: string; content: string; type: 'file' | 'dir' }[];
  truncated: boolean;
}

export function getWebviewLocalResourceRoots(
  extensionUri: vscode.Uri,
  initialDocument?: vscode.TextDocument
): vscode.Uri[] {
  const roots: vscode.Uri[] = [
    vscode.Uri.joinPath(extensionUri, 'dist', 'webview'),
    vscode.Uri.joinPath(extensionUri, 'media'),
    ...(vscode.workspace.workspaceFolders || []).map((folder) => folder.uri)
  ];
  if (initialDocument && initialDocument.uri.scheme === 'file') {
    roots.push(vscode.Uri.file(path.dirname(initialDocument.uri.fsPath)));
  }
  return roots;
}

export class PreviewSession {
  private readonly webview: vscode.Webview;
  private readonly followActiveEditor: boolean;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly workspaceFiles = new WorkspaceFilesProvider();
  private webviewReady = false;
  private pendingDocument: vscode.TextDocument | undefined;
  private pendingUnsupportedFile: string | undefined;
  private activeDocument: vscode.TextDocument | undefined;
  private disposed = false;
  private activeRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  private workspaceTimer: ReturnType<typeof setTimeout> | undefined;
  private tabFollowTimer: ReturnType<typeof setTimeout> | undefined;
  private workspaceLoadSeq = 0;
  private workspaceSentOnce = false;
  private lastPlaceholderKey = '';

  constructor(options: PreviewSessionOptions) {
    this.webview = options.webview;
    this.followActiveEditor = options.followActiveEditor;
    this.webview.html = buildWebviewHtml(this.webview, options.extensionUri, getSpectreSettings());

    if (options.initialDocument && isSupportedDocument(options.initialDocument)) {
      this.pendingDocument = options.initialDocument;
      this.activeDocument = options.initialDocument;
    }

    this.disposables.push(
      this.webview.onDidReceiveMessage(
        (message: WebviewMessage) => void this.handleMessage(message),
        null
      ),
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (!this.followActiveEditor || !editor) return;
        void this.showActiveDocument(editor.document);
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (!isSupportedDocument(event.document)) return;
        if (
          this.activeDocument &&
          event.document.uri.toString() === this.activeDocument.uri.toString()
        ) {
          this.scheduleActiveRefresh();
        } else if (this.activeDocument) {
          // Another supported document changed: it may be an include / $ref target.
          this.workspaceFiles.reset();
          this.scheduleWorkspaceFiles();
        }
      }),
      vscode.workspace.onDidOpenTextDocument((doc) => {
        if (!isSupportedDocument(doc)) return;
        this.workspaceFiles.reset();
        if (this.webviewReady) this.scheduleWorkspaceFiles();
      }),
      vscode.workspace.onDidCloseTextDocument((doc) => {
        if (!isSupportedDocument(doc)) return;
        this.workspaceFiles.reset();
        if (this.webviewReady) this.scheduleWorkspaceFiles();
      }),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (!event.affectsConfiguration('spectre')) return;
        if (event.affectsConfiguration('spectre.workspace')) {
          this.workspaceFiles.reset();
          if (this.webviewReady) this.scheduleWorkspaceFiles();
        }
        this.postConfig();
      }),
      vscode.window.onDidChangeActiveColorTheme(() => {
        this.postTheme();
      }),
      ...(this.followActiveEditor
        ? [
            vscode.window.tabGroups.onDidChangeTabs(() => {
              this.scheduleTabFollow();
            })
          ]
        : []),
      this.createWatcher()
    );
  }

  public async showActiveDocument(doc?: vscode.TextDocument): Promise<void> {
    if (!doc) {
      await this.refreshFromActiveEditor();
      return;
    }
    if (isSupportedDocument(doc)) {
      await this.pushDocument(doc);
    } else {
      this.showUnsupported(doc);
    }
  }

  public async refreshFromActiveEditor(): Promise<void> {
    const doc = await resolveActiveDocument();
    if (doc) {
      await this.showActiveDocument(doc);
    } else if (this.activeDocument) {
      await this.pushDocument(this.activeDocument);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const timer of [this.activeRefreshTimer, this.workspaceTimer, this.tabFollowTimer]) {
      if (timer) clearTimeout(timer);
    }
    this.activeRefreshTimer = undefined;
    this.workspaceTimer = undefined;
    this.tabFollowTimer = undefined;
    for (const disposable of this.disposables) {
      try {
        disposable.dispose();
      } catch {
        // ignore disposal errors
      }
    }
    this.disposables.length = 0;
  }

  private createWatcher(): vscode.Disposable {
    const watcher = vscode.workspace.createFileSystemWatcher(
      '**/*.{md,markdown,dbml,yaml,yml,json,puml,plantuml,pu,wsd,iuml,mmd,mermaid,html,htm,txt}'
    );
    const onChange = () => {
      this.workspaceFiles.reset();
      if (this.webviewReady) this.scheduleWorkspaceFiles();
    };
    watcher.onDidChange(onChange);
    watcher.onDidCreate(onChange);
    watcher.onDidDelete(onChange);
    return watcher;
  }

  private scheduleTabFollow(): void {
    if (!this.followActiveEditor) return;
    if (this.tabFollowTimer) clearTimeout(this.tabFollowTimer);
    this.tabFollowTimer = setTimeout(() => {
      this.tabFollowTimer = undefined;
      if (this.disposed) return;
      void resolveActiveDocument().then((doc) => {
        if (this.disposed || !doc) return;
        void this.showActiveDocument(doc);
      });
    }, 100);
  }

  private scheduleActiveRefresh(): void {
    if (this.activeRefreshTimer) clearTimeout(this.activeRefreshTimer);
    this.activeRefreshTimer = setTimeout(() => {
      this.activeRefreshTimer = undefined;
      if (this.disposed) return;
      const doc = this.activeDocument;
      if (doc) void this.pushDocument(doc);
    }, 70);
  }

  private scheduleWorkspaceFiles(delay = 140): void {
    if (this.disposed) return;
    if (this.workspaceTimer) clearTimeout(this.workspaceTimer);
    this.workspaceTimer = setTimeout(() => {
      this.workspaceTimer = undefined;
      void this.sendWorkspaceFilesNow();
    }, delay);
  }

  private async sendWorkspaceFilesNow(): Promise<void> {
    if (this.disposed || !this.webviewReady) return;
    const seq = ++this.workspaceLoadSeq;
    let result: WorkspaceResult;
    try {
      result = await this.workspaceFiles.getFiles(this.activeDocument);
    } catch (err) {
      console.warn('[Spectre] Failed to collect workspace files:', err);
      result = { files: [], truncated: false };
    }
    if (this.disposed || !this.webviewReady || seq !== this.workspaceLoadSeq) return;
    this.post({ type: 'workspace', files: result.files, truncated: result.truncated });
  }

  private buildActivePayload(doc: vscode.TextDocument): ActiveFilePayload {
    const rawContent = doc.getText();
    const content = isMarkdownDocument(doc)
      ? rewriteMarkdownAssets(
          rawContent,
          doc.uri,
          this.webview,
          vscode.workspace.workspaceFolders || []
        )
      : rawContent;
    return {
      projectKey: 'workspace',
      path: getRelativePath(doc.uri),
      content,
      type: 'file'
    };
  }

  private async pushDocument(doc: vscode.TextDocument): Promise<void> {
    if (this.disposed) return;
    if (!isSupportedDocument(doc)) {
      this.showUnsupported(doc);
      return;
    }
    this.activeDocument = doc;
    this.pendingUnsupportedFile = undefined;
    this.lastPlaceholderKey = '';
    if (!this.webviewReady) {
      this.pendingDocument = doc;
      return;
    }

    // Post the active document immediately (fast first paint), without waiting
    // for workspace-wide file collection.
    this.postActive(this.buildActivePayload(doc));

    if (!this.workspaceSentOnce) {
      this.workspaceSentOnce = true;
      this.scheduleWorkspaceFiles(0);
    }
  }

  private showUnsupported(doc: vscode.TextDocument): void {
    if (this.disposed) return;
    const rawName =
      doc.uri.scheme === 'file' ? doc.uri.fsPath : doc.fileName || doc.uri.path || 'file';
    const fileName = path.basename(rawName);
    const key = `unsupported:${doc.uri.toString()}`;
    this.activeDocument = undefined;
    this.pendingDocument = undefined;
    if (!this.webviewReady) {
      this.pendingUnsupportedFile = fileName;
      return;
    }
    if (this.lastPlaceholderKey === key) return;
    this.lastPlaceholderKey = key;
    this.postActive(null, fileName);
  }

  private postActive(activeFile: ActiveFilePayload | null, unsupportedFile?: string): void {
    if (this.disposed || !this.webviewReady) return;
    this.post({
      type: 'active',
      activeFile,
      unsupportedFile,
      theme: getTheme(),
      settings: getSpectreSettings(),
      projectName: getProjectName()
    });
  }

  private postConfig(): void {
    if (this.disposed || !this.webviewReady) return;
    this.post({ type: 'config', settings: getSpectreSettings() });
  }

  private postTheme(): void {
    if (this.disposed || !this.webviewReady) return;
    this.post({ type: 'theme', theme: getTheme() });
  }

  private post(message: Record<string, unknown>): void {
    if (this.disposed) return;
    void this.webview.postMessage(message);
  }

  private async handleMessage(message: WebviewMessage): Promise<void> {
    switch (message?.type) {
      case 'webview-ready': {
        this.webviewReady = true;
        const pending = this.pendingDocument;
        this.pendingDocument = undefined;
        if (pending) {
          void this.pushDocument(pending);
        } else if (this.activeDocument) {
          void this.pushDocument(this.activeDocument);
        } else if (this.pendingUnsupportedFile) {
          const fileName = this.pendingUnsupportedFile;
          this.pendingUnsupportedFile = undefined;
          this.lastPlaceholderKey = '';
          this.postActive(null, fileName);
        } else if (this.followActiveEditor) {
          const editor = vscode.window.activeTextEditor;
          if (editor) {
            void this.showActiveDocument(editor.document);
          } else {
            void resolveActiveDocument().then((doc) => {
              if (this.disposed) return;
              if (doc) void this.showActiveDocument(doc);
              else this.postActive(null);
            });
          }
        } else {
          this.postActive(null);
        }
        break;
      }
      case 'open-file': {
        await this.openFile(String(message.path || ''));
        break;
      }
      case 'open-external': {
        await this.openExternal(String(message.href || ''));
        break;
      }
      case 'save-export': {
        await this.saveExport(message);
        break;
      }
      case 'update-setting': {
        await this.updateSetting(String(message.section || ''), message.value);
        break;
      }
      case 'error': {
        console.error('[Spectre webview]', message.message);
        break;
      }
      default:
        break;
    }
  }

  private async openFile(rawPath: string): Promise<void> {
    if (!rawPath) return;
    const clean = rawPath.split('#')[0].split('?')[0];
    if (!clean) return;

    try {
      let targetUri: vscode.Uri;
      if (path.isAbsolute(clean)) {
        targetUri = vscode.Uri.file(clean);
      } else {
        const baseFolder = this.activeDocument
          ? vscode.workspace.getWorkspaceFolder(this.activeDocument.uri)
          : undefined;
        const baseUri = baseFolder?.uri ?? vscode.workspace.workspaceFolders?.[0]?.uri;
        if (!baseUri) {
          void vscode.window.showWarningMessage(
            `Spectre: Cannot resolve file "${rawPath}" without an open folder.`
          );
          return;
        }
        const segments = toPosixPath(clean)
          .replace(/^\/+/, '')
          .split('/')
          .filter(Boolean);
        targetUri = vscode.Uri.joinPath(baseUri, ...segments);
      }
      const doc = await vscode.workspace.openTextDocument(targetUri);
      await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One });
    } catch (err) {
      void vscode.window.showErrorMessage(
        `Spectre: Failed to open "${rawPath}": ${getErrorMessage(err)}`
      );
    }
  }

  private async openExternal(rawHref: string): Promise<void> {
    if (!rawHref) return;
    if (!/^(https?:|mailto:)/i.test(rawHref)) return;
    try {
      await vscode.env.openExternal(vscode.Uri.parse(rawHref));
    } catch (err) {
      console.warn('[Spectre] Failed to open external link:', rawHref, err);
    }
  }

  private getDefaultSaveDirectory(): vscode.Uri {
    if (this.activeDocument && this.activeDocument.uri.scheme === 'file') {
      // Default to the source document's directory so exported files land
      // beside the document (e.g. docs/guide.md -> docs/guide.html).
      return vscode.Uri.file(path.dirname(this.activeDocument.uri.fsPath));
    }
    const firstFolder = vscode.workspace.workspaceFolders?.[0];
    if (firstFolder) return firstFolder.uri;
    const home = process.env.USERPROFILE || process.env.HOME;
    if (home) return vscode.Uri.file(home);
    return vscode.Uri.file('.');
  }

  private async saveExport(message: WebviewMessage): Promise<void> {
    const requestId = typeof message.requestId === 'string' ? message.requestId : undefined;
    try {
      const filenameRaw = typeof message.filename === 'string' ? message.filename : '';
      const data = message.data;
      const encoding = message.encoding === 'base64' ? 'base64' : 'utf8';
      if (!filenameRaw || typeof data !== 'string') {
        throw new Error('Invalid export payload.');
      }
      const filename = path.basename(filenameRaw);
      const extension = path.extname(filename).replace(/^\./, '').toLowerCase();
      const filterMap: Record<string, { label: string; extensions: string[] }> = {
        html: { label: 'HTML', extensions: ['html', 'htm'] },
        htm: { label: 'HTML', extensions: ['html', 'htm'] },
        svg: { label: 'SVG', extensions: ['svg'] },
        png: { label: 'PNG', extensions: ['png'] },
        pdf: { label: 'PDF', extensions: ['pdf'] },
        json: { label: 'JSON', extensions: ['json'] },
        md: { label: 'Markdown', extensions: ['md', 'markdown'] }
      };
      const filter =
        filterMap[extension] ?? {
          label: extension ? `${extension.toUpperCase()} files` : 'All files',
          extensions: extension ? [extension] : ['*']
        };
      const defaultUri = vscode.Uri.joinPath(this.getDefaultSaveDirectory(), filename);
      const saveUri = await vscode.window.showSaveDialog({
        defaultUri,
        filters: { [filter.label]: filter.extensions },
        saveLabel: 'Export'
      });
      if (!saveUri) {
        this.postSaveResult(requestId, false);
        return;
      }
      const bytes =
        encoding === 'base64'
          ? new Uint8Array(Buffer.from(data, 'base64'))
          : new Uint8Array(Buffer.from(data, 'utf8'));
      await vscode.workspace.fs.writeFile(saveUri, bytes);
      void vscode.window.showInformationMessage(`Spectre: Saved to ${saveUri.fsPath}`);
      this.postSaveResult(requestId, true);
    } catch (err) {
      const errorMessage = getErrorMessage(err);
      console.error('[Spectre] Export failed:', err);
      void vscode.window.showErrorMessage(`Spectre: Export failed: ${errorMessage}`);
      this.postSaveResult(requestId, false, errorMessage);
    }
  }

  private postSaveResult(requestId: string | undefined, ok: boolean, error?: string): void {
    if (!requestId) return;
    this.post({ type: 'save-result', requestId, ok, error });
  }

  private async updateSetting(section: string, value: unknown): Promise<void> {
    if (!section) return;
    const target =
      vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0
        ? vscode.ConfigurationTarget.Workspace
        : vscode.ConfigurationTarget.Global;
    try {
      await vscode.workspace.getConfiguration('spectre').update(section, value, target);
    } catch (err) {
      console.warn(`[Spectre] Failed to update setting "spectre.${section}":`, err);
    }
  }
}
