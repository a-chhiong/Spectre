// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectManager } from '../packages/state/project-manager';
import { commandService } from '../packages/state/commands';
import { settingsService } from '../packages/state/settings';
import { updateService, type UpdateInfo } from '../packages/state/update-service';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { AppRoot } from '../apps/web/src/app-root.js';
import type { WorkspaceFile } from '../packages/core/types/workspace';
import '../apps/web/src/app-root.js';

vi.mock('../apps/web/src/layout/activity-rail', () => ({}));
vi.mock('../apps/web/src/layout/workspace-sidebar', () => ({}));
vi.mock('../apps/web/src/editor/format-toolbar', () => ({}));
vi.mock('../apps/web/src/layout/command-palette', () => ({}));
vi.mock('../apps/web/src/explorer/project-manager-view', () => ({}));
vi.mock('../apps/web/src/explorer/workspace-search-panel', () => ({}));
vi.mock('../apps/web/src/workspace-surface', () => ({}));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: vi.fn()
}));

const getCurrentWindowMock = vi.mocked(getCurrentWindow);

function makeFile(path: string, content = ''): WorkspaceFile {
  return { projectKey: 'test', path, content, type: 'file' };
}

interface MatchMediaHarness {
  mql: MediaQueryList;
  listeners: Set<(event: MediaQueryListEvent) => void>;
  setMatches: (matches: boolean) => void;
}

function installMatchMedia(initialMatches = false): MatchMediaHarness {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mql = {
    matches: initialMatches,
    media: '(max-width: 720px)',
    onchange: null,
    addEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => true)
  } as unknown as MediaQueryList;
  const matchMedia = vi.fn(() => mql);
  vi.stubGlobal('matchMedia', matchMedia);
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
  return {
    mql,
    listeners,
    setMatches(matches: boolean) {
      (mql as { matches: boolean }).matches = matches;
      for (const listener of listeners) listener({ matches } as MediaQueryListEvent);
    }
  };
}

function setViewportWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width
  });
}

function createRoot(): AppRoot {
  return document.createElement('app-root') as AppRoot;
}

async function mountRoot(): Promise<AppRoot> {
  const el = createRoot();
  document.body.appendChild(el);
  await el.updateComplete;
  await vi.waitFor(() => expect(initSpy).toHaveBeenCalled());
  return el;
}

function addGlobalDialog(el: AppRoot): { open: ReturnType<typeof vi.fn> } {
  const dialog = el.querySelector<HTMLElement & { open: ReturnType<typeof vi.fn> }>(
    '#global-dialog'
  )!;
  dialog.open = vi.fn();
  return dialog as unknown as { open: ReturnType<typeof vi.fn> };
}

function fakeTauriWindow(onCloseRequested: ReturnType<typeof vi.fn>) {
  return {
    onCloseRequested,
    destroy: vi.fn().mockResolvedValue(undefined)
  };
}

let initSpy: ReturnType<typeof vi.spyOn>;
let activeFile$: typeof projectManager.activeFile$;
let files$: typeof projectManager.files$;

