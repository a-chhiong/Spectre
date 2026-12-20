/**
 * Browser-compatible remote image fetcher for offline HTML export.
 *
 * Mirrors Markdown Preview Kit's `remoteImageFetcher.ts` safety policy:
 * - only http(s) URLs without embedded credentials
 * - blocks loopback, private, link-local, and internal hosts
 * - allowlists raster/SVG image content types
 * - enforces per-image and total byte budgets, count, timeout, and concurrency caps
 */

export interface ExportImageResolution {
  /** `data:` URI to embed, or `undefined` to keep the original source. */
  readonly dataUri?: string;
  /** Why the image could not be embedded. Surfaced to the user after export. */
  readonly warning?: string;
}

export interface RemoteImageFetchOptions {
  /** Per-image limit. Defaults to 10 MiB. */
  readonly maxImageBytes?: number;
  /** Total embedded-image budget. Defaults to 25 MiB. */
  readonly maxTotalBytes?: number;
  /** Per-request timeout. Defaults to 15 seconds. */
  readonly timeoutMs?: number;
  /** Aborts all pending requests when the export is cancelled. */
  readonly signal?: AbortSignal;
  /** Test seam. */
  readonly fetchImpl?: typeof fetch;
}

const DEFAULT_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_BYTES = 25 * 1024 * 1024;
export const DEFAULT_REMOTE_IMAGE_TIMEOUT_MS = 15_000;
export const MAX_REMOTE_IMAGES = 100;
export const MAX_REMOTE_IMAGE_CONCURRENCY = 4;

export const ALLOWED_REMOTE_IMAGE_CONTENT_TYPES: ReadonlyMap<string, string> = new Map([
  ['image/png', 'image/png'],
  ['image/jpeg', 'image/jpeg'],
  ['image/jpg', 'image/jpeg'],
  ['image/gif', 'image/gif'],
  ['image/webp', 'image/webp'],
  ['image/svg+xml', 'image/svg+xml'],
  ['image/avif', 'image/avif'],
  ['image/bmp', 'image/bmp'],
]);

export function isRemoteImageSource(src: string): boolean {
  return /^https?:\/\//i.test(src);
}

function isBlockedIpv4(octets: readonly number[]): boolean {
  const [first = 0, second = 0, third = 0] = octets;
  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 192 && second === 0 && third === 0) ||
    (first === 192 && second === 0 && third === 2) ||
    (first === 198 && (second === 18 || second === 19)) ||
    (first === 198 && second === 51 && third === 100) ||
    (first === 203 && second === 0 && third === 113) ||
    first >= 224
  );
}

function parseIpv4(host: string): number[] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return null;
  const octets = match.slice(1, 5).map(Number);
  if (octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
    return null;
  }
  return octets;
}

/**
 * Blocks loopback, private, and link-local hosts so a document cannot use the
 * exporter to probe the local network. This is a best-effort guard; it cannot
 * defeat DNS rebinding.
 */
export function isBlockedRemoteHost(hostname: string): boolean {
  const host = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (!host) return true;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.home.arpa')
  ) {
    return true;
  }

  if (host.includes(':')) {
    if (host === '::' || host === '::1' || /^0*(?::0*){7}1$/.test(host)) {
      return true;
    }
    // IPv4-mapped IPv6: ::ffff:127.0.0.1 or ::ffff:7f00:1
    const mapped = /^::ffff:(.+)$/i.exec(host);
    if (mapped) {
      const tail = mapped[1] || '';
      const dotted = parseIpv4(tail);
      if (dotted) return isBlockedIpv4(dotted);
      const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(tail);
      if (hex) {
        const high = parseInt(hex[1] || '0', 16);
        const low = parseInt(hex[2] || '0', 16);
        return isBlockedIpv4([
          (high >> 8) & 0xff,
          high & 0xff,
          (low >> 8) & 0xff,
          low & 0xff,
        ]);
      }
    }
    // IPv6 unique-local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8).
    if (
      /^f[cd]/.test(host) ||
      /^fe[89ab]/.test(host) ||
      host.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }

  const ipv4 = parseIpv4(host);
  if (ipv4) {
    return isBlockedIpv4(ipv4);
  }
  return false;
}

