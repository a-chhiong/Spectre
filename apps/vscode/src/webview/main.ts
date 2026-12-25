import '../../../../packages/ui/src/styles/main.css';
import 'highlight.js/styles/github.css';
import './preview-shell.css';

import { postToHost, resolveHostRequest, setVsCodeApi } from './bridge';
import { initSettingsSync } from './settings-sync';
import './spectre-preview-app';
import type { SpectrePreviewApp } from './spectre-preview-app';

const vscode = acquireVsCodeApi();
setVsCodeApi(vscode);

const settingsSync = initSettingsSync();
const root = document.getElementById('spectre-root') || document.body;
const app = document.createElement('spectre-preview-app') as SpectrePreviewApp;
root.appendChild(app);

window.addEventListener('message', (event: MessageEvent) => {
  const message = event.data;
  if (!message || typeof message !== 'object') return;
  switch (message.type) {
    case 'save-result':
      resolveHostRequest(message);
      break;
    case 'active':
      if (message.settings) {
        settingsSync.apply(message.settings);
      }
      app.applyActiveMessage(message);
      break;
    case 'workspace':
      app.applyWorkspaceMessage(message);
      break;
    case 'theme':
      app.setTheme(message.theme === 'dark' ? 'dark' : 'light');
      break;
    case 'config':
      settingsSync.apply(message.settings);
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
