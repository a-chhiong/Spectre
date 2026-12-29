import type {
  EntryType,
  ExternalChangeEvent,
  ProjectRecord,
  WorkspaceFile
} from '../../core/types/workspace';
import {
  bytesToDataUrl,
  getRasterImageMimeType,
  parseBase64DataUrl
} from '../../core/shared/image-data';
import type { StorageProvider, UnwatchFn, WriteFileResult } from './storage-provider';

const IGNORED_NAMES = new Set([
  '.git',
  'node_modules',
  'target',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.cache',
  '.venv',
  'venv',
  '__pycache__',
  '.gradle',
  '.idea',
  '.vs',
  'coverage',
  'bin',
  'obj',
  '.DS_Store',
  'Thumbs.db'
]);

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.ico', '.icns',
  '.pdf', '.zip', '.tar', '.gz', '.7z', '.rar', '.vsix', '.wasm',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp3', '.wav', '.mp4', '.mov', '.webm', '.avi',
  '.exe', '.dll', '.so', '.dylib', '.dmg', '.bin', '.lockb'
]);

const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB text guardrail
const SELF_WRITE_SUPPRESS_MS = 1500;

export class ConflictError extends Error {
  readonly path: string;
  readonly diskMtimeMs?: number;

  constructor(path: string, diskMtimeMs?: number) {
    super(`File "${path}" was modified externally on disk.`);
    this.name = 'ConflictError';
    this.path = path;
    this.diskMtimeMs = diskMtimeMs;
  }
}

function getSeparator(rootPath: string): string {
  return rootPath.includes('\\') && !rootPath.includes('/') ? '\\' : '/';
}

function joinRoot(rootPath: string, relPath = ''): string {
  const cleanRoot = rootPath.replace(/[\\/]+$/, '');
  if (!relPath) return cleanRoot;
  const sep = getSeparator(rootPath);
  const cleanRel = relPath.replace(/^[\\/]+/, '').split('/').join(sep);
  return `${cleanRoot}${sep}${cleanRel}`;
}

function toRelativePath(rootPath: string, absPath: string): string | null {
  const normRoot = rootPath.replace(/\\/g, '/').replace(/\/+$/, '');
  const normAbs = absPath.replace(/\\/g, '/');
  if (!normAbs.startsWith(normRoot)) return null;
  const rel = normAbs.slice(normRoot.length).replace(/^\/+/, '');
  return rel || null;
}

function shouldIgnoreSegment(name: string): boolean {
  return IGNORED_NAMES.has(name) || name.startsWith('._');
}

function shouldIgnoreRelPath(relPath: string): boolean {
  const segments = relPath.split('/').filter(Boolean);
  return segments.some(shouldIgnoreSegment);
}

function isBinaryFile(path: string): boolean {
  const idx = path.lastIndexOf('.');
  if (idx === -1) return false;
  return BINARY_EXTENSIONS.has(path.slice(idx).toLowerCase());
}

export class TauriFSStorageProvider implements StorageProvider {
  readonly mode = 'physical' as const;
  private recentWrites = new Map<string, number>();

  private markSelfWrite(fullPath: string): void {
    const now = Date.now();
    this.recentWrites.set(fullPath.replace(/\\/g, '/'), now);
    for (const [key, ts] of this.recentWrites.entries()) {
      if (now - ts > SELF_WRITE_SUPPRESS_MS * 2) {
        this.recentWrites.delete(key);
      }
    }
  }

  private wasRecentlyWrittenByUs(fullPath: string): boolean {
    const key = fullPath.replace(/\\/g, '/');
    const ts = this.recentWrites.get(key);
    if (!ts) return false;
    return Date.now() - ts < SELF_WRITE_SUPPRESS_MS;
  }

  async pickFolder(title = 'Open Local Folder'): Promise<string | null> {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const selected = await open({
      directory: true,
      recursive: true,
      multiple: false,
      title
    });
    if (typeof selected === 'string' && selected.length > 0) {
      return selected;
    }
    return null;
  }

