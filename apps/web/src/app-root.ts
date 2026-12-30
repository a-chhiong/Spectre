import { LitElement, html, type TemplateResult } from 'lit';
import { ContextProvider } from '@lit/context';
import type { Subscription } from 'rxjs';
import { WorkspaceContext } from './workspace-context';
import { projectManager } from '../../../packages/state/project-manager';
import { commandService } from '../../../packages/state/commands';
import { settingsService, MERMAID_THEME_CHOICES, MERMAID_FIT_MODES } from '../../../packages/state/settings';
import { gitService } from '../../../packages/state/git/git-service';
import { updateService } from '../../../packages/state/update-service';
import { showToast } from '../../../packages/ui/toast';
import { createTauriGitProvider } from '../../../packages/state/git/tauri-git-provider';
import { findPointerLine } from '../../../packages/core/workspace/symbol-refs';
import { resolvePath } from '../../../packages/core/workspace/path-utils';
import type { DialogOptions } from '../../../packages/ui/app-dialog';
import type { WorkspaceFile } from '../../../packages/core/types/workspace';
import type { TableStyle } from '../../../packages/core/markdown/markdown-render';
import './layout/activity-rail';
import './layout/workspace-status-bar';
import './layout/command-palette';

function gotoLineWhenReady(path: string, line: number, column = 1): void {
  const dispatch = () => {
    window.dispatchEvent(
      new CustomEvent('spectre-editor-command', {
        detail: { command: 'goto-line', line, column, path }
      })
    );
  };
  dispatch();
  setTimeout(dispatch, 60);
}

const LAYOUTS = ['split', 'editor', 'preview'] as const;
const EXPLORER_VIEWS = ['files', 'search', 'projects', 'git'] as const;
type AppLayout = (typeof LAYOUTS)[number];
type ExplorerView = (typeof EXPLORER_VIEWS)[number];

function isAppLayout(value: unknown): value is AppLayout {
  return typeof value === 'string' && (LAYOUTS as readonly string[]).includes(value);
}

function isExplorerView(value: unknown): value is ExplorerView {
  return typeof value === 'string' && (EXPLORER_VIEWS as readonly string[]).includes(value);
}

interface ShowGlobalDialogDetail {
  options: DialogOptions;
  resolve: (value: unknown) => void;
}

interface ShowGlobalDialogRequest {
  detail: ShowGlobalDialogDetail;
}

interface TogglePanelDetail {
  panel?: string;
}

interface OpenRefFileDetail {
  refPath?: string;
  pointer?: string | null;
}

interface FolderTreeElement extends HTMLElement {
  promptCreateFile?: (parentPath?: string) => Promise<void>;
  promptCreateFolder?: (parentPath?: string) => Promise<void>;
}

interface SearchPanelElement extends HTMLElement {
  setQuery?: (value: string) => void;
  focusSearch?: () => void;
}

interface GlobalDialogElement extends HTMLElement {
  open: (options: DialogOptions) => Promise<unknown>;
}

export class AppRoot extends LitElement {
  static properties = {
    treeVisible: { type: Boolean },
    explorerView: { type: String },
    layout: { type: String },
    phoneMode: { type: Boolean },
    activeFile: { type: Object },
    files: { type: Array }
  };

  treeVisible = true;
  explorerView: ExplorerView = 'files';
  layout: AppLayout = 'split';
  phoneMode = false;
  activeFile: WorkspaceFile | null = null;
  files: WorkspaceFile[] = [];

  private _desktopSnapshot: { treeVisible: boolean } | null = null;
  private _focusRestore: { layout: AppLayout; treeVisible: boolean } | null = null;
  private _phoneMq: MediaQueryList | null = null;
  private subs: Subscription[] = [];
  private _commandDisposers: Array<() => void> = [];
  private _windowOpenRefHandler: ((e: Event) => void) | null = null;
  private _keydownHandler: ((e: KeyboardEvent) => void) | null = null;
  private _beforeUnloadHandler: ((e: BeforeUnloadEvent) => void) | null = null;
  private _unlistenClose: (() => void) | null = null;
  private _updateCheckTimer: ReturnType<typeof setTimeout> | null = null;
  private _gitWorkspaceLoaded = false;
  private _workspaceSurfaceLoaded = true;
  private _workspaceSurfacePromise: Promise<void> | null = null;
  private _destroyed = false;
  private _isHandlingClose = false;

  // Render in Light DOM to allow clean layout flows
  createRenderRoot(): this {
    return this;
  }

