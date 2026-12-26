import type { VsCodeApi } from './bridge';

declare global {
  interface Window {
    __ASSETS__?: {
      vendorBase?: string;
      swaggerCssUri?: string;
    };
    __SPECTRE_BOOT__?: {
      theme?: 'light' | 'dark';
      mode?: 'preview' | 'git';
      cwd?: string;
      settings?: {
        tableStyle?: string;
        mermaidLightTheme?: string;
        mermaidDarkTheme?: string;
        mermaidFit?: string;
      };
    };
  }

  function acquireVsCodeApi(): VsCodeApi;
  function acquireVsCodeApi<TState>(): VsCodeApi<TState>;
}

export {};
