/**
 * Detect whether Spectre is running inside a Tauri v2 native webview.
 */
export const isTauri = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
