// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../apps/web/src/layout/activity-rail';
import '../apps/web/src/explorer/explorer-status-foot';
import type { ActivityRail } from '../apps/web/src/layout/activity-rail';
import type { ExplorerStatusFoot } from '../apps/web/src/explorer/explorer-status-foot';
import { gitService } from '../packages/state/git/git-service';
import { projectManager } from '../packages/state/project-manager';
import { makeCommit, makeStatus, resetGitService } from './helpers/fake-git-provider';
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
  });

  afterEach(() => {
    document.body.innerHTML = '';
    resetGitService();
    projectManager.projects$.next([]);
    projectManager.currentProjectKey$.next('');
    projectManager.dirtyPaths$.next([]);
    vi.restoreAllMocks();
  });

  describe('activity-rail source control entry', () => {
    it('emits explorer-toggle for git and reflects active state from props', async () => {
      const el = document.createElement('activity-rail') as ActivityRail;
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

    it('shows dirty badge and conflict styling only for initialized repos', async () => {
      const el = document.createElement('activity-rail') as ActivityRail;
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

  describe('explorer-status-foot git branch chip', () => {
    function mountFoot(): ExplorerStatusFoot {
      const el = document.createElement('explorer-status-foot') as ExplorerStatusFoot;
      document.body.appendChild(el);
      return el;
    }

    it('shows branch chip with ahead/behind data and emits explorer-view-request on click', async () => {
      gitService.repoInitialized$.next(true);
      gitService.status$.next(makeStatus({ branch: 'main', ahead: 2, behind: 1 }));
      const el = mountFoot();
      await el.updateComplete;

      const chip = el.renderRoot.querySelector<HTMLButtonElement>('.branch-chip')!;
      expect(chip).not.toBeNull();
      expect(chip.textContent).toContain('main');
      expect(chip.getAttribute('title')).toContain('Branch main');
      expect(chip.classList.contains('is-detached')).toBe(false);

      const requested: Array<{ view: string }> = [];
      el.addEventListener('explorer-view-request', (e) => requested.push((e as CustomEvent).detail));
      chip.click();
      expect(requested).toEqual([{ view: 'git' }]);

      gitService.status$.next(
        makeStatus({
          branch: 'main',
          detachedHead: {
            sha: makeCommit({ sha: 'abcdef1234567890abcdef1234567890abcdef12' }).sha,
            shortSha: 'abcdef1',
            prevBranch: 'main'
          }
        })
      );
      await el.updateComplete;
      const detached = el.renderRoot.querySelector<HTMLButtonElement>('.branch-chip')!;
      expect(detached.classList.contains('is-detached')).toBe(true);
      expect(detached.textContent).toContain('HEAD · abcdef1');
      expect(detached.getAttribute('title')).toContain('HEAD detached at abcdef1');
    });

    it('hides the branch chip when git is uninitialized or has no branch', async () => {
      const el = mountFoot();
      await el.updateComplete;
      expect(el.renderRoot.querySelector('.branch-chip')).toBeNull();

      gitService.repoInitialized$.next(true);
      gitService.status$.next(makeStatus({ branch: '' }));
      await el.updateComplete;
      expect(el.renderRoot.querySelector('.branch-chip')).toBeNull();

      gitService.status$.next(makeStatus({ branch: 'develop' }));
      await el.updateComplete;
      expect(el.renderRoot.querySelector('.branch-chip')?.textContent).toContain('develop');
    });
  });
});