  constructor() {
    super();
    const initialWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const isPhone = typeof window !== 'undefined' && initialWidth <= 720;

    let savedLayout: AppLayout = 'split';
    let savedOpen: string | null = null;
    let savedView: ExplorerView = projectManager.isTauri ? 'projects' : 'files';
    try {
      const layoutRaw = localStorage.getItem('spectre_layout');
      if (isAppLayout(layoutRaw)) savedLayout = layoutRaw;
      savedOpen = localStorage.getItem('spectre_explorer_open');
      const viewRaw = localStorage.getItem('spectre_explorer_view');
      if (isExplorerView(viewRaw) && (viewRaw !== 'git' || projectManager.isTauri)) {
        savedView = viewRaw;
      }
    } catch {
      // ignore storage failures
    }

    this.explorerView = savedView;
    this.layout = savedLayout;
    this.treeVisible =
      savedOpen !== null
        ? savedOpen === 'true'
        : projectManager.isTauri || initialWidth > 720;
    this.phoneMode = isPhone;
    this._desktopSnapshot = null;
    // Phone is the only overlay-drawer layout: start it closed and keep the
    // docked desktop/tablet sidebar preference in memory until widened.
    if (isPhone) {
      this._desktopSnapshot = { treeVisible: this.treeVisible };
      this.treeVisible = false;
    }

    this.activeFile = null;
    this.files = [];
    this._focusRestore = null;
    this._phoneMq = null;
    this._workspaceSurfaceLoaded = !(
      typeof window !== 'undefined' &&
      (window as typeof window & { __SPECTRE_DEFER_WORKSPACE_SURFACE__?: boolean })
        .__SPECTRE_DEFER_WORKSPACE_SURFACE__
    );

    this.subs = [];
    this._commandDisposers = [];

    // Initialize the context provider to feed global state down to shared core components
    new ContextProvider(this, { context: WorkspaceContext, initialValue: projectManager });
  }

  async connectedCallback(): Promise<void> {
    super.connectedCallback();

    // Subscribe to state streams
    this.subs.push(projectManager.activeFile$.subscribe((af) => (this.activeFile = af)));
    this.subs.push(projectManager.files$.subscribe((f) => (this.files = f)));

    // Shell events (rail, explorer strips, splitters)
    this.addEventListener('explorer-toggle', this.handleExplorerToggle);
    this.addEventListener('layout-change', this.handleLayoutChange);
    this.addEventListener('explorer-view-request', this.handleExplorerViewRequest);
    this.addEventListener('lock-toggle', this.handleLockToggle);
    this.addEventListener('create-file', this.handleCreateFile);
    this.addEventListener('create-folder', this.handleCreateFolder);
    this.addEventListener('toggle-panel', this.handleTogglePanel);
    this.addEventListener('file-picked', this.handleFilePicked);

    // Handle relative file jumps in editor or markdown previewer
    this.addEventListener('open-ref-file', this.handleOpenRefFile);
    this._windowOpenRefHandler = (e: Event) => this.handleOpenRefFile(e);
    window.addEventListener('spectre-open-ref', this._windowOpenRefHandler);

    // Catch global dialog requests from anywhere in the app tree
    this.addEventListener('show-global-dialog', this.handleShowGlobalDialog);
    this.addEventListener('resolve-fs-conflict', this.handleResolveFsConflict);
    this.addEventListener('git-open-file', this.handleGitOpenFile);
    this.addEventListener('git-branch-switcher-request', this.handleGitBranchSwitcherRequest);

    this.registerGlobalCommands();

    // Phone breakpoint tracker
    this._phoneMq = window.matchMedia('(max-width: 720px)');
    this._phoneMq.addEventListener('change', this.handlePhoneBreakpoint);

    // Global keyboard shortcuts
    this._keydownHandler = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();

      if (e.shiftKey && !e.altKey) {
        if (key === 'e') {
          e.preventDefault();
          this.toggleExplorerView('files');
          return;
        }
        if (key === 'f') {
          e.preventDefault();
          this.openSearchView();
          return;
        }
        if (key === 'g') {
          if (this.gitAvailable) {
            e.preventDefault();
            this.toggleExplorerView('git');
          }
          return;
        }
        if (key === 'm') {
          e.preventDefault();
          this.toggleFocusAlias();
          return;
        }
      }

      if (!e.shiftKey && !e.altKey) {
        if (key === 's') {
          e.preventDefault();
          void projectManager.saveActiveFileNow();
        } else if (key === 'o' && projectManager.isTauri) {
          e.preventDefault();
          void projectManager.openLocalFolder();
        }
      }
    };
    window.addEventListener('keydown', this._keydownHandler);

