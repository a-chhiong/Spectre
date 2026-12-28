import * as vscode from 'vscode';

export const VSCODE_UPDATE_INTERVAL_MS = 12 * 60 * 60 * 1000;
export const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/a-chhiong/Spectre/releases/latest';
const ALLOWED_RELEASE_URL_PREFIX = 'https://github.com/a-chhiong/Spectre/releases';
export const DEFAULT_LATEST_RELEASE_URL = `${ALLOWED_RELEASE_URL_PREFIX}/latest`;

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
}

function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(cleaned);
  if (!match) return null;
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
    prerelease: match[4] ?? ''
  };
}

function compareSemver(current: string, latest: string): number {
  const a = parseSemver(current);
  const b = parseSemver(latest);
  if (!a || !b) return 0;
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.prerelease === b.prerelease) return 0;
  if (!a.prerelease && b.prerelease) return 1;
  if (a.prerelease && !b.prerelease) return -1;
  const aParts = a.prerelease.split('.');
  const bParts = b.prerelease.split('.');
  const len = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < len; i++) {
    const ap = aParts[i];
    const bp = bParts[i];
    if (ap === undefined) return -1;
    if (bp === undefined) return 1;
    const aNum = /^\d+$/.test(ap);
    const bNum = /^\d+$/.test(bp);
    if (aNum && bNum) {
      const diff = Number.parseInt(ap, 10) - Number.parseInt(bp, 10);
      if (diff !== 0) return diff;
    } else if (aNum !== bNum) {
      return aNum ? -1 : 1;
    } else if (ap !== bp) {
      return ap < bp ? -1 : 1;
    }
  }
  return 0;
}

function isNewerVersion(current: string, latest: string): boolean {
  return compareSemver(current, latest) < 0;
}

