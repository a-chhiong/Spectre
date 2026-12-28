import { BehaviorSubject } from 'rxjs';
import { DEFAULT_LATEST_RELEASE_URL, isNewerVersion, sanitizeReleaseUrl } from '../core/shared/semver';
import { projectManager } from './project-manager';
import packageJson from '../../package.json';

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
}

export type UpdateInvoker = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

export interface CheckForUpdatesOptions {
  manual?: boolean;
  force?: boolean;
  invoker?: UpdateInvoker;
  nowMs?: number;
}

const DISMISSED_KEY = 'spectre_dismissed_update_version';
const LAST_CHECK_KEY = 'spectre_last_update_check_ts';
export const UPDATE_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
export const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/a-chhiong/Spectre/releases/latest';
const UPDATE_FETCH_TIMEOUT_MS = 8000;

function cleanVersion(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/^[vV]/, '');
}

export function parseGithubReleasePayload(currentVersion: string, payload: unknown): UpdateInfo {
  const record =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const rawTag = typeof record.tag_name === 'string' ? record.tag_name.trim() : '';
  if (!rawTag) {
    throw new Error('GitHub release payload missing tag_name.');
  }
  const latestVersion = cleanVersion(rawTag);
  const currentClean = cleanVersion(currentVersion);
  const rawUrl = typeof record.html_url === 'string' ? record.html_url : '';
  const rawName = typeof record.name === 'string' ? record.name.trim() : '';
  const rawNotes = typeof record.body === 'string' ? record.body.trim() : '';
  return {
    currentVersion: currentClean,
    latestVersion,
    hasUpdate: isNewerVersion(currentClean, latestVersion),
    releaseUrl: sanitizeReleaseUrl(rawUrl),
    releaseName: rawName || `Spectre v${latestVersion}`,
    releaseNotes: rawNotes.slice(0, 400),
    publishedAt: typeof record.published_at === 'string' ? record.published_at.trim() : ''
  };
}

async function defaultWebFetch(currentVersion: string): Promise<UpdateInfo> {
  if (typeof fetch !== 'function') {
    throw new Error('Update checks are unavailable in this browser.');
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), UPDATE_FETCH_TIMEOUT_MS) : null;
  try {
    const response = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller?.signal
    });
    if (!response.ok) {
      throw new Error(`GitHub Releases check failed (HTTP ${response.status}).`);
    }
    return parseGithubReleasePayload(currentVersion, await response.json());
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function readStorage(key: string): string {
  try {
    if (typeof localStorage === 'undefined') return '';
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // ignore storage failures
  }
}

async function defaultTauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

export class UpdateService {
  readonly updateInfo$ = new BehaviorSubject<UpdateInfo | null>(null);
  readonly checking$ = new BehaviorSubject<boolean>(false);
  readonly lastError$ = new BehaviorSubject<string | null>(null);
  readonly dismissedVersion$ = new BehaviorSubject<string>(readStorage(DISMISSED_KEY));

  async checkForUpdates(options: CheckForUpdatesOptions = {}): Promise<UpdateInfo | null> {
    const manual = Boolean(options.manual);
    const force = Boolean(options.force);
    const invoker = options.invoker;
    const nowMs = options.nowMs ?? Date.now();

    if (!invoker && !projectManager.isTauri && typeof fetch !== 'function') {
      return null;
    }

    if (!manual && !force) {
      const lastTsRaw = Number(readStorage(LAST_CHECK_KEY));
      if (Number.isFinite(lastTsRaw) && lastTsRaw > 0 && nowMs - lastTsRaw < UPDATE_CHECK_INTERVAL_MS) {
        return this.updateInfo$.value;
      }
    }

    if (this.checking$.value) {
      return this.updateInfo$.value;
    }

    this.checking$.next(true);
    this.lastError$.next(null);

    try {
      const raw = invoker
        ? await invoker<UpdateInfo>('check_for_update')
        : projectManager.isTauri
          ? await defaultTauriInvoke<UpdateInfo>('check_for_update')
          : await defaultWebFetch(packageJson.version);
      const normalized: UpdateInfo = {
        currentVersion: String(raw?.currentVersion ?? ''),
        latestVersion: String(raw?.latestVersion ?? ''),
        hasUpdate: Boolean(raw?.hasUpdate),
        releaseUrl: sanitizeReleaseUrl(String(raw?.releaseUrl ?? DEFAULT_LATEST_RELEASE_URL)),
        releaseName: String(raw?.releaseName ?? ''),
        releaseNotes: String(raw?.releaseNotes ?? ''),
        publishedAt: String(raw?.publishedAt ?? '')
      };
      this.updateInfo$.next(normalized);
      writeStorage(LAST_CHECK_KEY, String(nowMs));
      return normalized;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (manual) {
        this.lastError$.next(msg || 'Could not check for updates.');
      }
      return null;
    } finally {
      this.checking$.next(false);
    }
  }

  dismissUpdate(version: string): void {
    const cleaned = version.trim();
    this.dismissedVersion$.next(cleaned);
    writeStorage(DISMISSED_KEY, cleaned);
  }

  hasVisibleUpdate(): boolean {
    const info = this.updateInfo$.value;
    if (!info || !info.hasUpdate || !info.latestVersion) return false;
    return info.latestVersion !== this.dismissedVersion$.value;
  }

  async openReleasePage(url?: string, invoker?: UpdateInvoker): Promise<void> {
    const safeUrl = sanitizeReleaseUrl(url ?? this.updateInfo$.value?.releaseUrl ?? DEFAULT_LATEST_RELEASE_URL);
    if (invoker || projectManager.isTauri) {
      try {
        const call = invoker ?? defaultTauriInvoke;
        await call('open_external_url', { url: safeUrl });
        return;
      } catch {
        // fall through to browser open if available
      }
    }
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(safeUrl, '_blank', 'noopener,noreferrer');
    }
  }
}

export const updateService = new UpdateService();
