import { BehaviorSubject } from 'rxjs';
import { isTauri } from '../storage/runtime';

export type GitAccountServer =
  | 'GitHub'
  | 'GitHub Enterprise Server'
  | 'GitLab'
  | 'GitLab Server'
  | 'Bitbucket'
  | 'Bitbucket Server'
  | 'Gitea';

export interface GitAccountRepository {
  name: string;
  visibility: 'Private' | 'Public';
  access: 'Read' | 'Write' | 'Admin';
}

export interface GitAccount {
  id: string;
  server: GitAccountServer;
  host: string;
  username: string;
  authType: string;
  status: 'online' | 'offline';
  notifications: boolean;
  color: string;
  repos: GitAccountRepository[];
}

export interface GitAccountProviderInfo {
  server: GitAccountServer;
  label: string;
  host: string;
  /** True when the server needs a custom host/URL from the user. */
  customHost: boolean;
  badge: string;
  color: string;
}

export const GIT_ACCOUNT_PROVIDERS: GitAccountProviderInfo[] = [
  { server: 'Bitbucket', label: 'Bitbucket', host: 'bitbucket.org', customHost: false, badge: 'BB', color: '#2684ff' },
  {
    server: 'Bitbucket Server',
    label: 'Bitbucket Server',
    host: '',
    customHost: true,
    badge: 'BS',
    color: '#0052cc'
  },
  { server: 'Gitea', label: 'Gitea', host: 'gitea.com', customHost: false, badge: 'GT', color: '#609926' },
  { server: 'GitHub', label: 'GitHub', host: 'github.com', customHost: false, badge: 'GH', color: '#24292f' },
  {
    server: 'GitHub Enterprise Server',
    label: 'GitHub Enterprise Server',
    host: '',
    customHost: true,
    badge: 'GE',
    color: '#57606a'
  },
  { server: 'GitLab', label: 'GitLab', host: 'gitlab.com', customHost: false, badge: 'GL', color: '#fc6d26' },
  {
    server: 'GitLab Server',
    label: 'GitLab Server',
    host: '',
    customHost: true,
    badge: 'LS',
    color: '#e24329'
  }
];

export function providerInfo(server: GitAccountServer): GitAccountProviderInfo {
  return GIT_ACCOUNT_PROVIDERS.find((p) => p.server === server) ?? GIT_ACCOUNT_PROVIDERS[3];
}

export interface GitAccountTokenStore {
  get(accountId: string): Promise<string | null>;
  set(accountId: string, token: string): Promise<void>;
  delete(accountId: string): Promise<void>;
}

const ACCOUNTS_STORAGE_KEY = 'spectre_git_accounts_v1';
const ACTIVE_ACCOUNT_STORAGE_KEY = 'spectre_git_active_account_v1';
const ACCOUNT_COLORS = ['#0ea5b4', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899'];

function createDefaultTokenStore(): GitAccountTokenStore {
  // Never persist tokens in localStorage/IndexedDB. Tauri uses the OS keychain
  // via Rust commands; a memory fallback keeps non-secure test/web contexts
  // functional without writing secrets to disk.
  const memory = new Map<string, string>();
  const tauri = isTauri();

  return {
    async get(accountId: string): Promise<string | null> {
      if (tauri) {
        const { invoke } = await import('@tauri-apps/api/core');
        const value = await invoke<string | null>('git_account_token_get', { accountId });
        return value ?? null;
      }
      return memory.get(accountId) ?? null;
    },
    async set(accountId: string, token: string): Promise<void> {
      if (tauri) {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('git_account_token_set', { accountId, token });
        return;
      }
      memory.set(accountId, token);
    },
    async delete(accountId: string): Promise<void> {
      if (tauri) {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('git_account_token_delete', { accountId });
        return;
      }
      memory.delete(accountId);
    }
  };
}

function sanitizeAccount(raw: unknown): GitAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  const username = typeof value.username === 'string' ? value.username.trim() : '';
  if (!id || !username) return null;
  const server = (
    typeof value.server === 'string' && GIT_ACCOUNT_PROVIDERS.some((p) => p.server === value.server)
      ? value.server
      : 'GitHub'
  ) as GitAccountServer;
  const info = providerInfo(server);
  const host = (typeof value.host === 'string' ? value.host.trim() : '') || info.host;
  if (!host) return null;
  const repos: GitAccountRepository[] = Array.isArray(value.repos)
    ? value.repos
        .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object')
        .map<GitAccountRepository>((r) => ({
          name: typeof r.name === 'string' ? r.name : '',
          visibility: r.visibility === 'Public' ? 'Public' : 'Private',
          access: r.access === 'Admin' || r.access === 'Write' ? r.access : 'Read'
        }))
        .filter((r) => r.name.trim().length > 0)
    : [];
  return {
    id,
    server,
    host,
    username,
    authType: typeof value.authType === 'string' && value.authType.trim() ? value.authType : 'Access Token',
    status: 'offline',
    notifications: Boolean(value.notifications),
    color:
      typeof value.color === 'string' && value.color.trim()
        ? value.color
        : ACCOUNT_COLORS[0],
    repos
  };
}

export class GitAccountsService {
  readonly accounts$ = new BehaviorSubject<GitAccount[]>([]);
  readonly activeAccountId$ = new BehaviorSubject<string>('');

