import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';

const mocks = vi.hoisted(() => {
  const statusBarItem = {
    text: '',
    tooltip: '' as string | undefined,
    command: '' as string | vscode.Command | undefined,
    name: '',
    show: vi.fn(),
    hide: vi.fn(),
    dispose: vi.fn()
  };
  return {
    statusBarItem,
    createStatusBarItem: vi.fn(() => statusBarItem),
    showInformationMessage: vi.fn(),
    showErrorMessage: vi.fn(),
    openExternal: vi.fn(async () => true)
  };
});

vi.mock('vscode', () => ({
  window: {
    createStatusBarItem: mocks.createStatusBarItem,
    showInformationMessage: mocks.showInformationMessage,
    showErrorMessage: mocks.showErrorMessage
  },
  env: { openExternal: mocks.openExternal },
  Uri: { parse: (value: string) => ({ toString: () => value }) },
  StatusBarAlignment: { Left: 1, Right: 2 }
}));

import {
  DEFAULT_LATEST_RELEASE_URL,
  GITHUB_LATEST_RELEASE_API,
  UpdateNotice,
  fetchLatestRelease,
  parseReleasePayload
} from '../src/host/updateNotice';

const RELEASE_PAYLOAD = {
  tag_name: 'v0.9.0',
  name: 'Spectre v0.9.0',
  body: 'Release notes '.repeat(80),
  html_url: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.9.0',
  published_at: '2026-12-28T00:00:00Z'
};

function makeContext() {
  const store = new Map<string, unknown>();
  const globalState = {
    get: vi.fn(<T,>(key: string, defaultValue?: T) =>
      store.has(key) ? (store.get(key) as T) : defaultValue
    ),
    update: vi.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    })
  };
  const context = {
    globalState,
    extension: { packageJSON: { version: '0.3.1' } }
  } as unknown as vscode.ExtensionContext;
  return { context, store, globalState };
}

function makeFetcher(payload: unknown = RELEASE_PAYLOAD, ok = true, status = 200) {
  return vi.fn(async () => ({
    ok,
    status,
    json: async () => payload
  })) as unknown as typeof fetch;
}

