// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { gitAccounts, type GitAccountTokenStore } from '../packages/state/git/git-accounts';

function memoryTokenStore(): GitAccountTokenStore & { tokens: Map<string, string> } {
  const tokens = new Map<string, string>();
  return {
    tokens,
    async get(id) {
      return tokens.get(id) ?? null;
    },
    async set(id, token) {
      tokens.set(id, token);
    },
    async delete(id) {
      tokens.delete(id);
    }
  };
}

describe('GitAccountsService', () => {
  beforeEach(() => {
    localStorage.clear();
    gitAccounts.reset();
  });

  it('adds offline and online accounts, stores only metadata in localStorage, and updates tokens', async () => {
    const store = memoryTokenStore();
    gitAccounts.setTokenStore(store);

    const offline = await gitAccounts.addAccount({
      server: 'GitLab',
      username: 'offline-user'
    });
    expect(offline.status).toBe('offline');
    expect(offline.host).toBe('gitlab.com');
    expect(gitAccounts.activeAccountId$.value).toBe(offline.id);
    expect(store.tokens.size).toBe(0);

    const online = await gitAccounts.addAccount({
      server: 'GitHub Enterprise Server',
      host: 'https://git.example.com/',
      username: 'octocat',
      token: 'ghp_secret_token'
    });
    expect(online.status).toBe('online');
    expect(online.host).toBe('git.example.com');
    expect(store.tokens.get(online.id)).toBe('ghp_secret_token');
    expect(gitAccounts.activeAccountId$.value).toBe(online.id);

    const persisted = localStorage.getItem('spectre_git_accounts_v1') || '';
    expect(persisted).toContain('octocat');
    expect(persisted).not.toContain('ghp_secret_token');
    expect(persisted).not.toContain('"token"');

    await gitAccounts.updateToken(online.id, 'ghp_rotated');
    expect(store.tokens.get(online.id)).toBe('ghp_rotated');
    expect(gitAccounts.accounts$.value.find((a) => a.id === online.id)?.status).toBe('online');
    await expect(gitAccounts.updateToken(online.id, '   ')).rejects.toThrow('Paste a token first.');

    gitAccounts.setNotifications(online.id, true);
    expect(gitAccounts.accounts$.value.find((a) => a.id === online.id)?.notifications).toBe(true);

    await gitAccounts.removeAccount(online.id);
    expect(store.tokens.has(online.id)).toBe(false);
    expect(gitAccounts.accounts$.value.map((a) => a.id)).toEqual([offline.id]);
    expect(gitAccounts.activeAccountId$.value).toBe(offline.id);
  });

  it('validates account input and switches the active account', async () => {
    await expect(gitAccounts.addAccount({ server: 'GitHub', username: '  ' })).rejects.toThrow(
      'Enter a username.'
    );
    await expect(
      gitAccounts.addAccount({ server: 'GitHub Enterprise Server', username: 'octocat' })
    ).rejects.toThrow('Enter a server host.');

    const first = await gitAccounts.addAccount({ server: 'GitHub', username: 'first' });
    const second = await gitAccounts.addAccount({ server: 'Gitea', username: 'second' });
    gitAccounts.setActive(first.id);
    expect(gitAccounts.activeAccountId$.value).toBe(first.id);
    gitAccounts.setActive('missing');
    expect(gitAccounts.activeAccountId$.value).toBe(first.id);
    expect(gitAccounts.accounts$.value.map((a) => a.id)).toContain(second.id);
  });

  it('hydrates metadata and refreshes online status from the secure token store', async () => {
    const store = memoryTokenStore();
    gitAccounts.setTokenStore(store);
    const account = await gitAccounts.addAccount({
      server: 'GitHub',
      username: 'octocat',
      token: 'ghp_secret'
    });
    expect(account.status).toBe('online');

    // Simulate relaunch with metadata still present in localStorage.
    gitAccounts.reset();
    localStorage.setItem(
      'spectre_git_accounts_v1',
      JSON.stringify([
        {
          id: 'acc-persisted',
          server: 'GitHub',
          host: 'github.com',
          username: 'persisted',
          authType: 'Access Token',
          notifications: true,
          color: '#3b82f6',
          repos: []
        }
      ])
    );
    const nextStore = memoryTokenStore();
    nextStore.tokens.set('acc-persisted', 'secret-from-keychain');
    gitAccounts.setTokenStore(nextStore);
    await gitAccounts.load();
    expect(gitAccounts.accounts$.value[0]).toMatchObject({
      id: 'acc-persisted',
      username: 'persisted',
      status: 'online',
      notifications: true
    });
  });
});
