import * as crypto from 'crypto';
import * as path from 'path';
import * as vscode from 'vscode';

export const SUPPORTED_EXTENSIONS = [
  '.md',
  '.markdown',
  '.puml',
  '.plantuml',
  '.wsd',
  '.pu',
  '.iuml',
  '.mmd',
  '.mermaid',
  '.yaml',
  '.yml',
  '.json',
  '.dbml',
  '.html',
  '.htm'
];

const SUPPORTED_SET = new Set(SUPPORTED_EXTENSIONS);

export function getFileExtension(filePathOrName: string): string {
  const index = filePathOrName.lastIndexOf('.');
  return index >= 0 ? filePathOrName.slice(index).toLowerCase() : '';
}

export function isSupportedDocument(doc: vscode.TextDocument): boolean {
  if (doc.uri.scheme !== 'file' && doc.uri.scheme !== 'untitled') return false;
  const name = doc.uri.scheme === 'file' ? doc.uri.fsPath : doc.fileName || doc.uri.path;
  return SUPPORTED_SET.has(getFileExtension(name));
}

export function isMarkdownDocument(doc: vscode.TextDocument): boolean {
  const ext = getFileExtension(doc.uri.scheme === 'file' ? doc.uri.fsPath : doc.fileName || doc.uri.path);
  return ext === '.md' || ext === '.markdown';
}

export function getNonce(): string {
  return crypto.randomBytes(24).toString('base64');
}

export function getTheme(): 'light' | 'dark' {
  const kind = vscode.window.activeColorTheme.kind;
  return kind === vscode.ColorThemeKind.Light || kind === vscode.ColorThemeKind.HighContrastLight
    ? 'light'
    : 'dark';
}

export function toPosixPath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\.\//, '');
}

export function getRelativePath(uri: vscode.Uri): string {
  if (uri.scheme === 'untitled') {
    return path.basename(uri.path || 'untitled');
  }
  const folder = vscode.workspace.getWorkspaceFolder(uri);
  if (folder) {
    const rel = path.relative(folder.uri.fsPath, uri.fsPath);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
      return toPosixPath(rel);
    }
  }
  if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
    const rel = vscode.workspace.asRelativePath(uri, false);
    if (rel && !path.isAbsolute(rel)) return toPosixPath(rel);
  }
  return path.basename(uri.fsPath || uri.path || 'untitled');
}

export function getProjectName(): string {
  return vscode.workspace.name || 'workspace';
}

function uriFromTabInput(input: unknown): vscode.Uri | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const record = input as { uri?: unknown; modified?: unknown };
  for (const value of [record.uri, record.modified]) {
    if (value instanceof vscode.Uri) return value;
  }
  return undefined;
}

/**
 * Resolves the document the user is currently looking at, including tabs open
 * in custom editors (e.g. Markdown Preview), where activeTextEditor is undefined.
 */
export async function resolveActiveDocument(
  resourceUri?: vscode.Uri
): Promise<vscode.TextDocument | undefined> {
  if (resourceUri) {
    try {
      return await vscode.workspace.openTextDocument(resourceUri);
    } catch {
      return undefined;
    }
  }
  const activeDoc = vscode.window.activeTextEditor?.document;
  if (activeDoc) return activeDoc;

  const activeTab = vscode.window.tabGroups?.activeTabGroup?.activeTab;
  const uri = uriFromTabInput(activeTab?.input);
  if (uri) {
    try {
      return await vscode.workspace.openTextDocument(uri);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
