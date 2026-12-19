import { isTauri } from './storage/runtime';

export type SaveFileData = string | Uint8Array | Blob;

function downloadInBrowser(filename: string, blob: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export async function saveFilePlatform(
  filename: string,
  data: SaveFileData,
  mime = 'application/octet-stream'
): Promise<boolean> {
  if (isTauri()) {
    try {
      const [{ save }, fs] = await Promise.all([
        import('@tauri-apps/plugin-dialog'),
        import('@tauri-apps/plugin-fs')
      ]);
      const target = await save({ defaultPath: filename });
      if (!target) return false;
      if (typeof data === 'string') {
        await fs.writeTextFile(target, data);
      } else if (data instanceof Blob) {
        await fs.writeFile(target, new Uint8Array(await data.arrayBuffer()));
      } else {
        await fs.writeFile(target, data);
      }
      return true;
    } catch (err) {
      console.error('Native save failed, falling back to browser download:', err);
    }
  }

  const blob =
    data instanceof Blob
      ? data
      : typeof data === 'string'
        ? new Blob([data], { type: mime })
        : new Blob([data as unknown as BlobPart], { type: mime });
  downloadInBrowser(filename, blob);
  return true;
}
