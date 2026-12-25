import * as path from 'path';
import * as vscode from 'vscode';
import { getWorkspaceLimits } from './config';
import { getRelativePath, isSupportedDocument } from './utils';

export interface SpectreWorkspaceFile {
  projectKey: string;
  path: string;
  content: string;
  type: 'file' | 'dir';
}

const INCLUDE_GLOB = '**/*.{md,markdown,dbml,yaml,yml,json,puml,plantuml,pu,wsd,iuml,mmd,mermaid,html,htm,txt}';
const EXCLUDE_GLOB = '**/{node_modules,.git,dist,out,build,target,.venv,venv,coverage,.next}/**';
const MAX_OPEN_OVERLAYS = 64;

async function mapLimit<T>(items: T[], limit: number, worker: (item: T, index: number) => Promise<void>): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

function isInsideWorkspaceFolder(uri: vscode.Uri): boolean {
  return Boolean(vscode.workspace.getWorkspaceFolder(uri));
}

export class WorkspaceFilesProvider {
  private diskCache:
    | {
        files: Map<string, string>;
        truncated: boolean;
      }
    | undefined;

  public reset(): void {
    this.diskCache = undefined;
  }

  public async getFiles(activeDoc?: vscode.TextDocument): Promise<{
    files: SpectreWorkspaceFile[];
    truncated: boolean;
  }> {
    const folders = vscode.workspace.workspaceFolders || [];
    const limits = getWorkspaceLimits();
    const maxBytes = limits.maxFileSizeKb * 1024;

    if (folders.length === 0) {
      const files: SpectreWorkspaceFile[] = [];
      if (activeDoc && isSupportedDocument(activeDoc)) {
        files.push({
          projectKey: 'workspace',
          path: getRelativePath(activeDoc.uri),
          content: activeDoc.getText(),
          type: 'file'
        });
      }
      return { files, truncated: false };
    }

    if (!this.diskCache) {
      this.diskCache = await this.loadDiskFiles(limits.maxFiles, maxBytes);
    }

    const merged = new Map<string, SpectreWorkspaceFile>();
    const baseFiles = this.diskCache.files;
    const truncated = this.diskCache.truncated;

    // Disk entries first, unless overridden by an open document below.
    for (const [filePath, content] of baseFiles) {
      merged.set(filePath, { projectKey: 'workspace', path: filePath, content, type: 'file' });
    }

    // Open documents override disk contents and include unsaved/new files.
    const openDocs = vscode.workspace.textDocuments.filter(isSupportedDocument);
    let overlays = 0;
    for (const doc of openDocs) {
      if (overlays >= MAX_OPEN_OVERLAYS) break;
      if (doc.uri.scheme !== 'file') continue;
      if (!isInsideWorkspaceFolder(doc.uri)) continue;
      const content = doc.getText();
      if (Buffer.byteLength(content, 'utf8') > maxBytes) continue;
      const filePath = getRelativePath(doc.uri);
      if (!filePath) continue;
      merged.set(filePath, { projectKey: 'workspace', path: filePath, content, type: 'file' });
      overlays++;
    }

    if (activeDoc && isSupportedDocument(activeDoc)) {
      const filePath = getRelativePath(activeDoc.uri);
      const content = activeDoc.getText();
      merged.set(filePath, { projectKey: 'workspace', path: filePath, content, type: 'file' });
    } else if (merged.size === 0) {
      // no-op
    }

    return { files: Array.from(merged.values()), truncated };
  }

  private async loadDiskFiles(
    maxFiles: number,
    maxBytes: number
  ): Promise<{ files: Map<string, string>; truncated: boolean }> {
    const files = new Map<string, string>();
    let truncated = false;
    try {
      const uris = await vscode.workspace.findFiles(INCLUDE_GLOB, EXCLUDE_GLOB, maxFiles + 1);
      truncated = uris.length > maxFiles;
      const selected = uris.slice(0, maxFiles);
      await mapLimit(selected, 8, async (uri) => {
        const filePath = getRelativePath(uri);
        if (!filePath || files.has(filePath)) return;
        try {
          const bytes = await vscode.workspace.fs.readFile(uri);
          if (bytes.byteLength > maxBytes) return;
          const content = Buffer.from(bytes).toString('utf8');
          files.set(filePath, content);
        } catch (err) {
          console.warn('[Spectre] Skipping unreadable workspace file:', uri.fsPath, err);
        }
      });
    } catch (err) {
      console.warn('[Spectre] Failed to enumerate workspace files:', err);
    }
    return { files, truncated };
  }
}
