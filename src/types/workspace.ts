export type StorageMode = 'virtual' | 'physical';

export type FsStatus = 'ready' | 'dirty' | 'saving' | 'conflict' | 'missing-folder';

export type EntryType = 'file' | 'dir';

export interface ProjectRecord {
  key: string;
  name: string;
  mode: StorageMode;
  rootPath?: string | null;
  locked?: boolean;
  activeFile?: string;
  openTabs?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceFile {
  id?: number;
  projectKey: string;
  path: string;
  content: string;
  type: EntryType;
  updatedAt?: number;
  diskMtimeMs?: number;
}

export interface ExternalChangeEvent {
  type: 'create' | 'modify' | 'remove' | 'any';
  paths: string[];
}
