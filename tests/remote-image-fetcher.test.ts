import { describe, expect, it, vi } from 'vitest';
import {
  fetchRemoteImages,
  isBlockedRemoteHost,
  isRemoteImageSource,
} from '../packages/workspace/src/services/remote-image-fetcher';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_DATA_URI = `data:image/png;base64,${btoa(
  String.fromCharCode(...PNG_BYTES)
)}`;

function imageResponse(
  bytes: Uint8Array = PNG_BYTES,
  contentType = 'image/png',
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(bytes as unknown as BodyInit, {
    status: 200,
    headers: { 'content-type': contentType, ...extraHeaders },
  });
}

describe('isRemoteImageSource', () => {
  it('accepts http and https only', () => {
    expect(isRemoteImageSource('https://example.com/a.png')).toBe(true);
    expect(isRemoteImageSource('http://example.com/a.png')).toBe(true);
    expect(isRemoteImageSource('file:///a.png')).toBe(false);
    expect(isRemoteImageSource('img/a.png')).toBe(false);
    expect(isRemoteImageSource('data:image/png;base64,AAAA')).toBe(false);
  });
});

describe('isBlockedRemoteHost', () => {
  it('blocks loopback, private, link-local, and internal hosts', () => {
    for (const host of [
      'localhost',
      'app.localhost',
      'foo.local',
      'metadata.google.internal',
      '127.0.0.1',
      '10.1.2.3',
      '192.168.0.5',
      '172.16.4.4',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '[::1]',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
    ]) {
      expect(isBlockedRemoteHost(host), host).toBe(true);
    }
  });

  it('allows public hosts', () => {
    for (const host of ['example.com', 'cdn.jsdelivr.net', '8.8.8.8']) {
      expect(isBlockedRemoteHost(host), host).toBe(false);
    }
  });
});

describe('fetchRemoteImages', () => {
  it('downloads an image and returns a data URI', async () => {
    const results = await fetchRemoteImages(['https://example.com/a.png'], {
      fetchImpl: async () => imageResponse(),
    });

    expect(results.get('https://example.com/a.png')).toEqual({ dataUri: PNG_DATA_URI });
  });

  it('deduplicates repeated sources', async () => {
    const fetchImpl = vi.fn(async () => imageResponse());
    await fetchRemoteImages(
      ['https://example.com/a.png', 'https://example.com/a.png'],
      { fetchImpl }
    );

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('skips non-image content types', async () => {
    const results = await fetchRemoteImages(['https://example.com/a.html'], {
      fetchImpl: async () => imageResponse(new TextEncoder().encode('<html>'), 'text/html'),
    });

    expect(results.get('https://example.com/a.html')?.warning).toContain(
      'unsupported content type'
    );
  });

  it('skips failed responses', async () => {
    const results = await fetchRemoteImages(['https://example.com/missing.png'], {
      fetchImpl: async () => new Response('nope', { status: 404 }),
    });

    expect(results.get('https://example.com/missing.png')?.warning).toContain('HTTP 404');
  });

  it('enforces the declared and actual per-image limits', async () => {
    const declared = await fetchRemoteImages(['https://example.com/big.png'], {
      fetchImpl: async () =>
        imageResponse(PNG_BYTES, 'image/png', { 'content-length': '999' }),
      maxImageBytes: 10,
    });
    expect(declared.get('https://example.com/big.png')?.warning).toContain(
      'per-image limit'
    );

    const actual = await fetchRemoteImages(['https://example.com/big.png'], {
      fetchImpl: async () => imageResponse(),
      maxImageBytes: 4,
    });
    expect(actual.get('https://example.com/big.png')?.warning).toContain(
      'per-image limit'
    );
  });

  it('enforces the total embedding budget', async () => {
    const results = await fetchRemoteImages(
      ['https://example.com/a.png', 'https://example.com/b.png'],
      {
        fetchImpl: async () => imageResponse(),
        maxTotalBytes: 10,
      }
    );

    const values = [...results.values()];
    expect(values.filter((value) => value.dataUri !== undefined)).toHaveLength(1);
    expect(
      values.some((value) => value.warning?.includes('total embedding budget'))
    ).toBe(true);
  });

  it('refuses private hosts without making a request', async () => {
    const fetchImpl = vi.fn(async () => imageResponse());
    const results = await fetchRemoteImages(['http://127.0.0.1:4096/secret.png'], {
      fetchImpl,
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(results.get('http://127.0.0.1:4096/secret.png')?.warning).toContain(
      'private or local hosts'
    );
  });

  it('refuses URLs with credentials', async () => {
    const fetchImpl = vi.fn(async () => imageResponse());
    const results = await fetchRemoteImages(['https://user:pass@example.com/a.png'], {
      fetchImpl,
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(results.get('https://user:pass@example.com/a.png')?.warning).toContain(
      'unsupported remote image URL'
    );
  });

  it('refuses redirects to private hosts', async () => {
    const response = imageResponse();
    Object.defineProperty(response, 'url', {
      value: 'http://169.254.169.254/latest/meta-data/',
    });
    const results = await fetchRemoteImages(['https://example.com/a.png'], {
      fetchImpl: async () => response,
    });

    expect(results.get('https://example.com/a.png')?.warning).toContain(
      'redirected to a private or local host'
    );
  });

  it('caps the number of remote images', async () => {
    const sources = Array.from({ length: 101 }, (_, i) => `https://example.com/${i}.png`);
    const fetchImpl = vi.fn(async () => imageResponse());
    const results = await fetchRemoteImages(sources, { fetchImpl });

    expect(fetchImpl).toHaveBeenCalledTimes(100);
    expect(results.get(sources[100]!)?.warning).toContain('more than 100 remote images');
  });
});
