import { requestHost } from '../bridge';

export type SaveFileData = string | Uint8Array | Blob;

export interface SaveFileOptions {
  defaultPath?: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x2000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function saveFilePlatform(
  filename: string,
  data: SaveFileData,
  mime = 'application/octet-stream',
  _options: SaveFileOptions = {}
): Promise<boolean> {
  try {
    let payloadData: string;
    let encoding: 'utf8' | 'base64';
    if (typeof data === 'string') {
      payloadData = data;
      encoding = 'utf8';
    } else if (typeof Blob !== 'undefined' && data instanceof Blob) {
      payloadData = bytesToBase64(new Uint8Array(await data.arrayBuffer()));
      encoding = 'base64';
    } else {
      payloadData = bytesToBase64(data as Uint8Array);
      encoding = 'base64';
    }
    const response = await requestHost('save-export', {
      filename,
      data: payloadData,
      encoding,
      mime
    });
    return response.ok !== false;
  } catch (err) {
    console.error('[Spectre] Failed to save exported file via VS Code host:', err);
    return false;
  }
}
