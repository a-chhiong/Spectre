import '../../../../packages/ui/styles/main.css';
import 'highlight.js/styles/github.css';
import './preview-shell.css';

import { postToHost, resolveHostRequest, setVsCodeApi } from './bridge';
import { initSettingsSync } from './settings-sync';
import { handleVsCodeGitMessage } from './vscode-git-transport';
import './spectre-preview-app';
import type { SpectrePreviewApp } from './spectre-preview-app';

const vscode = acquireVsCodeApi();
setVsCodeApi(vscode);

const settingsSync = initSettingsSync();
const root = document.getElementById('spectre-root') || document.body;
const boot = window.__SPECTRE_BOOT__;
const isGitMode = boot?.mode === 'git';

let previewApp: SpectrePreviewApp | null = null;
let refreshGitView: (() => void) | null = null;
if (isGitMode) {
  void import('./git-panel-app').then(({ mountVsCodeGitWorkspace, refreshVsCodeGitWorkspace }) => {
    refreshGitView = refreshVsCodeGitWorkspace;
    mountVsCodeGitWorkspace(root, boot?.cwd || '.');
  });
} else {
  const app = document.createElement('spectre-preview-app') as SpectrePreviewApp;
  previewApp = app;
  root.appendChild(app);
}

window.addEventListener('message', (event: MessageEvent) => {
  const message = event.data;
  if (!message || typeof message !== 'object') return;
  if (handleVsCodeGitMessage(message as Record<string, unknown>)) return;
  switch (message.type) {
    case 'save-result':
    case 'git-secret-result':
      resolveHostRequest(message);
      break;
    case 'active':
      if (message.settings) {
        settingsSync.apply(message.settings);
      }
      previewApp?.applyActiveMessage(message);
      break;
    case 'workspace':
      previewApp?.applyWorkspaceMessage(message);
      break;
    case 'theme':
      if (isGitMode) {
        document.documentElement.setAttribute('data-theme', message.theme === 'dark' ? 'dark' : 'light');
      } else {
        previewApp?.setTheme(message.theme === 'dark' ? 'dark' : 'light');
      }
      break;
    case 'config':
      settingsSync.apply(message.settings);
      break;
    case 'git-refresh':
      if (isGitMode) refreshGitView?.();
      break;
    default:
      break;
  }
});

window.addEventListener('error', (event) => {
  postToHost({ type: 'error', message: event.message || String(event.error) });
});

window.addEventListener('unhandledrejection', (event) => {
  postToHost({
    type: 'error',
    message: String((event.reason && event.reason.message) || event.reason)
  });
});

postToHost({ type: 'webview-ready' });
