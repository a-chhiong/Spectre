/**
 * Small browser/Node-safe helpers for moving raster image bytes between
 * disk, IndexedDB and bundled `data:` URLs.
 */
const RASTER_IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon'
};

export function getRasterImageMimeType(filePath: string): string | null {
  const dot = filePath.lastIndexOf('.');
  if (dot === -1) return null;
  return RASTER_IMAGE_MIME_BY_EXTENSION[filePath.slice(dot).toLowerCase()] ?? null;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x2000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToDataUrl(mime: string, bytes: Uint8Array): string {
  return `data:${mime};base64,${bytesToBase64(bytes)}`;
}

export function parseBase64DataUrl(
  value: string
): { mime: string; base64: string; bytes: Uint8Array } | null {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/i.exec(value.trim());
  if (!match) return null;
  try {
    const base64 = match[2].replace(/\s+/g, '');
    return {
      mime: match[1].toLowerCase(),
      base64,
      bytes: base64ToBytes(base64)
    };
  } catch {
    return null;
  }
}
