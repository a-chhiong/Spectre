import { BehaviorSubject, Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import JSZip from 'jszip';
import { dbService } from './db';
import { routerService } from '../infra/router';
import {
  getInitialProjectFiles,
  DEFAULT_MD,
  DEFAULT_PLANTUML_SHARED,
  DEFAULT_PLAIN_YAML,
  DEFAULT_PLAIN_JSON
} from '../../public/syntax_example.js';
import { buildTemplateFiles, type ProjectTemplateId } from '../utils/project-templates';
import { isTauri } from './storage/runtime';
import { saveFilePlatform } from './platform';
import { IndexedDBStorageProvider } from './storage/indexeddb-provider';
import { ConflictError, TauriFSStorageProvider } from './storage/tauri-fs-provider';
import type { StorageProvider, UnwatchFn } from './storage/storage-provider';
import type {
  EntryType,
  ExternalChangeEvent,
  FsStatus,
  ProjectRecord,
  StorageMode,
  WorkspaceFile
} from '../types/workspace';

interface PendingFileWrite {
  project: ProjectRecord;
  path: string;
  content: string;
  expectedMtimeMs?: number;
  timer: ReturnType<typeof setTimeout>;
}

export interface ConflictInfo {
  path: string;
  diskContent: string;
  diskMtimeMs?: number;
}

function makeProjectKey(): string {
  return 'project-' + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 11));
}

function basename(fsPath: string): string {
  const parts = fsPath.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || 'Local Folder';
}

export class ProjectManager {
  readonly isTauri: boolean;
  private readonly storage: StorageProvider;

  readonly projects$ = new BehaviorSubject<ProjectRecord[]>([]);
  readonly currentProjectKey$ = new BehaviorSubject<string>('');
  readonly files$ = new BehaviorSubject<WorkspaceFile[]>([]);
  readonly activeFile$ = new BehaviorSubject<WorkspaceFile | null>(null);
  readonly openTabs$ = new BehaviorSubject<string[]>([]);
  readonly theme$ = new BehaviorSubject<string>('light');
  readonly lineNumbers$ = new BehaviorSubject<boolean>(true);
  readonly locked$ = new BehaviorSubject<boolean>(true);
  readonly projectMode$: BehaviorSubject<StorageMode>;
  readonly fsStatus$ = new BehaviorSubject<FsStatus>('ready');
  readonly conflictInfo$ = new BehaviorSubject<ConflictInfo | null>(null);
  readonly dirtyPaths$ = new BehaviorSubject<string[]>([]);

  collapseTreeNextSwitch = false;

  private pendingWrites = new Map<string, PendingFileWrite>();
  private dirtyPaths = new Set<string>();
  private metadataSave$ = new Subject<void>();
  private unwatchCurrent: UnwatchFn | null = null;
  private refreshingTree = false;

  constructor() {
    this.isTauri = isTauri();
    this.storage = this.isTauri ? new TauriFSStorageProvider() : new IndexedDBStorageProvider();
    this.projectMode$ = new BehaviorSubject<StorageMode>(this.storage.mode);

    // Metadata persistence is separated from file writes so tab switches never drop edits
    this.metadataSave$.pipe(debounceTime(250)).subscribe(() => {
      void this.persistCurrentProjectMetadata();
    });
  }

  private emitDirtyPaths(): void {
    this.dirtyPaths$.next(Array.from(this.dirtyPaths));
  }

  private getCurrentProject(): ProjectRecord | undefined {
    const key = this.currentProjectKey$.value;
    return this.projects$.value.find((p) => p.key === key);
  }

  private async persistCurrentProjectMetadata(): Promise<void> {
    const project = this.getCurrentProject();
    if (!project) return;
    project.activeFile = this.activeFile$.value ? this.activeFile$.value.path : '';
    project.openTabs = this.openTabs$.value;
    await dbService.saveProject(project);
  }

  /**
   * Initialize the workspace: load theme, project list, and active project.
   */
  async init(): Promise<void> {
    const savedTheme = localStorage.getItem('spec_studio_theme') || 'light';
    this.theme$.next(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);

    await dbService.cleanDummyFiles();

    const savedLineNumbers = localStorage.getItem('spec_studio_linenumbers') !== 'false';
    this.lineNumbers$.next(savedLineNumbers);

    await this.refreshProjectList();

    routerService.init(this);
    const { projectKey: urlProjKey, filePath: urlFilePath } = routerService.parseHash();
    const projects = this.projects$.value;
    let targetProjKey: string | null = null;

    if (urlProjKey && projects.some((p) => p.key === urlProjKey)) {
      targetProjKey = urlProjKey;
    } else {
      const savedProjKey = localStorage.getItem('spec_studio_current_project');
      if (savedProjKey && projects.some((p) => p.key === savedProjKey)) {
        targetProjKey = savedProjKey;
      }
    }

    if (targetProjKey) {
      await this.switchProject(targetProjKey, urlFilePath);
    } else if (projects.length > 0) {
      await this.switchProject(projects[0].key, urlFilePath);
    } else if (!this.isTauri) {
      // Web Sandbox mode boots with a sample Default Project
      await this.createNewProject('Default Project');
    } else {
      // Tauri Physical mode provisions the same starter workspace in the app data folder.
      try {
        await this.createSampleProjectInTauri();
      } catch (err) {
        console.error('Failed to provision the Tauri sample project:', err);
        this.currentProjectKey$.next('');
        this.files$.next([]);
        this.openTabs$.next([]);
        this.activeFile$.next(null);
        this.fsStatus$.next('ready');
      }
    }
  }

