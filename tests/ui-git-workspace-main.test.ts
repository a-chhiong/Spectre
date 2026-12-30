// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../packages/preview/git/git-workspace';
import type { SpectreGitWorkspace } from '../packages/preview/git/git-workspace';
import type { SpectreGitDialogs } from '../packages/ui/git/git-dialogs';
import type { SpectreGitConsole } from '../packages/ui/git/git-console-window';
import type { SpectreGitDiff } from '../packages/ui/git/git-diff-view';
import type { SpectreGitGraph } from '../packages/ui/git/git-graph-view';
import type { SpectreGitHistory } from '../packages/ui/git/git-history-view';
import { gitService } from '../packages/state/git/git-service';
import { gitAccounts } from '../packages/state/git/git-accounts';
import { projectManager } from '../packages/state/project-manager';
import {
  DEFAULT_BRANCHES,
  DEFAULT_COMMITS,
  DEFAULT_TAGS,
  attachFakeGit,
  createFakeGitProvider,
  flushUi,
  makeConflict,
  makeDiff,
  resetGitService,
  type FakeGitProvider
} from './helpers/fake-git-provider';

async function mountWorkspace(): Promise<SpectreGitWorkspace> {
  const el = document.createElement('spectre-git-workspace') as SpectreGitWorkspace;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

async function attachAndMount(provider: FakeGitProvider): Promise<SpectreGitWorkspace> {
  await attachFakeGit(provider);
  const el = await mountWorkspace();
  await flushUi();
  await el.updateComplete;
  return el;
}

function query<T extends Element>(el: SpectreGitWorkspace, selector: string): T {
  return el.renderRoot.querySelector(selector) as T;
}

function queryAll<T extends Element>(el: SpectreGitWorkspace, selector: string): NodeListOf<T> {
  return el.renderRoot.querySelectorAll(selector) as NodeListOf<T>;
}

function buttonByText<T extends HTMLButtonElement = HTMLButtonElement>(
  root: ParentNode,
  text: string
): T {
  const btn = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
    b.textContent?.trim().includes(text)
  );
  if (!btn) throw new Error(`Button containing "${text}" not found`);
  return btn as T;
}

function buttonByAria<T extends HTMLButtonElement = HTMLButtonElement>(
  root: ParentNode,
  label: string
): T {
  const btn = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!btn) throw new Error(`Button aria-label "${label}" not found`);
  return btn as T;
}

function toastText(): string {
  return Array.from(document.querySelectorAll('.spectre-toast'))
    .map((t) => t.textContent)
    .join(' | ');
}

function dispatchWindowEvent(el: HTMLElement, type: string, detail?: unknown): void {
  el.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
}