function formatBytes(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MiB`
    : `${Math.max(1, Math.ceil(bytes / 1024))} KiB`;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

/**
 * Downloads remote Markdown images and returns `data:` URIs keyed by their
 * original source, so an exported HTML file can embed them instead of linking
 * to the network.
 */
export async function fetchRemoteImages(
  sources: readonly string[],
  options: RemoteImageFetchOptions = {}
): Promise<Map<string, ExportImageResolution>> {
  const maxImageBytes = options.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES;
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REMOTE_IMAGE_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;

  const unique = [...new Set(sources)];
  const results = new Map<string, ExportImageResolution>();
  let totalBytes = 0;

  const fetchOne = async (src: string): Promise<void> => {
    let url: URL;
    try {
      url = new URL(src);
    } catch {
      results.set(src, { warning: `Skipped "${src}": invalid URL.` });
      return;
    }

    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      url.username !== '' ||
      url.password !== ''
    ) {
      results.set(src, { warning: `Skipped "${src}": unsupported remote image URL.` });
      return;
    }
    if (isBlockedRemoteHost(url.hostname)) {
      results.set(src, { warning: `Skipped "${src}": private or local hosts are not fetched.` });
      return;
    }

    const controller = new AbortController();
    const abortFromParent = (): void => controller.abort();
    if (options.signal?.aborted) {
      controller.abort();
    } else {
      options.signal?.addEventListener('abort', abortFromParent, { once: true });
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(src, {
        redirect: 'follow',
        credentials: 'omit',
        signal: controller.signal,
        headers: { accept: 'image/*' },
      });

      if (!response.ok) {
        results.set(src, {
          warning: `Skipped "${src}": the server returned HTTP ${response.status}.`,
        });
        return;
      }

      if (response.url) {
        const finalUrl = new URL(response.url);
        if (
          (finalUrl.protocol !== 'http:' && finalUrl.protocol !== 'https:') ||
          isBlockedRemoteHost(finalUrl.hostname)
        ) {
          results.set(src, {
            warning: `Skipped "${src}": redirected to a private or local host.`,
          });
          return;
        }
      }

      const contentType =
        (response.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
      const mime = ALLOWED_REMOTE_IMAGE_CONTENT_TYPES.get(contentType);
      if (!mime) {
        results.set(src, {
          warning: `Skipped "${src}": unsupported content type "${contentType || 'unknown'}".`,
        });
        return;
      }

      const declared = Number(response.headers.get('content-length') ?? Number.NaN);
      if (Number.isFinite(declared) && declared > maxImageBytes) {
        results.set(src, {
          warning: `Skipped "${src}": ${formatBytes(declared)} exceeds the ${formatBytes(maxImageBytes)} per-image limit.`,
        });
        return;
      }

      const data = new Uint8Array(await response.arrayBuffer());
      if (data.byteLength > maxImageBytes) {
        results.set(src, {
          warning: `Skipped "${src}": ${formatBytes(data.byteLength)} exceeds the ${formatBytes(maxImageBytes)} per-image limit.`,
        });
        return;
      }
      if (totalBytes + data.byteLength > maxTotalBytes) {
        results.set(src, {
          warning: `Skipped "${src}": the ${formatBytes(maxTotalBytes)} total embedding budget was reached.`,
        });
        return;
      }

      totalBytes += data.byteLength;
      results.set(src, { dataUri: `data:${mime};base64,${bytesToBase64(data)}` });
    } catch (err) {
      const reason = options.signal?.aborted
        ? 'the export was cancelled'
        : err instanceof Error
          ? err.message
          : String(err);
      results.set(src, { warning: `Skipped "${src}": ${reason}.` });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', abortFromParent);
    }
  };

  const queue = unique.slice(0, MAX_REMOTE_IMAGES);
  for (const skipped of unique.slice(MAX_REMOTE_IMAGES)) {
    results.set(skipped, {
      warning: `Skipped "${skipped}": more than ${MAX_REMOTE_IMAGES} remote images.`,
    });
  }

  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < queue.length) {
      const src = queue[next];
      next += 1;
      if (src) {
        await fetchOne(src);
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(MAX_REMOTE_IMAGE_CONCURRENCY, queue.length) }, worker)
  );

  return results;
}