async function flush(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('VSIX release notice', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mocks.statusBarItem.text = '';
    mocks.statusBarItem.tooltip = '';
    mocks.statusBarItem.command = '';
    mocks.showInformationMessage.mockResolvedValue(undefined);
    mocks.showErrorMessage.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('parses GitHub release payloads with semver comparison and safe URLs', () => {
    const newer = parseReleasePayload('0.3.1', RELEASE_PAYLOAD);
    expect(newer).toMatchObject({
      currentVersion: '0.3.1',
      latestVersion: '0.9.0',
      hasUpdate: true,
      releaseName: 'Spectre v0.9.0',
      releaseUrl: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.9.0',
      publishedAt: '2026-12-28T00:00:00Z'
    });
    expect(newer.releaseNotes.length).toBeLessThanOrEqual(400);

    expect(parseReleasePayload('0.9.0', RELEASE_PAYLOAD).hasUpdate).toBe(false);
    expect(parseReleasePayload('0.9.1', RELEASE_PAYLOAD).hasUpdate).toBe(false);
    expect(parseReleasePayload('0.9.0-rc.1', RELEASE_PAYLOAD).hasUpdate).toBe(true);

    const unsafe = parseReleasePayload('0.3.1', {
      tag_name: 'v0.9.0',
      html_url: 'https://evil.example.com/releases'
    });
    expect(unsafe.releaseUrl).toBe(DEFAULT_LATEST_RELEASE_URL);
    expect(unsafe.releaseName).toBe('Spectre v0.9.0');
    expect(() => parseReleasePayload('0.3.1', {})).toThrow('missing tag_name');
  });

  it('fetches the latest release from GitHub with the API headers and rejects HTTP errors', async () => {
    const fetcher = makeFetcher();
    const info = await fetchLatestRelease('0.3.1', fetcher);
    expect(info.latestVersion).toBe('0.9.0');
    expect(fetcher).toHaveBeenCalledWith(
      GITHUB_LATEST_RELEASE_API,
      expect.objectContaining({ headers: { Accept: 'application/vnd.github+json' } })
    );

    const badFetcher = makeFetcher({}, false, 403);
    await expect(fetchLatestRelease('0.3.1', badFetcher)).rejects.toThrow('HTTP 403');
  });

  it('auto-checks on start, throttles 12h, shows toast + status bar chip, and bypasses throttle manually', async () => {
    let now = 1_700_000_000_000;
    const { context, store } = makeContext();
    const fetcher = makeFetcher();
    const notice = new UpdateNotice(context, {
      now: () => now,
      fetcher,
      startupDelayMs: 2500
    });
    notice.start();
    expect(mocks.createStatusBarItem).toHaveBeenCalledWith(1, 94);
    expect(mocks.statusBarItem.command).toBe('spectre.openReleasePage');
    expect(fetcher).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2500);
    await flush();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      'Spectre v0.9.0 is available.',
      'View Release',
      'Dismiss'
    );
    expect(mocks.statusBarItem.text).toBe('$(cloud-download) Spectre v0.9.0');
    expect(mocks.statusBarItem.tooltip).toContain('open release page');
    expect(mocks.statusBarItem.show).toHaveBeenCalled();
    expect(store.get('spectre.update.lastCheckTs')).toBe(now);
    expect(notice.hasVisibleUpdate()).toBe(true);

    // Throttled automatic check does not call GitHub again.
    now += 60_000;
    await notice.check({ manual: false });
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Manual check bypasses throttle.
    now += 60_000;
    await notice.check({ manual: true });
    expect(fetcher).toHaveBeenCalledTimes(2);

    notice.dispose();
    expect(mocks.statusBarItem.dispose).toHaveBeenCalled();
  });

  it('handles View Release and Dismiss actions and hides the chip for dismissed versions', async () => {
    const { context, store } = makeContext();
    const fetcher = makeFetcher();
    const notice = new UpdateNotice(context, { fetcher, now: () => 1_700_000_000_000 });
    notice.start();
    vi.advanceTimersByTime(2500);
    await flush();

    // View Release opens the sanitized release URL.
    mocks.showInformationMessage.mockResolvedValueOnce('View Release');
    await notice.check({ manual: true });
    await flush();
    expect(mocks.openExternal).toHaveBeenCalledTimes(1);
    const opened = mocks.openExternal.mock.calls[0][0] as unknown as { toString: () => string };
    expect(opened.toString()).toBe('https://github.com/a-chhiong/Spectre/releases/tag/v0.9.0');

    // Dismiss stores the version and hides the status bar chip.
    mocks.statusBarItem.hide.mockClear();
    mocks.showInformationMessage.mockResolvedValueOnce('Dismiss');
    await notice.check({ manual: true });
    await flush();
    expect(store.get('spectre.update.dismissedVersion')).toBe('0.9.0');
    expect(notice.hasVisibleUpdate()).toBe(false);
    expect(mocks.statusBarItem.hide).toHaveBeenCalled();

    // Automatic checks stay silent once dismissed; manual check still reports the update.
    mocks.showInformationMessage.mockClear();
    await notice.check({ manual: false });
    await flush();
    expect(mocks.showInformationMessage).not.toHaveBeenCalled();
    await notice.check({ manual: true });
    await flush();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      'Spectre v0.9.0 is available.',
      'View Release',
      'Dismiss'
    );
    notice.dispose();
  });

  it('reports up-to-date on manual checks, keeps auto failures silent, and surfaces manual errors', async () => {
    const { context } = makeContext();
    const upToDateFetcher = makeFetcher({ ...RELEASE_PAYLOAD, tag_name: 'v0.3.1' });
    const upToDate = new UpdateNotice(context, {
      fetcher: upToDateFetcher,
      now: () => 1_700_000_000_000,
      startupDelayMs: 60_000
    });
    upToDate.start();
    await upToDate.check({ manual: true });
    expect(mocks.showInformationMessage).toHaveBeenCalledWith('Spectre is up to date (v0.3.1).');
    expect(mocks.statusBarItem.hide).toHaveBeenCalled();
    upToDate.dispose();

    const failFetcher = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const failing = new UpdateNotice(context, {
      fetcher: failFetcher,
      intervalMs: 0,
      now: () => 1_700_000_000_000
    });
    expect(await failing.check({ manual: false })).toBeNull();
    expect(mocks.showErrorMessage).not.toHaveBeenCalled();

    expect(await failing.check({ manual: true })).toBeNull();
    expect(mocks.showErrorMessage).toHaveBeenCalledWith('Spectre update check failed: offline');
  });

  it('cleans up the startup timer on dispose and sanitizes openReleasePage URLs', async () => {
    const { context } = makeContext();
    const fetcher = makeFetcher();
    const notice = new UpdateNotice(context, { fetcher, startupDelayMs: 2500 });
    notice.start();
    notice.dispose();
    await vi.advanceTimersByTimeAsync(3000);
    expect(fetcher).not.toHaveBeenCalled();

    await notice.openReleasePage('https://evil.example.com/releases');
    const opened = mocks.openExternal.mock.calls[0][0] as unknown as { toString: () => string };
    expect(opened.toString()).toBe(DEFAULT_LATEST_RELEASE_URL);
  });
});