  /**
   * Provision/register the bundled starter workspace inside Tauri's app data folder.
   * Reuses the folder if it already exists, so user edits are never overwritten.
   */
  async createSampleProjectInTauri(): Promise<boolean> {
    if (!this.isTauri) return false;
    const { invoke } = await import('@tauri-apps/api/core');
    const rootPath = await invoke<string>('ensure_sample_project_dir');
    const existing = this.projects$.value.find((p) => p.rootPath === rootPath);
    if (existing) {
      this.collapseTreeNextSwitch = true;
      await this.switchProject(existing.key, 'openapi/openapi.yaml');
      return true;
    }

    const key = makeProjectKey();
    const project: ProjectRecord = {
      key,
      name: 'Default Project',
      mode: 'physical',
      rootPath,
      locked: true,
      activeFile: '',
      openTabs: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    let existingFiles: WorkspaceFile[] = [];
    try {
      existingFiles = await this.storage.listFiles(project);
    } catch {
      existingFiles = [];
    }

    const existingPaths = new Set(
      existingFiles.filter((entry) => entry.type === 'file').map((entry) => entry.path)
    );
    const initialFiles = getInitialProjectFiles(key) as WorkspaceFile[];
    for (const entry of initialFiles) {
      // Backfill files added to the bundled default project in newer releases
      // without overwriting user edits to existing files.
      if (existingPaths.has(entry.path)) continue;
      if (entry.type === 'dir') {
        await this.storage.createDir(project, entry.path);
      } else {
        await this.storage.writeFile(project, entry.path, entry.content);
      }
    }

    await dbService.saveProject(project);
    await this.refreshProjectList();
    this.collapseTreeNextSwitch = true;
    await this.switchProject(key, existingFiles.some((f) => f.path === 'openapi/openapi.yaml') || existingFiles.length === 0 ? 'openapi/openapi.yaml' : null);
    return true;
  }

  async refreshProjectList(): Promise<void> {
    const allProjects = await dbService.getProjects();
    const expectedMode: StorageMode = this.isTauri ? 'physical' : 'virtual';
    const filtered = allProjects.filter((p) => p.mode === expectedMode);
    filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    this.projects$.next(filtered);
  }

  setTheme(theme: string): void {
    this.theme$.next(theme);
    localStorage.setItem('spec_studio_theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
  }

  setLineNumbers(visible: boolean): void {
    this.lineNumbers$.next(visible);
    localStorage.setItem('spec_studio_linenumbers', String(visible));
  }

  toggleLock(): void {
    const next = !this.locked$.value;
    this.locked$.next(next);
    const project = this.getCurrentProject();
    if (project) {
      project.locked = next;
      void dbService.saveProject(project);
    }
  }

  /**
   * Open an existing local folder in Tauri mode (100% Physical FS).
   */
  async openLocalFolder(): Promise<boolean> {
    if (!this.isTauri || !this.storage.pickFolder) return false;

    const selectedPath = await this.storage.pickFolder();
    if (!selectedPath) return false;

    const existing = this.projects$.value.find((p) => p.rootPath === selectedPath);
    if (existing) {
      this.collapseTreeNextSwitch = true;
      await this.switchProject(existing.key);
      return true;
    }

    const key = makeProjectKey();
    const project: ProjectRecord = {
      key,
      name: basename(selectedPath),
      mode: 'physical',
      rootPath: selectedPath,
      locked: true,
      activeFile: '',
      openTabs: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    await dbService.saveProject(project);
    await this.refreshProjectList();
    this.collapseTreeNextSwitch = true;
    await this.switchProject(key);
    return true;
  }

  /**
   * Relocate a missing local folder on disk (updates rootPath without touching files).
   */
  async relocateCurrentFolder(): Promise<boolean> {
    const project = this.getCurrentProject();
    if (!project || !this.isTauri || !this.storage.pickFolder) return false;

    const selectedPath = await this.storage.pickFolder();
    if (!selectedPath) return false;

    project.rootPath = selectedPath;
    project.name = basename(selectedPath);
    await dbService.saveProject(project);
    await this.refreshProjectList();
    await this.switchProject(project.key);
    return true;
  }

  /**
   * Create a new project (on disk in Tauri mode; in IndexedDB in Web mode).
   */
  async createNewProject(name: string, cleanStart = false, template?: ProjectTemplateId): Promise<boolean> {
    const key = makeProjectKey();

    const buildFiles = (): WorkspaceFile[] => {
      if (template) return buildTemplateFiles(key, template, name);
      if (cleanStart) return buildTemplateFiles(key, 'blank', name);
      return getInitialProjectFiles(key) as WorkspaceFile[];
    };

    const resolveDefaultOpen = (): string => {
      if (template === 'blank') return 'openapi.yaml';
      if (template === 'database-docs') return 'dbml/index.dbml';
      if (template === 'adr') return 'docs/adr-0001-template.md';
      if (template === 'api-spec' || template === 'sample') return 'openapi/openapi.yaml';
      return cleanStart ? 'openapi.yaml' : 'openapi/openapi.yaml';
    };

    if (this.isTauri) {
      if (!this.storage.pickFolder) return false;
      const selectedPath = await this.storage.pickFolder();
      if (!selectedPath) return false;

      const project: ProjectRecord = {
        key,
        name: name || basename(selectedPath),
        mode: 'physical',
        rootPath: selectedPath,
        locked: true,
        activeFile: '',
        openTabs: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      const initialFiles = buildFiles();
      for (const entry of initialFiles) {
        if (entry.type === 'dir') {
          await this.storage.createDir(project, entry.path);
        } else {
          await this.storage.writeFile(project, entry.path, entry.content);
        }
      }

      await dbService.saveProject(project);
      await this.refreshProjectList();
      await this.switchProject(key, resolveDefaultOpen());
      return true;
    }

    const project: ProjectRecord = {
      key,
      name,
      mode: 'virtual',
      rootPath: null,
      locked: true,
      activeFile: '',
      openTabs: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    await dbService.saveProject(project);

    const initialFiles = buildFiles();
    await dbService.saveFilesBulk(initialFiles);
    await this.refreshProjectList();
    await this.switchProject(key, resolveDefaultOpen());
    return true;
  }

  private stopWatcher(): void {
    if (this.unwatchCurrent) {
      this.unwatchCurrent();
      this.unwatchCurrent = null;
    }
  }

  /**
   * Switch active project cleanly (flushing pending writes first).
   */
  async switchProject(key: string, targetFilePath: string | null = null): Promise<void> {
    try {
      await this.flushPendingWrites();
    } catch (err) {
      // Abort the switch so unsaved edits remain in memory instead of being discarded.
      console.error('Failed to flush pending writes before switching projects:', err);
      this.fsStatus$.next('dirty');
      return;
    }
    this.stopWatcher();
    this.dirtyPaths.clear();
    this.emitDirtyPaths();
    this.conflictInfo$.next(null);

    localStorage.setItem('spec_studio_current_project', key);
    this.currentProjectKey$.next(key);

    const project = this.projects$.value.find((p) => p.key === key);
    if (!project) return;

    this.projectMode$.next(project.mode);
    this.locked$.next(project.locked !== false);

    let files: WorkspaceFile[] = [];
    try {
      files = await this.storage.listFiles(project);
      this.fsStatus$.next('ready');
    } catch (err) {
      if (err instanceof Error && err.message === 'FOLDER_NOT_FOUND') {
        this.files$.next([]);
        this.openTabs$.next([]);
        this.activeFile$.next(null);
        this.fsStatus$.next('missing-folder');
        return;
      }
      throw err;
    }

    if (project.mode === 'virtual') {
      const rolePermsFile = files.find((f) => f.path === 'dbml/schemas/role_permissions.dbml');
      if (rolePermsFile && !rolePermsFile.content.includes("use * from './auth'")) {
        rolePermsFile.content = "use * from './auth'\n\n" + rolePermsFile.content;
        await dbService.saveFile(rolePermsFile);
      }
      // Replace legacy starter documents (markdown-it demo or removed @import syntax)
      // with the current Spectre showcase and ensure its PlantUML include target exists.
      const descFile = files.find((f) => f.path === 'markdown/description.md' && f.type === 'file');
      const isLegacyStarter =
        !!descFile &&
        (/__Advertisement/i.test(descFile.content) ||
          descFile.content.includes('nodeca.github.io/pica') ||
          descFile.content.includes('You will like those projects!') ||
          descFile.content.includes('@import "../mermaid/template.mmd"') ||
          descFile.content.includes('@import "../plantuml/template.puml"') ||
          descFile.content.includes('More Actions → Preview Style'));
      const isOldShowcaseStarter =
        !!descFile &&
        descFile.content.startsWith('# Spectre Project Documentation') &&
        descFile.content.includes('full Markdown feature showcase');
      if (descFile && (isLegacyStarter || isOldShowcaseStarter)) {
        descFile.content = DEFAULT_MD as string;
        await dbService.saveFile(descFile);
      }
      // Ensure starter showcase companions exist (PlantUML include + plain YAML/JSON samples),
      // including projects migrated before those samples were introduced.
      const isShowcaseStarter =
        !!descFile &&
        (isLegacyStarter ||
          isOldShowcaseStarter ||
          descFile.content.includes('Spectre Project Documentation'));
      if (isShowcaseStarter) {
        const starterExtras: Array<{ path: string; content: string }> = [
          { path: 'plantuml/shared.puml', content: DEFAULT_PLANTUML_SHARED as string },
          { path: 'data/settings.yaml', content: DEFAULT_PLAIN_YAML as string },
          { path: 'data/sample.json', content: DEFAULT_PLAIN_JSON as string }
        ];
        for (const extra of starterExtras) {
          if (files.some((f) => f.path === extra.path)) continue;
          const extraFile: WorkspaceFile = {
            projectKey: project.key,
            path: extra.path,
            content: extra.content,
            type: 'file',
            updatedAt: Date.now()
          };
          files.push(extraFile);
          await dbService.saveFile(extraFile);
        }
        const settingsSample = files.find((f) => f.path === 'data/settings.yaml' && f.type === 'file');
        if (settingsSample && settingsSample.content.includes('(not OpenAPI) ? opens')) {
          settingsSample.content = settingsSample.content.replace(
            '(not OpenAPI) ? opens',
            '(not OpenAPI) - opens'
          );
          await dbService.saveFile(settingsSample);
        }
      }
    }

    this.files$.next(files);

    const openTabs = (project.openTabs || []).filter((tab) =>
      files.some((f) => f.path === tab && f.type === 'file')
    );

    let activePath = targetFilePath || project.activeFile || openTabs[0] || '';
    if (targetFilePath && files.some((f) => f.path === targetFilePath && f.type === 'file')) {
      if (!openTabs.includes(targetFilePath)) {
        openTabs.push(targetFilePath);
      }
      activePath = targetFilePath;
    } else if (
      project.mode === 'physical' &&
      !activePath &&
      files.some((f) => f.type === 'file')
    ) {
      const preferred =
        files.find((f) => f.type === 'file' && f.path.toLowerCase() === 'readme.md') ||
        files.find((f) => f.type === 'file');
      if (preferred) {
        activePath = preferred.path;
        if (!openTabs.includes(activePath)) {
          openTabs.push(activePath);
        }
      }
    }

    this.openTabs$.next(openTabs);

    const activeFile = files.find((f) => f.path === activePath && f.type === 'file') || null;
    this.activeFile$.next(activeFile);

    project.openTabs = openTabs;
    project.activeFile = activeFile ? activeFile.path : '';
    await dbService.saveProject(project);

    if (project.mode === 'physical' && this.storage.watchProject) {
      this.unwatchCurrent = await this.storage.watchProject(project, (event) => {
        void this.handleExternalChange(project.key, event);
      });
    }
  }

  private async handleExternalChange(projectKey: string, event: ExternalChangeEvent): Promise<void> {
    if (this.currentProjectKey$.value !== projectKey) return;
    const project = this.getCurrentProject();
    if (!project) return;

    const active = this.activeFile$.value;
    if (active && event.paths.includes(active.path)) {
      if (this.dirtyPaths.has(active.path)) {
        const diskFile = await this.storage.readFile(project, active.path);
        if (diskFile && diskFile.content !== active.content) {
          this.conflictInfo$.next({
            path: active.path,
            diskContent: diskFile.content,
            diskMtimeMs: diskFile.diskMtimeMs
          });
          this.fsStatus$.next('conflict');
        }
        return;
      }
    }

    if (this.refreshingTree) return;
    this.refreshingTree = true;
    try {
      const latestFiles = await this.storage.listFiles(project);

      // Keep any dirty in-memory file buffers untouched while updating clean files from disk
      const merged = latestFiles.map((diskFile) => {
        if (this.dirtyPaths.has(diskFile.path)) {
          const inMemory = this.files$.value.find((f) => f.path === diskFile.path);
          return inMemory || diskFile;
        }
        return diskFile;
      });
      this.files$.next(merged);

      // Prune open tabs that were deleted externally
      const nextTabs = this.openTabs$.value.filter((tab) =>
        merged.some((f) => f.path === tab && f.type === 'file')
      );
      if (nextTabs.length !== this.openTabs$.value.length) {
        this.openTabs$.next(nextTabs);
      }

      if (active) {
        const updatedActive = merged.find((f) => f.path === active.path && f.type === 'file') || null;
        if (updatedActive && !this.dirtyPaths.has(active.path)) {
          if (
            updatedActive.content !== active.content ||
            updatedActive.diskMtimeMs !== active.diskMtimeMs
          ) {
            this.activeFile$.next(updatedActive);
          }
        } else if (!updatedActive) {
          this.activeFile$.next(
            nextTabs.length > 0
              ? merged.find((f) => f.path === nextTabs[0] && f.type === 'file') || null
              : null
          );
        }
      }
    } catch {
      // Ignore transient watcher read errors
    } finally {
      this.refreshingTree = false;
    }
  }

  /**
   * Close a local folder in Tauri mode (removes workspace entry only — NEVER deletes disk files).
   */
  async closeFolder(key: string): Promise<void> {
    try {
      await this.flushPendingWrites(key);
    } catch (err) {
      console.error('Failed to flush pending writes before closing folder:', err);
      this.fsStatus$.next('dirty');
      return;
    }
    if (this.currentProjectKey$.value === key) {
      this.stopWatcher();
    }

    await dbService.deleteProject(key);
    await this.refreshProjectList();

    if (this.currentProjectKey$.value === key) {
      const remaining = this.projects$.value;
      if (remaining.length > 0) {
        await this.switchProject(remaining[0].key);
      } else {
        localStorage.removeItem('spec_studio_current_project');
        this.dirtyPaths.clear();
        this.emitDirtyPaths();
        this.currentProjectKey$.next('');
        this.files$.next([]);
        this.openTabs$.next([]);
        this.activeFile$.next(null);
        this.fsStatus$.next('ready');
      }
    }
  }

  /**
   * Delete a project from browser IndexedDB (Virtual mode) or close folder (Tauri mode).
   */
  async deleteProject(key: string): Promise<void> {
    if (this.isTauri) {
      await this.closeFolder(key);
      return;
    }

    await this.flushPendingWrites(key);
    await dbService.deleteProject(key);
    await this.refreshProjectList();

    const currentKey = this.currentProjectKey$.value;
    if (currentKey === key) {
      const remaining = this.projects$.value;
      if (remaining.length > 0) {
        await this.switchProject(remaining[0].key);
      } else {
        await this.createNewProject('Default Project', false);
      }
    }
  }

  /**
   * Update active file content in memory and queue per-path debounced write.
   */
  updateActiveFileContent(content: string): void {
    const file = this.activeFile$.value;
    const project = this.getCurrentProject();
    if (!file || !project || file.content === content) return;

    const updatedFile: WorkspaceFile = {
      ...file,
      content,
      updatedAt: Date.now()
    };

    this.activeFile$.next(updatedFile);
    this.files$.next(this.files$.value.map((f) => (f.path === file.path ? updatedFile : f)));

    this.dirtyPaths.add(file.path);
    this.emitDirtyPaths();
    this.fsStatus$.next('dirty');

    const pendingKey = `${project.key}::${file.path}`;
    const existing = this.pendingWrites.get(pendingKey);
    if (existing) {
      clearTimeout(existing.timer);
    }

    const timer = setTimeout(() => {
      void this.commitPendingWrite(pendingKey).catch((err) => {
        console.error(`Autosave failed for "${file.path}":`, err);
      });
    }, 500);

    this.pendingWrites.set(pendingKey, {
      project,
      path: file.path,
      content,
      expectedMtimeMs: existing ? existing.expectedMtimeMs : file.diskMtimeMs,
      timer
    });
  }

  private async commitPendingWrite(pendingKey: string): Promise<void> {
    const entry = this.pendingWrites.get(pendingKey);
    if (!entry) return;
    this.pendingWrites.delete(pendingKey);
    clearTimeout(entry.timer);

    this.fsStatus$.next('saving');
    try {
      const result = await this.storage.writeFile(
        entry.project,
        entry.path,
        entry.content,
        entry.expectedMtimeMs
      );

      this.dirtyPaths.delete(entry.path);
      this.emitDirtyPaths();

      if (this.currentProjectKey$.value === entry.project.key && result.diskMtimeMs) {
        const updateMtime = (f: WorkspaceFile): WorkspaceFile =>
          f.path === entry.path ? { ...f, diskMtimeMs: result.diskMtimeMs } : f;

        this.files$.next(this.files$.value.map(updateMtime));
        if (this.activeFile$.value?.path === entry.path) {
          this.activeFile$.next(updateMtime(this.activeFile$.value));
        }
      }

      if (this.dirtyPaths.size === 0 && !this.conflictInfo$.value) {
        this.fsStatus$.next('ready');
      }
      this.metadataSave$.next();
    } catch (err) {
      if (err instanceof ConflictError) {
        const diskFile = await this.storage.readFile(entry.project, entry.path);
        this.conflictInfo$.next({
          path: entry.path,
          diskContent: diskFile ? diskFile.content : '',
          diskMtimeMs: err.diskMtimeMs
        });
        this.fsStatus$.next('conflict');
        return;
      }
      // Keep the file marked dirty so the user can retry with Ctrl/Cmd+S.
      this.fsStatus$.next('dirty');
      throw err;
    }
  }

  async flushPendingWrites(projectKey?: string): Promise<void> {
    const keys = Array.from(this.pendingWrites.keys()).filter(
      (k) => !projectKey || k.startsWith(`${projectKey}::`)
    );
    for (const k of keys) {
      await this.commitPendingWrite(k);
    }
  }

  async saveActiveFileNow(): Promise<void> {
    const project = this.getCurrentProject();
    const active = this.activeFile$.value;
    if (!project || !active) return;

    const pendingKey = `${project.key}::${active.path}`;
    if (this.pendingWrites.has(pendingKey)) {
      await this.commitPendingWrite(pendingKey);
      return;
    }

    if (this.dirtyPaths.has(active.path) || project.mode === 'physical') {
      this.fsStatus$.next('saving');
      try {
        const result = await this.storage.writeFile(
          project,
          active.path,
          active.content,
          active.diskMtimeMs
        );
        this.dirtyPaths.delete(active.path);
        this.emitDirtyPaths();
        if (result.diskMtimeMs) {
          const updated = { ...active, diskMtimeMs: result.diskMtimeMs };
          this.activeFile$.next(updated);
          this.files$.next(this.files$.value.map((f) => (f.path === active.path ? updated : f)));
        }
        this.fsStatus$.next('ready');
      } catch (err) {
        if (err instanceof ConflictError) {
          const diskFile = await this.storage.readFile(project, active.path);
          this.conflictInfo$.next({
            path: active.path,
            diskContent: diskFile ? diskFile.content : '',
            diskMtimeMs: err.diskMtimeMs
          });
          this.fsStatus$.next('conflict');
        } else {
          console.error(`Failed to save "${active.path}":`, err);
          this.fsStatus$.next('dirty');
        }
      }
    }
  }

  async resolveConflict(action: 'reload' | 'overwrite'): Promise<void> {
    const project = this.getCurrentProject();
    const conflict = this.conflictInfo$.value;
    if (!project || !conflict) return;

    const pendingKey = `${project.key}::${conflict.path}`;
    const existingPending = this.pendingWrites.get(pendingKey);
    if (existingPending) {
      clearTimeout(existingPending.timer);
      this.pendingWrites.delete(pendingKey);
    }

    if (action === 'reload') {
      const diskFile = await this.storage.readFile(project, conflict.path);
      this.dirtyPaths.delete(conflict.path);
      this.emitDirtyPaths();
      this.conflictInfo$.next(null);
      if (diskFile) {
        this.files$.next(this.files$.value.map((f) => (f.path === conflict.path ? diskFile : f)));
        if (this.activeFile$.value?.path === conflict.path) {
          this.activeFile$.next(diskFile);
        }
      }
      if (this.dirtyPaths.size === 0) {
        this.fsStatus$.next('ready');
      }
    } else {
      const current =
        this.activeFile$.value?.path === conflict.path
          ? this.activeFile$.value
          : this.files$.value.find((f) => f.path === conflict.path);
      if (current) {
        const res = await this.storage.writeFile(project, current.path, current.content);
        this.dirtyPaths.delete(current.path);
        this.emitDirtyPaths();
        this.conflictInfo$.next(null);
        const updated = { ...current, diskMtimeMs: res.diskMtimeMs };
        this.files$.next(this.files$.value.map((f) => (f.path === current.path ? updated : f)));
        if (this.activeFile$.value?.path === current.path) {
          this.activeFile$.next(updated);
        }
      }
      if (this.dirtyPaths.size === 0) {
        this.fsStatus$.next('ready');
      }
    }
  }

  /**
   * Create a file or folder in the active storage provider.
   */
  async createFile(path: string, type: EntryType = 'file', content = ''): Promise<void> {
    const project = this.getCurrentProject();
    if (!project) return;

    if (type === 'dir') {
      await this.storage.createDir(project, path);
    } else {
      await this.storage.writeFile(project, path, content);
    }

    const files = await this.storage.listFiles(project);
    this.files$.next(files);

    if (type === 'file') {
      this.openTab(path);
    }
  }

  /**
   * Delete a file or folder from the active storage provider.
   */
  async deleteFile(path: string, type: EntryType = 'file'): Promise<void> {
    const project = this.getCurrentProject();
    if (!project) return;

    // Discard pending writes for deleted path(s)
    for (const key of Array.from(this.pendingWrites.keys())) {
      const pendingPath = key.split('::')[1] || '';
      if (
        (type === 'file' && pendingPath === path) ||
        (type === 'dir' && (pendingPath === path || pendingPath.startsWith(path + '/')))
      ) {
        const item = this.pendingWrites.get(key);
        if (item) clearTimeout(item.timer);
        this.pendingWrites.delete(key);
        this.dirtyPaths.delete(pendingPath);
      }
    }
    for (const dirtyPath of Array.from(this.dirtyPaths)) {
      if (
        (type === 'file' && dirtyPath === path) ||
        (type === 'dir' && (dirtyPath === path || dirtyPath.startsWith(path + '/')))
      ) {
        this.dirtyPaths.delete(dirtyPath);
      }
    }
    this.emitDirtyPaths();
    if (this.dirtyPaths.size === 0 && !this.conflictInfo$.value) {
      this.fsStatus$.next('ready');
    }

    await this.storage.deleteEntry(project, path, type);

    let openTabs = this.openTabs$.value;
    if (type === 'file') {
      openTabs = openTabs.filter((t) => t !== path);
    } else {
      openTabs = openTabs.filter((t) => t !== path && !t.startsWith(path + '/'));
    }
    this.openTabs$.next(openTabs);

    const active = this.activeFile$.value;
    const activeDeleted =
      active &&
      (type === 'file' ? active.path === path : active.path === path || active.path.startsWith(path + '/'));

    const files = await this.storage.listFiles(project);
    this.files$.next(files);

    if (activeDeleted) {
      if (openTabs.length > 0) {
        this.setActiveFile(openTabs[0]);
      } else {
        const nextFile = files.find((f) => f.type === 'file');
        if (nextFile) {
          this.openTab(nextFile.path);
        } else {
          this.activeFile$.next(null);
        }
      }
    } else if (active) {
      const synced = files.find((f) => f.path === active.path);
      if (synced) this.activeFile$.next(synced);
    }

    this.metadataSave$.next();
  }

  /**
   * Rename a file or folder in the active storage provider.
   */
  async renameFile(oldPath: string, newPath: string, type: EntryType = 'file'): Promise<void> {
    const project = this.getCurrentProject();
    if (!project) return;

    await this.flushPendingWrites(project.key);
    await this.storage.renameEntry(project, oldPath, newPath, type);

    const openTabs = this.openTabs$.value.map((tab) => {
      if (type === 'file' && tab === oldPath) return newPath;
      if (type === 'dir') {
        if (tab === oldPath) return newPath;
        if (tab.startsWith(oldPath + '/')) {
          return newPath + tab.substring(oldPath.length);
        }
      }
      return tab;
    });
    this.openTabs$.next(openTabs);

    const active = this.activeFile$.value;
    let newActivePath = active ? active.path : '';
    if (active) {
      if (type === 'file' && active.path === oldPath) {
        newActivePath = newPath;
      } else if (type === 'dir') {
        if (active.path === oldPath) {
          newActivePath = newPath;
        } else if (active.path.startsWith(oldPath + '/')) {
          newActivePath = newPath + active.path.substring(oldPath.length);
        }
      }
    }

    const files = await this.storage.listFiles(project);
    this.files$.next(files);

    if (newActivePath) {
      const updatedActive = files.find((f) => f.path === newActivePath);
      if (updatedActive) this.activeFile$.next(updatedActive);
    }

    this.metadataSave$.next();
  }

  openTab(path: string): void {
    const tabs = this.openTabs$.value;
    if (!tabs.includes(path)) {
      this.openTabs$.next([...tabs, path]);
    }
    this.setActiveFile(path);
  }

  isPathDirty(path: string): boolean {
    return this.dirtyPaths.has(path) || this.conflictInfo$.value?.path === path;
  }

  getDirtyPaths(paths?: string[]): string[] {
    if (paths) {
      return paths.filter((p) => this.isPathDirty(p));
    }
    const unique = new Set(this.dirtyPaths);
    if (this.conflictInfo$.value?.path) {
      unique.add(this.conflictInfo$.value.path);
    }
    return Array.from(unique);
  }

  hasUnsavedChanges(paths?: string[]): boolean {
    return this.getDirtyPaths(paths).length > 0 || (!paths && this.pendingWrites.size > 0);
  }

  async savePathsNow(paths?: string[]): Promise<boolean> {
    const targetSet = paths ? new Set(paths) : null;
    const pendingKeys = Array.from(this.pendingWrites.entries())
      .filter(([, entry]) => !targetSet || targetSet.has(entry.path))
      .map(([k]) => k);

    for (const k of pendingKeys) {
      try {
        await this.commitPendingWrite(k);
      } catch {
        // Leave path dirty so close confirmation stays open
      }
    }

    const project = this.getCurrentProject();
    const remainingDirty = (paths ?? Array.from(this.dirtyPaths)).filter((p) => this.isPathDirty(p));

    if (project) {
      for (const dirtyPath of remainingDirty) {
        const file =
          this.activeFile$.value?.path === dirtyPath
            ? this.activeFile$.value
            : this.files$.value.find((f) => f.path === dirtyPath && f.type === 'file');
        if (!file) continue;

        this.fsStatus$.next('saving');
        try {
          const result = await this.storage.writeFile(
            project,
            file.path,
            file.content,
            file.diskMtimeMs
          );
          this.dirtyPaths.delete(file.path);
          if (this.conflictInfo$.value?.path === file.path) {
            this.conflictInfo$.next(null);
          }
          if (result.diskMtimeMs) {
            const updated = { ...file, diskMtimeMs: result.diskMtimeMs };
            this.files$.next(this.files$.value.map((f) => (f.path === file.path ? updated : f)));
            if (this.activeFile$.value?.path === file.path) {
              this.activeFile$.next(updated);
            }
          }
        } catch (err) {
          if (err instanceof ConflictError) {
            const diskFile = await this.storage.readFile(project, file.path);
            this.conflictInfo$.next({
              path: file.path,
              diskContent: diskFile ? diskFile.content : '',
              diskMtimeMs: err.diskMtimeMs
            });
            this.fsStatus$.next('conflict');
          } else {
            this.fsStatus$.next('dirty');
          }
        }
      }
      this.emitDirtyPaths();
      if (this.dirtyPaths.size === 0 && !this.conflictInfo$.value) {
        this.fsStatus$.next('ready');
      }
    }

    return !this.hasUnsavedChanges(paths);
  }

  async discardUnsavedChanges(paths?: string[]): Promise<void> {
    const target = paths ? new Set(paths) : null;
    const discarded = new Set<string>();

    for (const [key, entry] of Array.from(this.pendingWrites.entries())) {
      if (!target || target.has(entry.path)) {
        clearTimeout(entry.timer);
        this.pendingWrites.delete(key);
        discarded.add(entry.path);
      }
    }

    if (!target) {
      for (const p of this.dirtyPaths) discarded.add(p);
      this.dirtyPaths.clear();
    } else {
      for (const p of target) {
        if (this.dirtyPaths.delete(p)) discarded.add(p);
      }
    }

    if (this.conflictInfo$.value && (!target || target.has(this.conflictInfo$.value.path))) {
      discarded.add(this.conflictInfo$.value.path);
      this.conflictInfo$.next(null);
    }

    this.emitDirtyPaths();

    const project = this.getCurrentProject();
    if (project && discarded.size > 0) {
      for (const p of discarded) {
        try {
          const saved = await this.storage.readFile(project, p);
          if (saved) {
            this.files$.next(this.files$.value.map((f) => (f.path === p ? saved : f)));
            if (this.activeFile$.value?.path === p) {
              this.activeFile$.next(saved);
            }
          }
        } catch {
          // Ignore missing files on disk
        }
      }
    }

    if (this.dirtyPaths.size === 0 && !this.conflictInfo$.value) {
      this.fsStatus$.next('ready');
    }
  }

  closeTab(path: string): void {
    const tabs = this.openTabs$.value;
    const nextTabs = tabs.filter((t) => t !== path);
    this.openTabs$.next(nextTabs);

    const active = this.activeFile$.value;
    if (active && active.path === path) {
      if (nextTabs.length > 0) {
        this.setActiveFile(nextTabs[nextTabs.length - 1]);
      } else {
        this.activeFile$.next(null);
      }
    }

    this.metadataSave$.next();
  }

  closeAllTabs(): void {
    this.openTabs$.next([]);
    this.activeFile$.next(null);
    this.metadataSave$.next();
  }

  closeOtherTabs(keepPath: string): void {
    const tabs = this.openTabs$.value;
    if (!tabs.includes(keepPath)) return;

    this.openTabs$.next([keepPath]);
    this.setActiveFile(keepPath);
    this.metadataSave$.next();
  }

  reorderTabs(tabs: string[]): void {
    this.openTabs$.next(tabs);
    this.metadataSave$.next();
  }

  setActiveFile(path: string): void {
    void this.flushPendingWrites().catch((err) => {
      console.error('Failed to flush pending writes while switching files:', err);
    });
    const file = this.files$.value.find((f) => f.path === path);
    if (file) {
      this.activeFile$.next(file);
      this.metadataSave$.next();
    }
  }

  /**
   * Immediately persist multiple text file updates (used by workspace replace and symbol rename).
   */
  async applyWorkspaceEdits(updates: Array<{ path: string; content: string }>): Promise<void> {
    const project = this.getCurrentProject();
    if (!project) return;
    if (this.locked$.value) throw new Error('Project is locked. Unlock it to edit files.');
    if (updates.length === 0) return;

    this.fsStatus$.next('saving');
    try {
      const nextFiles = [...this.files$.value];
      for (const update of updates) {
        const result = await this.storage.writeFile(project, update.path, update.content);
        const idx = nextFiles.findIndex((f) => f.path === update.path && f.type === 'file');
        if (idx !== -1) {
          nextFiles[idx] = {
            ...nextFiles[idx],
            content: update.content,
            updatedAt: Date.now(),
            diskMtimeMs: result.diskMtimeMs ?? nextFiles[idx].diskMtimeMs
          };
        }
        const pendingKey = `${project.key}::${update.path}`;
        const pending = this.pendingWrites.get(pendingKey);
        if (pending) {
          clearTimeout(pending.timer);
          this.pendingWrites.delete(pendingKey);
        }
        this.dirtyPaths.delete(update.path);
      }
      this.files$.next(nextFiles);
      const active = this.activeFile$.value;
      if (active) {
        const updatedActive = nextFiles.find((f) => f.path === active.path && f.type === 'file');
        if (updatedActive && updatedActive.content !== active.content) {
          this.activeFile$.next(updatedActive);
        }
      }
      this.emitDirtyPaths();
      this.metadataSave$.next();
      if (this.dirtyPaths.size === 0 && !this.conflictInfo$.value) {
        this.fsStatus$.next('ready');
      }
    } catch (err) {
      console.error('Failed to apply workspace edits:', err);
      this.fsStatus$.next('dirty');
      throw err;
    }
  }

  async exportProjectZip(): Promise<void> {
    const zip = new JSZip();
    const files = this.files$.value;

    files.forEach((f) => {
      if (f.type === 'file') {
        zip.file(f.path, f.content);
      } else {
        zip.folder(f.path);
      }
    });

    const project = this.getCurrentProject();
    const filename = `${project ? project.name : 'spectre-project'}.zip`;

    const blob = await zip.generateAsync({ type: 'blob' });
    await saveFilePlatform(filename, blob, 'application/zip');
  }

  async importProjectZip(zipFile: File): Promise<void> {
    const zip = await JSZip.loadAsync(zipFile);
    const filesToSave: WorkspaceFile[] = [];
    const projectKey = makeProjectKey();

    let projName = zipFile.name.replace(/\.[^/.]+$/, '');
    if (!projName) projName = 'Imported Project';

    for (const [relativePath, fileEntry] of Object.entries(zip.files)) {
      const pathSegments = relativePath.split('/');
      const filename = pathSegments.pop() || '';

      if (
        pathSegments.includes('__MACOSX') ||
        filename === '.DS_Store' ||
        filename.startsWith('._') ||
        relativePath.endsWith('.DS_Store')
      ) {
        continue;
      }

      if (fileEntry.dir) {
        filesToSave.push({
          projectKey,
          path: relativePath.replace(/\/$/, ''),
          content: '',
          type: 'dir'
        });
      } else {
        const content = await fileEntry.async('string');
        filesToSave.push({
          projectKey,
          path: relativePath,
          content,
          type: 'file'
        });
      }
    }

    if (filesToSave.length === 0) {
      throw new Error('ZIP file is empty.');
    }

    if (this.isTauri) {
      if (!this.storage.pickFolder) throw new Error('Folder picker unavailable.');
      const selectedPath = await this.storage.pickFolder();
      if (!selectedPath) return;
      const project: ProjectRecord = {
        key: projectKey,
        name: projName,
        mode: 'physical',
        rootPath: selectedPath,
        locked: true,
        activeFile: '',
        openTabs: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      for (const entry of filesToSave) {
        const targetPath = entry.path.startsWith(projName + '/')
          ? entry.path.slice(projName.length + 1)
          : entry.path;
        if (!targetPath) continue;
        if (entry.type === 'dir') {
          await this.storage.createDir(project, targetPath);
        } else {
          await this.storage.writeFile(project, targetPath, entry.content);
        }
      }
      await dbService.saveProject(project);
      await this.refreshProjectList();
      this.collapseTreeNextSwitch = true;
      await this.switchProject(projectKey);
      return;
    }

    const project: ProjectRecord = {
      key: projectKey,
      name: projName,
      mode: 'virtual',
      rootPath: null,
      locked: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      activeFile: '',
      openTabs: []
    };

    await dbService.saveProject(project);
    await dbService.saveFilesBulk(filesToSave);
    await this.refreshProjectList();
    this.collapseTreeNextSwitch = true;
    await this.switchProject(projectKey);
  }

  async importProjectFolder(fileList: FileList): Promise<void> {
    const filesToSave: WorkspaceFile[] = [];
    const projectKey = makeProjectKey();
    let projName = 'Imported Folder';

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i] as File & { webkitRelativePath?: string };
      const path = file.webkitRelativePath || file.name;

      if (i === 0 && file.webkitRelativePath) {
        projName = file.webkitRelativePath.split('/')[0];
      }

      const pathSegments = path.split('/');
      pathSegments.shift();
      const cleanPath = pathSegments.join('/');

      if (!cleanPath) continue;

      const cleanSegments = cleanPath.split('/');
      const filename = cleanSegments.pop() || '';

      if (
        cleanSegments.includes('__MACOSX') ||
        filename === '.DS_Store' ||
        filename.startsWith('._') ||
        cleanPath.endsWith('.DS_Store')
      ) {
        continue;
      }

      const content = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.readAsText(file);
      });

      const parts = cleanPath.split('/');
      parts.pop();
      let dirAccumulator = '';
      parts.forEach((part) => {
        dirAccumulator = dirAccumulator ? `${dirAccumulator}/${part}` : part;
        if (!filesToSave.some((f) => f.type === 'dir' && f.path === dirAccumulator)) {
          filesToSave.push({
            projectKey,
            path: dirAccumulator,
            content: '',
            type: 'dir'
          });
        }
      });

      filesToSave.push({
        projectKey,
        path: cleanPath,
        content,
        type: 'file'
      });
    }

    if (filesToSave.length === 0) {
      throw new Error('No files found in folder.');
    }

    const project: ProjectRecord = {
      key: projectKey,
      name: projName,
      mode: 'virtual',
      rootPath: null,
      locked: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      activeFile: '',
      openTabs: []
    };

    await dbService.saveProject(project);
    await dbService.saveFilesBulk(filesToSave);
    await this.refreshProjectList();
    this.collapseTreeNextSwitch = true;
    await this.switchProject(projectKey);
  }
}

export const projectManager = new ProjectManager();
