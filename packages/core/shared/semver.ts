export const ALLOWED_RELEASE_URL_PREFIX = 'https://github.com/a-chhiong/Spectre/releases';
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

/**
 * Compares two semver strings (with optional leading `v`).
 * Returns `< 0` when `current < latest`, `0` when equal, and `> 0` when `current > latest`.
 * Stable releases sort above prereleases of the same core version (e.g. `0.3.1 > 0.3.1-rc.1`).
 */
export function compareSemver(current: string, latest: string): number {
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

export function isNewerVersion(current: string, latest: string): boolean {
  return compareSemver(current, latest) < 0;
}

export function sanitizeReleaseUrl(url: string): string {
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
