// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../apps/web/src/layout/activity-rail';
import type { ActivityRail } from '../apps/web/src/layout/activity-rail';
import { gitService } from '../packages/state/git/git-service';
import { projectManager } from '../packages/state/project-manager';
import { APP_VERSION, updateService, type UpdateInfo } from '../packages/state/update-service';
import { makeStatus, resetGitService } from './helpers/fake-git-provider';
import type { ProjectRecord } from '../packages/core/types/workspace';

const PROJECT: ProjectRecord = {
  key: 'proj-git',
  name: 'Git Demo',
  mode: 'virtual',
  rootPath: null,
  locked: false,
  activeFile: '',
  openTabs: [],
  createdAt: 1,
  updatedAt: 1
};

describe('Git UI integration surfaces', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    resetGitService();
    projectManager.projects$.next([PROJECT]);
    projectManager.currentProjectKey$.next(PROJECT.key);
    projectManager.projectMode$.next('virtual');
    projectManager.fsStatus$.next('ready');
    projectManager.dirtyPaths$.next([]);
    projectManager.activeFile$.next(null);
    updateService.updateInfo$.next(null);
    updateService.dismissedVersion$.next('');
    updateService.lastError$.next(null);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    resetGitService();
    projectManager.projects$.next([]);
    projectManager.currentProjectKey$.next('');
    projectManager.dirtyPaths$.next([]);
    updateService.updateInfo$.next(null);
    updateService.dismissedVersion$.next('');
    vi.restoreAllMocks();
  });

  describe('activity-rail source control entry', () => {
    it('emits explorer-toggle for git and reflects active state from props', async () => {
      const el = document.createElement('activity-rail') as ActivityRail;
      el.gitAvailable = true;
      el.explorerOpen = true;
      el.explorerView = 'git';
      document.body.appendChild(el);
      await el.updateComplete;

      const btn = el.renderRoot.querySelector<HTMLButtonElement>('.rail-btn[data-explorer="git"]')!;
      expect(btn).not.toBeNull();
      expect(btn.getAttribute('aria-label')).toBe('Source Control');
      expect(btn.classList.contains('is-active')).toBe(true);
      expect(btn.getAttribute('aria-pressed')).toBe('true');

      const events: Array<{ view: string }> = [];
      el.addEventListener('explorer-toggle', (e) => events.push((e as CustomEvent).detail));
      btn.click();
      expect(events).toEqual([{ view: 'git' }]);
    });

    it('hides the Source Control entry on the web app', async () => {
      const el = document.createElement('activity-rail') as ActivityRail;
      document.body.appendChild(el);
      await el.updateComplete;
      expect(el.renderRoot.querySelector('.rail-btn[data-explorer="git"]')).toBeNull();
    });

    it('shows dirty badge and conflict styling only for initialized repos', async () => {
      const el = document.createElement('activity-rail') as ActivityRail;
      el.gitAvailable = true;
      document.body.appendChild(el);
      await el.updateComplete;
      const gitButton = () =>
        el.renderRoot.querySelector<HTMLButtonElement>('.rail-btn[data-explorer="git"]')!;

      expect(gitButton().querySelector('.rail-badge')).toBeNull();

      gitService.status$.next(makeStatus({ dirtyCount: 7, conflictedCount: 2 }));
      await el.updateComplete;
      // Not initialized yet -> badge suppressed
      expect(gitButton().querySelector('.rail-badge')).toBeNull();

      gitService.repoInitialized$.next(true);
      await el.updateComplete;
      const badge = gitButton().querySelector('.rail-badge')!;
      expect(badge.textContent).toBe('7');
      expect(badge.classList.contains('is-conflict')).toBe(true);

      gitService.status$.next(makeStatus({ dirtyCount: 0, conflictedCount: 0 }));
      await el.updateComplete;
      expect(gitButton().querySelector('.rail-badge')).toBeNull();
    });
  });

  describe('activity-rail Preferences release notice', () => {
    const info: UpdateInfo = {
      currentVersion: '0.3.1',
      latestVersion: '0.9.0',
      hasUpdate: true,
      releaseUrl: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.9.0',
      releaseName: 'Spectre v0.9.0',
      releaseNotes: 'Notes',
      publishedAt: '2026-12-28T00:00:00Z'
    };

    it('hides the Updates section entirely on the web app', async () => {
      const el = document.createElement('activity-rail') as ActivityRail;
      document.body.appendChild(el);
      await el.updateComplete;
      const gear = () => el.renderRoot.querySelector<HTMLButtonElement>('.rail-gear')!;
      gear().click();
      await el.updateComplete;
      const pop = el.renderRoot.querySelector<HTMLElement>('.prefs-pop')!;
      expect(pop).not.toBeNull();
      expect(pop.textContent).not.toContain('Updates');
      expect(pop.textContent).not.toContain('Check for Updates');
      expect(pop.querySelector('.prefs-version')?.textContent).toBe(`v${APP_VERSION}`);

      updateService.updateInfo$.next(info);
      await el.updateComplete;
      expect(gear().querySelector('.rail-update-dot')).toBeNull();
      expect(gear().getAttribute('aria-label')).toBe('Preferences');
      expect(pop.textContent).not.toContain('Update available');
      expect(pop.textContent).not.toContain('Up to date');
    });

    it('keeps the Updates section in Preferences on Tauri desktop', async () => {
      (projectManager as unknown as { isTauri: boolean }).isTauri = true;
      try {
        const el = document.createElement('activity-rail') as ActivityRail;
        document.body.appendChild(el);
        await el.updateComplete;
        const gear = () => el.renderRoot.querySelector<HTMLButtonElement>('.rail-gear')!;
        gear().click();
        await el.updateComplete;
        const pop = el.renderRoot.querySelector<HTMLElement>('.prefs-pop')!;
        expect(pop.textContent).toContain('Updates');
        expect(pop.textContent).toContain('Check for Updates');
        expect(pop.querySelector('.prefs-version')?.textContent).toBe(`v${APP_VERSION}`);

        updateService.updateInfo$.next(info);
        await el.updateComplete;
        expect(gear().querySelector('.rail-update-dot')).not.toBeNull();
        expect(gear().getAttribute('aria-label')).toBe('Preferences, update available');
        expect(pop.textContent).toContain('Update available');
        expect(pop.querySelector('.prefs-version')?.textContent).toBe(`v${APP_VERSION}`);

        updateService.dismissedVersion$.next('0.9.0');
        await el.updateComplete;
        expect(gear().querySelector('.rail-update-dot')).toBeNull();
        expect(pop.querySelector('.prefs-update-card')).toBeNull();

        updateService.updateInfo$.next({ ...info, hasUpdate: false, latestVersion: '0.3.1' });
        await el.updateComplete;
        expect(pop.textContent).toContain('Up to date');
      } finally {
        (projectManager as unknown as { isTauri: boolean }).isTauri = false;
      }
    });
  });
});
