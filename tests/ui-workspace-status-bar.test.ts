// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../apps/web/src/layout/workspace-status-bar';
import '../apps/web/src/layout/workspace-sidebar';
import type { WorkspaceStatusBar } from '../apps/web/src/layout/workspace-status-bar';
import { projectManager } from '../packages/state/project-manager';
import { gitService } from '../packages/state/git/git-service';
import { updateService, type UpdateInfo } from '../packages/state/update-service';
import { makeStatus, resetGitService } from './helpers/fake-git-provider';
import type { ProjectRecord, WorkspaceFile } from '../packages/core/types/workspace';

const PROJECT: ProjectRecord = {
  key: 'proj-1',
  name: 'Demo',
  mode: 'virtual',
  rootPath: null,
  locked: false,
  activeFile: '',
  openTabs: [],
  createdAt: 1,
  updatedAt: 1
};

const UPDATE_INFO: UpdateInfo = {
  currentVersion: '0.3.1',
  latestVersion: '0.9.0',
  hasUpdate: true,
  releaseUrl: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.9.0',
  releaseName: 'Spectre v0.9.0',
  releaseNotes: 'Notes',
  publishedAt: '2026-12-28T00:00:00Z'
};

function makeFile(path: string, content = ''): WorkspaceFile {
  return { projectKey: 'proj-1', path, content, type: 'file' };
}

function setProject(overrides: { key?: string; mode?: 'virtual' | 'physical' } = {}): void {
  const key = overrides.key ?? PROJECT.key;
  projectManager.projects$.next(key ? [{ ...PROJECT, key, mode: overrides.mode ?? 'virtual' }] : []);
  projectManager.currentProjectKey$.next(key);
}

