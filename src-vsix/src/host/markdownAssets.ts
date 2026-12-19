import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

const IMAGE_EXTENSION_RE = /\.(png|jpe?g|gif|webp|bmp|ico|svg)(?:[?#].*)?$/i;

function isSkippableUrl(rawUrl: string): boolean {
  const value = rawUrl.trim();
  if (!value) return true;
  if (value.startsWith('#')) return true;
  if (/^(https?:|data:|blob:|mailto:|tel:|vscode-webview:|command:)/i.test(value)) return true;
  return false;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function rewriteMarkdownAssets(
  content: string,
  docUri: vscode.Uri,
  webview: vscode.Webview,
  workspaceFolders: readonly vscode.WorkspaceFolder[]
): string {
  if (!content || docUri.scheme !== 'file') return content;
  // Fast path for the common case where a document references no images.
  if (!/(!\[|<img\b|^\s*\[[^\]]+\]:\s*\S+)/im.test(content)) return content;
  const baseDir = path.dirname(docUri.fsPath);
  const folderRoots = workspaceFolders.map((folder) => folder.uri.fsPath);

  const resolveLink = (rawUrl: string): string => {
    if (isSkippableUrl(rawUrl)) return rawUrl;
    const trimmed = rawUrl.trim();
    const withoutFragmentOrQuery = trimmed.split('#')[0].split('?')[0];
    if (!withoutFragmentOrQuery) return rawUrl;
    const decoded = safeDecode(withoutFragmentOrQuery);
    const isRootRelative = /^[\\/]/.test(decoded);

    let candidate = isRootRelative
      ? path.resolve(baseDir, decoded.replace(/^[\\/]+/, ''))
      : path.resolve(baseDir, decoded);

    if (isRootRelative) {
      // Try workspace-root-relative paths (e.g. /images/pic.png) first.
      for (const root of folderRoots) {
        const fromRoot = path.join(root, decoded.replace(/^[\\/]+/, ''));
        if (fs.existsSync(fromRoot)) {
          candidate = fromRoot;
          break;
        }
      }
    }

    try {
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) return rawUrl;
      return webview.asWebviewUri(vscode.Uri.file(candidate)).toString();
    } catch {
      return rawUrl;
    }
  };

  let processed = content;

  // Standard Markdown images: ![alt](url "title")
  processed = processed.replace(
    /(!\[[^\]]*\]\()\s*([^\s)]+)((?:\s+["'][^"']*["'])?\s*\))/g,
    (match, before: string, url: string, after: string) => {
      if (isSkippableUrl(url)) return match;
      return `${before}${resolveLink(url)}${after}`;
    }
  );

  // Reference-style image definitions: [id]: url "title" (only rewrite image-like targets)
  processed = processed.replace(
    /^(\[[^\]]+\]:\s*)([^\s"'\n]+)/gm,
    (match, before: string, url: string) => {
      if (isSkippableUrl(url) || !IMAGE_EXTENSION_RE.test(url)) return match;
      return `${before}${resolveLink(url)}`;
    }
  );

  // Inline HTML images: <img ... src="url" ...>
  processed = processed.replace(
    /(<img\s+[^>]*src=["'])([^"']+)(["'])/gi,
    (match, before: string, url: string, after: string) => {
      if (isSkippableUrl(url)) return match;
      return `${before}${resolveLink(url)}${after}`;
    }
  );

  return processed;
}
