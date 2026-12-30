import { BehaviorSubject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import type { ProjectRecord } from '../../core/types/workspace';
import type {
  GitBranch,
  GitCapabilities,
  GitCommit,
  GitLogEntry,
  GitMode,
  GitReflogEntry,
  GitRemoteInfo,
  GitStash,
  GitStatus,
  GitTag
} from '../../core/git/types';
import { projectManager } from '../project-manager';
import type { GitProvider } from './git-provider';

export type GitProviderFactory = (project: ProjectRecord) => GitProvider;

const EMPTY_STATUS: GitStatus = {
  isRepo: false,
  branch: '',
  ahead: 0,
  behind: 0,
  diverged: false,
  detachedHead: null,
  paused: null,
  files: [],
  dirtyCount: 0,
  stagedCount: 0,
  unstagedCount: 0,
  conflictedCount: 0
};

const EMPTY_CAPABILITIES: GitCapabilities = {
  remotes: false,
  hooks: false,
  nativeTerminal: false,
  interactiveRebase: false,
  lineStage: true,
  blame: false,
  realReflog: false,
  exportZipWithGit: false
};

export class GitService {
  readonly provider$ = new BehaviorSubject<GitProvider | null>(null);
  readonly activeMode$ = new BehaviorSubject<GitMode>('sandbox');
  readonly capabilities$ = new BehaviorSubject<GitCapabilities>(EMPTY_CAPABILITIES);
  readonly repoInitialized$ = new BehaviorSubject<boolean>(false);
  readonly status$ = new BehaviorSubject<GitStatus>(EMPTY_STATUS);
  readonly commits$ = new BehaviorSubject<GitCommit[]>([]);
  readonly branches$ = new BehaviorSubject<GitBranch[]>([]);
  readonly tags$ = new BehaviorSubject<GitTag[]>([]);
  readonly stashes$ = new BehaviorSubject<GitStash[]>([]);
  readonly reflog$ = new BehaviorSubject<GitReflogEntry[]>([]);
  readonly remotes$ = new BehaviorSubject<GitRemoteInfo[]>([]);
  readonly logs$ = new BehaviorSubject<GitLogEntry[]>([]);
  readonly hasUnreadLogError$ = new BehaviorSubject<boolean>(false);
  readonly busy$ = new BehaviorSubject<boolean>(false);
  readonly remoteBusy$ = new BehaviorSubject<boolean>(false);
  readonly lastError$ = new BehaviorSubject<string | null>(null);

  private remoteActionDepth = 0;
  private unsubLog: (() => void) | null = null;
  private bound = false;
  private externalProvider = false;
  private providerFactory: GitProviderFactory | null = null;
  private lastBoundKey = '';
  private refreshSeq = 0;

  setProviderFactory(factory: GitProviderFactory): void {
    this.providerFactory = factory;
    if (this.bound && !this.externalProvider) {
      this.syncFromProjectManager();
    }
  }

  private syncFromProjectManager(): void {
    if (this.externalProvider || !this.providerFactory) return;
    const key = projectManager.currentProjectKey$.value;
    const project = projectManager.projects$.value.find((p) => p.key === key);
    if (!project) return;
    const bindingId = `${projectManager.isTauri ? 'disk' : 'sandbox'}:${project.key}:${project.rootPath || ''}`;
    if (bindingId === this.lastBoundKey && this.provider$.value) return;
    this.lastBoundKey = bindingId;

    this.attachProvider(this.providerFactory(project));
    void this.refreshAll();
  }

  bindToProjectManager(): void {
    if (this.bound || this.externalProvider) return;
    this.bound = true;

    const syncProvider = () => this.syncFromProjectManager();

    if (
      !projectManager.currentProjectKey$ ||
      !projectManager.projects$ ||
      !projectManager.files$
    ) {
      return;
    }
    projectManager.currentProjectKey$.subscribe(syncProvider);
    projectManager.projects$.subscribe(syncProvider);
    projectManager.files$.pipe(debounceTime(350)).subscribe(() => {
      if (this.provider$.value && this.repoInitialized$.value) {
        void this.refreshStatusOnly();
      }
    });
    this.syncFromProjectManager();
  }

  /**
   * Used by host wrappers (e.g., VS Code VSIX webview) to plug in a host-bridged CliGitProvider.
   */
  setExternalProvider(provider: GitProvider): void {
    this.externalProvider = true;
    this.attachProvider(provider);
    void this.refreshAll();
  }

  private attachProvider(provider: GitProvider): void {
    if (this.unsubLog) {
      this.unsubLog();
      this.unsubLog = null;
    }
    this.provider$.next(provider);
    this.activeMode$.next(provider.mode);
    this.capabilities$.next(provider.capabilities);
    this.logs$.next([]);
    this.hasUnreadLogError$.next(false);
    this.lastError$.next(null);

    this.unsubLog = provider.onLog((entry) => {
      const next = [entry, ...this.logs$.value].slice(0, 80);
      this.logs$.next(next);
      if (entry.exitCode !== 0) {
        this.hasUnreadLogError$.next(true);
      }
    });
  }

  clearUnreadErrors(): void {
    this.hasUnreadLogError$.next(false);
  }

  /**
   * Tracks remote-affecting operations (fetch/pull/push/clone) so the footer
   * can show an indeterminate Material-style progress indicator while the
   * network/git exchange is in flight.
   */
  async runRemoteAction<T>(fn: () => Promise<T>): Promise<T> {
    this.remoteActionDepth += 1;
    if (this.remoteActionDepth === 1) this.remoteBusy$.next(true);
    try {
      return await fn();
    } finally {
      this.remoteActionDepth = Math.max(0, this.remoteActionDepth - 1);
      if (this.remoteActionDepth === 0) this.remoteBusy$.next(false);
    }
  }

  clearLogs(): void {
    this.logs$.next([]);
    this.hasUnreadLogError$.next(false);
  }

  toggleLogExpanded(id: number): void {
    this.logs$.next(
      this.logs$.value.map((e) => (e.id === id ? { ...e, expanded: !e.expanded } : e))
    );
  }

  async refreshStatusOnly(): Promise<void> {
    const provider = this.provider$.value;
    if (!provider) return;
    try {
      const status = await provider.getStatus();
      this.status$.next(status);
      this.repoInitialized$.next(status.isRepo);
    } catch (err) {
      this.lastError$.next(err instanceof Error ? err.message : String(err));
    }
  }

  async refreshAll(): Promise<void> {
    const provider = this.provider$.value;
    if (!provider) return;
    const seq = ++this.refreshSeq;
    const current = (): boolean => seq === this.refreshSeq;
    this.busy$.next(true);
    this.lastError$.next(null);
    try {
      const status = await provider.getStatus();
      if (!current()) return;
      this.status$.next(status);
      this.repoInitialized$.next(status.isRepo);
      if (!status.isRepo) {
        this.commits$.next([]);
        this.branches$.next([]);
        this.tags$.next([]);
        this.stashes$.next([]);
        this.reflog$.next([]);
        this.remotes$.next([]);
        return;
      }

      // Progressive, bounded-concurrency refresh: update each section as soon
      // as it arrives and keep at most two cold git processes running at once
      // so startup stays responsive on Windows.
      const tasks: Array<() => Promise<void>> = [
        async () => {
          const commits = await provider.getCommits({ limit: 150 });
          if (current()) this.commits$.next(commits);
        },
        async () => {
          const branches = await provider.getBranches();
          if (current()) this.branches$.next(branches);
        },
        async () => {
          const tags = await provider.getTags();
          if (current()) this.tags$.next(tags);
        },
        async () => {
          const stashes = await provider.getStashes();
          if (current()) this.stashes$.next(stashes);
        },
        async () => {
          const reflog = await provider.getReflog(20);
          if (current()) this.reflog$.next(reflog);
        },
        async () => {
          const remotes = await provider.getRemotes();
          if (current()) this.remotes$.next(remotes);
        }
      ];
      let cursor = 0;
      let firstError: unknown = null;
      const worker = async (): Promise<void> => {
        while (cursor < tasks.length) {
          const task = tasks[cursor++];
          try {
            await task();
          } catch (err) {
            if (!firstError) firstError = err;
          }
        }
      };
      await Promise.all([worker(), worker()]);
      if (!current()) return;
      if (firstError) throw firstError;
    } catch (err) {
      if (current()) {
        this.lastError$.next(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (current()) this.busy$.next(false);
    }
  }
}

export const gitService = new GitService();
