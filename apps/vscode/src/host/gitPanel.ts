import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { getSpectreSettings } from './config';
import { buildWebviewHtml } from './html';
import { openHostGitTerminal, runHostGit, validateHostGitArgs } from './gitRunner';
import { getTheme } from './utils';

interface WebviewMessage {
  type?: string;
  requestId?: string;
  args?: string[];
  stdin?: string;
  optionalLocks?: boolean;
  path?: string;
  content?: string;
  accountId?: string;
  token?: string;
}

export class GitPanel {
  public static current: GitPanel | undefined;
  private static readonly viewType = 'spectre.git';
  private static mutationListener: (() => void) | undefined;

  private readonly panel: vscode.WebviewPanel;
  private readonly cwd: string;
  private readonly secrets?: vscode.SecretStorage;
  private readonly disposables: vscode.Disposable[] = [];
  private disposed = false;

  public static setMutationListener(listener: (() => void) | undefined): void {
    GitPanel.mutationListener = listener;
  }

  public static notifyRefresh(): void {
    if (GitPanel.current && !GitPanel.current.disposed) {
      void GitPanel.current.panel.webview.postMessage({ type: 'git-refresh' });
    }
  }

  public static createOrShow(extensionUri: vscode.Uri, secrets?: vscode.SecretStorage): void {
    const activeUri = vscode.window.activeTextEditor?.document.uri;
    const folder =
      (activeUri ? vscode.workspace.getWorkspaceFolder(activeUri) : undefined) ??
      vscode.workspace.workspaceFolders?.[0];
    if (!folder) {
      void vscode.window.showWarningMessage('Open a folder in VS Code before launching Spectre Git.');
      return;
    }
    if (GitPanel.current) {
      GitPanel.current.panel.reveal(vscode.ViewColumn.Active);
      GitPanel.notifyRefresh();
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      GitPanel.viewType,
      'Spectre Git',
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'dist', 'webview')],
        retainContextWhenHidden: true
      }
    );

    GitPanel.current = new GitPanel(panel, extensionUri, folder.uri.fsPath, secrets);
  }

  private constructor(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    cwd: string,
    secrets?: vscode.SecretStorage
  ) {
    this.panel = panel;
    this.cwd = cwd;
    this.secrets = secrets;
    const settings = getSpectreSettings();
    this.panel.webview.html = buildWebviewHtml(panel.webview, extensionUri, settings, {
      mode: 'git',
      cwd
    });

    this.panel.webview.onDidReceiveMessage(
      (msg: WebviewMessage) => void this.handleMessage(msg),
      null,
      this.disposables
    );
    this.panel.onDidChangeViewState(
      (e) => {
        if (e.webviewPanel.visible) {
          void this.panel.webview.postMessage({ type: 'git-refresh' });
        }
      },
      null,
      this.disposables
    );
    vscode.window.onDidChangeActiveColorTheme(
      () => {
        void this.panel.webview.postMessage({ type: 'theme', theme: getTheme() });
      },
      null,
      this.disposables
    );
    this.panel.onDidDispose(() => this.cleanup(false), null, this.disposables);
  }

  private resolveSafePath(relPath: string): string | null {
    const norm = relPath.replace(/\\/g, '/').replace(/^\.\//, '');
    if (!norm || norm.includes('\0') || path.isAbsolute(norm)) return null;
    const base = path.resolve(this.cwd);
    const full = path.resolve(base, norm);
    const prefix = base.endsWith(path.sep) ? base : `${base}${path.sep}`;
    if (!full.startsWith(prefix)) return null;
    return full;
  }

  private async handleMessage(msg: WebviewMessage): Promise<void> {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'git-exec' && msg.requestId && Array.isArray(msg.args)) {
      const check = validateHostGitArgs(msg.args);
      const res = await runHostGit({
        cwd: this.cwd,
        args: msg.args,
        stdin: msg.stdin,
        optionalLocks: msg.optionalLocks
      });
      if (!check.error && !check.readOnly) {
        GitPanel.mutationListener?.();
      }
      await this.panel.webview.postMessage({
        type: 'git-exec-result',
        requestId: msg.requestId,
        result: res
      });
      return;
    }
    if (
      (msg.type === 'git-secret-get' || msg.type === 'git-secret-set' || msg.type === 'git-secret-delete') &&
      msg.requestId &&
      typeof msg.accountId === 'string' &&
      msg.accountId.trim()
    ) {
      const key = `spectre.git.account.${msg.accountId.trim()}`;
      try {
        if (!this.secrets) throw new Error('VS Code SecretStorage is unavailable.');
        if (msg.type === 'git-secret-get') {
          const value = await this.secrets.get(key);
          await this.panel.webview.postMessage({
            type: 'git-secret-result',
            requestId: msg.requestId,
            ok: true,
            value: value ?? null
          });
        } else if (msg.type === 'git-secret-set') {
          if (typeof msg.token !== 'string' || !msg.token.trim()) {
            throw new Error('Token cannot be empty.');
          }
          await this.secrets.store(key, msg.token.trim());
          await this.panel.webview.postMessage({
            type: 'git-secret-result',
            requestId: msg.requestId,
            ok: true
          });
        } else {
          await this.secrets.delete(key);
          await this.panel.webview.postMessage({
            type: 'git-secret-result',
            requestId: msg.requestId,
            ok: true
          });
        }
      } catch (err) {
        await this.panel.webview.postMessage({
          type: 'git-secret-result',
          requestId: msg.requestId,
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        });
      }
      return;
    }
    if (msg.type === 'git-open-terminal') {
      openHostGitTerminal(this.cwd);
      return;
    }
    if (msg.type === 'git-open-file' && typeof msg.path === 'string') {
      const full = this.resolveSafePath(msg.path);
      if (full && fs.existsSync(full)) {
        const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(full));
        await vscode.window.showTextDocument(doc);
      }
      return;
    }
    if (msg.type === 'git-read-file' && msg.requestId && typeof msg.path === 'string') {
      const full = this.resolveSafePath(msg.path);
      let content: string | null = null;
      if (full && fs.existsSync(full)) {
        content = fs.readFileSync(full, 'utf8');
      }
      await this.panel.webview.postMessage({
        type: 'git-read-file-result',
        requestId: msg.requestId,
        content
      });
      return;
    }
    if (msg.type === 'git-write-file' && msg.requestId && typeof msg.path === 'string' && typeof msg.content === 'string') {
      const full = this.resolveSafePath(msg.path);
      let ok = false;
      if (full) {
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, msg.content, 'utf8');
        ok = true;
        GitPanel.mutationListener?.();
      }
      await this.panel.webview.postMessage({
        type: 'git-write-file-result',
        requestId: msg.requestId,
        ok
      });
      return;
    }
    if (msg.type === 'git-delete-file' && msg.requestId && typeof msg.path === 'string') {
      const full = this.resolveSafePath(msg.path);
      let ok = false;
      if (full && fs.existsSync(full)) {
        fs.rmSync(full, { force: true });
        ok = true;
        GitPanel.mutationListener?.();
      }
      await this.panel.webview.postMessage({
        type: 'git-delete-file-result',
        requestId: msg.requestId,
        ok
      });
    }
  }

  public dispose(): void {
    this.cleanup(true);
  }

  private cleanup(disposePanel: boolean): void {
    if (this.disposed) return;
    this.disposed = true;
    if (GitPanel.current === this) GitPanel.current = undefined;
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        // ignore
      }
    }
    this.disposables.length = 0;
    if (disposePanel) {
      try {
        this.panel.dispose();
      } catch {
        // ignore
      }
    }
  }
}
