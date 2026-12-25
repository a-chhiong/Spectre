import { dbService } from '../db';
import type { EntryType, ProjectRecord, WorkspaceFile } from '../../../../core/src/types/workspace';
import type { StorageProvider, WriteFileResult } from './storage-provider';

export class IndexedDBStorageProvider implements StorageProvider {
  readonly mode = 'virtual' as const;

  async listFiles(project: ProjectRecord): Promise<WorkspaceFile[]> {
    return dbService.getProjectFiles(project.key);
  }

  async readFile(project: ProjectRecord, path: string): Promise<WorkspaceFile | null> {
    return dbService.getFile(project.key, path);
  }

  async writeFile(
    project: ProjectRecord,
    path: string,
    content: string
  ): Promise<WriteFileResult> {
    const now = Date.now();
    await dbService.saveFile({
      projectKey: project.key,
      path,
      content,
      type: 'file',
      updatedAt: now
    });
    return { diskMtimeMs: now };
  }

  async createDir(project: ProjectRecord, path: string): Promise<void> {
    await dbService.saveFile({
      projectKey: project.key,
      path,
      content: '',
      type: 'dir',
      updatedAt: Date.now()
    });
  }

  async deleteEntry(project: ProjectRecord, path: string, type: EntryType): Promise<void> {
    await dbService.deleteFile(project.key, path, type);
  }

  async renameEntry(
    project: ProjectRecord,
    oldPath: string,
    newPath: string,
    type: EntryType
  ): Promise<void> {
    await dbService.renameFile(project.key, oldPath, newPath, type);
  }
}