describe('spectre-git-workspace', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    projectManager.files$.next([]);
    projectManager.currentProjectKey$.next('');
    resetGitService();
    gitAccounts.reset();
    // jsdom lacks pointer capture APIs used by splitters.
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
  });

  afterEach(() => {
    document.body.innerHTML = '';
    projectManager.files$.next([]);
    projectManager.currentProjectKey$.next('');
    localStorage.clear();
    gitAccounts.reset();
    vi.restoreAllMocks();
  });

  describe('zero states & repository initialization', () => {
    it('shows async loading and error notices with retry and dismiss controls', async () => {
      const el = await mountWorkspace();
      gitService.busy$.next(true);
      gitService.lastError$.next('Failed to read .git folder');
      await el.updateComplete;
      expect(query(el, '.git-initial-loading .git-loading-card')?.textContent).toContain('Reading repository');
      expect(query(el, '.git-notices .git-notice:not(.is-error)')).toBeNull();
      const errorNotice = query(el, '.git-notice.is-error');
      expect(errorNotice.textContent).toContain('Failed to read .git folder');
      expect(buttonByText(errorNotice, 'Retry')).toBeDefined();

      gitService.busy$.next(false);
      await el.updateComplete;
      expect(query(el, '.git-loading-card')).toBeNull();
      (query(el, 'button[aria-label="Dismiss Git error"]') as HTMLButtonElement).click();
      await el.updateComplete;
      expect(query(el, '.git-notice.is-error')).toBeNull();
      gitService.lastError$.next(null);
    });

    it('shows Open Projects when no provider is attached and emits explorer-view-request', async () => {
      const el = await mountWorkspace();
      expect(query(el, '.empty-title').textContent).toBe('Open a Project First');

      const requested: Array<{ view: string }> = [];
      el.addEventListener('explorer-view-request', (e) => {
        requested.push((e as CustomEvent<{ view: string }>).detail);
      });
      buttonByText(query(el, '.empty-card'), 'Open Projects').click();
      expect(requested).toEqual([{ view: 'projects' }]);
    });

    it('initializes a sandbox repo with the selected .gitignore preset and gates Clone without remotes', async () => {
      const provider = createFakeGitProvider({
        status: { isRepo: false, files: [], dirtyCount: 0, stagedCount: 0, unstagedCount: 0 },
        capabilities: { remotes: false }
      });
      const el = await attachAndMount(provider);
      expect(query(el, '.empty-title').textContent).toBe('Initialize or Clone a Repository');
      expect(el.renderRoot.textContent).toContain('Browser Sandbox stores Git history locally');
      expect(buttonByText(query(el, '.empty-card'), 'Clone…').disabled).toBe(true);

      const select = query<HTMLSelectElement>(el, '.zero-state-select');
      select.value = 'node';
      select.dispatchEvent(new Event('change', { bubbles: true }));
      buttonByText(query(el, '.empty-card'), 'Initialize Repository').click();
      await vi.waitFor(() => expect(provider.initRepo).toHaveBeenCalledWith('node'));
    });

    it('shows disk-mode copy, enables Clone with remotes, and detects uploaded native .git directories', async () => {
      const diskProvider = createFakeGitProvider({
        mode: 'disk',
        status: { isRepo: false, files: [], dirtyCount: 0, stagedCount: 0, unstagedCount: 0 }
      });
      const el = await attachAndMount(diskProvider);
      expect(el.renderRoot.textContent).toContain('This folder is not a Git repository yet');
      const cloneBtn = buttonByText(query(el, '.empty-card'), 'Clone…');
      expect(cloneBtn.disabled).toBe(false);
      cloneBtn.click();
      await el.updateComplete;
      expect((query(el, 'spectre-git-dialogs') as SpectreGitDialogs).state.kind).toBe('clone');

      // Sandbox upload containing native .git/ folder (via localStorage flag)
      resetGitService();
      const sandboxProvider = createFakeGitProvider({
        status: { isRepo: false, files: [], dirtyCount: 0, stagedCount: 0, unstagedCount: 0 }
      });
      localStorage.setItem('spectre_native_git_dir_proj-x', '1');
      projectManager.currentProjectKey$.next('proj-x');
      el.remove();
      const nativeEl = await attachAndMount(sandboxProvider);
      expect(query(nativeEl, '.empty-title').textContent).toBe('Native .git Repository Detected');
      expect(buttonByText(query(nativeEl, '.empty-card'), 'Initialize Sandbox Repo')).toBeTruthy();
    });
  });

  describe('toolbar, popovers, console and dialogs', () => {
    it('gates remote buttons, shows ahead badge, and opens fetch/pull/push/stash/undo dialogs', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      expect(query(el, '.badge-num').textContent).toBe('1');

      const dialogs = () => query(el, 'spectre-git-dialogs') as SpectreGitDialogs;
      buttonByAria(el.renderRoot, 'Fetch').click();
      await el.updateComplete;
      expect(dialogs().state.kind).toBe('fetch');
      buttonByAria(el.renderRoot, 'Pull').click();
      await el.updateComplete;
      expect(dialogs().state.kind).toBe('pull');
      buttonByAria(el.renderRoot, 'Push').click();
      await el.updateComplete;
      expect(dialogs().state.kind).toBe('push');

      // Stash split button + recent stashes popover
      buttonByAria(el.renderRoot, 'Stash options').click();
      await el.updateComplete;
      const popover = query(el, '.popover');
      expect(popover.textContent).toContain('Recent Stashes');
      expect(popover.textContent).toContain('WIP config tweaks');
      buttonByText(popover, 'WIP docs').click();
      await el.updateComplete;
      expect(el.gitView).toBe('stashes');
      expect(el.selectedStashIdx).toBe(1);

      // Undo uses reflog[1] as target
      buttonByAria(el.renderRoot, 'Undo').click();
      await el.updateComplete;
      expect(dialogs().state.kind).toBe('reset');
      expect(dialogs().state.targetSha).toBe(DEFAULT_COMMITS[1].sha);

      // Reflog menu lists entries and selecting one opens reset dialog
      buttonByAria(el.renderRoot, 'Undo and reflog').click();
      await el.updateComplete;
      const undoPop = query(el, '.popover');
      expect(buttonByText(undoPop, 'commit: feat: latest work')).toBeTruthy();
      buttonByText(undoPop, 'commit: chore: root commit').click();
      await el.updateComplete;
      expect(dialogs().state.targetSha).toBe(DEFAULT_COMMITS[2].sha);
    });

    it('disables remote actions without remotes and push on detached HEAD', async () => {
      const provider = createFakeGitProvider({
        capabilities: { remotes: false },
        status: {
          detachedHead: { sha: DEFAULT_COMMITS[0].sha, shortSha: DEFAULT_COMMITS[0].shortSha, prevBranch: 'main' }
        }
      });
      const el = await attachAndMount(provider);
      expect(buttonByAria(el.renderRoot, 'Fetch').disabled).toBe(true);
      expect(buttonByAria(el.renderRoot, 'Pull').disabled).toBe(true);
      expect(buttonByAria(el.renderRoot, 'Push').disabled).toBe(true);
    });

    it('drops the duplicate repository menu and keeps branch/tag creation first-layer', async () => {
      const provider = createFakeGitProvider({ mode: 'disk', capabilities: { nativeTerminal: true } });
      const el = await attachAndMount(provider);

      expect(query(el, 'button[aria-label="Repository menu"]')).toBeNull();
      expect(query(el, '.popover')).toBeNull();

      // New branch stays in the branch switcher popover.
      el.openBranchSwitcher();
      await el.updateComplete;
      const branchPopover = query<HTMLElement>(el, '.popover.bottom-pop');
      buttonByText(branchPopover, 'New branch…').click();
      await el.updateComplete;
      expect((query(el, 'spectre-git-dialogs') as SpectreGitDialogs).state.kind).toBe('branch');

      // New tag is a compact action beside the Tags section header.
      el.showGitView('graph');
      await el.updateComplete;
      buttonByText(el.renderRoot, 'Tags').click();
      await el.updateComplete;
      buttonByAria(el.renderRoot, 'New tag').click();
      await el.updateComplete;
      expect((query(el, 'spectre-git-dialogs') as SpectreGitDialogs).state.kind).toBe('tag');
    });

    it('manages Git accounts, secure tokens, notifications, and provider add flow', async () => {
      const provider = createFakeGitProvider({ mode: 'disk' });
      const el = await attachAndMount(provider);

      // First-layer Accounts trigger in the repository toolbar.
      expect(query(el, 'button[aria-label="Repository menu"]')).toBeNull();
      const accountsTrigger = buttonByAria(el.renderRoot, 'Accounts');
      expect(accountsTrigger.querySelector('.account-avatar')).toBeNull();
      accountsTrigger.click();
      await el.updateComplete;

      let modal = query<HTMLElement>(el, '.accounts-modal');
      expect(modal).not.toBeNull();
      expect(modal.getAttribute('aria-label')).toBe('Accounts');
      expect(modal.textContent).toContain('No accounts yet');
      buttonByAria(modal, 'Add account').click();
      await el.updateComplete;

      modal = query<HTMLElement>(el, '.accounts-modal');
      expect(modal.getAttribute('aria-label')).toBe('Add Account');
      // PAT-first form: compact provider select, no big provider tile grid.
      expect(modal.querySelector('.account-provider-grid')).toBeNull();
      let providerSelect = modal.querySelector<HTMLSelectElement>('#new-account-server')!;
      expect(Array.from(providerSelect.options).map((o) => o.value)).toEqual([
        'Bitbucket',
        'Bitbucket Server',
        'Gitea',
        'GitHub',
        'GitHub Enterprise Server',
        'GitLab',
        'GitLab Server'
      ]);
      expect(modal.querySelector('#new-account-host')).toBeNull();
      expect(modal.textContent).toContain('Personal access token (PAT)');

      // Standard providers show their host inline; custom servers reveal a host field.
      providerSelect.value = 'GitLab';
      providerSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await el.updateComplete;
      modal = query<HTMLElement>(el, '.accounts-modal');
      expect(modal.querySelector('.account-provider-host')?.textContent).toContain('Server: gitlab.com');
      providerSelect = modal.querySelector<HTMLSelectElement>('#new-account-server')!;
      providerSelect.value = 'GitHub Enterprise Server';
      providerSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await el.updateComplete;
      modal = query<HTMLElement>(el, '.accounts-modal');
      expect(modal.querySelector('#new-account-host')).not.toBeNull();
      providerSelect = modal.querySelector<HTMLSelectElement>('#new-account-server')!;
      providerSelect.value = 'GitHub';
      providerSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await el.updateComplete;
      modal = query<HTMLElement>(el, '.accounts-modal');
      expect(modal.querySelector('#new-account-host')).toBeNull();
      const userInput = modal.querySelector<HTMLInputElement>('#new-account-username')!;
      userInput.value = 'octocat';
      userInput.dispatchEvent(new Event('input', { bubbles: true }));
      const tokenInput = modal.querySelector<HTMLInputElement>('#new-account-token')!;
      tokenInput.value = 'ghp_ui_secret';
      tokenInput.dispatchEvent(new Event('input', { bubbles: true }));
      await el.updateComplete;
      expect(el.newAccountUsername).toBe('octocat');
      expect(el.newAccountToken).toBe('ghp_ui_secret');
      buttonByText(query<HTMLElement>(el, '.accounts-modal'), 'Add account').click();
      await vi.waitFor(() => expect(el.accounts).toHaveLength(1));
      await el.updateComplete;

      modal = query<HTMLElement>(el, '.accounts-modal');
      expect(modal).not.toBeNull();
      expect(modal.textContent).toContain('octocat');
      expect(modal.textContent).toContain('Online');
      expect(el.accounts).toHaveLength(1);
      expect(el.accounts[0].status).toBe('online');
      expect(localStorage.getItem('spectre_git_accounts_v1') || '').not.toContain('ghp_ui_secret');
      expect(localStorage.getItem('spectre_git_accounts_v1') || '').not.toContain('"token"');

      // Notifications toggle.
      const notify = modal.querySelector<HTMLInputElement>('#account-notifications')!;
      notify.checked = true;
      notify.dispatchEvent(new Event('change', { bubbles: true }));
      await el.updateComplete;
      expect(el.accounts[0].notifications).toBe(true);

      // Repositories tab.
      buttonByText(query<HTMLElement>(el, '.accounts-modal'), 'Repositories').click();
      await el.updateComplete;
      expect(query<HTMLElement>(el, '.accounts-modal').textContent).toContain(
        'No repositories are linked'
      );
      buttonByText(query<HTMLElement>(el, '.accounts-modal'), 'Account').click();
      await el.updateComplete;

      // Update token flow.
      buttonByText(query<HTMLElement>(el, '.accounts-modal'), 'Update token…').click();
      await el.updateComplete;
      const rotateInput = query<HTMLInputElement>(el, '#account-token-input');
      expect(rotateInput).not.toBeNull();
      rotateInput.value = 'ghp_rotated';
      rotateInput.dispatchEvent(new Event('input', { bubbles: true }));
      await el.updateComplete;
      buttonByText(query<HTMLElement>(el, '.accounts-modal'), 'Save token').click();
      await flushUi();
      await el.updateComplete;
      expect(el.accounts[0].status).toBe('online');
      expect(localStorage.getItem('spectre_git_accounts_v1') || '').not.toContain('ghp_rotated');

      buttonByText(query<HTMLElement>(el, '.accounts-modal'), 'Close').click();
      await el.updateComplete;
      expect(query(el, '.accounts-modal')).toBeNull();

      // Toolbar Accounts trigger now reflects the active account and status.
      const activeTrigger = buttonByAria(el.renderRoot, 'Accounts');
      expect(activeTrigger.querySelector('.account-avatar')?.textContent).toContain('O');
      expect(activeTrigger.querySelector('.account-dot')).not.toBeNull();
      expect(activeTrigger.getAttribute('title')).toContain('GitHub · octocat · Online');
    });

    it('toggles the console, clears unread errors on activity, and routes console child events', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      gitService.hasUnreadLogError$.next(true);
      await el.updateComplete;
      expect(query(el, '.badge-dot')).not.toBeNull();

      buttonByAria(el.renderRoot, 'Git Console and Activity').click();
      await el.updateComplete;
      expect(el.consoleOpen).toBe(true);
      expect(gitService.hasUnreadLogError$.value).toBe(false);

      const consoleEl = query(el, 'spectre-git-console') as SpectreGitConsole;
      expect(consoleEl.open).toBe(true);

      dispatchWindowEvent(consoleEl, 'console-tab', { tab: 'console' });
      await el.updateComplete;
      await consoleEl.updateComplete;
      expect(el.consoleTab).toBe('console');
      expect(consoleEl.activeTab).toBe('console');

      dispatchWindowEvent(consoleEl, 'console-run', { command: 'git status' });
      await vi.waitFor(() => expect(provider.runConsoleCommand).toHaveBeenCalledWith('git status'));
      await vi.waitFor(() => expect(consoleEl.transcript.length).toBe(1));
      await consoleEl.updateComplete;
      expect(consoleEl.renderRoot.textContent).toContain('ran git status');

      dispatchWindowEvent(consoleEl, 'console-toggle-maximize');
      await el.updateComplete;
      expect(el.consoleMaximized).toBe(true);
      dispatchWindowEvent(consoleEl, 'console-filter', { filter: 'errors' });
      await el.updateComplete;
      expect(el.consoleFilter).toBe('errors');
      gitService.hasUnreadLogError$.next(true);
      dispatchWindowEvent(consoleEl, 'console-tab', { tab: 'activity' });
      await el.updateComplete;
      expect(el.consoleTab).toBe('activity');
      expect(gitService.hasUnreadLogError$.value).toBe(false);
      dispatchWindowEvent(consoleEl, 'console-close');
      await el.updateComplete;
      expect(el.consoleOpen).toBe(false);
    });

    it('submits dialog actions with toasts and surfaces provider errors inline', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      const dialogs = query(el, 'spectre-git-dialogs') as SpectreGitDialogs;

      dispatchWindowEvent(dialogs, 'dialog-submit', {
        kind: 'branch',
        name: 'feat/x',
        startRef: DEFAULT_COMMITS[0].sha,
        checkout: true
      });
      await vi.waitFor(() => expect(provider.createBranch).toHaveBeenCalledWith('feat/x', DEFAULT_COMMITS[0].sha, true));
      await flushUi();
      expect(el.dialogKind).toBeNull();
      expect(toastText()).toContain('Created branch feat/x');

      (provider.createBranch as any).mockRejectedValueOnce(new Error('branch exists'));
      el.dialogKind = 'branch';
      await el.updateComplete;
      dispatchWindowEvent(dialogs, 'dialog-submit', {
        kind: 'branch',
        name: 'feat/x',
        startRef: DEFAULT_COMMITS[0].sha,
        checkout: true
      });
      await vi.waitFor(() => expect(el.dialogError).toBe('branch exists'));
      await flushUi();
      expect(el.dialogKind).toBe('branch');
      expect(dialogs.state.error).toBe('branch exists');

      // Close clears dialog + error
      dispatchWindowEvent(dialogs, 'dialog-close');
      await el.updateComplete;
      expect(el.dialogKind).toBeNull();
      expect(el.dialogError).toBeNull();
    });

    it('closes fetch/pull/push/clone dialogs immediately, keeps remoteBusy for the footer loader, and toasts failures', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      const dialogs = query(el, 'spectre-git-dialogs') as SpectreGitDialogs;
      let resolveRemote!: (value: unknown) => void;
      const pending = () => new Promise<unknown>((resolve) => { resolveRemote = resolve; });

      const cases: Array<{ kind: 'fetch' | 'pull' | 'push' | 'clone'; mock: any; detail: Record<string, unknown> }> = [
        {
          kind: 'fetch',
          mock: provider.fetchRemote,
          detail: { kind: 'fetch', remote: 'origin', all: false, prune: false }
        },
        {
          kind: 'pull',
          mock: provider.pullRemote,
          detail: { kind: 'pull', remote: 'origin', branch: 'main', rebase: false, autostash: false }
        },
        {
          kind: 'push',
          mock: provider.pushRemote,
          detail: { kind: 'push', remote: 'origin', branch: 'main', forceWithLease: false, pushTags: false }
        },
        {
          kind: 'clone',
          mock: provider.cloneRepo,
          detail: { kind: 'clone', url: 'https://example.test/repo.git', dir: 'repo', branch: '', shallow: false, submodules: false }
        }
      ];

      for (const testCase of cases) {
        const promise = pending();
        testCase.mock.mockImplementationOnce(() => promise);
        el.dialogKind = testCase.kind;
        await el.updateComplete;
        dispatchWindowEvent(dialogs, 'dialog-submit', testCase.detail);
        // Closed synchronously on submit, while the provider call is still pending.
        expect(el.dialogKind).toBeNull();
        expect(gitService.remoteBusy$.value).toBe(true);
        expect(testCase.mock).toHaveBeenCalledTimes(1);
        resolveRemote(testCase.kind === 'clone' ? undefined : 'done');
        await vi.waitFor(() => expect(gitService.remoteBusy$.value).toBe(false));
      }
      expect(provider.fetchRemote).toHaveBeenCalledWith('origin', false, false);

      (provider.fetchRemote as any).mockRejectedValueOnce(new Error('network down'));
      el.dialogKind = 'fetch';
      await el.updateComplete;
      dispatchWindowEvent(dialogs, 'dialog-submit', {
        kind: 'fetch',
        remote: 'origin',
        all: false,
        prune: false
      });
      expect(el.dialogKind).toBeNull();
      await vi.waitFor(() => expect(gitService.remoteBusy$.value).toBe(false));
      await vi.waitFor(() => expect(toastText()).toContain('network down'));
      expect(el.dialogError).toBeNull();
    });
  });

  describe('local changes sidebar and diff wiring', () => {
    it('renders folder tree with collapse, stages files and all, filters files, and reloads diffs', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      expect(el.renderRoot.textContent).toContain('Unstaged');
      expect(el.renderRoot.textContent).toContain('README.md');

      const folderBtn = buttonByText<HTMLButtonElement>(el.renderRoot, 'docs');
      expect(folderBtn.getAttribute('aria-expanded')).toBe('true');
      folderBtn.click();
      await el.updateComplete;
      expect(buttonByText<HTMLButtonElement>(el.renderRoot, 'docs').getAttribute('aria-expanded')).toBe('false');
      expect(el.renderRoot.textContent).not.toContain('new.md');
      buttonByText<HTMLButtonElement>(el.renderRoot, 'docs').click();
      await el.updateComplete;
      expect(el.renderRoot.textContent).toContain('new.md');

      buttonByAria(el.renderRoot, 'Stage src/app.ts').click();
      await vi.waitFor(() => expect(provider.stageFile).toHaveBeenCalledWith('src/app.ts'));
      buttonByAria(el.renderRoot, 'Unstage README.md').click();
      await vi.waitFor(() => expect(provider.unstageFile).toHaveBeenCalledWith('README.md'));
      buttonByText(query(el, '.file-section.unstaged .section-head'), 'Stage').click();
      await vi.waitFor(() => expect(provider.stageAll).toHaveBeenCalled());
      buttonByText(query(el, '.file-section.staged .section-head'), 'Unstage').click();
      await vi.waitFor(() => expect(provider.unstageAll).toHaveBeenCalled());

      // Selecting a file loads its diff in the child component
      const appRow = Array.from(el.renderRoot.querySelectorAll<HTMLElement>('.file-row')).find((r) =>
        r.textContent?.includes('app.ts')
      )!;
      appRow.click();
      await vi.waitFor(() => expect(provider.getDiff).toHaveBeenCalledWith('src/app.ts', expect.objectContaining({ staged: false, context: 3 })));
      await vi.waitFor(() => expect(el.activeDiff?.path).toBe('src/app.ts'));
      const readmeRow = Array.from(el.renderRoot.querySelectorAll<HTMLElement>('.file-row')).find((r) =>
        r.textContent?.includes('README.md')
      )!;
      readmeRow.click();
      await vi.waitFor(() => expect(provider.getDiff).toHaveBeenCalledWith('README.md', expect.objectContaining({ staged: true })));

      // Filter with counts and clear action
      const filter = query<HTMLInputElement>(el, '.filter-input');
      filter.value = 'app';
      filter.dispatchEvent(new Event('input', { bubbles: true }));
      await el.updateComplete;
      expect(el.fileFilter).toBe('app');
      expect(
        Array.from(el.renderRoot.querySelectorAll<HTMLElement>('.file-row')).filter((r) =>
          r.textContent?.includes('app.ts')
        )
      ).toHaveLength(1);
      expect(el.renderRoot.textContent).not.toContain('new.md');
      filter.value = 'zzz';
      filter.dispatchEvent(new Event('input', { bubbles: true }));
      await el.updateComplete;
      expect(el.renderRoot.textContent).toContain('No changed files match “zzz”.');
      buttonByText(el.renderRoot, 'Clear filter').click();
      await el.updateComplete;
      expect(el.fileFilter).toBe('');

      // Escape clears the active search too
      filter.value = 'app';
      filter.dispatchEvent(new Event('input', { bubbles: true }));
      filter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await el.updateComplete;
      expect(el.fileFilter).toBe('');
    });

    it('persists and resets the unstaged/staged splitter via keyboard and double-click', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      const splitter = query<HTMLElement>(el, '.changes-splitter');
      expect(el.style.getPropertyValue('--unstaged-flex')).toBe('');

      splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await el.updateComplete;
      expect(el.changesSplitRatio).toBeCloseTo(0.59, 2);
      expect(localStorage.getItem('spectre_git_changes_split')).toBe('0.590');
      expect(parseFloat(el.style.getPropertyValue('--unstaged-flex'))).toBeCloseTo(0.59, 2);
      expect(parseFloat(el.style.getPropertyValue('--staged-flex'))).toBeCloseTo(0.41, 2);

      splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      await el.updateComplete;
      expect(el.changesSplitRatio).toBeCloseTo(0.55, 2);

      el.changesSplitRatio = 0.85;
      splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await el.updateComplete;
      expect(el.changesSplitRatio).toBe(0.85);

      splitter.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await el.updateComplete;
      expect(el.changesSplitRatio).toBeNull();
      expect(localStorage.getItem('spectre_git_changes_split')).toBeNull();
      expect(el.style.getPropertyValue('--unstaged-flex')).toBe('');
    });

    it('loads conflict data, wires diff child actions, and opens history/file events', async () => {
      const conflictStatus = {
        files: [{ path: 'src/app.ts', status: 'UU' as const, staged: false, unstaged: false, conflicted: true }],
        dirtyCount: 1,
        stagedCount: 0,
        unstagedCount: 0,
        conflictedCount: 1
      };
      const provider = createFakeGitProvider({
        status: conflictStatus,
        conflict: makeConflict('src/app.ts', 'UU')
      });
      const el = await attachAndMount(provider);
      await vi.waitFor(() => expect(el.activeConflict?.path).toBe('src/app.ts'));
      expect(provider.getConflictData).toHaveBeenCalledWith('src/app.ts');
      const diffEl = query(el, 'spectre-git-diff') as SpectreGitDiff;
      await diffEl.updateComplete;
      expect(diffEl.conflict?.path).toBe('src/app.ts');

      // Diff-option events update workspace state and reload selected file (conflict data here)
      const beforeLoads = provider.getConflictData.mock.calls.length;
      dispatchWindowEvent(diffEl, 'diff-option', { key: 'sideBySide' });
      dispatchWindowEvent(diffEl, 'diff-option', { key: 'wordWrap', value: true });
      dispatchWindowEvent(diffEl, 'diff-option', { key: 'contextDelta', delta: 1 });
      await el.updateComplete;
      expect(el.sideBySide).toBe(true);
      expect(el.wordWrap).toBe(true);
      expect(el.contextLines).toBe(4);
      await vi.waitFor(() => expect(provider.getConflictData.mock.calls.length).toBeGreaterThan(beforeLoads));

      dispatchWindowEvent(diffEl, 'diff-option', { key: 'entireFile' });
      await el.updateComplete;
      expect(el.entireFile).toBe(true);
      dispatchWindowEvent(diffEl, 'diff-option', { key: 'ignoreWhitespace' });
      await el.updateComplete;
      expect(el.ignoreWhitespace).toBe(true);

      // Stage/unstage/discard line events call provider and reload diff
      const hunk = makeDiff().hunks[0];
      dispatchWindowEvent(diffEl, 'stage-lines', { path: 'src/app.ts', hunk, lineIndices: [1] });
      await vi.waitFor(() => expect(provider.stageLines).toHaveBeenCalledWith('src/app.ts', hunk, [1]));
      dispatchWindowEvent(diffEl, 'unstage-lines', { path: 'src/app.ts', hunk, lineIndices: [1] });
      await vi.waitFor(() => expect(provider.unstageLines).toHaveBeenCalled());
      dispatchWindowEvent(diffEl, 'discard-lines', { path: 'src/app.ts', hunk, lineIndices: [1] });
      await vi.waitFor(() => expect(provider.discardLines).toHaveBeenCalled());

      // Conflict save clears activeConflict
      dispatchWindowEvent(diffEl, 'conflict-save', { path: 'src/app.ts', content: 'resolved' });
      await vi.waitFor(() => expect(provider.resolveConflictFile).toHaveBeenCalledWith('src/app.ts', 'resolved'));
      await vi.waitFor(() => expect(el.activeConflict).toBeNull());

      // Open-file bubbles git-open-file upward
      const opened: string[] = [];
      el.addEventListener('git-open-file', (e) => opened.push((e as CustomEvent<{ path: string }>).detail.path));
      dispatchWindowEvent(diffEl, 'open-file', { path: 'src/app.ts' });
      expect(opened).toEqual(['src/app.ts']);

      // Open-history switches to history view and loads file history/blame
      dispatchWindowEvent(diffEl, 'open-history', { path: 'src/app.ts' });
      await vi.waitFor(() => expect(el.gitView).toBe('history'));
      expect(provider.getFileHistory).toHaveBeenCalledWith('src/app.ts', 50);
      expect(provider.getFileBlame).toHaveBeenCalledWith('src/app.ts');
      const historyEl = query(el, 'spectre-git-history') as SpectreGitHistory;
      await vi.waitFor(() => expect(historyEl.history.length).toBe(2));
      await historyEl.updateComplete;
      expect(historyEl.path).toBe('src/app.ts');

      dispatchWindowEvent(historyEl, 'history-back');
      await el.updateComplete;
      expect(el.gitView).toBe('changes');
    });
  });

  describe('commit composer, banners and paused operations', () => {
    it('enables commit only with staged changes, counts characters, commits via click and Ctrl+Enter, and clears fields', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      const subject = query<HTMLInputElement>(el, 'input[aria-label="Commit subject"]');
      const body = query<HTMLTextAreaElement>(el, 'textarea[aria-label="Commit description"]');
      const commitBtn = query<HTMLButtonElement>(el, '.commit-split-main');
      expect(commitBtn.disabled).toBe(false);
      expect(commitBtn.textContent).toContain('Commit (1)');

      subject.value = 'fix: updated app';
      subject.dispatchEvent(new Event('input', { bubbles: true }));
      body.value = 'Detailed body';
      body.dispatchEvent(new Event('input', { bubbles: true }));
      await el.updateComplete;
      commitBtn.click();
      await vi.waitFor(() =>
        expect(provider.commit).toHaveBeenCalledWith('fix: updated app', 'Detailed body', false)
      );
      await flushUi();
      expect(el.commitSubject).toBe('');
      expect(el.commitBody).toBe('');
      expect(toastText()).toContain('Committed 4444444');

      subject.value = 'feat: shortcut';
      subject.dispatchEvent(new Event('input', { bubbles: true }));
      subject.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
      await vi.waitFor(() => expect(provider.commit).toHaveBeenCalledWith('feat: shortcut', '', false));

      // Character counter warns past 50 chars
      subject.value = 'x'.repeat(55);
      subject.dispatchEvent(new Event('input', { bubbles: true }));
      await el.updateComplete;
      expect(query(el, '.char-count').textContent).toBe('55/50');
      expect(query<HTMLElement>(el, '.char-count').style.color).toContain('git-warn');
    });

    it('exposes commit split menu: commit & push, stage all & commit, and amend last commit', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      const openMenu = async () => {
        buttonByAria(el.renderRoot, 'More commit options').click();
        await el.updateComplete;
        return query(el, '.commit-split-menu');
      };

      let menu = await openMenu();
      expect(menu.textContent).toContain('Commit & Push');
      expect(menu.textContent).toContain('Stage All & Commit');
      expect(menu.textContent).toContain('Amend last commit');

      buttonByText(menu, 'Amend last commit').click();
      await el.updateComplete;
      expect(el.amendMode).toBe(true);
      expect(el.commitSubject).toBe(DEFAULT_COMMITS[0].subject);
      expect(query<HTMLInputElement>(el, 'input[aria-label="Commit subject"]').placeholder).toContain('Amend commit summary');
      expect(query(el, '.commit-split-main').textContent).toContain('Amend Commit');
      expect(query<HTMLButtonElement>(el, '.commit-split-main').disabled).toBe(false);

      menu = await openMenu();
      buttonByText(menu, 'Stage All & Commit').click();
      await vi.waitFor(() => expect(provider.stageAll).toHaveBeenCalled());
      await vi.waitFor(() =>
        expect(provider.commit).toHaveBeenCalledWith(DEFAULT_COMMITS[0].subject, '', true)
      );

      // Commit & Push uses first remote + current branch
      await el.updateComplete;
      el.commitSubject = 'feat: push me';
      await el.updateComplete;
      menu = await openMenu();
      buttonByText(menu, 'Commit & Push').click();
      await vi.waitFor(() =>
        expect(provider.pushRemote).toHaveBeenCalledWith({ remote: 'origin', branch: 'main' })
      );
      await flushUi();
      expect(toastText()).toContain('Committed 4444444 · Pushed main');
    });

    it('disables commit without staged changes, allows amend mode, and hides push option without remotes', async () => {
      const provider = createFakeGitProvider({
        capabilities: { remotes: false },
        status: { stagedCount: 0, files: [{ path: 'src/app.ts', status: 'M', staged: false, unstaged: true, conflicted: false }], dirtyCount: 1, unstagedCount: 1 }
      });
      const el = await attachAndMount(provider);
      expect(query<HTMLButtonElement>(el, '.commit-split-main').disabled).toBe(true);
      buttonByAria(el.renderRoot, 'More commit options').click();
      await el.updateComplete;
      const menu = query(el, '.commit-split-menu');
      expect(menu.textContent).not.toContain('Commit & Push');
      const amend = query<HTMLInputElement>(el, '.composer-foot input[type="checkbox"]');
      amend.click();
      await el.updateComplete;
      expect(el.amendMode).toBe(true);
      expect(query<HTMLButtonElement>(el, '.commit-split-main').disabled).toBe(false);
    });

    it('renders merge conflict banner + conflicted sidebar and aborts merge', async () => {
      const provider = createFakeGitProvider({
        status: {
          paused: { kind: 'merge', target: 'main', branch: 'feat/ui' },
          files: [{ path: 'src/app.ts', status: 'UU', staged: false, unstaged: false, conflicted: true }],
          dirtyCount: 1,
          conflictedCount: 1,
          stagedCount: 0,
          unstagedCount: 0
        }
      });
      const el = await attachAndMount(provider);
      const banner = query(el, '.banner.conflict');
      expect(banner.textContent).toContain('Merging');
      expect(banner.textContent).toContain('1 conflicted file(s) remaining');
      expect(el.renderRoot.textContent).toContain('Resolve');
      expect(el.renderRoot.textContent).toContain('Merge index');
      expect(query(el, '.composer')).toBeNull();
      buttonByText(banner, 'Abort Merge').click();
      await vi.waitFor(() => expect(provider.abortMerge).toHaveBeenCalled());
    });

    it('shows merge-ready composer prefilled from MERGE_MSG and commits merge', async () => {
      const provider = createFakeGitProvider({
        status: {
          paused: { kind: 'merge', target: 'main', branch: 'feat/ui' },
          mergeMsg: 'Merge branch feat/ui',
          files: [{ path: 'src/app.ts', status: 'M', staged: true, unstaged: false, conflicted: false }],
          dirtyCount: 1,
          conflictedCount: 0,
          stagedCount: 1,
          unstagedCount: 0
        }
      });
      const el = await attachAndMount(provider);
      const subject = query<HTMLInputElement>(el, 'input[aria-label="Commit subject"]');
      expect(subject.value).toBe('Merge branch feat/ui');
      expect(subject.placeholder).toContain('Merge branch message (.git/MERGE_MSG)');
      const mergeBtn = buttonByText(el.renderRoot, 'Commit Merge (1)');
      expect(mergeBtn.disabled).toBe(false);
      expect(el.renderRoot.textContent).toContain('Merging · .git/MERGE_MSG');
      mergeBtn.click();
      await vi.waitFor(() =>
        expect(provider.commit).toHaveBeenCalledWith('Merge branch feat/ui', '', false)
      );
    });

    it('renders rebase paused banner with continue/skip/abort controls and hides composer', async () => {
      const provider = createFakeGitProvider({
        status: { paused: { kind: 'rebase', stepIndex: 1, totalSteps: 3, branch: 'main' } }
      });
      const el = await attachAndMount(provider);
      const banner = query(el, '.banner');
      expect(banner.textContent).toContain('Rebase paused');
      expect(query(el, '.composer')).toBeNull();
      buttonByText(banner, 'Continue Rebase').click();
      await vi.waitFor(() => expect(provider.continueRebase).toHaveBeenCalled());
      buttonByText(banner, 'Skip').click();
      await vi.waitFor(() => expect(provider.skipRebaseStep).toHaveBeenCalled());
      buttonByText(banner, 'Abort').click();
      await vi.waitFor(() => expect(provider.abortRebase).toHaveBeenCalled());
    });

    it('renders detached HEAD banner with create-branch dialog and return-to-branch actions', async () => {
      const provider = createFakeGitProvider({
        status: {
          detachedHead: { sha: DEFAULT_COMMITS[0].sha, shortSha: DEFAULT_COMMITS[0].shortSha, prevBranch: 'main' }
        }
      });
      const el = await attachAndMount(provider);
      const banner = query(el, '.banner');
      expect(banner.textContent).toContain('HEAD detached at 3333333');
      buttonByText(banner, 'Return to main').click();
      await vi.waitFor(() => expect(provider.switchBranch).toHaveBeenCalledWith('main'));

      buttonByText(banner, 'Create branch here…').click();
      await el.updateComplete;
      const dialogs = query(el, 'spectre-git-dialogs') as SpectreGitDialogs;
      expect(dialogs.state.kind).toBe('branch');
      expect(dialogs.state.targetSha).toBe(DEFAULT_COMMITS[0].sha);
    });
  });

  describe('graph, refs and stashes views', () => {
    it('navigates to All Commits, renders graph, filters/hides refs, and shows filter chips', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      buttonByText(el.renderRoot, 'All Commits').click();
      await el.updateComplete;
      expect(el.gitView).toBe('graph');
      const graph = query(el, 'spectre-git-graph') as SpectreGitGraph;
      await graph.updateComplete;
      expect(graph.commits).toHaveLength(3);

      // Refs sidebar sections and branch folders
      expect(el.renderRoot.textContent).toContain('Branches');
      expect(el.renderRoot.textContent).toContain('Remotes');
      expect(el.renderRoot.textContent).toContain('Tags');
      // Tags are collapsed by default to avoid burying Stashes.
      expect(el.renderRoot.textContent).not.toContain('v1.0');
      buttonByText(el.renderRoot, 'Tags').click();
      await el.updateComplete;
      expect(el.renderRoot.textContent).toContain('v1.0');
      expect(el.renderRoot.textContent).toContain('local');
      expect(el.renderRoot.textContent).toContain('feature');
      // Stashes are collapsed by default like Fork.
      expect(el.renderRoot.textContent).not.toContain('WIP config tweaks');
      buttonByText(el.renderRoot, 'Stashes').click();
      await el.updateComplete;
      expect(el.renderRoot.textContent).toContain('WIP config tweaks');

      // Clicking a remote/tag row inspects its tip commit without activating a filter;
      // only the funnel button filters.
      const refRow = (name: string): HTMLButtonElement => {
        const btn = Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.ref-row-main')).find((b) =>
          b.getAttribute('title')?.startsWith(`${name} ·`)
        );
        if (!btn) throw new Error(`Ref row ${name} not found`);
        return btn;
      };
      const originMainSha = DEFAULT_BRANCHES.find((b) => b.name === 'origin/main')!.sha;
      refRow('origin/main').click();
      await vi.waitFor(() => expect(el.selectedCommitSha).toBe(originMainSha));
      await el.updateComplete;
      expect(el.branchFilters).toEqual([]);
      refRow('v1.0').click();
      await vi.waitFor(() => expect(el.selectedCommitSha).toBe(DEFAULT_TAGS.find((t) => t.name === 'v1.0')!.sha));
      await el.updateComplete;
      expect(el.branchFilters).toEqual([]);

      // Filter by main funnel and verify reachability filtering + chip label
      buttonByAria(el.renderRoot, 'Filter commits by main').click();
      await el.updateComplete;
      expect(el.branchFilters).toEqual(['branch:main']);
      await graph.updateComplete;
      expect(graph.commits).toHaveLength(3);
      expect(graph.activeFilterChips).toEqual([{ key: 'branch:main', label: 'main' }]);
      expect(graph.renderRoot.querySelector('.filter-chip')?.textContent).toContain('main');

      // Multi-select another ref with ctrlKey
      const featFunnel = buttonByAria(el.renderRoot, 'Filter commits by feat/ui');
      featFunnel.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
      await el.updateComplete;
      expect(el.branchFilters).toEqual(['branch:main', 'branch:feat/ui']);
      await graph.updateComplete;
      expect(graph.commits).toHaveLength(3);

      // Remove filter chip emits remove-filter-chip through graph -> clears branchFilters
      (graph.renderRoot.querySelector('button[aria-label="Remove filter main"]') as HTMLButtonElement).click();
      await el.updateComplete;
      expect(el.branchFilters).toEqual(['branch:feat/ui']);

      // Hide refs and restore from Hidden section
      buttonByAria(el.renderRoot, 'Hide v1.0').click();
      await el.updateComplete;
      expect(el.hiddenRefs).toContain('tag:v1.0');
      expect(el.renderRoot.textContent).toContain('Hidden (1)');
      const hiddenShow = buttonByAria(el.renderRoot, 'Show v1.0');
      hiddenShow.click();
      await el.updateComplete;
      expect(el.hiddenRefs).not.toContain('tag:v1.0');
    });

    it('handles branch row click/double-click/context menu actions and stash operations', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      buttonByText(el.renderRoot, 'All Commits').click();
      await el.updateComplete;

      const branchRow = (name: string): HTMLButtonElement => {
        const btn = Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.ref-row-main')).find((b) =>
          b.getAttribute('title')?.startsWith(`${name} ·`)
        );
        if (!btn) throw new Error(`Branch row ${name} not found`);
        return btn;
      };

      // Clicking branch row opens graph detail for that branch tip
      branchRow('feat/ui').click();
      await vi.waitFor(() => expect(provider.getCommitDetail).toHaveBeenCalledWith(DEFAULT_COMMITS[2].sha));
      await el.updateComplete;
      expect(el.selectedCommitSha).toBe(DEFAULT_COMMITS[2].sha);

      // Double-click non-current branch checks it out; current branch is a no-op
      branchRow('feat/ui').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await vi.waitFor(() => expect(provider.switchBranch).toHaveBeenCalledWith('feat/ui'));
      branchRow('main').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await flushUi();
      expect(provider.switchBranch).toHaveBeenCalledTimes(1);

      // Context menu on current branch disables checkout/merge/delete
      branchRow('main').closest('.ref-row')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
      await el.updateComplete;
      let menu = query(el, '.ctx-menu');
      expect(buttonByText(menu, 'Checkout main').disabled).toBe(true);
      expect(buttonByText(menu, 'Merge into main').disabled).toBe(true);
      expect(buttonByText(menu, 'Delete branch').disabled).toBe(true);

      // Context menu on feat/ui: merge and rename dialog actions
      branchRow('feat/ui').closest('.ref-row')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
      await el.updateComplete;
      menu = query(el, '.ctx-menu');
      buttonByText(menu, 'Merge into main').click();
      await vi.waitFor(() => expect(provider.mergeBranch).toHaveBeenCalledWith('feat/ui'));

      branchRow('feat/ui').closest('.ref-row')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
      await el.updateComplete;
      buttonByText(query(el, '.ctx-menu'), 'Rename…').click();
      await el.updateComplete;
      const dialogs = query(el, 'spectre-git-dialogs') as SpectreGitDialogs;
      expect(dialogs.state.kind).toBe('rename');
      expect(dialogs.state.branchName).toBe('feat/ui');

      // Stash section opens stashes view and Pop/Apply/Drop invoke provider
      el.gitView = 'graph';
      await el.updateComplete;
      buttonByText(el.renderRoot, 'Stashes').click();
      await el.updateComplete;
      const stashRow = Array.from(el.renderRoot.querySelectorAll<HTMLButtonElement>('.ref-row-main')).find((b) =>
        b.textContent?.includes('WIP config tweaks')
      )!;
      stashRow.click();
      await el.updateComplete;
      expect(el.gitView).toBe('stashes');
      expect(el.selectedStashIdx).toBe(0);
      expect(el.renderRoot.textContent).toContain('Stashes (2)');
      buttonByText(el.renderRoot, 'Pop').click();
      await vi.waitFor(() => expect(provider.popStash).toHaveBeenCalledWith(0));
      buttonByText(el.renderRoot, 'Apply').click();
      await vi.waitFor(() => expect(provider.applyStash).toHaveBeenCalledWith(0));
      buttonByText(el.renderRoot, 'Drop').click();
      await vi.waitFor(() => expect(provider.dropStash).toHaveBeenCalledWith(0));
    });

    it('handles graph child events: commit detail/compare, commit diff/tree requests, actions, and history open', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      buttonByText(el.renderRoot, 'All Commits').click();
      await el.updateComplete;
      const graph = query(el, 'spectre-git-graph') as SpectreGitGraph;
      await graph.updateComplete;

      dispatchWindowEvent(graph, 'commit-select', { sha: DEFAULT_COMMITS[1].sha });
      await vi.waitFor(() => expect(el.selectedCommitSha).toBe(DEFAULT_COMMITS[1].sha));
      await vi.waitFor(() => expect(el.commitDetail?.commit.sha).toBe(DEFAULT_COMMITS[1].sha));

      dispatchWindowEvent(graph, 'commit-compare', {
        baseSha: DEFAULT_COMMITS[0].sha,
        targetSha: DEFAULT_COMMITS[2].sha
      });
      await vi.waitFor(() => expect(provider.compareCommits).toHaveBeenCalledWith(DEFAULT_COMMITS[0].sha, DEFAULT_COMMITS[2].sha));
      await vi.waitFor(() => expect(el.compareCommitSha).toBe(DEFAULT_COMMITS[2].sha));

      dispatchWindowEvent(graph, 'commit-clear-compare');
      await vi.waitFor(() => expect(el.compareCommitSha).toBe(''));

      dispatchWindowEvent(graph, 'request-commit-file-diff', {
        cacheKey: 'key-1',
        sha: DEFAULT_COMMITS[0].sha,
        path: 'src/app.ts',
        context: 3
      });
      await vi.waitFor(() => expect(el.commitFileDiffs['key-1']?.path).toBe('src/app.ts'));
      expect(provider.getCommitFileDiff).toHaveBeenCalledWith(
        DEFAULT_COMMITS[0].sha,
        'src/app.ts',
        expect.objectContaining({ context: 3 })
      );

      dispatchWindowEvent(graph, 'request-commit-tree', { sha: DEFAULT_COMMITS[0].sha });
      await vi.waitFor(() => expect(el.commitTreePaths).toEqual(['src/app.ts', 'README.md', 'unchanged.md']));

      dispatchWindowEvent(graph, 'commit-action', { action: 'detach', sha: DEFAULT_COMMITS[0].sha });
      await vi.waitFor(() => expect(provider.checkoutDetached).toHaveBeenCalledWith(DEFAULT_COMMITS[0].sha));
      dispatchWindowEvent(graph, 'commit-action', { action: 'cherry-pick', sha: DEFAULT_COMMITS[0].sha });
      await vi.waitFor(() => expect(provider.cherryPick).toHaveBeenCalledWith(DEFAULT_COMMITS[0].sha));
      dispatchWindowEvent(graph, 'commit-action', { action: 'revert', sha: DEFAULT_COMMITS[0].sha });
      await vi.waitFor(() => expect(provider.revertCommit).toHaveBeenCalledWith(DEFAULT_COMMITS[0].sha));

      dispatchWindowEvent(graph, 'commit-action', { action: 'tag', sha: DEFAULT_COMMITS[0].sha });
      await el.updateComplete;
      expect((query(el, 'spectre-git-dialogs') as SpectreGitDialogs).state.kind).toBe('tag');
      dispatchWindowEvent(graph, 'commit-action', { action: 'reset', sha: DEFAULT_COMMITS[0].sha });
      await el.updateComplete;
      expect((query(el, 'spectre-git-dialogs') as SpectreGitDialogs).state.kind).toBe('reset');

      dispatchWindowEvent(graph, 'open-history', { path: 'src/app.ts' });
      await vi.waitFor(() => expect(el.gitView).toBe('history'));
      const historyEl = query(el, 'spectre-git-history') as SpectreGitHistory;
      await historyEl.updateComplete;
      dispatchWindowEvent(historyEl, 'history-open-commit', { sha: DEFAULT_COMMITS[1].sha });
      await el.updateComplete;
      expect(el.gitView).toBe('graph');
      expect(el.selectedCommitSha).toBe(DEFAULT_COMMITS[1].sha);

      const opened: string[] = [];
      el.addEventListener('git-open-file', (e) => opened.push((e as CustomEvent<{ path: string }>).detail.path));
      dispatchWindowEvent(graph, 'open-file', { path: 'README.md' });
      expect(opened).toEqual(['README.md']);

      // Reveal large from diff and search field menu
      el.gitView = 'changes';
      el.activeDiff = makeDiff();
      await el.updateComplete;
      const diffEl = query(el, 'spectre-git-diff') as SpectreGitDiff;
      await diffEl.updateComplete;
      dispatchWindowEvent(diffEl, 'diff-reveal-large', { path: 'src/app.ts' });
      await vi.waitFor(() =>
        expect(provider.getDiff).toHaveBeenCalledWith(
          'src/app.ts',
          expect.objectContaining({ revealLarge: true })
        )
      );

      el.gitView = 'graph';
      await el.updateComplete;
      buttonByAria(el.renderRoot, 'Commit search field').click();
      await el.updateComplete;
      const fieldMenu = query(el, '.search-pop');
      buttonByText(fieldMenu, 'Author').click();
      await el.updateComplete;
      expect(el.graphSearchField).toBe('author');
    });
  });

  describe('local changes tree', () => {
    it('merges shared parent folders into one tree like Fork and omits status badges', async () => {
      const files = [
        { path: 'packages/preview/git/git-workspace.ts', status: 'M' as const, staged: false, unstaged: true, conflicted: false },
        { path: 'packages/ui/git/git-graph-view.ts', status: 'M' as const, staged: false, unstaged: true, conflicted: false },
        { path: 'tests/ui-git-workspace-main.test.ts', status: 'M' as const, staged: false, unstaged: true, conflicted: false }
      ];
      const provider = createFakeGitProvider({
        status: { files, dirtyCount: 3, unstagedCount: 3, stagedCount: 0 }
      });
      const el = await attachAndMount(provider);
      const unstaged = query<HTMLElement>(el, '.file-section.unstaged');
      expect(unstaged.querySelectorAll('.file-row')).toHaveLength(3);
      const folderNames = Array.from(unstaged.querySelectorAll('.tree-folder .tree-name')).map(
        (n) => n.textContent?.trim() || ''
      );
      expect(folderNames.filter((name) => name === 'packages')).toHaveLength(1);
      expect(folderNames).toEqual(expect.arrayContaining(['packages', 'preview', 'ui', 'git', 'tests']));
      expect(unstaged.querySelectorAll('.file-status')).toHaveLength(0);
    });
  });

  describe('splitters and console without provider', () => {
    it('drags the sidebar splitter with clamping/persistence and resets on double-click', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      const splitter = query<HTMLElement>(el, '.git-splitter');
      const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 100 });
      Object.defineProperty(down, 'pointerId', { value: 1 });
      splitter.dispatchEvent(down);
      expect(el.isResizingSidebar).toBe(true);
      const move = new MouseEvent('pointermove', { bubbles: true, clientX: 180 });
      Object.defineProperty(move, 'pointerId', { value: 1 });
      splitter.dispatchEvent(move);
      await el.updateComplete;
      expect(el.sidebarWidth).toBe(340);
      const up = new MouseEvent('pointerup', { bubbles: true, clientX: 180 });
      Object.defineProperty(up, 'pointerId', { value: 1 });
      splitter.dispatchEvent(up);
      expect(el.isResizingSidebar).toBe(false);
      expect(localStorage.getItem('spectre_git_sidebar_w')).toBe('340');
      expect(el.style.getPropertyValue('--git-sidebar-w')).toBe('340px');

      // Clamp to min/max
      const down2 = new MouseEvent('pointerdown', { bubbles: true, clientX: 500 });
      Object.defineProperty(down2, 'pointerId', { value: 2 });
      splitter.dispatchEvent(down2);
      const move2 = new MouseEvent('pointermove', { bubbles: true, clientX: -500 });
      Object.defineProperty(move2, 'pointerId', { value: 2 });
      splitter.dispatchEvent(move2);
      expect(el.sidebarWidth).toBe(200);
      const move3 = new MouseEvent('pointermove', { bubbles: true, clientX: 2000 });
      Object.defineProperty(move3, 'pointerId', { value: 2 });
      splitter.dispatchEvent(move3);
      expect(el.sidebarWidth).toBe(520);
      const up2 = new MouseEvent('pointerup', { bubbles: true, clientX: 2000 });
      Object.defineProperty(up2, 'pointerId', { value: 2 });
      splitter.dispatchEvent(up2);

      splitter.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await el.updateComplete;
      expect(el.sidebarWidth).toBe(260);
      expect(localStorage.getItem('spectre_git_sidebar_w')).toBe('260');
    });

    it('compacts the repository toolbar when the Git sidebar is dragged narrow', async () => {
      const el = await mountWorkspace();
      const styles = (el.constructor as { styles?: unknown }).styles;
      const css = Array.isArray(styles) ? styles.map(String).join('') : String(styles ?? '');
      expect(css).toMatch(/\.sidebar\s*\{[^}]*container-type:\s*inline-size/);
      expect(css).toMatch(/@container\s*\(max-width:\s*235px\)/);
      expect(css).toMatch(/@container\s*\(max-width:\s*235px\)[\s\S]*?\.repo-toolbar\s*\{[^}]*gap:\s*1px/);
      expect(css).toMatch(/@container\s*\(max-width:\s*235px\)[\s\S]*?\.repo-toolbar\s+\.sep\s*\{[^}]*display:\s*none/);
      // Unstaged/Staged divider is a quiet hairline with no draggable pill hint.
      expect(css).toMatch(/\.changes-splitter\s*\{[^}]*flex:\s*0 0 7px/);
      expect(css).toMatch(/\.changes-splitter::before\s*\{[^}]*height:\s*1px/);
      expect(css).not.toMatch(/\.changes-splitter\s*\{[^}]*border-top:\s*1px solid/);
      expect(css).not.toMatch(/\.changes-splitter-grip/);
      expect(css).not.toMatch(/\.git-splitter::after/);
      // Commit search field selector keeps a fixed width across field labels.
      expect(css).toMatch(/\.search-field-btn\s*\{[^}]*width:\s*78px/);
      expect(css).toMatch(/\.search-field-btn\s*\{[^}]*flex:\s*0 0 78px/);
    });

    it('focuses the active Git tab across the full workspace and resets when leaving graph view', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      (el as unknown as { gitView: string }).gitView = 'graph';
      el.requestUpdate();
      await el.updateComplete;
      const graph = query<HTMLElement>(el, 'spectre-git-graph') as SpectreGitGraph;
      graph.dispatchEvent(
        new CustomEvent('detail-focus-change', { detail: { expanded: true }, bubbles: true, composed: true })
      );
      await el.updateComplete;
      expect(el.detailFocused).toBe(true);
      expect(query<HTMLElement>(el, '.shell').classList.contains('is-detail-focused')).toBe(true);

      // Leaving graph view clears focus so the sidebar returns in other Git views.
      (el as unknown as { setGitView: (view: string) => void }).setGitView('changes');
      await el.updateComplete;
      expect(el.detailFocused).toBe(false);
      expect(query<HTMLElement>(el, '.shell').classList.contains('is-detail-focused')).toBe(false);
    });

    it('stacks the Git layout cleanly on narrow/phone screens without a splitter gap', async () => {
      const el = await mountWorkspace();
      const styles = (el.constructor as { styles?: unknown }).styles;
      const css = Array.isArray(styles) ? styles.map(String).join('') : String(styles ?? '');
      expect(css).toMatch(
        /@media\s*\(max-width:\s*820px\)[\s\S]*?\.git-splitter\s*\{[^}]*display:\s*none/
      );
      expect(css).toMatch(
        /@media\s*\(max-width:\s*820px\)[\s\S]*?\.shell\s*\{[^}]*grid-template-rows:\s*auto\s+minmax\(0,\s*1fr\)/
      );
      expect(css).toMatch(
        /\.shell\.view-changes:not\(\.hide-sidebar\):not\(\.is-detail-focused\)\s*\{[^}]*grid-template-rows:\s*minmax\(180px,\s*36%\)\s+minmax\(0,\s*1fr\)/
      );
      expect(css).toMatch(
        /@media\s*\(max-width:\s*820px\)[\s\S]*?\.nav-list\s*\{[^}]*flex-direction:\s*row/
      );
      // Refs collapse into a short horizontal ribbon instead of consuming 42% height.
      expect(css).toMatch(
        /@media\s*\(max-width:\s*820px\)[\s\S]*?\.shell:not\(\.view-changes\):not\(\.hide-sidebar\)\s+\.side-scroll\s*\{[^}]*flex-direction:\s*row/
      );
      expect(css).toMatch(
        /\.shell:not\(\.view-changes\):not\(\.hide-sidebar\)\s+\.side-scroll\s*\{[^}]*max-height:\s*112px/
      );
      // Popovers stay inside the sidebar when it is dragged down to 200px,
      // instead of overflowing left and clipping their icons/labels.
      expect(css).toMatch(
        /\.popover\s*\{[^}]*max-width:\s*calc\(100%\s*-\s*12px\)/
      );
    });

    it('tags the shell with the active Git view for narrow-layout rules', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      expect(query<HTMLElement>(el, '.shell').classList.contains('view-changes')).toBe(true);
      (el as unknown as { setGitView: (view: string) => void }).setGitView('graph');
      await el.updateComplete;
      const shell = query<HTMLElement>(el, '.shell');
      expect(shell.classList.contains('view-graph')).toBe(true);
      expect(shell.classList.contains('view-changes')).toBe(false);
    });

    it('logs console output with a helpful error when no provider is attached', async () => {
      const el = await mountWorkspace();
      const consoleEl = query(el, 'spectre-git-console') as SpectreGitConsole;
      await consoleEl.updateComplete;
      consoleEl.activeTab = 'console';
      await consoleEl.updateComplete;
      const input = consoleEl.renderRoot.querySelector<HTMLInputElement>('#git-console-input')!;
      input.value = 'git status';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await vi.waitFor(() => expect(consoleEl.transcript.length).toBe(1));
      await consoleEl.updateComplete;
      expect(consoleEl.renderRoot.textContent).toContain('Open or create a project in Projects before running Git commands.');
    });

    it('persists commit list layout, exposes host bridge hooks, and hides the internal sidebar in embedded mode', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      el.setCommitListLayout('vertical');
      expect(localStorage.getItem('spectre_git_commit_list_layout')).toBe('vertical');
      el.showGitView('graph');
      await el.updateComplete;
      const graph = query<SpectreGitGraph>(el, 'spectre-git-graph');
      await graph.updateComplete;
      expect(graph.listLayout).toBe('vertical');
      expect(graph.hideSearchInput).toBe(true);

      // Layout is controlled by the graph toolbar toggle only; there is no
      // repository overflow menu duplicating it.
      expect(query(el, 'button[aria-label="Repository menu"]')).toBeNull();
      graph.renderRoot
        .querySelector<HTMLButtonElement>('button[aria-label="Horizontal commit list layout"]')!
        .click();
      await el.updateComplete;
      expect(el.commitListLayout).toBe('horizontal');
      expect(localStorage.getItem('spectre_git_commit_list_layout')).toBe('horizontal');
      await graph.updateComplete;
      expect(graph.listLayout).toBe('horizontal');

      // Embedded host mode (VS Code webview) hides navigation sidebar and shows graph search.
      el.hideSidebar = true;
      await el.updateComplete;
      await graph.updateComplete;
      expect(query<HTMLElement>(el, '.shell').classList.contains('hide-sidebar')).toBe(true);
      expect(graph.hideSearchInput).toBe(false);

      await el.revealCommit(DEFAULT_COMMITS[1].sha);
      await flushUi();
      await el.updateComplete;
      expect(el.gitView).toBe('graph');
      expect(el.selectedCommitSha).toBe(DEFAULT_COMMITS[1].sha);

      await el.revealChangedFile('README.md', true);
      await flushUi();
      await el.updateComplete;
      expect(el.gitView).toBe('changes');
      expect(el.selectedFile).toBe('README.md');
      expect(el.selectedStaged).toBe(true);

      el.applyBranchFilter('branch:main');
      await el.updateComplete;
      expect(el.branchFilters).toEqual(['branch:main']);
      expect(el.gitView).toBe('graph');
    });

    it('indents sidebar ref rows under section headers with nested rows one level deeper', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      el.showGitView('graph');
      await el.updateComplete;
      const styles = (el.constructor as { styles?: unknown }).styles;
      const css = Array.isArray(styles) ? styles.map(String).join('') : String(styles ?? '');
      expect(css).toMatch(/\.ref-row-main\s*\{[^}]*padding:\s*0\s+6px\s+0\s+22px/);
      expect(css).toMatch(/\.ref-row-main\.ref-indent-2\s*\{[^}]*padding-left:\s*40px/);
      expect(query(el, '.ref-row-main.ref-indent-2')).not.toBeNull();
      expect(query(el, '.ref-section-btn')).not.toBeNull();
    });

    it('persists ref sidebar section collapse state across mounts', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      el.showGitView('graph');
      await el.updateComplete;
      const tagsBtn = () => buttonByText(el.renderRoot, 'Tags');
      expect(tagsBtn().getAttribute('aria-expanded')).toBe('false');
      tagsBtn().click();
      await el.updateComplete;
      expect(tagsBtn().getAttribute('aria-expanded')).toBe('true');
      expect(localStorage.getItem('spectre_git_sidebar_sections')).toContain('"tags":true');

      document.body.innerHTML = '';
      const remounted = await mountWorkspace();
      await flushUi();
      remounted.showGitView('graph');
      await remounted.updateComplete;
      expect(buttonByText(remounted.renderRoot, 'Tags').getAttribute('aria-expanded')).toBe('true');
    });

    it('removes the Git sidebar footer and exposes openBranchSwitcher for the unified footer', async () => {
      const provider = createFakeGitProvider();
      const el = await attachAndMount(provider);
      expect(el.renderRoot.querySelector('.side-foot')).toBeNull();
      expect(el.renderRoot.querySelector('.foot-branch-btn')).toBeNull();

      el.openBranchSwitcher();
      await el.updateComplete;
      expect(el.branchPopoverOpen).toBe(true);
      expect(el.renderRoot.querySelector('.popover.bottom-pop')).not.toBeNull();
      el.openBranchSwitcher();
      await el.updateComplete;
      expect(el.branchPopoverOpen).toBe(false);
    });
  });
});