    this._destroyed = false;
    this._beforeUnloadHandler = (e: BeforeUnloadEvent) => {
      if (!projectManager.isTauri && projectManager.hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', this._beforeUnloadHandler);

    if (projectManager.isTauri) {
      void this._setupTauriCloseGuard();
    }
    // Only the Tauri desktop app checks for new installer releases; the browser
    // app always loads the latest deployment on refresh.
    if (projectManager.isTauri) {
      this._updateCheckTimer = setTimeout(() => {
        this._updateCheckTimer = null;
        if (this._destroyed) return;
        void updateService.checkForUpdates({ manual: false }).then((info) => {
          if (info && updateService.hasVisibleUpdate()) {
            showToast(
              `Spectre v${info.latestVersion} is available — click the update chip in the footer to view the release.`,
              'info'
            );
          }
        });
      }, 2500);
    }

    // Native Git is Desktop/VS Code only; the browser web app has no Git surface.
    if (projectManager.isTauri) {
      gitService.setProviderFactory((project) => {
        if (!project.rootPath) {
          throw new Error('This project has no local folder path for Git.');
        }
        const rootPath = project.rootPath;
        return createTauriGitProvider(rootPath, {
          readText: async (relPath) => {
            const f = projectManager.files$.value.find((x) => x.path === relPath);
            if (f) return f.content;
            // Git state files (.git/HEAD, MERGE_HEAD, MERGE_MSG, ...) are not
            // part of the workspace file list, so read them from disk.
            if (relPath === '.git' || relPath.startsWith('.git/')) {
              try {
                const { readTextFile } = await import('@tauri-apps/plugin-fs');
                const cleanRoot = rootPath.replace(/[\\/]+$/, '');
                const sep = cleanRoot.includes('\\') && !cleanRoot.includes('/') ? '\\' : '/';
                return await readTextFile(
                  `${cleanRoot}${sep}${relPath.split('/').join(sep)}`
                );
              } catch {
                return null;
              }
            }
            return null;
          },
          writeText: async (relPath, content) => {
            const existing = projectManager.files$.value.find((f) => f.path === relPath);
            if (existing) await projectManager.applyWorkspaceEdits([{ path: relPath, content }]);
            else await projectManager.createFile(relPath, 'file', content);
          },
          deletePath: async (relPath) => {
            await projectManager.deleteFile(relPath, 'file');
          }
        });
      });
    }

    // Bootstrap database and load active projects
    if (this.explorerView === 'git') {
      this.ensureGitWorkspaceLoaded();
    }
    document.getElementById('boot-splash')?.remove();
    await projectManager.init();
    if (projectManager.isTauri && projectManager.projects$.value.length === 0) {
      this.explorerView = 'projects';
      this.treeVisible = true;
    }
  }

  firstUpdated(): void {
    document.getElementById('boot-splash')?.remove();
  }

  updated(): void {
    if (!this._workspaceSurfaceLoaded && this.explorerView !== 'git') {
      void this.ensureWorkspaceSurfaceLoaded();
    }
  }

  private ensureWorkspaceSurfaceLoaded(): Promise<void> {
    if (this._workspaceSurfaceLoaded) return Promise.resolve();
    if (!this._workspaceSurfacePromise) {
      this._workspaceSurfacePromise = import('./workspace-surface')
        .then(() => {
          this._workspaceSurfaceLoaded = true;
          this.requestUpdate();
        })
        .catch((err) => {
          console.error('Failed to load workspace surface:', err);
        })
        .finally(() => {
          this._workspaceSurfacePromise = null;
        });
    }
    return this._workspaceSurfacePromise;
  }

  private get gitAvailable(): boolean {
    return projectManager.isTauri;
  }

  private ensureGitWorkspaceLoaded(): void {
    if (!this.gitAvailable || this._gitWorkspaceLoaded) return;
    this._gitWorkspaceLoaded = true;
    void import('../../../packages/preview/git/git-workspace');
  }

  private async _setupTauriCloseGuard(): Promise<void> {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    if (this._destroyed) return;
    const appWindow = getCurrentWindow();
    const unlisten = await appWindow.onCloseRequested(async (event) => {
      if (this._isHandlingClose) return;
      if (!projectManager.hasUnsavedChanges()) return;

      event.preventDefault();
      this._isHandlingClose = true;
      try {
        const dirty = projectManager.getDirtyPaths();
        const names = dirty.slice(0, 3).map((p) => p.split('/').pop() || p);
        const message =
          dirty.length === 1
            ? `Save changes to "${names[0]}" before closing? Your changes will be lost if you don't save them.`
            : `You have ${dirty.length} unsaved files (${names.join(', ')}${dirty.length > 3 ? ', ...' : ''}). Save changes before closing?`;

        const choice = await new Promise<unknown>((resolve) => {
          void this.handleShowGlobalDialog({
            detail: {
              options: {
                title: 'Unsaved Changes',
                message,
                type: 'unsaved-close'
              },
              resolve
            }
          });
        });

        if (choice === 'save') {
          const ok = await projectManager.savePathsNow();
          if (ok) await appWindow.destroy();
        } else if (choice === 'discard') {
          await projectManager.discardUnsavedChanges();
          await appWindow.destroy();
        }
      } finally {
        this._isHandlingClose = false;
      }
    });
    if (this._destroyed) {
      unlisten();
    } else {
      this._unlistenClose = unlisten;
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._destroyed = true;
    this.subs.forEach((s) => s.unsubscribe());
    this.removeEventListener('explorer-toggle', this.handleExplorerToggle);
    this.removeEventListener('layout-change', this.handleLayoutChange);
    this.removeEventListener('explorer-view-request', this.handleExplorerViewRequest);
    this.removeEventListener('lock-toggle', this.handleLockToggle);
    this.removeEventListener('create-file', this.handleCreateFile);
    this.removeEventListener('create-folder', this.handleCreateFolder);
    this.removeEventListener('toggle-panel', this.handleTogglePanel);
    this.removeEventListener('file-picked', this.handleFilePicked);
    this.removeEventListener('open-ref-file', this.handleOpenRefFile);
    this.removeEventListener('show-global-dialog', this.handleShowGlobalDialog);
    this.removeEventListener('resolve-fs-conflict', this.handleResolveFsConflict);
    this.removeEventListener('git-open-file', this.handleGitOpenFile);
    this.removeEventListener('git-branch-switcher-request', this.handleGitBranchSwitcherRequest);
    if (this._windowOpenRefHandler) {
      window.removeEventListener('spectre-open-ref', this._windowOpenRefHandler);
    }
    if (this._phoneMq) {
      this._phoneMq.removeEventListener('change', this.handlePhoneBreakpoint);
    }
    this._commandDisposers.forEach((d) => d());
    this._commandDisposers = [];
    if (this._keydownHandler) {
      window.removeEventListener('keydown', this._keydownHandler);
    }
    if (this._beforeUnloadHandler) {
      window.removeEventListener('beforeunload', this._beforeUnloadHandler);
    }
    if (this._unlistenClose) {
      this._unlistenClose();
      this._unlistenClose = null;
    }
    if (this._updateCheckTimer !== null) {
      clearTimeout(this._updateCheckTimer);
      this._updateCheckTimer = null;
    }
  }

  /* ── Persistence & shell state ─────────────────────────── */

  persistLayout(): void {
    if (this.phoneMode) return;
    try {
      localStorage.setItem('spectre_layout', this.layout);
    } catch {
      // ignore storage failures
    }
  }

  persistExplorer(): void {
    if (this.phoneMode) return;
    try {
      localStorage.setItem('spectre_explorer_open', String(this.treeVisible));
      localStorage.setItem('spectre_explorer_view', this.explorerView);
    } catch {
      // ignore storage failures
    }
  }

  requestWorkspaceResize(): void {
    requestAnimationFrame(() => window.dispatchEvent(new Event('workspace-resize')));
  }

  setLayout(layout: unknown): void {
    if (!isAppLayout(layout)) return;
    if (this.layout === layout) return;
    this.layout = layout;
    this.persistLayout();
    this.requestWorkspaceResize();
  }

  showExplorerView(view: unknown): void {
    if (!isExplorerView(view)) return;
    if (view === 'git') {
      if (!this.gitAvailable) return;
      this.ensureGitWorkspaceLoaded();
    }
    this.explorerView = view;
    this.treeVisible = true;
    this.persistExplorer();
    this.requestWorkspaceResize();
  }

  toggleExplorerView(view: unknown): void {
    if (!isExplorerView(view)) return;
    if (view === 'git' && !this.gitAvailable) return;
    if (this.treeVisible && this.explorerView === view) {
      this.treeVisible = false;
    } else {
      if (view === 'git') this.ensureGitWorkspaceLoaded();
      this.explorerView = view;
      this.treeVisible = true;
    }
    this.persistExplorer();
    this.requestWorkspaceResize();
  }

  openSearchView(initialQuery = ''): void {
    this.explorerView = 'search';
    this.treeVisible = true;
    this.persistExplorer();
    this.requestWorkspaceResize();
    void this.updateComplete.then(() => {
      const panel = this.querySelector<SearchPanelElement>('workspace-search-panel');
      if (!panel) return;
      if (initialQuery && typeof panel.setQuery === 'function') {
        panel.setQuery(initialQuery);
      }
      if (typeof panel.focusSearch === 'function') panel.focusSearch();
    });
  }

  handleExplorerToggle = (e: Event): void => {
    this.toggleExplorerView((e as CustomEvent<{ view?: unknown }>).detail?.view);
  };

  handleLayoutChange = (e: Event): void => {
    this.setLayout((e as CustomEvent<{ layout?: unknown }>).detail?.layout);
  };

  handleExplorerViewRequest = (e: Event): void => {
    this.showExplorerView((e as CustomEvent<{ view?: unknown }>).detail?.view);
  };

  handleLockToggle = (): void => {
    projectManager.toggleLock();
  };

  handleCreateFile = (): void => {
    const tree = this.querySelector<FolderTreeElement>('folder-tree');
    if (tree && typeof tree.promptCreateFile === 'function') {
      void tree.promptCreateFile('');
    }
  };

  handleCreateFolder = (): void => {
    const tree = this.querySelector<FolderTreeElement>('folder-tree');
    if (tree && typeof tree.promptCreateFolder === 'function') {
      void tree.promptCreateFolder('');
    }
  };

  handlePhoneBreakpoint = (): void => {
    const next = this._phoneMq ? this._phoneMq.matches : false;
    this.setPhoneMode(next);
  };

  setPhoneMode(next: boolean): void {
    if (next === this.phoneMode) return;
    if (next) {
      if (!this._desktopSnapshot) {
        this._desktopSnapshot = { treeVisible: this.treeVisible };
      }
      this.phoneMode = true;
      this.treeVisible = false;
    } else {
      this.phoneMode = false;
      if (this._desktopSnapshot) {
        this.treeVisible = this._desktopSnapshot.treeVisible;
        this._desktopSnapshot = null;
      }
    }
    this.requestWorkspaceResize();
  }

  async handleResolveFsConflict(): Promise<void> {
    const conflict = projectManager.conflictInfo$.value;
    if (!conflict) return;
    const choice = await new Promise<unknown>((resolve) => {
      void this.handleShowGlobalDialog({
        detail: {
          options: {
            title: 'File Changed on Disk',
            message: `"${conflict.path}" was modified outside Spectre while you had unsaved edits.\n\nChoose whether to reload the latest file from disk or overwrite it with your current editor buffer.`,
            type: 'conflict'
          },
          resolve
        }
      });
    });

    if (choice === 'reload' || choice === 'overwrite') {
      await projectManager.resolveConflict(choice);
    }
  }

  async handleShowGlobalDialog(e: Event | ShowGlobalDialogRequest): Promise<void> {
    const { options, resolve } = (e as ShowGlobalDialogRequest).detail;
    const dialogEl = document.getElementById('global-dialog') as GlobalDialogElement | null;

    if (dialogEl) {
      const result = await dialogEl.open(options);
      resolve(result);
    } else {
      resolve(null);
    }
  }

  handleGitOpenFile = (e: Event): void => {
    const path = (e as CustomEvent<{ path?: string }>).detail?.path;
    if (!path) return;
    this.showExplorerView('files');
    this.handleFilePicked();
    projectManager.openTab(path);
  };

  handleGitBranchSwitcherRequest = (): void => {
    const workspace = this.querySelector<
      HTMLElement & { openBranchSwitcher?: () => void }
    >('spectre-git-workspace');
    if (typeof workspace?.openBranchSwitcher === 'function') {
      workspace.openBranchSwitcher();
      return;
    }
    this.showExplorerView('git');
  };

  handleFilePicked = (): void => {
    // Only the phone layout uses an overlay drawer. Tablet and desktop keep
    // their docked Explorer sidebar open while opening files.
    if (this.phoneMode && this.treeVisible) {
      this.treeVisible = false;
      this.persistExplorer();
      this.requestWorkspaceResize();
    }
  };

  handleTogglePanel(e: Event | { detail?: TogglePanelDetail }): void {
    const { panel } = (e as { detail?: TogglePanelDetail }).detail || {};
    if (panel === 'tree') {
      this.treeVisible = !this.treeVisible;
      this.persistExplorer();
      this.requestWorkspaceResize();
    } else if (panel === 'editor') {
      if (this.layout === 'preview') this.setLayout('split');
      else this.setLayout('preview');
    } else if (panel === 'preview') {
      if (this.layout === 'editor') this.setLayout('split');
      else this.setLayout('editor');
    }
  }

  toggleFocusAlias(): void {
    const inFocus = this.layout === 'editor' && !this.treeVisible;
    if (inFocus) {
      if (this._focusRestore) {
        this.layout = this._focusRestore.layout;
        this.treeVisible = this._focusRestore.treeVisible;
      } else {
        this.layout = 'split';
        this.treeVisible = true;
      }
      this._focusRestore = null;
    } else {
      this._focusRestore = { layout: this.layout, treeVisible: this.treeVisible };
      this.layout = 'editor';
      this.treeVisible = false;
    }
    this.persistLayout();
    this.persistExplorer();
    this.requestWorkspaceResize();
  }

  registerGlobalCommands(): void {
    const disposers = [
      commandService.register({
        id: 'view.toggleFocus',
        title: 'Toggle Focus Mode (Write + Collapsed Explorer)',
        category: 'View',
        shortcut: 'Ctrl+Shift+M',
        keywords: 'zen distraction free writing focus',
        run: () => this.toggleFocusAlias()
      }),
      commandService.register({
        id: 'view.toggleTree',
        title: 'Toggle Explorer',
        category: 'View',
        run: () => this.handleTogglePanel({ detail: { panel: 'tree' } })
      }),
      commandService.register({
        id: 'view.toggleEditor',
        title: 'Toggle Editor Panel',
        category: 'View',
        run: () => this.handleTogglePanel({ detail: { panel: 'editor' } })
      }),
      commandService.register({
        id: 'view.togglePreview',
        title: 'Toggle Preview Panel',
        category: 'View',
        run: () => this.handleTogglePanel({ detail: { panel: 'preview' } })
      }),
      commandService.register({
        id: 'view.layoutSplit',
        title: 'Layout: Split (Editor + Preview)',
        category: 'View',
        keywords: 'split layout panes',
        run: () => this.setLayout('split')
      }),
      commandService.register({
        id: 'view.layoutEditor',
        title: 'Layout: Write (Editor Only)',
        category: 'View',
        keywords: 'write editor only layout',
        run: () => this.setLayout('editor')
      }),
      commandService.register({
        id: 'view.layoutPreview',
        title: 'Layout: Read (Preview Only)',
        category: 'View',
        keywords: 'read preview only layout',
        run: () => this.setLayout('preview')
      }),
      commandService.register({
        id: 'explorer.files',
        title: 'Show Explorer: Files',
        category: 'View',
        keywords: 'explorer file tree',
        run: () => this.showExplorerView('files')
      }),
      commandService.register({
        id: 'explorer.search',
        title: 'Show Explorer: Search Workspace',
        category: 'View',
        keywords: 'search find replace',
        run: () => this.openSearchView()
      }),
      ...(this.gitAvailable
        ? [
            commandService.register({
              id: 'explorer.git',
              title: 'Show Source Control (Git)',
              category: 'View',
              shortcut: 'Ctrl+Shift+G',
              keywords: 'git source control commit diff branch',
              run: () => this.toggleExplorerView('git')
            })
          ]
        : []),
      commandService.register({
        id: 'view.toggleTheme',
        title: 'Toggle Light / Dark Theme',
        category: 'View',
        run: () => projectManager.setTheme(projectManager.theme$.value === 'dark' ? 'light' : 'dark')
      }),
      commandService.register({
        id: 'settings.toggleLineNumbers',
        title: 'Toggle Line Numbers',
        category: 'Settings',
        keywords: 'gutter line numbers',
        run: () => projectManager.setLineNumbers(!projectManager.lineNumbers$.value)
      }),
      commandService.register({
        id: 'settings.toggleSpellcheck',
        title: 'Toggle Spellcheck',
        category: 'Settings',
        keywords: 'spelling dictionary',
        run: () => settingsService.toggleSpellcheck()
      }),
      commandService.register({
        id: 'settings.toggleScrollSync',
        title: 'Toggle Editor–Preview Scroll Sync',
        category: 'Settings',
        keywords: 'scroll synchronize preview',
        run: () => settingsService.toggleScrollSync()
      }),
      commandService.register({
        id: 'settings.increaseFontSize',
        title: 'Increase Font Size',
        category: 'Settings',
        run: () => settingsService.increaseFontSize()
      }),
      commandService.register({
        id: 'settings.decreaseFontSize',
        title: 'Decrease Font Size',
        category: 'Settings',
        run: () => settingsService.decreaseFontSize()
      }),
      commandService.register({
        id: 'settings.resetFontSize',
        title: 'Reset Font Size',
        category: 'Settings',
        run: () => settingsService.resetFontSize()
      }),
      ...(projectManager.isTauri
        ? [
            commandService.register({
              id: 'app.checkForUpdates',
              title: 'Check for Updates',
              category: 'App',
              keywords: 'update version release upgrade desktop',
              run: () => {
                void updateService.checkForUpdates({ manual: true }).then((info) => {
                  if (info?.hasUpdate) {
                    showToast(`Spectre v${info.latestVersion} is available!`, 'info');
                  } else if (info) {
                    showToast(
                      `You are on the latest version (v${info.currentVersion}).`,
                      'success'
                    );
                  } else {
                    showToast(
                      updateService.lastError$.value || 'Could not check for updates.',
                      'error'
                    );
                  }
                });
              }
            })
          ]
        : [])
    ];
    const styles: TableStyle[] = ['unified', 'github', 'striped', 'bordered', 'minimal'];
    for (const style of styles) {
      disposers.push(
        commandService.register({
          id: `settings.tableStyle.${style}`,
          title: `Markdown Table Style: ${style}`,
          category: 'Settings',
          keywords: 'table preset appearance',
          run: () => settingsService.setTableStyle(style)
        })
      );
    }
    for (const theme of MERMAID_THEME_CHOICES) {
      disposers.push(
        commandService.register({
          id: `settings.mermaidLightTheme.${theme}`,
          title: `Mermaid Theme (Light): ${theme}`,
          category: 'Settings',
          keywords: 'mermaid diagram style light',
          run: () => settingsService.setMermaidLightTheme(theme)
        }),
        commandService.register({
          id: `settings.mermaidDarkTheme.${theme}`,
          title: `Mermaid Theme (Dark): ${theme}`,
          category: 'Settings',
          keywords: 'mermaid diagram style dark',
          run: () => settingsService.setMermaidDarkTheme(theme)
        })
      );
    }
    for (const fit of MERMAID_FIT_MODES) {
      disposers.push(
        commandService.register({
          id: `settings.mermaidFit.${fit}`,
          title: `Diagram Fit: ${fit}`,
          category: 'Settings',
          keywords: 'mermaid plantuml diagram fit actual stretch width',
          run: () => settingsService.setMermaidFit(fit)
        })
      );
    }
    const tintPresets = [
      { id: 'reset', title: 'Reset Tint Color (Default Teal)', value: '' },
      { id: 'blue', title: 'Tint Color: Blue', value: '#3b82f6' },
      { id: 'violet', title: 'Tint Color: Violet', value: '#8b5cf6' },
      { id: 'green', title: 'Tint Color: Green', value: '#22c55e' },
      { id: 'amber', title: 'Tint Color: Amber', value: '#f59e0b' },
      { id: 'rose', title: 'Tint Color: Rose', value: '#f43f5e' }
    ];
    for (const tint of tintPresets) {
      disposers.push(
        commandService.register({
          id: `settings.tintColor.${tint.id}`,
          title: tint.title,
          category: 'Settings',
          keywords: 'accent color tint appearance theme reset',
          run: () => {
            if (tint.value) settingsService.setTintColor(tint.value);
            else settingsService.resetTintColor();
          }
        })
      );
    }
    this._commandDisposers.push(...disposers);
  }

  handleOpenRefFile(e: Event | { detail?: OpenRefFileDetail }): void {
    const { refPath, pointer } = (e as { detail?: OpenRefFileDetail }).detail || {};
    const active = this.activeFile;
    if (!active || !refPath) return;

    const referencePath = String(refPath).split('#')[0].split('?')[0];
    if (!referencePath) return;
    const resolved = resolvePath(active.path, referencePath);

    let fileExists: WorkspaceFile | undefined = this.files.find((f) => f.path === resolved && f.type === 'file');
    if (!fileExists) {
      const extensions = ['.dbml', '.md', '.markdown', '.yaml', '.yml'];
      for (const ext of extensions) {
        fileExists = this.files.find((f) => f.path === resolved + ext && f.type === 'file');
        if (fileExists) break;
      }
    }
    if (!fileExists) {
      const filename = referencePath.split('/').pop() || '';
      const matches = filename
        ? this.files.filter(
            (f) =>
              f.type === 'file' &&
              (f.path === filename || f.path.endsWith('/' + filename))
          )
        : [];
      if (matches.length === 1) fileExists = matches[0];
    }

    if (fileExists) {
      projectManager.openTab(fileExists.path);
      if (pointer) {
        const line = findPointerLine(fileExists.path, fileExists.content, pointer);
        if (line) gotoLineWhenReady(fileExists.path, line);
      }
    } else {
      if (confirm(`Referenced file "${resolved}" does not exist. Would you like to create it?`)) {
        let content = '';
        const lowerResolved = resolved.toLowerCase();
        if (lowerResolved.endsWith('.md') || lowerResolved.endsWith('.markdown')) {
          content = `# ${(resolved.split('/').pop() || '').replace(/\.(md|markdown)$/i, '')}\n\nDocumentation.`;
        } else if (lowerResolved.endsWith('.yaml') || lowerResolved.endsWith('.yml')) {
          content = `# Reference schema\ntype: object`;
        } else if (lowerResolved.endsWith('.json')) {
          content = `{\n  "type": "object"\n}`;
        } else if (
          lowerResolved.endsWith('.puml') ||
          lowerResolved.endsWith('.plantuml') ||
          lowerResolved.endsWith('.wsd') ||
          lowerResolved.endsWith('.pu') ||
          lowerResolved.endsWith('.iuml')
        ) {
          content = `@startuml\n\n@enduml`;
        } else if (lowerResolved.endsWith('.mermaid') || lowerResolved.endsWith('.mmd')) {
          content = `graph TD\n    A --> B`;
        }

        const parts = resolved.split('/');
        parts.pop();
        let dirAccumulator = '';
        const createDirs = async () => {
          for (const part of parts) {
            dirAccumulator = dirAccumulator ? `${dirAccumulator}/${part}` : part;
            const dirExists = this.files.some((f) => f.type === 'dir' && f.path === dirAccumulator);
            if (!dirExists) {
              await projectManager.createFile(dirAccumulator, 'dir', '');
            }
          }
          await projectManager.createFile(resolved, 'file', content);
        };
        void createDirs();
      }
    }
  }

  render(): TemplateResult {
    const editorVisible = this.layout !== 'preview';
    const previewVisible = this.layout !== 'editor';
    const gitViewActive = this.gitAvailable && this.explorerView === 'git';
    return html`
      <div class="app-shell">
        <activity-rail
          .explorerOpen=${this.treeVisible}
          .explorerView=${this.explorerView}
          .layout=${this.layout}
          .phoneMode=${this.phoneMode}
          .gitAvailable=${this.gitAvailable}
        ></activity-rail>

        ${this._workspaceSurfaceLoaded
          ? html`
              <workspace-layout
                ?hidden=${gitViewActive}
                .treeVisible=${this.treeVisible}
                .editorVisible=${editorVisible}
                .previewVisible=${previewVisible}
                .phoneMode=${this.phoneMode}
              >
                <workspace-sidebar slot="tree" .activeView=${this.explorerView}>
                  <folder-tree slot="files" .suspended=${gitViewActive}></folder-tree>
                  <workspace-search-panel slot="search"></workspace-search-panel>
                  <project-manager-view slot="projects"></project-manager-view>
                </workspace-sidebar>

                <div slot="editor" class="editor-pane">
                  <tab-bar></tab-bar>
                  <code-editor style="flex: 1; overflow: hidden;" .suspended=${gitViewActive}></code-editor>
                </div>

                <code-viewer slot="preview" .suspended=${gitViewActive}></code-viewer>
              </workspace-layout>
            `
          : gitViewActive
            ? ''
            : html`<div
                style="flex:1;display:grid;place-items:center;color:var(--text-3,#8a93a0);font-size:12px;"
              >Loading workspace…</div>`}

        ${gitViewActive
          ? html`<spectre-git-workspace></spectre-git-workspace>`
          : ''}
      </div>

      <workspace-status-bar .activeView=${this.explorerView}></workspace-status-bar>

      <command-palette></command-palette>
      <app-dialog id="global-dialog"></app-dialog>
    `;
  }
}

customElements.define('app-root', AppRoot);