async function mountBar(): Promise<WorkspaceStatusBar> {
  const el = document.createElement('workspace-status-bar') as WorkspaceStatusBar;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

function q<T extends Element>(el: WorkspaceStatusBar, selector: string): T {
  return el.renderRoot.querySelector(selector) as T;
}

function qa<T extends Element>(el: WorkspaceStatusBar, selector: string): NodeListOf<T> {
  return el.renderRoot.querySelectorAll(selector) as NodeListOf<T>;
}

describe('workspace-status-bar — unified thin footer', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    resetGitService();
    updateService.updateInfo$.next(null);
    updateService.dismissedVersion$.next('');
    updateService.lastError$.next(null);
    projectManager.projectMode$.next('virtual');
    projectManager.fsStatus$.next('ready');
    projectManager.dirtyPaths$.next([]);
    projectManager.activeFile$.next(null);
    setProject();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    resetGitService();
    updateService.updateInfo$.next(null);
    updateService.dismissedVersion$.next('');
    projectManager.activeFile$.next(null);
    projectManager.dirtyPaths$.next([]);
    vi.restoreAllMocks();
  });

  it('is a 20px desktop / 24px phone thin single-row bar with fixed slot CSS', async () => {
    const el = await mountBar();
    expect(q(el, '.bar').getAttribute('role')).toBe('contentinfo');
    expect(q(el, '.bar').getAttribute('aria-label')).toBe('Workspace status bar');
    const css = String((el.constructor as typeof WorkspaceStatusBar).styles);
    expect(css).toMatch(/\.bar\s*\{[^}]*height:\s*20px/);
    expect(css).toMatch(/@media \(max-width: 720px\)[\s\S]*?\.bar\s*\{[^}]*height:\s*24px/);
    expect(css).toMatch(/\.status-slot\s*\{[^}]*flex:\s*0 0 196px/);
    expect(css).toMatch(/\.branch-slot\s*\{[^}]*flex:\s*0 0 84px/);
    expect(css).toMatch(/\.update-slot\s*\{[^}]*flex:\s*0 0 116px/);
    expect(css).toMatch(/\.meta-lncol\s*\{[^}]*width:\s*76px/);
    expect(css).toMatch(/\.stats-wrap\s*\{[^}]*width:\s*74px/);
  });

  it('shows a Material-style indeterminate footer loader during remote Git actions', async () => {
    const el = await mountBar();
    expect(q(el, '.status-progress')).toBeNull();
    expect(q(el, '.bar').getAttribute('aria-busy')).toBe('false');

    let finish!: () => void;
    const pending = gitService.runRemoteAction(
      () => new Promise<void>((resolve) => { finish = resolve; })
    );
    await el.updateComplete;
    const progress = q<HTMLElement>(el, '.status-progress');
    expect(progress).not.toBeNull();
    expect(progress.getAttribute('role')).toBe('progressbar');
    expect(progress.getAttribute('aria-label')).toContain('remote');
    expect(q(el, '.bar').getAttribute('aria-busy')).toBe('true');
    const css = String((el.constructor as typeof WorkspaceStatusBar).styles);
    expect(css).toMatch(/\.status-progress\s*\{[^}]*height:\s*3px/);
    expect(css).toMatch(/@keyframes status-progress-primary/);
    expect(css).toMatch(/@keyframes status-progress-secondary/);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);

    finish();
    await pending;
    await el.updateComplete;
    expect(q(el, '.status-progress')).toBeNull();
    expect(q(el, '.bar').getAttribute('aria-busy')).toBe('false');
  });

  it('shows icon-only Sandbox/Disk mode with save-state text (no verbose mode words)', async () => {
    const el = await mountBar();
    const status = q<HTMLButtonElement>(el, '.status-slot');
    expect(q(el, '.status-text').textContent).toBe('Saved in browser');
    expect(status.textContent).not.toContain('Sandbox');
    expect(status.getAttribute('aria-label')).toContain('Sandbox');
    expect(status.getAttribute('title')).toContain('Sandbox');
    // Cube mode icon (two paths, no rect)
    expect(q(el, '.mode-ic rect')).toBeNull();
    expect(qa(el, '.mode-ic path')).toHaveLength(2);

    projectManager.fsStatus$.next('dirty');
    await el.updateComplete;
    expect(q(el, '.status-text').textContent).toBe('Unsaved · ⌘S');
    expect(q(el, '.status-text').classList.contains('is-dirty')).toBe(true);
    expect(q(el, '.status-dot').classList.contains('dirty')).toBe(true);

    projectManager.fsStatus$.next('saving');
    await el.updateComplete;
    expect(q(el, '.status-text').textContent).toBe('Saving…');
    expect(q(el, '.status-dot').classList.contains('saving')).toBe(true);

    projectManager.projectMode$.next('physical');
    projectManager.fsStatus$.next('ready');
    const physicalProject = { ...PROJECT, mode: 'physical' as const };
    projectManager.projects$.next([physicalProject]);
    await el.updateComplete;
    const statusPhysical = q<HTMLButtonElement>(el, '.status-slot');
    expect(q(el, '.status-text').textContent).toBe('Saved to disk');
    expect(statusPhysical.textContent).not.toContain('Disk');
    expect(statusPhysical.getAttribute('aria-label')).toContain('Disk');
    expect(q(el, '.mode-ic rect')).not.toBeNull();
  });

  it('handles status click actions: save, conflict resolve, missing relocate, open folder, and keyboard', async () => {
    const saveSpy = vi.spyOn(projectManager, 'saveActiveFileNow').mockResolvedValue(undefined);
    const openFolderSpy = vi.spyOn(projectManager, 'openLocalFolder').mockResolvedValue(true);
    const relocateSpy = vi.spyOn(projectManager, 'relocateCurrentFolder').mockResolvedValue(true);
    projectManager.activeFile$.next(makeFile('a.md', 'hello'));
    const el = await mountBar();

    q<HTMLButtonElement>(el, '.status-slot').click();
    expect(saveSpy).toHaveBeenCalledTimes(1);
    q<HTMLButtonElement>(el, '.status-slot').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );
    expect(saveSpy).toHaveBeenCalledTimes(2);

    // Virtual without active file -> "Nothing to save" toast (uses existing project).
    projectManager.activeFile$.next(null);
    await el.updateComplete;
    q<HTMLButtonElement>(el, '.status-slot').click();
    expect(
      Array.from(document.querySelectorAll('.spectre-toast')).some((t) =>
        t.textContent?.includes('Nothing to save')
      )
    ).toBe(true);

    // Physical conflict -> resolve event
    projectManager.projectMode$.next('physical');
    projectManager.fsStatus$.next('conflict');
    await el.updateComplete;
    expect(q(el, '.status-text').textContent).toBe('Changed on disk');
    expect(q(el, '.status-action').textContent).toBe('Resolve');
    let conflictEvents = 0;
    el.addEventListener('resolve-fs-conflict', () => { conflictEvents++; });
    q<HTMLButtonElement>(el, '.status-slot').click();
    expect(conflictEvents).toBe(1);

    // Missing folder -> relocate
    projectManager.fsStatus$.next('missing-folder');
    await el.updateComplete;
    expect(q(el, '.status-text').textContent).toBe('Folder missing');
    q<HTMLButtonElement>(el, '.status-slot').click();
    expect(relocateSpy).toHaveBeenCalledTimes(1);

    // Physical no project -> open folder
    projectManager.projects$.next([]);
    projectManager.currentProjectKey$.next('');
    projectManager.fsStatus$.next('ready');
    await el.updateComplete;
    expect(q(el, '.status-dot').classList.contains('virtual')).toBe(true);
    q<HTMLButtonElement>(el, '.status-slot').click();
    expect(openFolderSpy).toHaveBeenCalledTimes(1);
  });

  it('updates the branch chip, ahead/behind, detached state, and context-aware click target', async () => {
    const el = await mountBar();
    expect(q(el, '.branch-chip')).toBeNull();
    expect(q(el, '.branch-slot')).not.toBeNull();

    gitService.repoInitialized$.next(true);
    gitService.status$.next(makeStatus({ branch: 'main', ahead: 2, behind: 1 }));
    await el.updateComplete;
    const chip = q<HTMLButtonElement>(el, '.branch-chip');
    expect(chip.textContent).toContain('main');
    expect(chip.textContent).toContain('↑2');
    expect(chip.textContent).toContain('↓1');
    expect(chip.getAttribute('title')).toContain('Branch main');

    const viewRequests: string[] = [];
    el.addEventListener('explorer-view-request', (e) => {
      viewRequests.push((e as CustomEvent<{ view: string }>).detail.view);
    });
    chip.click();
    expect(viewRequests).toEqual(['git']);

    // In Source Control view, branch chip opens the branch switcher instead.
    el.activeView = 'git';
    await el.updateComplete;
    let switcherRequests = 0;
    el.addEventListener('git-branch-switcher-request', () => { switcherRequests++; });
    q<HTMLButtonElement>(el, '.branch-chip').click();
    expect(switcherRequests).toBe(1);
    expect(viewRequests).toEqual(['git']);

    // Detached HEAD state
    gitService.status$.next(
      makeStatus({
        branch: 'main',
        detachedHead: { sha: 'abcdef1234567890', shortSha: 'abcdef1', prevBranch: 'main' }
      })
    );
    await el.updateComplete;
    const detached = q<HTMLButtonElement>(el, '.branch-chip');
    expect(detached.classList.contains('is-detached')).toBe(true);
    expect(detached.textContent).toContain('HEAD · abcdef1');
    expect(detached.getAttribute('title')).toContain('HEAD detached at abcdef1');
  });

  it('never shows the update chip on the web app', async () => {
    const el = await mountBar();
    updateService.updateInfo$.next(UPDATE_INFO);
    await el.updateComplete;
    expect(q(el, '.update-chip')).toBeNull();
    expect(q(el, '.update-slot')).not.toBeNull();
  });

  it('shows the update chip only on Tauri desktop for a newer non-dismissed release and opens the release page', async () => {
    const openSpy = vi.spyOn(updateService, 'openReleasePage').mockResolvedValue();
    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    try {
      const el = await mountBar();
      expect(q(el, '.update-chip')).toBeNull();
      expect(q(el, '.update-slot')).not.toBeNull();

      updateService.updateInfo$.next(UPDATE_INFO);
      await el.updateComplete;
      const chip = q<HTMLButtonElement>(el, '.update-chip');
      expect(chip.textContent).toContain('Spectre v0.9.0');
      expect(chip.getAttribute('aria-label')).toContain('open release page');
      chip.click();
      expect(openSpy).toHaveBeenCalledTimes(1);

      updateService.dismissedVersion$.next('0.9.0');
      await el.updateComplete;
      expect(q(el, '.update-chip')).toBeNull();

      updateService.dismissedVersion$.next('');
      updateService.updateInfo$.next({ ...UPDATE_INFO, hasUpdate: false, latestVersion: '0.3.1' });
      await el.updateComplete;
      expect(q(el, '.update-chip')).toBeNull();
    } finally {
      (projectManager as unknown as { isTauri: boolean }).isTauri = false;
    }
  });

  it('renders cursor metadata, word stats popover, and closes it on outside click/Escape', async () => {
    projectManager.activeFile$.next(makeFile('notes.md', 'one two\nthree'));
    const el = await mountBar();
    expect(q(el, '.meta-lncol').textContent).toBe('Ln 1, Col 1');
    expect(q(el, '.words-btn').textContent).toContain('3 words');
    expect(q(el, '.words-short').textContent).toBe('3w');

    window.dispatchEvent(
      new CustomEvent('spectre-editor-cursor-line', {
        detail: { line: 12, column: 5, path: 'notes.md' }
      })
    );
    await el.updateComplete;
    expect(q(el, '.meta-lncol').textContent).toBe('Ln 12, Col 5');

    // Cursor events for another path are ignored.
    window.dispatchEvent(
      new CustomEvent('spectre-editor-cursor-line', {
        detail: { line: 99, column: 99, path: 'other.md' }
      })
    );
    await el.updateComplete;
    expect(q(el, '.meta-lncol').textContent).toBe('Ln 12, Col 5');

    const wordsBtn = q<HTMLButtonElement>(el, '.words-btn');
    expect(wordsBtn.getAttribute('aria-expanded')).toBe('false');
    wordsBtn.click();
    await el.updateComplete;
    const pop = q<HTMLElement>(el, '.stats-pop');
    expect(pop.textContent).toContain('Document statistics');
    const values = Array.from(pop.querySelectorAll('.stats-grid strong')).map((n) => n.textContent);
    const labels = Array.from(pop.querySelectorAll('.stats-grid span')).map((n) => n.textContent);
    expect(values).toEqual(['3', '13', '2']);
    expect(labels).toEqual(['words', 'chars', 'lines']);
    expect(wordsBtn.getAttribute('aria-expanded')).toBe('true');

    // Clicking inside the stats wrapper keeps it open; outside closes it.
    q<HTMLElement>(el, '.stats-wrap').dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true })
    );
    expect(q(el, '.stats-pop')).not.toBeNull();
    window.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await el.updateComplete;
    expect(q(el, '.stats-pop')).toBeNull();

    q<HTMLButtonElement>(el, '.words-btn').click();
    await el.updateComplete;
    expect(q(el, '.stats-pop')).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await el.updateComplete;
    expect(q(el, '.stats-pop')).toBeNull();

    // No active file -> right metadata hidden.
    projectManager.activeFile$.next(null);
    await el.updateComplete;
    expect(q(el, '.meta')).toBeNull();
  });

  it('formats large word counts with locale separators', async () => {
    projectManager.activeFile$.next(makeFile('big.md', 'word '.repeat(1204)));
    const el = await mountBar();
    expect(q(el, '.words-long').textContent).toBe('1,204 words');
    expect(q(el, '.words-short').textContent).toBe('1,204w');
  });

  it('removes the drawer footer from workspace-sidebar completely', async () => {
    const sidebar = document.createElement('workspace-sidebar') as HTMLElement & {
      updateComplete: Promise<unknown>;
    };
    document.body.appendChild(sidebar);
    await sidebar.updateComplete;
    expect(sidebar.shadowRoot!.querySelector('explorer-status-foot')).toBeNull();
    expect(sidebar.shadowRoot!.querySelector('.explorer-body')).not.toBeNull();
    expect(document.querySelector('explorer-status-foot')).toBeNull();
  });
});