describe('app-root', () => {
  const defaults = {
    spellcheck: settingsService.spellcheck$.value,
    scrollSync: settingsService.scrollSync$.value
  };

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
    localStorage.clear();
    setViewportWidth(1280);
    installMatchMedia(false);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
    projectManager.activeFile$.next(null);
    projectManager.files$.next([]);
    projectManager.theme$.next('light');
    projectManager.lineNumbers$.next(true);
    projectManager.conflictInfo$.next(null);
    (projectManager as unknown as { isTauri: boolean }).isTauri = false;
    settingsService.spellcheck$.next(defaults.spellcheck);
    settingsService.scrollSync$.next(defaults.scrollSync);
    updateService.updateInfo$.next(null);
    updateService.dismissedVersion$.next('');
    updateService.lastError$.next(null);
    vi.spyOn(updateService, 'checkForUpdates').mockResolvedValue(null);

    initSpy = vi.spyOn(projectManager, 'init').mockResolvedValue(undefined);
    vi.spyOn(projectManager, 'saveActiveFileNow').mockResolvedValue(undefined);
    vi.spyOn(projectManager, 'openLocalFolder').mockResolvedValue(true);
    vi.spyOn(projectManager, 'openTab').mockImplementation(() => {});
    vi.spyOn(projectManager, 'createFile').mockResolvedValue(undefined);
    vi.spyOn(projectManager, 'toggleLock').mockImplementation(() => {});
    vi.spyOn(projectManager, 'setTheme').mockImplementation((theme) => {
      projectManager.theme$.next(theme);
    });
    vi.spyOn(projectManager, 'setLineNumbers').mockImplementation((visible) => {
      projectManager.lineNumbers$.next(visible);
    });
    vi.spyOn(projectManager, 'hasUnsavedChanges').mockReturnValue(false);
    vi.spyOn(projectManager, 'getDirtyPaths').mockReturnValue([]);
    vi.spyOn(projectManager, 'savePathsNow').mockResolvedValue(true);
    vi.spyOn(projectManager, 'discardUnsavedChanges').mockResolvedValue(undefined);
    vi.spyOn(projectManager, 'resolveConflict').mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    getCurrentWindowMock.mockReset();
    activeFile$ = projectManager.activeFile$;
    files$ = projectManager.files$;
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    settingsService.spellcheck$.next(defaults.spellcheck);
    settingsService.scrollSync$.next(defaults.scrollSync);
  });

  it('initializes desktop defaults and renders in Light DOM', async () => {
    const el = await mountRoot();
    expect(el.shadowRoot).toBeNull();
    expect(el.createRenderRoot()).toBe(el);
    expect(el.layout).toBe('split');
    expect(el.explorerView).toBe('files');
    expect(el.treeVisible).toBe(true);
    expect(el.phoneMode).toBe(false);
    expect(el.activeFile).toBeNull();
    expect(el.files).toEqual([]);
    expect(el.querySelector('.app-shell')).not.toBeNull();
    expect(el.querySelector('activity-rail')).not.toBeNull();
    expect(el.querySelector('workspace-layout')).not.toBeNull();
    expect(el.querySelector('workspace-sidebar')?.getAttribute('slot')).toBe('tree');
    expect(el.querySelector('folder-tree')?.getAttribute('slot')).toBe('files');
    expect(el.querySelector('workspace-search-panel')?.getAttribute('slot')).toBe('search');
    expect(el.querySelector('project-manager-view')?.getAttribute('slot')).toBe('projects');
    expect(el.querySelector('workspace-status-bar')).not.toBeNull();
    expect(el.querySelector('explorer-status-foot')).toBeNull();
    expect(el.querySelector('outline-panel')).toBeNull();
    expect(el.querySelector('tab-bar')).not.toBeNull();
    expect(el.querySelector('code-editor')).not.toBeNull();
    expect(el.querySelector('code-viewer')?.getAttribute('slot')).toBe('preview');
    expect(el.querySelector('command-palette')).not.toBeNull();
    expect(el.querySelector('#global-dialog')).not.toBeNull();
    expect(initSpy).toHaveBeenCalledTimes(1);
  });

  it('hydrates shell preferences from localStorage', () => {
    localStorage.setItem('spectre_layout', 'preview');
    localStorage.setItem('spectre_explorer_open', 'false');
    localStorage.setItem('spectre_explorer_view', 'projects');
    const el = createRoot();
    expect(el.layout).toBe('preview');
    expect(el.treeVisible).toBe(false);
    expect(el.explorerView).toBe('projects');
  });

  it('ignores invalid stored values and the retired outline sidebar tab', () => {
    localStorage.setItem('spectre_layout', 'bogus');
    localStorage.setItem('spectre_explorer_view', 'outline');
    localStorage.setItem('spectre_sidebar_tab', 'outline');
    const el = createRoot();
    expect(el.layout).toBe('split');
    expect(el.explorerView).toBe('files');
    expect(el.treeVisible).toBe(true);
  });

  it('starts in phone mode on narrow viewports and snapshots desktop tree state', async () => {
    localStorage.setItem('spectre_explorer_open', 'true');
    setViewportWidth(600);
    const el = await mountRoot();
    expect(el.phoneMode).toBe(true);
    expect(el.treeVisible).toBe(false);
    el.setPhoneMode(false);
    expect(el.phoneMode).toBe(false);
    expect(el.treeVisible).toBe(true);
  });

  it('keeps the tablet sidebar docked like desktop instead of an overlay drawer', async () => {
    setViewportWidth(800);
    const el = await mountRoot();
    expect(el.phoneMode).toBe(false);
    // Tablet defaults to the docked sidebar just like desktop.
    expect(el.treeVisible).toBe(true);
    // Picking a file leaves the docked sidebar open.
    el.handleFilePicked();
    expect(el.treeVisible).toBe(true);
    localStorage.setItem('spectre_explorer_open', 'true');
    el.toggleExplorerView('files');
    expect(el.treeVisible).toBe(false);
    expect(localStorage.getItem('spectre_explorer_open')).toBe('false');
  });

  it('falls back to defaults when localStorage access throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const el = createRoot();
    expect(el.layout).toBe('split');
    expect(el.explorerView).toBe('files');
    expect(el.treeVisible).toBe(true);
  });

  it('subscribes to project state and renders view mode properties', async () => {
    const el = await mountRoot();
    const file = makeFile('a.md', 'hi');
    activeFile$.next(file);
    files$.next([file]);
    expect(el.activeFile).toBe(file);
    expect(el.files).toEqual([file]);

    el.setLayout('preview');
    await el.updateComplete;
    const layout = el.querySelector<HTMLElement & { editorVisible: boolean; previewVisible: boolean }>(
      'workspace-layout'
    )! as unknown as { editorVisible: boolean; previewVisible: boolean; treeVisible: boolean; phoneMode: boolean };
    expect(layout.editorVisible).toBe(false);
    expect(layout.previewVisible).toBe(true);
    expect(layout.treeVisible).toBe(true);
    expect(layout.phoneMode).toBe(false);

    el.setLayout('editor');
    await el.updateComplete;
    expect(layout.editorVisible).toBe(true);
    expect(layout.previewVisible).toBe(false);
  });

  it('sets layout, persists it, and dispatches resize on next frame', async () => {
    const el = await mountRoot();
    const resize = vi.fn();
    window.addEventListener('workspace-resize', resize);
    el.setLayout('editor');
    expect(el.layout).toBe('editor');
    expect(localStorage.getItem('spectre_layout')).toBe('editor');
    expect(resize).toHaveBeenCalledTimes(1);
    el.setLayout('editor');
    expect(resize).toHaveBeenCalledTimes(1);
    el.setLayout('invalid');
    expect(el.layout).toBe('editor');
    el.phoneMode = true;
    el.setLayout('preview');
    expect(localStorage.getItem('spectre_layout')).toBe('editor');
  });

  it('shows and toggles explorer views with persistence and resize events', async () => {
    const el = await mountRoot();
    const resize = vi.fn();
    window.addEventListener('workspace-resize', resize);
    el.showExplorerView('search');
    expect(el.explorerView).toBe('search');
    expect(el.treeVisible).toBe(true);
    expect(localStorage.getItem('spectre_explorer_open')).toBe('true');
    expect(localStorage.getItem('spectre_explorer_view')).toBe('search');

    el.toggleExplorerView('search');
    expect(el.treeVisible).toBe(false);
    el.toggleExplorerView('search');
    expect(el.treeVisible).toBe(true);
    el.toggleExplorerView('outline');
    expect(el.explorerView).toBe('search');
    expect(el.treeVisible).toBe(true);
    el.showExplorerView('invalid');
    expect(el.explorerView).toBe('search');
    el.toggleExplorerView('invalid');
    expect(el.explorerView).toBe('search');
    expect(resize).toHaveBeenCalledTimes(3);
  });

  it('hides the Git surface completely in the web browser app', async () => {
    localStorage.setItem('spectre_explorer_view', 'git');
    const el = await mountRoot();
    expect(el.explorerView).toBe('files');
    el.showExplorerView('git');
    expect(el.explorerView).toBe('files');
    el.toggleExplorerView('git');
    expect(el.explorerView).toBe('files');
    expect(el.querySelector('spectre-git-workspace')).toBeNull();
    expect((el.querySelector('activity-rail') as unknown as { gitAvailable?: boolean })?.gitAvailable).toBe(false);
    expect(commandService.getAll().some((c) => c.id === 'explorer.git')).toBe(false);
  });

  it('switches to the Git workspace view, lazy-loads it, and routes git-open-file back to files', async () => {
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    getCurrentWindowMock.mockReturnValue(fakeTauriWindow(vi.fn()) as never);
    const el = await mountRoot();
    const openTab = vi.spyOn(projectManager, 'openTab').mockImplementation(() => {});
    el.showExplorerView('git');
    await el.updateComplete;
    expect(el.explorerView).toBe('git');
    expect(el.querySelector('workspace-layout')!.hasAttribute('hidden')).toBe(true);
    // Hidden editor/preview surfaces must be suspended so startup hydration
    // does not parse/render diagrams the user cannot see yet.
    expect((el.querySelector('code-viewer') as HTMLElement & { suspended?: boolean })?.suspended).toBe(
      true
    );
    expect((el.querySelector('folder-tree') as HTMLElement & { suspended?: boolean })?.suspended).toBe(
      true
    );
    expect((el.querySelector('code-editor') as HTMLElement & { suspended?: boolean })?.suspended).toBe(
      true
    );
    await vi.waitFor(() => expect(el.querySelector('spectre-git-workspace')).not.toBeNull());

    el.dispatchEvent(
      new CustomEvent('git-open-file', {
        detail: { path: 'docs/readme.md' },
        bubbles: true,
        composed: true
      })
    );
    await el.updateComplete;
    expect(el.explorerView).toBe('files');
    expect(el.querySelector('workspace-layout')!.hasAttribute('hidden')).toBe(false);
    expect((el.querySelector('code-viewer') as HTMLElement & { suspended?: boolean })?.suspended).toBe(
      false
    );
    expect((el.querySelector('folder-tree') as HTMLElement & { suspended?: boolean })?.suspended).toBe(
      false
    );
    expect((el.querySelector('code-editor') as HTMLElement & { suspended?: boolean })?.suspended).toBe(
      false
    );
    expect(el.querySelector('spectre-git-workspace')).toBeNull();
    expect(openTab).toHaveBeenCalledWith('docs/readme.md');
  });

  it('defers the heavy workspace surface chunk on cold Git startup until another view opens', async () => {
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    getCurrentWindowMock.mockReturnValue(fakeTauriWindow(vi.fn()) as never);
    localStorage.setItem('spectre_explorer_view', 'git');
    (window as typeof window & { __SPECTRE_DEFER_WORKSPACE_SURFACE__?: boolean })
      .__SPECTRE_DEFER_WORKSPACE_SURFACE__ = true;
    projectManager.projects$.next([
      {
        key: 'proj-git',
        name: 'Spectre',
        mode: 'physical',
        rootPath: 'D:\\GitHub\\Spectre',
        locked: true,
        activeFile: '',
        openTabs: [],
        createdAt: 1,
        updatedAt: 1
      }
    ]);
    projectManager.currentProjectKey$.next('proj-git');
    try {
      const el = createRoot();
      document.body.appendChild(el);
      await vi.waitFor(() => expect(initSpy).toHaveBeenCalled());
      await el.updateComplete;
      expect(el.explorerView).toBe('git');
      // Workspace layout/editor/viewer DOM is not mounted during cold Git boot.
      expect(el.querySelector('workspace-layout')).toBeNull();
      expect(el.querySelector('code-viewer')).toBeNull();
      await vi.waitFor(() => expect(el.querySelector('spectre-git-workspace')).not.toBeNull());

      el.showExplorerView('files');
      expect(el.explorerView).toBe('files');
      await vi.waitFor(() => expect(el.querySelector('code-viewer')).not.toBeNull());
      await el.updateComplete;
      expect(el.querySelector('folder-tree')).not.toBeNull();
      expect(el.querySelector('code-editor')).not.toBeNull();
      await vi.waitFor(() =>
        expect((el.querySelector('code-viewer') as HTMLElement & { suspended?: boolean })?.suspended).toBe(
          false
        )
      );
    } finally {
      delete (window as typeof window & { __SPECTRE_DEFER_WORKSPACE_SURFACE__?: boolean })
        .__SPECTRE_DEFER_WORKSPACE_SURFACE__;
      projectManager.projects$.next([]);
      projectManager.currentProjectKey$.next('');
    }
  });

  it('routes explorer-view-request and the explorer.git command to the Git view', async () => {
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    getCurrentWindowMock.mockReturnValue(fakeTauriWindow(vi.fn()) as never);
    const el = await mountRoot();
    el.dispatchEvent(
      new CustomEvent('explorer-view-request', {
        detail: { view: 'git' },
        bubbles: true,
        composed: true
      })
    );
    await el.updateComplete;
    expect(el.explorerView).toBe('git');
    expect(el.treeVisible).toBe(true);

    await commandService.execute('explorer.git');
    await el.updateComplete;
    expect(el.explorerView).toBe('git');
    expect(el.treeVisible).toBe(false);
    await commandService.execute('explorer.git');
    await el.updateComplete;
    expect(el.treeVisible).toBe(true);
  });

  it('keeps one unified status bar mounted across views and phone mode', async () => {
    const el = await mountRoot();
    const bar = el.querySelector('workspace-status-bar')!;
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('slot')).toBeNull();

    el.showExplorerView('search');
    await el.updateComplete;
    expect(el.querySelector('workspace-status-bar')).toBe(bar);
    el.showExplorerView('projects');
    await el.updateComplete;
    expect(el.querySelector('workspace-status-bar')).toBe(bar);
    el.setPhoneMode(true);
    await el.updateComplete;
    expect(el.querySelector('workspace-status-bar')).toBe(bar);
    expect(el.querySelector('explorer-status-foot')).toBeNull();
  });

  it('routes the footer branch switcher request to the Git workspace', async () => {
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    getCurrentWindowMock.mockReturnValue(fakeTauriWindow(vi.fn()) as never);
    const el = await mountRoot();
    el.showExplorerView('git');
    await el.updateComplete;
    await vi.waitFor(() => {
      const workspace = el.querySelector<HTMLElement & { openBranchSwitcher?: () => void }>(
        'spectre-git-workspace'
      );
      expect(typeof workspace?.openBranchSwitcher).toBe('function');
    });
    const workspace = el.querySelector<HTMLElement & { openBranchSwitcher: () => void }>(
      'spectre-git-workspace'
    )!;
    const spy = vi.spyOn(workspace, 'openBranchSwitcher').mockImplementation(() => {});
    el.dispatchEvent(
      new CustomEvent('git-branch-switcher-request', { bubbles: true, composed: true })
    );
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('closes the phone overlay drawer after opening a file from Git or picking a project', async () => {
    setViewportWidth(600);
    const el = await mountRoot();
    const openTab = vi.spyOn(projectManager, 'openTab').mockImplementation(() => {});
    el.showExplorerView('files');
    expect(el.treeVisible).toBe(true);
    el.dispatchEvent(
      new CustomEvent('git-open-file', {
        detail: { path: 'docs/readme.md' },
        bubbles: true,
        composed: true
      })
    );
    await el.updateComplete;
    expect(openTab).toHaveBeenCalledWith('docs/readme.md');
    expect(el.treeVisible).toBe(false);

    // Selecting/importing a project in the Project manager also closes the drawer.
    el.showExplorerView('projects');
    expect(el.treeVisible).toBe(true);
    el.dispatchEvent(new CustomEvent('file-picked', { bubbles: true, composed: true }));
    expect(el.treeVisible).toBe(false);
  });

  it('does not check for updates or register the update command in the web app', async () => {
    const info: UpdateInfo = {
      currentVersion: '0.3.1',
      latestVersion: '0.9.0',
      hasUpdate: true,
      releaseUrl: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.9.0',
      releaseName: 'Spectre v0.9.0',
      releaseNotes: 'Notes',
      publishedAt: '2026-12-28T00:00:00Z'
    };
    const checkSpy = vi.mocked(updateService.checkForUpdates);
    checkSpy.mockImplementation(async () => {
      updateService.updateInfo$.next(info);
      return info;
    });
    await mountRoot();
    expect(commandService.getAll().map((c) => c.id)).not.toContain('app.checkForUpdates');
    await vi.advanceTimersByTimeAsync(30_000);
    await Promise.resolve();
    expect(checkSpy).not.toHaveBeenCalled();
    expect(
      Array.from(document.querySelectorAll('.spectre-toast')).some((t) =>
        t.textContent?.includes('Spectre v0.9.0 is available')
      )
    ).toBe(false);
  });

  it('auto-checks for release notices and registers the update command on Tauri desktop', async () => {
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    getCurrentWindowMock.mockReturnValue(fakeTauriWindow(vi.fn()) as never);
    const checkSpy = vi.mocked(updateService.checkForUpdates);
    await mountRoot();
    expect(commandService.getAll().map((c) => c.id)).toContain('app.checkForUpdates');
    expect(checkSpy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2500);
    await Promise.resolve();
    expect(checkSpy).toHaveBeenCalledWith({ manual: false });
  });

  it('opens search view and focuses/query the search panel after render', async () => {
    const el = await mountRoot();
    const panel = el.querySelector<HTMLElement>('workspace-search-panel')!;
    const setQuery = vi.fn();
    const focusSearch = vi.fn();
    (panel as unknown as { setQuery: typeof setQuery; focusSearch: typeof focusSearch }).setQuery =
      setQuery;
    (panel as unknown as
      | { setQuery: typeof setQuery; focusSearch: typeof focusSearch }).focusSearch = focusSearch;

    el.openSearchView('needle');
    await el.updateComplete;
    await Promise.resolve();
    expect(el.explorerView).toBe('search');
    expect(el.treeVisible).toBe(true);
    expect(setQuery).toHaveBeenCalledWith('needle');
    expect(focusSearch).toHaveBeenCalled();

    setQuery.mockClear();
    focusSearch.mockClear();
    el.openSearchView();
    await el.updateComplete;
    await Promise.resolve();
    expect(setQuery).not.toHaveBeenCalled();
    expect(focusSearch).toHaveBeenCalled();
  });

  it('routes shell events for explorer, layout, view, lock, create, and toggle-panel', async () => {
    const el = await mountRoot();
    el.dispatchEvent(
      new CustomEvent('explorer-toggle', { detail: { view: 'projects' }, bubbles: true })
    );
    expect(el.explorerView).toBe('projects');
    el.dispatchEvent(new CustomEvent('layout-change', { detail: { layout: 'editor' }, bubbles: true }));
    expect(el.layout).toBe('editor');
    el.dispatchEvent(
      new CustomEvent('explorer-view-request', { detail: { view: 'search' }, bubbles: true })
    );
    expect(el.explorerView).toBe('search');
    el.dispatchEvent(new CustomEvent('lock-toggle', { bubbles: true }));
    expect(projectManager.toggleLock).toHaveBeenCalled();

    const folderTree = el.querySelector<HTMLElement>('folder-tree')!;
    const promptCreateFile = vi.fn().mockResolvedValue(undefined);
    const promptCreateFolder = vi.fn().mockResolvedValue(undefined);
    Object.assign(folderTree, { promptCreateFile, promptCreateFolder });
    el.dispatchEvent(new CustomEvent('create-file', { bubbles: true }));
    el.dispatchEvent(new CustomEvent('create-folder', { bubbles: true }));
    expect(promptCreateFile).toHaveBeenCalledWith('');
    expect(promptCreateFolder).toHaveBeenCalledWith('');

    el.handleTogglePanel({ detail: { panel: 'tree' } });
    expect(el.treeVisible).toBe(false);
    el.handleTogglePanel({ detail: { panel: 'tree' } });
    expect(el.treeVisible).toBe(true);
    el.layout = 'preview';
    el.handleTogglePanel({ detail: { panel: 'editor' } });
    expect(el.layout).toBe('split');
    el.handleTogglePanel({ detail: { panel: 'editor' } });
    expect(el.layout).toBe('preview');
    el.layout = 'editor';
    el.handleTogglePanel({ detail: { panel: 'preview' } });
    expect(el.layout).toBe('split');
    el.handleTogglePanel({ detail: { panel: 'preview' } });
    expect(el.layout).toBe('editor');
    el.handleTogglePanel({});
  });

  it('tracks phone breakpoint changes and restores the desktop snapshot', async () => {
    const media = installMatchMedia(false);
    const el = await mountRoot();
    expect(el.phoneMode).toBe(false);
    expect(media.listeners.size).toBe(1);

    media.setMatches(true);
    expect(el.phoneMode).toBe(true);
    expect(el.treeVisible).toBe(false);

    // Manual mode change should not overwrite snapshot while already in phone mode.
    el.setPhoneMode(true);
    media.setMatches(false);
    expect(el.phoneMode).toBe(false);
    expect(el.treeVisible).toBe(true);

    el.remove();
    expect(media.listeners.size).toBe(0);
  });

  it('closes the explorer when picking a file on phone only', async () => {
    const el = await mountRoot();
    const resize = vi.fn();
    window.addEventListener('workspace-resize', resize);

    setViewportWidth(1280);
    el.handleFilePicked();
    expect(el.treeVisible).toBe(true);

    // Tablet keeps the docked sidebar open like desktop.
    setViewportWidth(900);
    el.handleFilePicked();
    expect(el.treeVisible).toBe(true);
    expect(resize).not.toHaveBeenCalled();

    el.phoneMode = true;
    el.handleFilePicked();
    expect(el.treeVisible).toBe(false);
    expect(resize).toHaveBeenCalledTimes(1);
  });

  it('handles keyboard shortcuts and prevents default when handled', async () => {
    const el = await mountRoot();
    const press = (key: string, mods: Partial<KeyboardEventInit> = {}) => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...mods
      });
      window.dispatchEvent(event);
      return event;
    };

    let event = press('e', { ctrlKey: true, shiftKey: true });
    expect(event.defaultPrevented).toBe(true);
    expect(el.treeVisible).toBe(false);

    press('f', { metaKey: true, shiftKey: true });
    expect(el.explorerView).toBe('search');
    expect(el.treeVisible).toBe(true);

    // Ctrl+Shift+O no longer opens a dedicated outline explorer view.
    const outlineShortcut = press('o', { ctrlKey: true, shiftKey: true });
    expect(outlineShortcut.defaultPrevented).toBe(false);
    expect(el.explorerView).toBe('search');

    press('m', { ctrlKey: true, shiftKey: true });
    expect(el.layout).toBe('editor');
    expect(el.treeVisible).toBe(false);

    press('m', { ctrlKey: true, shiftKey: true });
    expect(el.layout).toBe('split');
    expect(el.treeVisible).toBe(true);

    press('s', { ctrlKey: true });
    expect(projectManager.saveActiveFileNow).toHaveBeenCalledTimes(1);

    press('o', { ctrlKey: true });
    expect(projectManager.openLocalFolder).not.toHaveBeenCalled();
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    press('o', { ctrlKey: true });
    expect(projectManager.openLocalFolder).toHaveBeenCalledTimes(1);

    press('s');
    press('x', { ctrlKey: true });
    expect(projectManager.saveActiveFileNow).toHaveBeenCalledTimes(1);
  });

  it('toggles focus mode and restores prior layout and explorer state', async () => {
    const el = await mountRoot();
    el.layout = 'preview';
    el.treeVisible = false;
    el.toggleFocusAlias();
    expect(el.layout).toBe('editor');
    expect(el.treeVisible).toBe(false);
    expect(localStorage.getItem('spectre_layout')).toBe('editor');
    expect(localStorage.getItem('spectre_explorer_open')).toBe('false');

    el.toggleFocusAlias();
    expect(el.layout).toBe('preview');
    expect(el.treeVisible).toBe(false);
    expect(localStorage.getItem('spectre_layout')).toBe('preview');

    // Without a stored snapshot, exiting focus mode falls back to split + tree visible.
    (el as unknown as { _focusRestore: unknown })._focusRestore = null;
    el.layout = 'editor';
    el.treeVisible = false;
    el.toggleFocusAlias();
    expect(el.layout).toBe('split');
    expect(el.treeVisible).toBe(true);
  });

  it('shows global dialogs through the AppDialog element or resolves null when absent', async () => {
    const el = await mountRoot();
    const dialog = addGlobalDialog(el);
    dialog.open.mockResolvedValue('save');
    const resolve = vi.fn();
    await el.handleShowGlobalDialog({
      detail: { options: { title: 'T', message: 'M', type: 'confirm' }, resolve }
    });
    expect(dialog.open).toHaveBeenCalledWith({ title: 'T', message: 'M', type: 'confirm' });
    expect(resolve).toHaveBeenCalledWith('save');

    dialog.open.mockRejectedValueOnce(new Error('dialog failure'));
    resolve.mockClear();
    await expect(
      el.handleShowGlobalDialog({
        detail: { options: { title: 'Bad', message: 'Boom' }, resolve }
      })
    ).rejects.toThrow('dialog failure');

    el.remove();
    const resolveMissing = vi.fn();
    const detached = createRoot();
    await detached.handleShowGlobalDialog({
      detail: { options: { title: 'Missing', message: 'No dialog' }, resolve: resolveMissing }
    });
    expect(resolveMissing).toHaveBeenCalledWith(null);
  });

  it('resolves filesystem conflicts with reload/overwrite choices only', async () => {
    const el = await mountRoot();
    const dialog = addGlobalDialog(el);
    projectManager.conflictInfo$.next({
      path: 'docs/a.yaml',
      diskContent: 'changed'
    });

    dialog.open.mockResolvedValueOnce('reload');
    await el.handleResolveFsConflict();
    expect(projectManager.resolveConflict).toHaveBeenCalledWith('reload');

    dialog.open.mockResolvedValueOnce('overwrite');
    await el.handleResolveFsConflict();
    expect(projectManager.resolveConflict).toHaveBeenCalledWith('overwrite');
    expect(dialog.open.mock.calls[0][0]).toMatchObject({
      title: 'File Changed on Disk',
      type: 'conflict'
    });
    expect(dialog.open.mock.calls[0][0].message).toContain('"docs/a.yaml" was modified outside Spectre');

    vi.mocked(projectManager.resolveConflict).mockClear();
    dialog.open.mockResolvedValueOnce(null);
    await el.handleResolveFsConflict();
    expect(projectManager.resolveConflict).not.toHaveBeenCalled();

    projectManager.conflictInfo$.next(null);
    await el.handleResolveFsConflict();
    expect(dialog.open).toHaveBeenCalledTimes(3);
  });

  it('registers every global command and wires their behavior', async () => {
    const el = await mountRoot();
    const spell = vi.spyOn(settingsService, 'toggleSpellcheck').mockImplementation(() => {});
    const sync = vi.spyOn(settingsService, 'toggleScrollSync').mockImplementation(() => {});
    const inc = vi.spyOn(settingsService, 'increaseFontSize').mockImplementation(() => {});
    const dec = vi.spyOn(settingsService, 'decreaseFontSize').mockImplementation(() => {});
    const reset = vi.spyOn(settingsService, 'resetFontSize').mockImplementation(() => {});
    const table = vi.spyOn(settingsService, 'setTableStyle').mockImplementation(() => {});
    const light = vi.spyOn(settingsService, 'setMermaidLightTheme').mockImplementation(() => {});
    const dark = vi.spyOn(settingsService, 'setMermaidDarkTheme').mockImplementation(() => {});
    const fit = vi.spyOn(settingsService, 'setMermaidFit').mockImplementation(() => {});
    const tint = vi.spyOn(settingsService, 'setTintColor').mockImplementation(() => {});
    const resetTint = vi.spyOn(settingsService, 'resetTintColor').mockImplementation(() => {});

    const ids = commandService.getAll().map((c) => c.id);
    expect(ids).toContain('view.toggleFocus');
    expect(ids).toContain('view.toggleTree');
    expect(ids).toContain('view.toggleEditor');
    expect(ids).toContain('view.togglePreview');
    expect(ids).toContain('view.layoutSplit');
    expect(ids).toContain('view.layoutEditor');
    expect(ids).toContain('view.layoutPreview');
    expect(ids).toContain('explorer.files');
    expect(ids).toContain('explorer.search');
    expect(ids).not.toContain('explorer.outline');
    expect(ids).toContain('view.toggleTheme');
    expect(ids).toContain('settings.toggleLineNumbers');
    expect(ids).toContain('settings.tableStyle.github');
    expect(ids).toContain('settings.mermaidLightTheme.dark');
    expect(ids).toContain('settings.mermaidDarkTheme.forest');
    expect(ids).toContain('settings.mermaidFit.stretch');
    expect(ids).toContain('settings.tintColor.blue');
    expect(ids).toContain('settings.tintColor.reset');

    await commandService.execute('view.toggleFocus');
    expect(el.layout).toBe('editor');
    await commandService.execute('view.toggleFocus');
    expect(el.layout).toBe('split');
    await commandService.execute('view.toggleTree');
    expect(el.treeVisible).toBe(false);
    await commandService.execute('view.toggleTree');
    expect(el.treeVisible).toBe(true);

    el.layout = 'preview';
    await commandService.execute('view.toggleEditor');
    expect(el.layout).toBe('split');
    await commandService.execute('view.togglePreview');
    expect(el.layout).toBe('editor');
    await commandService.execute('view.layoutPreview');
    expect(el.layout).toBe('preview');
    await commandService.execute('view.layoutSplit');
    expect(el.layout).toBe('split');
    await commandService.execute('view.layoutEditor');
    expect(el.layout).toBe('editor');

    await commandService.execute('explorer.files');
    expect(el.explorerView).toBe('files');
    await commandService.execute('explorer.search');
    expect(el.explorerView).toBe('search');

    await commandService.execute('view.toggleTheme');
    expect(projectManager.setTheme).toHaveBeenCalledWith('dark');
    projectManager.theme$.next('dark');
    await commandService.execute('view.toggleTheme');
    expect(projectManager.setTheme).toHaveBeenCalledWith('light');

    await commandService.execute('settings.toggleLineNumbers');
    expect(projectManager.setLineNumbers).toHaveBeenCalledWith(false);
    await commandService.execute('settings.toggleLineNumbers');
    expect(projectManager.setLineNumbers).toHaveBeenCalledWith(true);

    await commandService.execute('settings.toggleSpellcheck');
    expect(spell).toHaveBeenCalled();
    await commandService.execute('settings.toggleScrollSync');
    expect(sync).toHaveBeenCalled();
    await commandService.execute('settings.increaseFontSize');
    expect(inc).toHaveBeenCalled();
    await commandService.execute('settings.decreaseFontSize');
    expect(dec).toHaveBeenCalled();
    await commandService.execute('settings.resetFontSize');
    expect(reset).toHaveBeenCalled();

    await commandService.execute('settings.tableStyle.striped');
    expect(table).toHaveBeenCalledWith('striped');
    await commandService.execute('settings.mermaidLightTheme.neutral');
    expect(light).toHaveBeenCalledWith('neutral');
    await commandService.execute('settings.mermaidDarkTheme.forest');
    expect(dark).toHaveBeenCalledWith('forest');
    await commandService.execute('settings.mermaidFit.actual');
    expect(fit).toHaveBeenCalledWith('actual');
    await commandService.execute('settings.tintColor.violet');
    expect(tint).toHaveBeenCalledWith('#8b5cf6');
    await commandService.execute('settings.tintColor.reset');
    expect(resetTint).toHaveBeenCalled();

    el.remove();
    expect(commandService.getAll().map((c) => c.id)).not.toContain('view.toggleFocus');
  });

  it('opens existing referenced files and jumps to pointers', async () => {
    const el = await mountRoot();
    const commands: Array<Record<string, unknown>> = [];
    window.addEventListener('spectre-editor-command', (e) =>
      commands.push((e as CustomEvent).detail)
    );
    activeFile$.next(makeFile('docs/a.yaml', 'content'));
    files$.next([
      makeFile('docs/a.yaml', 'content'),
      makeFile('docs/defs.yaml', 'Thing:\n  type: string\n'),
      makeFile('docs/guide.md', '# Guide\n'),
      makeFile('shared/unique.yaml', 'value: 1\n')
    ]);

    el.handleOpenRefFile({ detail: { refPath: './defs.yaml', pointer: '#/Thing' } });
    expect(projectManager.openTab).toHaveBeenCalledWith('docs/defs.yaml');
    expect(commands).toContainEqual({
      command: 'goto-line',
      line: 1,
      column: 1,
      path: 'docs/defs.yaml'
    });

    vi.mocked(projectManager.openTab).mockClear();
    commands.length = 0;
    el.handleOpenRefFile({ detail: { refPath: './guide' } });
    expect(projectManager.openTab).toHaveBeenCalledWith('docs/guide.md');
    expect(commands).toHaveLength(0);

    vi.mocked(projectManager.openTab).mockClear();
    el.handleOpenRefFile({ detail: { refPath: 'unique.yaml' } });
    expect(projectManager.openTab).toHaveBeenCalledWith('shared/unique.yaml');

    vi.mocked(projectManager.openTab).mockClear();
    el.handleOpenRefFile({ detail: {} });
    el.handleOpenRefFile({ detail: { refPath: '#fragment' } });
    activeFile$.next(null);
    el.handleOpenRefFile({ detail: { refPath: './defs.yaml' } });
    expect(projectManager.openTab).not.toHaveBeenCalled();
  });

  it('routes window spectre-open-ref events through the same handler', async () => {
    const el = await mountRoot();
    activeFile$.next(makeFile('docs/a.md', ''));
    files$.next([makeFile('docs/a.md', ''), makeFile('docs/b.md', '')]);
    window.dispatchEvent(
      new CustomEvent('spectre-open-ref', {
        detail: { refPath: './b.md', pointer: '' }
      })
    );
    expect(projectManager.openTab).toHaveBeenCalledWith('docs/b.md');
    el.remove();
    vi.mocked(projectManager.openTab).mockClear();
    window.dispatchEvent(
      new CustomEvent('spectre-open-ref', { detail: { refPath: './b.md' } })
    );
    expect(projectManager.openTab).not.toHaveBeenCalled();
  });

  it('creates missing referenced files and missing parent directories on confirmation', async () => {
    const el = await mountRoot();
    activeFile$.next(makeFile('docs/a.md', ''));
    files$.next([
      { projectKey: 'test', path: 'docs', content: '', type: 'dir' },
      makeFile('docs/a.md', '')
    ]);

    vi.mocked(window.confirm).mockReturnValue(false);
    el.handleOpenRefFile({ detail: { refPath: './missing.md' } });
    expect(projectManager.createFile).not.toHaveBeenCalled();

    vi.mocked(window.confirm).mockReturnValue(true);
    el.handleOpenRefFile({ detail: { refPath: './sub/new.md' } });
    await vi.waitFor(() => expect(projectManager.createFile).toHaveBeenCalledTimes(2));
    expect(projectManager.createFile).toHaveBeenNthCalledWith(1, 'docs/sub', 'dir', '');
    expect(projectManager.createFile).toHaveBeenNthCalledWith(
      2,
      'docs/sub/new.md',
      'file',
      '# new\n\nDocumentation.'
    );

    vi.mocked(projectManager.createFile).mockClear();
    el.handleOpenRefFile({ detail: { refPath: './schema.yaml' } });
    await vi.waitFor(() => expect(projectManager.createFile).toHaveBeenCalled());
    expect(projectManager.createFile).toHaveBeenLastCalledWith(
      'docs/schema.yaml',
      'file',
      '# Reference schema\ntype: object'
    );

    vi.mocked(projectManager.createFile).mockClear();
    el.handleOpenRefFile({ detail: { refPath: './data.json' } });
    await vi.waitFor(() => expect(projectManager.createFile).toHaveBeenCalled());
    expect(projectManager.createFile).toHaveBeenLastCalledWith(
      'docs/data.json',
      'file',
      '{\n  "type": "object"\n}'
    );

    vi.mocked(projectManager.createFile).mockClear();
    el.handleOpenRefFile({ detail: { refPath: './diagram.puml' } });
    await vi.waitFor(() => expect(projectManager.createFile).toHaveBeenCalled());
    expect(projectManager.createFile).toHaveBeenLastCalledWith(
      'docs/diagram.puml',
      'file',
      '@startuml\n\n@enduml'
    );

    vi.mocked(projectManager.createFile).mockClear();
    el.handleOpenRefFile({ detail: { refPath: './flow.mmd' } });
    await vi.waitFor(() => expect(projectManager.createFile).toHaveBeenCalled());
    expect(projectManager.createFile).toHaveBeenLastCalledWith(
      'docs/flow.mmd',
      'file',
      'graph TD\n    A --> B'
    );
  });

  it('guards window close with beforeunload when non-Tauri has unsaved changes', async () => {
    vi.mocked(projectManager.hasUnsavedChanges).mockReturnValue(true);
    await mountRoot();
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    const tauriEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(tauriEvent);
    expect(tauriEvent.defaultPrevented).toBe(false);
  });

  it('sets up the Tauri close guard and handles save, discard, cancel, and re-entry', async () => {
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    let closeHandler: ((event: { preventDefault: () => void }) => Promise<void>) | null = null;
    const onCloseRequested = vi.fn(async (handler) => {
      closeHandler = handler;
      return vi.fn();
    });
    const appWindow = fakeTauriWindow(onCloseRequested);
    getCurrentWindowMock.mockReturnValue(appWindow as never);
    const el = await mountRoot();
    await vi.waitFor(() => expect(closeHandler).not.toBeNull());

    const dialog = addGlobalDialog(el);
    const openSpy = vi.spyOn(el, 'handleShowGlobalDialog').mockImplementation(async (request) => {
      (request as { detail: { resolve: (value: unknown) => void } }).detail.resolve('save');
    });
    vi.mocked(projectManager.hasUnsavedChanges).mockReturnValue(true);
    vi.mocked(projectManager.getDirtyPaths).mockReturnValue(['a.md', 'b.md']);
    vi.mocked(projectManager.savePathsNow).mockResolvedValue(true);
    const prevent = vi.fn();
    await closeHandler!({ preventDefault: prevent });
    expect(prevent).toHaveBeenCalled();
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy.mock.calls[0][0]).toMatchObject({
      detail: {
        options: {
          title: 'Unsaved Changes',
          type: 'unsaved-close',
          message: 'You have 2 unsaved files (a.md, b.md). Save changes before closing?'
        }
      }
    });
    expect(projectManager.savePathsNow).toHaveBeenCalled();
    expect(appWindow.destroy).toHaveBeenCalledTimes(1);

    appWindow.destroy.mockClear();
    openSpy.mockImplementation(async (request) => {
      (request as { detail: { resolve: (value: unknown) => void } }).detail.resolve('discard');
    });
    await closeHandler!({ preventDefault: vi.fn() });
    expect(projectManager.discardUnsavedChanges).toHaveBeenCalled();
    expect(appWindow.destroy).toHaveBeenCalledTimes(1);

    appWindow.destroy.mockClear();
    openSpy.mockImplementation(async (request) => {
      (request as { detail: { resolve: (value: unknown) => void } }).detail.resolve(null);
    });
    await closeHandler!({ preventDefault: vi.fn() });
    expect(appWindow.destroy).not.toHaveBeenCalled();

    openSpy.mockClear();
    vi.mocked(projectManager.hasUnsavedChanges).mockReturnValue(false);
    const preventClean = vi.fn();
    await closeHandler!({ preventDefault: preventClean });
    expect(preventClean).not.toHaveBeenCalled();
    expect(openSpy).not.toHaveBeenCalled();
    expect(dialog).toBeDefined();

    el.remove();
    expect((el as unknown as { _unlistenClose: unknown })._unlistenClose).toBeNull();
  });

  it('cancels a Tauri close when saving fails', async () => {
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    let closeHandler: ((event: { preventDefault: () => void }) => Promise<void>) | null = null;
    const appWindow = fakeTauriWindow(
      vi.fn(async (handler) => {
        closeHandler = handler;
        return vi.fn();
      })
    );
    getCurrentWindowMock.mockReturnValue(appWindow as never);
    const el = await mountRoot();
    await vi.waitFor(() => expect(closeHandler).not.toBeNull());
    vi.spyOn(el, 'handleShowGlobalDialog').mockImplementation(async (request) => {
      (request as { detail: { resolve: (value: unknown) => void } }).detail.resolve('save');
    });
    vi.mocked(projectManager.hasUnsavedChanges).mockReturnValue(true);
    vi.mocked(projectManager.getDirtyPaths).mockReturnValue(['only.md']);
    vi.mocked(projectManager.savePathsNow).mockResolvedValue(false);
    await closeHandler!({ preventDefault: vi.fn() });
    expect(appWindow.destroy).not.toHaveBeenCalled();
  });

  it('cleans up subscriptions, listeners, commands, and timers on disconnect', async () => {
    const media = installMatchMedia(false);
    const el = await mountRoot();
    const folderTree = el.querySelector('folder-tree');
    expect(folderTree).not.toBeNull();
    activeFile$.next(makeFile('one.md'));
    expect(el.activeFile?.path).toBe('one.md');
    el.setLayout('editor');
    el.setLayout('split');

    const keydown = vi.spyOn(window, 'removeEventListener');
    el.remove();
    expect((el as unknown as { _destroyed: boolean })._destroyed).toBe(true);
    expect(media.listeners.size).toBe(0);
    expect(keydown).toHaveBeenCalledWith('keydown', expect.any(Function));
    expect(keydown).toHaveBeenCalledWith('beforeunload', expect.any(Function));
    expect(keydown).toHaveBeenCalledWith('spectre-open-ref', expect.any(Function));
    expect(commandService.getAll().map((c) => c.id)).not.toContain('view.toggleFocus');

    activeFile$.next(makeFile('two.md'));
    expect(el.activeFile?.path).toBe('one.md');

    el.setLayout('preview');
    const event = new KeyboardEvent('keydown', {
      key: 'e',
      ctrlKey: true,
      shiftKey: true,
      cancelable: true
    });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('drops Tauri close listener if the element disconnects before registration resolves', async () => {
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    const unlisten = vi.fn();
    let resolveClose: ((value: () => void) => void) | null = null;
    getCurrentWindowMock.mockReturnValue({
      onCloseRequested: vi.fn(
        () => new Promise<() => void>((resolve) => { resolveClose = resolve; })
      ),
      destroy: vi.fn()
    } as never);
    const el = await mountRoot();
    await vi.waitFor(() => expect(resolveClose).not.toBeNull());
    el.remove();
    resolveClose!(unlisten);
    await vi.waitFor(() => expect(unlisten).toHaveBeenCalledTimes(1));
    expect((el as unknown as { _unlistenClose: unknown })._unlistenClose).toBeNull();
  });
});
