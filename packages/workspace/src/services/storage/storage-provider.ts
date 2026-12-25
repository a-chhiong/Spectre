import type {
  EntryType,
  ExternalChangeEvent,
  ProjectRecord,
  StorageMode,
  WorkspaceFile
} from '../../../../core/src/types/workspace';

export type UnwatchFn = () => void;

export interface WriteFileResult {
  diskMtimeMs?: number;
}

export interface StorageProvider {
  readonly mode: StorageMode;
  pickFolder?(title?: string): Promise<string | null>;
  listFiles(project: ProjectRecord): Promise<WorkspaceFile[]>;
  readFile(project: ProjectRecord, path: string): Promise<WorkspaceFile | null>;
  writeFile(
    project: ProjectRecord,
    path: string,
    content: string,
    expectedMtimeMs?: number
  ): Promise<WriteFileResult>;
  createDir(project: ProjectRecord, path: string): Promise<void>;
  deleteEntry(project: ProjectRecord, path: string, type: EntryType): Promise<void>;
  renameEntry(
    project: ProjectRecord,
    oldPath: string,
    newPath: string,
    type: EntryType
  ): Promise<void>;
  watchProject?(
    project: ProjectRecord,
    onExternalChange: (event: ExternalChangeEvent) => void
  ): Promise<UnwatchFn>;
}