  async listFiles(project: ProjectRecord): Promise<WorkspaceFile[]> {
    const rootPath = project.rootPath;
    if (!rootPath) return [];

    // Fast path: metadata scan first, then hydrate file contents in small
    // batches so a large workspace never blocks the WebView main thread with
    // one massive IPC/JSON response.
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      type ScannedEntry = {
        path: string;
        entryType: 'dir' | 'file';
        content: string;
        updatedAt: number;
        diskMtimeMs?: number | null;
        sizeBytes?: number;
      };
      let entries: ScannedEntry[];
      let metaOnly = false;
      try {
        entries = await invoke<ScannedEntry[]>('scan_workspace_folder_meta', { rootPath });
        metaOnly = true;
      } catch (metaErr) {
        const msg = metaErr instanceof Error ? metaErr.message : String(metaErr);
        if (msg.includes('FOLDER_NOT_FOUND')) {
          throw new Error('FOLDER_NOT_FOUND');
        }
        entries = await invoke<ScannedEntry[]>('scan_workspace_folder', { rootPath });
      }
      const files: WorkspaceFile[] = entries.map((entry) => ({
        projectKey: project.key,
        path: entry.path,
        content: entry.content,
        type: entry.entryType === 'dir' ? 'dir' : 'file',
        updatedAt: entry.updatedAt || Date.now(),
        ...(entry.entryType === 'file' && entry.diskMtimeMs != null
          ? { diskMtimeMs: entry.diskMtimeMs }
          : {})
      }));
      if (!metaOnly) return files;

      const metaByPath = new Map(entries.map((entry) => [entry.path, entry]));
      const pending = files.filter((file) => file.type === 'file');
      const pendingByPath = new Map(pending.map((file) => [file.path, file]));
      const MAX_BATCH_FILES = 24;
      const MAX_BATCH_BYTES = 384 * 1024;
      let batch: string[] = [];
      let batchBytes = 0;

      const flush = async (): Promise<void> => {
        if (batch.length === 0) return;
        const paths = batch;
        batch = [];
        batchBytes = 0;
        const loaded = await invoke<
          Array<{
            path: string;
            content: string;
            updatedAt: number;
            diskMtimeMs?: number | null;
          }>
        >('read_workspace_files', { rootPath, paths });
        for (const content of loaded) {
          const file = pendingByPath.get(content.path);
          if (!file) continue;
          file.content = content.content;
          file.updatedAt = content.updatedAt || file.updatedAt;
          if (content.diskMtimeMs != null) file.diskMtimeMs = content.diskMtimeMs;
        }
        // Yield to the WebView event loop between batches.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      };

      for (const file of pending) {
        const size = metaByPath.get(file.path)?.sizeBytes ?? 0;
        if (
          batch.length >= MAX_BATCH_FILES ||
          (batch.length > 0 && batchBytes + size > MAX_BATCH_BYTES)
        ) {
          await flush();
        }
        batch.push(file.path);
        batchBytes += size;
        if (size >= MAX_BATCH_BYTES) await flush();
      }
      await flush();
      return files;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('FOLDER_NOT_FOUND')) {
        throw new Error('FOLDER_NOT_FOUND');
      }
      // Fallback to plugin-fs walk when native command is unavailable (e.g. mocked tests)
    }

    const fs = await import('@tauri-apps/plugin-fs');
    const rootExists = await fs.exists(rootPath);
    if (!rootExists) {
      throw new Error('FOLDER_NOT_FOUND');
    }

    const collected: WorkspaceFile[] = [];

    const walk = async (dirAbsPath: string, relPrefix: string): Promise<void> => {
      const entries = await fs.readDir(dirAbsPath);
      for (const entry of entries) {
        if (!entry.name || shouldIgnoreSegment(entry.name) || entry.isSymlink) {
          continue;
        }

        const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        const fullPath = joinRoot(rootPath, relPath);

        if (entry.isDirectory) {
          collected.push({
            projectKey: project.key,
            path: relPath,
            content: '',
            type: 'dir',
            updatedAt: Date.now()
          });
          await walk(fullPath, relPath);
        } else if (entry.isFile) {
          const imageMime = getRasterImageMimeType(relPath);
          if (!imageMime && isBinaryFile(relPath)) continue;

          try {
            const info = await fs.stat(fullPath);
            if (info.size > MAX_FILE_BYTES) continue;

            const content = imageMime
              ? bytesToDataUrl(imageMime, await fs.readFile(fullPath))
              : await fs.readTextFile(fullPath);
            const mtimeMs = info.mtime ? info.mtime.getTime() : Date.now();
            collected.push({
              projectKey: project.key,
              path: relPath,
              content,
              type: 'file',
              updatedAt: mtimeMs,
              diskMtimeMs: mtimeMs
            });
          } catch {
            // Skip unreadable or non-UTF-8 files gracefully
          }
        }
      }
    };

