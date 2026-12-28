// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LATEST_RELEASE_URL,
  compareSemver,
  isNewerVersion,
  sanitizeReleaseUrl
} from '../packages/core/shared/semver';
import {
  GITHUB_LATEST_RELEASE_API,
  UPDATE_CHECK_INTERVAL_MS,
  UpdateService,
  parseGithubReleasePayload,
  type UpdateInfo
} from '../packages/state/update-service';

describe('semver helpers', () => {
  it('compares core versions, v prefixes, and prereleases accurately', () => {
    expect(compareSemver('0.3.0', '0.3.1')).toBeLessThan(0);
    expect(compareSemver('v0.3.1', '0.3.1')).toBe(0);
    expect(compareSemver('0.4.0', '0.3.9')).toBeGreaterThan(0);
    expect(compareSemver('0.3.1-rc.1', '0.3.1')).toBeLessThan(0);
    expect(compareSemver('0.3.1-rc.2', '0.3.1-rc.10')).toBeLessThan(0);
    expect(isNewerVersion('0.3.0', 'v0.3.1')).toBe(true);
    expect(isNewerVersion('0.3.1', '0.3.1')).toBe(false);
    expect(isNewerVersion('0.3.1', '0.3.1-beta.1')).toBe(false);
    expect(isNewerVersion('bad', '0.3.1')).toBe(false);
  });

  it('sanitizes release URLs to Spectre GitHub Releases only', () => {
    expect(sanitizeReleaseUrl('https://github.com/a-chhiong/Spectre/releases/tag/v0.3.1')).toBe(
      'https://github.com/a-chhiong/Spectre/releases/tag/v0.3.1'
    );
    expect(sanitizeReleaseUrl('https://evil.example.com/releases/v0.3.1')).toBe(
      DEFAULT_LATEST_RELEASE_URL
    );
    expect(sanitizeReleaseUrl('https://github.com/a-chhiong/Spectre/releases/tag/v0.3.1&x')).toBe(
      DEFAULT_LATEST_RELEASE_URL
    );
    expect(sanitizeReleaseUrl('')).toBe(DEFAULT_LATEST_RELEASE_URL);
  });
});

describe('UpdateService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('detects available updates, persists dismissal, and respects 12h auto-check throttle', async () => {
    const svc = new UpdateService();
    let calls = 0;
    const mockInfo: UpdateInfo = {
      currentVersion: '0.3.1',
      latestVersion: '0.3.2',
      hasUpdate: true,
      releaseUrl: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.3.2',
      releaseName: 'Spectre v0.3.2',
      releaseNotes: 'Fixes.',
      publishedAt: '2026-12-27T00:00:00Z'
    };

    const invoker = async <T,>(_cmd: string) => {
      calls += 1;
      return mockInfo as T;
    };

    const t0 = 1_700_000_000_000;
    const first = await svc.checkForUpdates({ manual: false, invoker, nowMs: t0 });
    expect(first?.latestVersion).toBe('0.3.2');
    expect(calls).toBe(1);
    expect(svc.hasVisibleUpdate()).toBe(true);

    // Throttled automatic check within 12 hours does not invoke again
    await svc.checkForUpdates({ manual: false, invoker, nowMs: t0 + UPDATE_CHECK_INTERVAL_MS - 1000 });
    expect(calls).toBe(1);

    // Manual check bypasses throttle
    await svc.checkForUpdates({ manual: true, invoker, nowMs: t0 + 5000 });
    expect(calls).toBe(2);

    // Auto check runs again after 12 hours since the last recorded check
    await svc.checkForUpdates({ manual: false, invoker, nowMs: t0 + 5000 + UPDATE_CHECK_INTERVAL_MS + 1000 });
    expect(calls).toBe(3);

    // Dismissing hides the update notice and persists in localStorage
    svc.dismissUpdate('0.3.2');
    expect(svc.hasVisibleUpdate()).toBe(false);
    expect(localStorage.getItem('spectre_dismissed_update_version')).toBe('0.3.2');
  });

  it('suppresses errors during auto-check and records them during manual check', async () => {
    const svc = new UpdateService();
    const failingInvoker = async <T,>(): Promise<T> => {
      throw new Error('offline');
    };

    const autoRes = await svc.checkForUpdates({ manual: false, invoker: failingInvoker, force: true });
    expect(autoRes).toBeNull();
    expect(svc.lastError$.value).toBeNull();

    const manualRes = await svc.checkForUpdates({ manual: true, invoker: failingInvoker });
    expect(manualRes).toBeNull();
    expect(svc.lastError$.value).toBe('offline');
  });

  it('parses GitHub release payloads with semver and URL sanitization', () => {
    const info = parseGithubReleasePayload('0.3.1', {
      tag_name: 'v0.4.0',
      name: 'Spectre v0.4.0',
      body: '  Notes '.repeat(100),
      html_url: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.4.0',
      published_at: '2026-12-28T00:00:00Z'
    });
    expect(info).toMatchObject({
      currentVersion: '0.3.1',
      latestVersion: '0.4.0',
      hasUpdate: true,
      releaseName: 'Spectre v0.4.0',
      releaseUrl: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.4.0',
      publishedAt: '2026-12-28T00:00:00Z'
    });
    expect(info.releaseNotes.length).toBeLessThanOrEqual(400);

    const badUrl = parseGithubReleasePayload('0.3.1', {
      tag_name: '0.3.1',
      html_url: 'https://evil.example.com/releases'
    });
    expect(badUrl.hasUpdate).toBe(false);
    expect(badUrl.releaseUrl).toBe(DEFAULT_LATEST_RELEASE_URL);
    expect(badUrl.releaseName).toBe('Spectre v0.3.1');

    expect(() => parseGithubReleasePayload('0.3.1', {})).toThrow('missing tag_name');
  });

  it('checks GitHub Releases over fetch on the web with throttle, dismissal, and error rules', async () => {
    const svc = new UpdateService();
    const payload = {
      tag_name: 'v0.9.0',
      name: 'Spectre v0.9.0',
      body: 'Release notes',
      html_url: 'https://github.com/a-chhiong/Spectre/releases/tag/v0.9.0',
      published_at: '2026-12-28T00:00:00Z'
    };
    const fetchMock = vi.fn(
      async (): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }> => ({
        ok: true,
        status: 200,
        json: async () => payload
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const t0 = 1_700_000_000_000;
    const info = await svc.checkForUpdates({ manual: false, nowMs: t0 });
    expect(fetchMock).toHaveBeenCalledWith(
      GITHUB_LATEST_RELEASE_API,
      expect.objectContaining({
        headers: { Accept: 'application/vnd.github+json' }
      })
    );
    expect(info?.latestVersion).toBe('0.9.0');
    expect(info?.hasUpdate).toBe(true);
    expect(svc.hasVisibleUpdate()).toBe(true);

    // Throttled auto-check does not hit the network again.
    await svc.checkForUpdates({ manual: false, nowMs: t0 + 1000 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Manual check bypasses the throttle.
    await svc.checkForUpdates({ manual: true, nowMs: t0 + 2000 });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    svc.dismissUpdate('0.9.0');
    expect(svc.hasVisibleUpdate()).toBe(false);

    // HTTP errors are surfaced only for manual checks.
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({}) });
    fetchMock.mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({}) });
    const autoErr = await svc.checkForUpdates({ manual: false, force: true });
    expect(autoErr).toBeNull();
    expect(svc.lastError$.value).toBeNull();

    const manualErr = await svc.checkForUpdates({ manual: true, force: true });
    expect(manualErr).toBeNull();
    expect(svc.lastError$.value).toContain('HTTP 403');
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});