  private tokenStore: GitAccountTokenStore = createDefaultTokenStore();
  private loaded = false;
  private loading: Promise<void> | null = null;

  setTokenStore(store: GitAccountTokenStore): void {
    this.tokenStore = store;
  }

  async load(): Promise<void> {
    if (this.loading) return this.loading;
    this.loading = this.hydrate().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async hydrate(): Promise<void> {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const accounts = parsed
              .map(sanitizeAccount)
              .filter((a): a is GitAccount => a !== null);
            this.accounts$.next(accounts);
            const active = localStorage.getItem(ACTIVE_ACCOUNT_STORAGE_KEY) || '';
            this.activeAccountId$.next(
              accounts.some((a) => a.id === active) ? active : accounts[0]?.id || ''
            );
          }
        }
      } catch {
        // ignore storage/parse failures
      }
      this.ensureActiveAccount();
    }
    await this.refreshStatuses();
  }

  private async refreshStatuses(): Promise<void> {
    const accounts = this.accounts$.value;
    if (accounts.length === 0) return;
    const next = await Promise.all(
      accounts.map(async (account) => {
        let status: GitAccount['status'] = 'offline';
        try {
          const token = await this.tokenStore.get(account.id);
          status = token && token.trim().length > 0 ? 'online' : 'offline';
        } catch {
          status = 'offline';
        }
        return account.status === status ? account : { ...account, status };
      })
    );
    if (next.some((account, index) => account !== accounts[index])) {
      this.accounts$.next(next);
    }
  }

  private ensureActiveAccount(): void {
    const accounts = this.accounts$.value;
    const active = this.activeAccountId$.value;
    if (accounts.length === 0) {
      if (active) this.activeAccountId$.next('');
      return;
    }
    if (!accounts.some((a) => a.id === active)) {
      this.activeAccountId$.next(accounts[0].id);
    }
  }

  private saveMetadata(): void {
    try {
      // Strip any transient fields; tokens live exclusively in the token store.
      const metadata = this.accounts$.value.map((account) => ({
        id: account.id,
        server: account.server,
        host: account.host,
        username: account.username,
        authType: account.authType,
        notifications: account.notifications,
        color: account.color,
        repos: account.repos
      }));
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(metadata));
      localStorage.setItem(ACTIVE_ACCOUNT_STORAGE_KEY, this.activeAccountId$.value);
    } catch {
      // ignore storage failures
    }
  }

  private updateAccount(id: string, patch: Partial<GitAccount>): void {
    this.accounts$.next(
      this.accounts$.value.map((account) => (account.id === id ? { ...account, ...patch } : account))
    );
  }

  async addAccount(input: {
    server: GitAccountServer;
    host?: string;
    username: string;
    token?: string;
    notifications?: boolean;
  }): Promise<GitAccount> {
    await this.load();
    const username = input.username.trim();
    if (!username) throw new Error('Enter a username.');
    const info = providerInfo(input.server);
    const host = (input.host ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || info.host;
    if (!host) throw new Error('Enter a server host.');
    const id = `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const token = (input.token ?? '').trim();
    if (token) {
      await this.tokenStore.set(id, token);
    }
    const account: GitAccount = {
      id,
      server: input.server,
      host,
      username,
      authType: 'Access Token',
      status: token ? 'online' : 'offline',
      notifications: Boolean(input.notifications),
      color: ACCOUNT_COLORS[this.accounts$.value.length % ACCOUNT_COLORS.length],
      repos: []
    };
    this.accounts$.next([...this.accounts$.value, account]);
    this.activeAccountId$.next(account.id);
    this.saveMetadata();
    return account;
  }

  async updateToken(accountId: string, token: string): Promise<void> {
    const clean = token.trim();
    if (!clean) throw new Error('Paste a token first.');
    const account = this.accounts$.value.find((a) => a.id === accountId);
    if (!account) throw new Error('Account not found.');
    await this.tokenStore.set(accountId, clean);
    this.updateAccount(accountId, { status: 'online' });
    this.saveMetadata();
  }

  async removeAccount(accountId: string): Promise<void> {
    const account = this.accounts$.value.find((a) => a.id === accountId);
    if (!account) return;
    try {
      await this.tokenStore.delete(accountId);
    } catch {
      // Removing the local profile should still succeed if the keychain entry is missing.
    }
    this.accounts$.next(this.accounts$.value.filter((a) => a.id !== accountId));
    this.ensureActiveAccount();
    this.saveMetadata();
  }

  setActive(accountId: string): void {
    if (!this.accounts$.value.some((a) => a.id === accountId)) return;
    this.activeAccountId$.next(accountId);
    this.saveMetadata();
  }

  setNotifications(accountId: string, enabled: boolean): void {
    this.updateAccount(accountId, { notifications: enabled });
    this.saveMetadata();
  }

  /** Test helper: clears in-memory state, token store, and persisted metadata. */
  reset(): void {
    this.accounts$.next([]);
    this.activeAccountId$.next('');
    this.loaded = false;
    this.loading = null;
    this.tokenStore = createDefaultTokenStore();
    try {
      localStorage.removeItem(ACCOUNTS_STORAGE_KEY);
      localStorage.removeItem(ACTIVE_ACCOUNT_STORAGE_KEY);
    } catch {
      // ignore storage failures
    }
  }
}

export const gitAccounts = new GitAccountsService();
