import { gitService } from '../../../../packages/state/git/git-service';
import '../../../../packages/preview/git/git-workspace';
import type { SpectreGitWorkspace } from '../../../../packages/preview/git/git-workspace';
import { postToHost } from './bridge';
import { createVsCodeGitProvider } from './vscode-git-transport';

export function refreshVsCodeGitWorkspace(): void {
  void gitService.refreshAll();
}

let workspaceEl: SpectreGitWorkspace | null = null;
let bridgeInstalled = false;

function installHostBridge(el: SpectreGitWorkspace): void {
  if (bridgeInstalled) return;
  bridgeInstalled = true;
  window.addEventListener('message', (event: MessageEvent) => {
    const msg = event.data as Record<string, unknown> | null;
    if (!msg || typeof msg !== 'object' || !workspaceEl) return;
    switch (msg.type) {
      case 'git-select-view':
        if (typeof msg.view === 'string') workspaceEl.showGitView(msg.view);
        break;
      case 'git-select-file':
        if (typeof msg.path === 'string' && msg.path) {
          void workspaceEl.revealChangedFile(msg.path, typeof msg.staged === 'boolean' ? msg.staged : undefined);
        }
        break;
      case 'git-select-commit':
        if (typeof msg.sha === 'string' && msg.sha) void workspaceEl.revealCommit(msg.sha);
        break;
      case 'git-filter':
        if (typeof msg.key === 'string' && msg.key) workspaceEl.applyBranchFilter(msg.key);
        else workspaceEl.applyBranchFilter(null);
        break;
      default:
        break;
    }
  });
  el.addEventListener('git-selection-change', (e: Event) => {
    const selection = (e as CustomEvent<Record<string, unknown>>).detail;
    postToHost({ type: 'git-selection', selection });
  });
  postToHost({ type: 'git-ready' });
}

export function mountVsCodeGitWorkspace(root: HTMLElement, cwd: string): HTMLElement {
  const provider = createVsCodeGitProvider(cwd);
  gitService.setExternalProvider(provider);

  const el = document.createElement('spectre-git-workspace') as SpectreGitWorkspace;
  // Native VS Code tree view owns navigation/ref management; the webview is the main
  // graph/diff/review surface only.
  el.hideSidebar = true;
  el.style.display = 'flex';
  el.style.width = '100%';
  el.style.height = '100vh';
  el.addEventListener('git-open-file', (e: Event) => {
    const path = (e as CustomEvent<{ path?: string }>).detail?.path;
    if (path) postToHost({ type: 'git-open-file', path });
  });
  workspaceEl = el;
  root.replaceChildren(el);
  installHostBridge(el);
  return el;
}