    await walk(rootPath, '');
    return collected;
  }

  async readFile(project: ProjectRecord, relPath: string): Promise<WorkspaceFile | null> {
    if (!project.rootPath) return null;
    const fs = await import('@tauri-apps/plugin-fs');
    const fullPath = joinRoot(project.rootPath, relPath);

    if (!(await fs.exists(fullPath))) return null;
    const info = await fs.stat(fullPath);
    const imageMime = getRasterImageMimeType(relPath);
    if (!info.isFile || (!imageMime && isBinaryFile(relPath)) || info.size > MAX_FILE_BYTES) {
      return null;
    }

    const content = imageMime
      ? bytesToDataUrl(imageMime, await fs.readFile(fullPath))
      : await fs.readTextFile(fullPath);
    const mtimeMs = info.mtime ? info.mtime.getTime() : Date.now();
    return {
      projectKey: project.key,
      path: relPath,
      content,
      type: 'file',
      updatedAt: mtimeMs,
      diskMtimeMs: mtimeMs
    };
  }

  async writeFile(
    project: ProjectRecord,
    relPath: string,
    content: string,
    expectedMtimeMs?: number
  ): Promise<WriteFileResult> {
    if (!project.rootPath) throw new Error('Project has no rootPath.');
    const fs = await import('@tauri-apps/plugin-fs');
    const fullPath = joinRoot(project.rootPath, relPath);

    const lastSlash = relPath.lastIndexOf('/');
    if (lastSlash > 0) {
      const parentRel = relPath.slice(0, lastSlash);
      await fs.mkdir(joinRoot(project.rootPath, parentRel), { recursive: true });
    }

    if (expectedMtimeMs !== undefined && (await fs.exists(fullPath))) {
      const info = await fs.stat(fullPath);
      const currentMtime = info.mtime ? info.mtime.getTime() : undefined;
      if (currentMtime !== undefined && currentMtime > expectedMtimeMs + 50) {
        throw new ConflictError(relPath, currentMtime);
      }
    }

    this.markSelfWrite(fullPath);
    const imageData = getRasterImageMimeType(relPath) ? parseBase64DataUrl(content) : null;
    if (imageData) {
      await fs.writeFile(fullPath, imageData.bytes);
    } else {
      await fs.writeTextFile(fullPath, content);
    }

    try {
      const updatedInfo = await fs.stat(fullPath);
      return {
        diskMtimeMs: updatedInfo.mtime ? updatedInfo.mtime.getTime() : Date.now()
      };
    } catch {
      return { diskMtimeMs: Date.now() };
    }
  }

  async createDir(project: ProjectRecord, relPath: string): Promise<void> {
    if (!project.rootPath) throw new Error('Project has no rootPath.');
    const fs = await import('@tauri-apps/plugin-fs');
    const fullPath = joinRoot(project.rootPath, relPath);
    this.markSelfWrite(fullPath);
    await fs.mkdir(fullPath, { recursive: true });
  }

  async deleteEntry(project: ProjectRecord, relPath: string, _type: EntryType): Promise<void> {
    if (!project.rootPath) throw new Error('Project has no rootPath.');
    const { invoke } = await import('@tauri-apps/api/core');
    const fullPath = joinRoot(project.rootPath, relPath);
    this.markSelfWrite(fullPath);
    await invoke('move_to_trash', { path: fullPath });
  }

  async renameEntry(
    project: ProjectRecord,
    oldPath: string,
    newPath: string,
    _type: EntryType
  ): Promise<void> {
    if (!project.rootPath) throw new Error('Project has no rootPath.');
    const fs = await import('@tauri-apps/plugin-fs');
    const oldFull = joinRoot(project.rootPath, oldPath);
    const newFull = joinRoot(project.rootPath, newPath);

    const lastSlash = newPath.lastIndexOf('/');
    if (lastSlash > 0) {
      await fs.mkdir(joinRoot(project.rootPath, newPath.slice(0, lastSlash)), { recursive: true });
    }

    this.markSelfWrite(oldFull);
    this.markSelfWrite(newFull);
    await fs.rename(oldFull, newFull);
  }

  async watchProject(
    project: ProjectRecord,
    onExternalChange: (event: ExternalChangeEvent) => void
  ): Promise<UnwatchFn> {
    if (!project.rootPath) return () => {};
    const rootPath = project.rootPath;
    const fs = await import('@tauri-apps/plugin-fs');

    const unwatch = await fs.watch(
      rootPath,
      (event) => {
        const relPaths: string[] = [];
        for (const absPath of event.paths || []) {
          if (this.wasRecentlyWrittenByUs(absPath)) continue;
          const rel = toRelativePath(rootPath, absPath);
          if (!rel || shouldIgnoreRelPath(rel) || isBinaryFile(rel) || getRasterImageMimeType(rel)) continue;
          relPaths.push(rel);
        }

        if (relPaths.length === 0) return;

        let kind: ExternalChangeEvent['type'] = 'any';
        if (typeof event.type === 'object' && event.type !== null) {
          if ('create' in event.type) kind = 'create';
          else if ('remove' in event.type) kind = 'remove';
          else if ('modify' in event.type) kind = 'modify';
        }

        onExternalChange({ type: kind, paths: relPaths });
      },
      { recursive: true, delayMs: 250 }
    );

    return () => {
      try {
        unwatch();
      } catch {
        // Ignore unwatch errors on teardown
      }
    };
  }
}