function sanitizeReleaseUrl(url: string): string {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (
    !trimmed ||
    !trimmed.startsWith(ALLOWED_RELEASE_URL_PREFIX) ||
    /[\s\u0000-\u001f\u007f&|;`$"'<>]/.test(trimmed)
  ) {
    return DEFAULT_LATEST_RELEASE_URL;
  }
  return trimmed;
}
const UPDATE_FETCH_TIMEOUT_MS = 8000;
const STATE_LAST_CHECK_KEY = 'spectre.update.lastCheckTs';
const STATE_DISMISSED_KEY = 'spectre.update.dismissedVersion';
const RELOAD_TIMER_DELAY_MS = 2500;

export interface ReleaseInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
}

export interface UpdateNoticeOptions {
  currentVersion?: string;
  now?: () => number;
  fetcher?: typeof fetch;
  intervalMs?: number;
  startupDelayMs?: number;
}

function cleanVersion(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/^[vV]/, '');
}

export function parseReleasePayload(currentVersion: string, payload: unknown): ReleaseInfo {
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

export async function fetchLatestRelease(
  currentVersion: string,
  fetcher: typeof fetch = fetch,
  timeoutMs: number = UPDATE_FETCH_TIMEOUT_MS
): Promise<ReleaseInfo> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetcher(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller?.signal
    });
    if (!response.ok) {
      throw new Error(`GitHub Releases check failed (HTTP ${response.status}).`);
    }
    return parseReleasePayload(currentVersion, await response.json());
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class UpdateNotice implements vscode.Disposable {
  private readonly state: vscode.Memento;
  private readonly currentVersion: string;
  private readonly now: () => number;
  private readonly fetcher: typeof fetch;
  private readonly intervalMs: number;
  private readonly startupDelayMs: number;
  private statusBarItem: vscode.StatusBarItem | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private info: ReleaseInfo | null = null;
  private dismissedVersion = '';
  private checking = false;
  private disposed = false;

  constructor(context: vscode.ExtensionContext, options: UpdateNoticeOptions = {}) {
    this.state = context.globalState;
    const manifestVersion = (
      context.extension?.packageJSON as { version?: string } | undefined
    )?.version;
    this.currentVersion = options.currentVersion ?? String(manifestVersion ?? '0.0.0');
    this.now = options.now ?? (() => Date.now());
    this.fetcher = options.fetcher ?? fetch;
    this.intervalMs = options.intervalMs ?? VSCODE_UPDATE_INTERVAL_MS;
    this.startupDelayMs = options.startupDelayMs ?? RELOAD_TIMER_DELAY_MS;
    this.dismissedVersion = String(this.state.get<string>(STATE_DISMISSED_KEY, '') ?? '');
  }

  start(): void {
    if (this.disposed) return;
    this.createStatusBarItem();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.check({ manual: false });
    }, this.startupDelayMs);
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.statusBarItem?.dispose();
    this.statusBarItem = null;
  }

  private createStatusBarItem(): void {
    if (this.statusBarItem || typeof vscode.window.createStatusBarItem !== 'function') return;
    this.statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 94);
    this.statusBarItem.name = 'Spectre Update';
    this.statusBarItem.command = 'spectre.openReleasePage';
    this.statusBarItem.hide();
  }

  private isVisibleUpdate(info: ReleaseInfo | null): boolean {
    return Boolean(
      info &&
        info.hasUpdate &&
        info.latestVersion &&
        info.latestVersion !== this.dismissedVersion
    );
  }

  private updateStatusBar(): void {
    const item = this.statusBarItem;
    if (!item) return;
    const info = this.info;
    if (info && this.isVisibleUpdate(info)) {
      item.text = `$(cloud-download) Spectre v${info.latestVersion}`;
      item.tooltip = `Spectre v${info.latestVersion} available — open release page`;
      item.show();
    } else {
      item.hide();
    }
  }

  private async notify(info: ReleaseInfo): Promise<void> {
    const choice = await vscode.window.showInformationMessage(
      `Spectre v${info.latestVersion} is available.`,
      'View Release',
      'Dismiss'
    );
    if (choice === 'View Release') {
      await this.openReleasePage(info.releaseUrl);
    } else if (choice === 'Dismiss') {
      await this.dismiss(info.latestVersion);
    }
  }

  private async dismiss(version: string): Promise<void> {
    this.dismissedVersion = version;
    await this.state.update(STATE_DISMISSED_KEY, version);
    this.updateStatusBar();
  }

  async check(options: { manual?: boolean } = {}): Promise<ReleaseInfo | null> {
    const manual = Boolean(options.manual);
    if (this.checking) return this.info;
    const nowMs = this.now();
    if (!manual) {
      const lastTs = Number(this.state.get<number>(STATE_LAST_CHECK_KEY, 0) ?? 0);
      if (Number.isFinite(lastTs) && lastTs > 0 && nowMs - lastTs < this.intervalMs) {
        return this.info;
      }
    }

    this.checking = true;
    try {
      const info = await fetchLatestRelease(this.currentVersion, this.fetcher);
      this.info = info;
      await this.state.update(STATE_LAST_CHECK_KEY, nowMs);
      this.updateStatusBar();
      if (this.isVisibleUpdate(info) || (manual && info.hasUpdate)) {
        void this.notify(info);
      } else if (manual) {
        void vscode.window.showInformationMessage(
          `Spectre is up to date (v${this.currentVersion}).`
        );
      }
      return info;
    } catch (err) {
      if (manual) {
        const msg = err instanceof Error ? err.message : String(err);
        void vscode.window.showErrorMessage(`Spectre update check failed: ${msg}`);
      }
      return null;
    } finally {
      this.checking = false;
    }
  }

  hasVisibleUpdate(): boolean {
    return this.isVisibleUpdate(this.info);
  }

  getUpdateInfo(): ReleaseInfo | null {
    return this.info;
  }

  async openReleasePage(url?: string): Promise<void> {
    const safeUrl = sanitizeReleaseUrl(
      url ?? this.info?.releaseUrl ?? DEFAULT_LATEST_RELEASE_URL
    );
    await vscode.env.openExternal(vscode.Uri.parse(safeUrl));
  }
}
