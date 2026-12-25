import type { EntryType, ProjectRecord, WorkspaceFile } from '../../../core/src/types/workspace';

const DB_NAME = 'spec_studio_db';
const DB_VERSION = 2;

function normalizeProject(raw: Partial<ProjectRecord> & { key: string; name: string }): ProjectRecord {
  return {
    key: raw.key,
    name: raw.name,
    mode: raw.mode === 'physical' ? 'physical' : 'virtual',
    rootPath: raw.rootPath ?? null,
    locked: raw.locked !== false,
    activeFile: raw.activeFile || '',
    openTabs: Array.isArray(raw.openTabs) ? raw.openTabs : [],
    createdAt: raw.createdAt || Date.now(),
    updatedAt: raw.updatedAt || Date.now()
  };
}

/**
 * Open the IndexedDB connection.
 */
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = () => {
      const db = request.result;

      // Store for projects: { key, name, mode, rootPath, locked, createdAt, updatedAt, activeFile, openTabs }
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'key' });
      }

      // Store for virtual files: { id, projectKey, path, content, type (file|dir), updatedAt }
      if (!db.objectStoreNames.contains('files')) {
        const fileStore = db.createObjectStore('files', { keyPath: 'id', autoIncrement: true });
        fileStore.createIndex('projectKey', 'projectKey', { unique: false });
        fileStore.createIndex('projectKey_path', ['projectKey', 'path'], { unique: true });
      }
    };
  });
}

export const dbService = {
  /**
   * Get all stored projects (normalized with default mode 'virtual' for legacy records).
   */
  async getProjects(): Promise<ProjectRecord[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('projects', 'readonly');
      const store = transaction.objectStore('projects');
      const request = store.getAll();
      request.onsuccess = () => {
        const list = (request.result || []) as Array<Partial<ProjectRecord> & { key: string; name: string }>;
        resolve(list.map(normalizeProject));
      };
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Save or update a project registry record.
   */
  async saveProject(project: ProjectRecord): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('projects', 'readwrite');
      const store = transaction.objectStore('projects');
      const request = store.put({
        ...project,
        updatedAt: Date.now()
      });
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Delete a project and all its associated virtual files (if any).
   */
  async deleteProject(projectKey: string): Promise<void> {
    const db = await openDB();

    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      const index = store.index('projectKey');
      const request = index.openCursor(IDBKeyRange.only(projectKey));

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          resolve();
        }
      };
      request.onerror = () => reject(request.error);
    });

    return new Promise((resolve, reject) => {
      const transaction = db.transaction('projects', 'readwrite');
      const store = transaction.objectStore('projects');
      const request = store.delete(projectKey);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Get all virtual files for a specific project.
   */
  async getProjectFiles(projectKey: string): Promise<WorkspaceFile[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('files', 'readonly');
      const store = transaction.objectStore('files');
      const index = store.index('projectKey');
      const request = index.getAll(IDBKeyRange.only(projectKey));
      request.onsuccess = () => resolve((request.result || []) as WorkspaceFile[]);
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Get a single virtual file by projectKey and path.
   */
  async getFile(projectKey: string, path: string): Promise<WorkspaceFile | null> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('files', 'readonly');
      const store = transaction.objectStore('files');
      const index = store.index('projectKey_path');
      const request = index.get([projectKey, path]);
      request.onsuccess = () => resolve((request.result as WorkspaceFile | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Save a single virtual file. Inserts if new, updates if path + projectKey exists.
   */
  async saveFile(file: WorkspaceFile): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      const index = store.index('projectKey_path');
      const lookup = index.get([file.projectKey, file.path]);

      lookup.onsuccess = () => {
        const existing = lookup.result as WorkspaceFile | undefined;
        const record: WorkspaceFile = {
          ...file,
          updatedAt: Date.now()
        };
        if (existing?.id !== undefined) {
          record.id = existing.id;
        }
        const saveRequest = store.put(record);
        saveRequest.onsuccess = () => resolve();
        saveRequest.onerror = () => reject(saveRequest.error);
      };

      lookup.onerror = () => reject(lookup.error);
    });
  },

  /**
   * Save multiple virtual files in bulk.
   */
  async saveFilesBulk(files: WorkspaceFile[]): Promise<void> {
    if (files.length === 0) return;
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      const index = store.index('projectKey_path');

      let completed = 0;

      files.forEach((file) => {
        const lookup = index.get([file.projectKey, file.path]);
        lookup.onsuccess = () => {
          const existing = lookup.result as WorkspaceFile | undefined;
          const record: WorkspaceFile = {
            ...file,
            updatedAt: Date.now()
          };
          if (existing?.id !== undefined) {
            record.id = existing.id;
          }
          const putReq = store.put(record);
          putReq.onsuccess = () => {
            completed++;
            if (completed === files.length) resolve();
          };
          putReq.onerror = () => reject(putReq.error);
        };
        lookup.onerror = () => reject(lookup.error);
      });
    });
  },

  /**
   * Delete a virtual file or directory.
   */
  async deleteFile(projectKey: string, path: string, type: EntryType = 'file'): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      const index = store.index('projectKey');
      const request = index.openCursor(IDBKeyRange.only(projectKey));

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor) {
          const record = cursor.value as WorkspaceFile;
          if (type === 'file' && record.path === path) {
            cursor.delete();
          } else if (type === 'dir' && (record.path === path || record.path.startsWith(path + '/'))) {
            cursor.delete();
          }
          cursor.continue();
        } else {
          resolve();
        }
      };
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Rename a virtual file or directory.
   */
  async renameFile(
    projectKey: string,
    oldPath: string,
    newPath: string,
    type: EntryType = 'file'
  ): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      const index = store.index('projectKey');
      const request = index.openCursor(IDBKeyRange.only(projectKey));

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor) {
          const record = cursor.value as WorkspaceFile;
          if (type === 'file' && record.path === oldPath) {
            record.path = newPath;
            cursor.update(record);
          } else if (type === 'dir') {
            if (record.path === oldPath) {
              record.path = newPath;
              cursor.update(record);
            } else if (record.path.startsWith(oldPath + '/')) {
              record.path = newPath + record.path.substring(oldPath.length);
              cursor.update(record);
            }
          }
          cursor.continue();
        } else {
          resolve();
        }
      };
      request.onerror = () => reject(request.error);
    });
  },

  /**
   * Clean up any virtual files that have empty paths or legacy 'dummy' records.
   */
  async cleanDummyFiles(): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      const request = store.openCursor();
      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor) {
          const record = cursor.value as { path?: string; type?: string };
          if (!record.path || record.type === 'dummy') {
            cursor.delete();
          }
          cursor.continue();
        } else {
          resolve();
        }
      };
      request.onerror = () => reject(request.error);
    });
  }
};
