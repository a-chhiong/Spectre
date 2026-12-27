import * as vscode from 'vscode';
import type { SpectreSettingsPayload } from './config';
import { getNonce, getTheme } from './utils';

function scriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildWebviewHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  settings: SpectreSettingsPayload,
  options: { mode?: 'preview' | 'git'; cwd?: string } = {}
): string {
  const nonce = getNonce();
  const distUri = vscode.Uri.joinPath(extensionUri, 'dist', 'webview');
  const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(distUri, 'main.js'));
  const cssUri = webview.asWebviewUri(vscode.Uri.joinPath(distUri, 'main.css'));
  const vendorBase = webview
    .asWebviewUri(vscode.Uri.joinPath(distUri, 'vendor', 'plantuml'))
    .toString();
  const swaggerCssUri = webview
    .asWebviewUri(vscode.Uri.joinPath(distUri, 'vendor', 'swagger', 'swagger-ui.css'))
    .toString();

  const assets = {
    vendorBase,
    swaggerCssUri
  };
  const mode = options.mode === 'git' ? 'git' : 'preview';
  const boot = {
    theme: getTheme(),
    settings,
    mode,
    cwd: options.cwd
  };

  return /* html */ `<!DOCTYPE html>
<html lang="en" data-theme="${boot.theme}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta
    http-equiv="Content-Security-Policy"
    content="default-src 'none';
      script-src 'nonce-${nonce}' ${webview.cspSource};
      style-src 'unsafe-inline' ${webview.cspSource};
      img-src ${webview.cspSource} data: blob: https: http:;
      font-src ${webview.cspSource} data:;
      connect-src ${webview.cspSource} data: blob:;
      worker-src ${webview.cspSource} blob:;
      frame-src 'self' ${webview.cspSource} data: blob:;"
  />
  <title>${mode === 'git' ? 'Spectre Git' : 'Spectre Preview'}</title>
  <link rel="stylesheet" href="${cssUri}" />
  <script nonce="${nonce}">
    window.__ASSETS__ = ${scriptJson(assets)};
    window.__SPECTRE_BOOT__ = ${scriptJson(boot)};
    (function () {
      var boot = window.__SPECTRE_BOOT__ || {};
      var s = boot.settings || {};
      var map = {
        spectre_table_style: s.tableStyle,
        spectre_mermaid_light_theme: s.mermaidLightTheme,
        spectre_mermaid_dark_theme: s.mermaidDarkTheme,
        spectre_mermaid_fit: s.mermaidFit,
        spectre_plantuml_max_svg_size: s.plantumlMaxSvgSize,
        spectre_tint_color: s.tintColor
      };
      try {
        for (var key in map) {
          if (Object.prototype.hasOwnProperty.call(map, key) && map[key] != null) {
            localStorage.setItem(key, String(map[key]));
          }
        }
      } catch (err) {}
      document.documentElement.setAttribute('data-theme', boot.theme === 'dark' ? 'dark' : 'light');
    })();
  </script>
</head>
<body>
  <div id="spectre-root"></div>
  <script type="module" nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
