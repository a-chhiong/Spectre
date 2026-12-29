// @vitest-environment jsdom
/// <reference path="../apps/vscode/src/webview/global.d.ts" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../packages/preview/rendering/diagram-processor.js', () => ({
  renderDiagrams: vi.fn().mockResolvedValue(undefined),
  applyDiagramFitMode: vi.fn(),
  getDiagramRenderKey: vi.fn(() => 'diagram-key')
}));

vi.mock('../packages/ui/hljs-core.js', () => ({
  highlightCodeBlock: vi.fn()
}));

import '../apps/vscode/src/webview/spectre-preview-app';
import type { SpectrePreviewApp } from '../apps/vscode/src/webview/spectre-preview-app';
import type { MarkdownViewer } from '../packages/preview/viewers/markdown-viewer';
import type { DbmlViewer } from '../packages/preview/viewers/dbml-viewer';
import type { MarkdownOutline } from '../packages/preview/viewers/markdown-outline';
import type { ToolBar } from '../packages/ui/tool-bar';

function installMatchMedia(): void {
  const mql = {
    matches: false,
    media: '(max-width: 720px)',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => true)
  } as unknown as MediaQueryList;
  const matchMedia = vi.fn(() => mql);
  vi.stubGlobal('matchMedia', matchMedia);
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
}

async function mountApp(): Promise<SpectrePreviewApp> {
  const app = document.createElement('spectre-preview-app') as SpectrePreviewApp;
  document.body.appendChild(app);
  await app.updateComplete;
  return app;
}

async function applyMarkdown(app: SpectrePreviewApp, path = 'docs/guide.md', content = '# Intro\n\n## Setup\n'): Promise<void> {
  app.applyActiveMessage({
    type: 'active',
    theme: 'light',
    activeFile: { path, content },
    settings: {}
  });
  await app.updateComplete;
}

describe('VS Code preview app outline parity', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    installMatchMedia();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('toggles and closes the Markdown document outline from the toolbar', async () => {
    const app = await mountApp();
    await applyMarkdown(app);

    const toolbar = app.querySelector('tool-bar') as ToolBar;
    await toolbar.updateComplete;
    const outlineBtn = toolbar.shadowRoot!.querySelector<HTMLButtonElement>(
      'button[aria-label="Document outline"]'
    )!;
    expect(outlineBtn).not.toBeNull();
    expect(toolbar.outlineOpen).toBe(false);

    outlineBtn.click();
    await app.updateComplete;
    await toolbar.updateComplete;
    expect(toolbar.outlineOpen).toBe(true);
    expect(outlineBtn.getAttribute('aria-expanded')).toBe('true');

    const viewer = app.querySelector('markdown-viewer') as MarkdownViewer;
    await viewer.updateComplete;
    expect(viewer.outlineOpen).toBe(true);
    const outline = viewer.querySelector('markdown-outline') as MarkdownOutline;
    await vi.waitFor(() => expect(outline.headings.length).toBe(2));
    expect(outline.isOpen).toBe(true);

    outline.shadowRoot!.querySelector<HTMLButtonElement>('.panel-close')!.click();
    await app.updateComplete;
    await toolbar.updateComplete;
    expect(toolbar.outlineOpen).toBe(false);
    expect(viewer.outlineOpen).toBe(false);

    // Switching documents resets the outline state.
    outlineBtn.click();
    await app.updateComplete;
    expect(toolbar.outlineOpen).toBe(true);
    app.applyActiveMessage({
      type: 'active',
      theme: 'light',
      activeFile: { path: 'docs/other.md', content: '# Other\n' },
      settings: {}
    });
    await app.updateComplete;
    await toolbar.updateComplete;
    expect(toolbar.outlineOpen).toBe(false);
  });

  it('scrolls same-document Markdown anchors inside the webview', async () => {
    const app = await mountApp();
    await applyMarkdown(app, 'docs/guide.md', '# Intro\n\n[TOC]\n\n## Setup\n');
    await vi.waitFor(() => expect(app.querySelector('.md-toc a')).not.toBeNull());
    const target = app.querySelector<HTMLElement>('.markdown-preview h2')!;
    const scrollIntoView = vi.fn();
    target.scrollIntoView = scrollIntoView;
    const link = Array.from(app.querySelectorAll<HTMLAnchorElement>('.md-toc a')).find(
      (a) => a.getAttribute('href') === '#setup'
    )!;
    expect(link).toBeDefined();
    expect(target.id).toBe('setup');
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await app.updateComplete;
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
  });

  it('wires the DBML table outline and clears it when switching to ERD view', async () => {
    const app = await mountApp();
    const dbml = 'Table users {\n  id int [pk]\n}\n';
    app.applyActiveMessage({
      type: 'active',
      theme: 'light',
      activeFile: { path: 'schema.dbml', content: dbml },
      settings: {}
    });
    app.applyWorkspaceMessage({
      files: [{ projectKey: 'workspace', path: 'schema.dbml', content: dbml, type: 'file' }],
      truncated: false
    });
    await app.updateComplete;
    const toolbar = app.querySelector('tool-bar') as ToolBar;
    await toolbar.updateComplete;

    const outlineBtn = toolbar.shadowRoot!.querySelector<HTMLButtonElement>(
      'button[aria-label="Table outline"]'
    )!;
    expect(outlineBtn).not.toBeNull();
    outlineBtn.click();
    await app.updateComplete;
    await toolbar.updateComplete;
    expect(toolbar.outlineOpen).toBe(true);

    const viewer = app.querySelector('dbml-viewer') as DbmlViewer;
    await viewer.updateComplete;
    expect(viewer.outlineOpen).toBe(true);

    const erdBtn = toolbar.shadowRoot!.querySelector<HTMLButtonElement>(
      'button[aria-label="ERD diagram view"]'
    )!;
    erdBtn.click();
    await app.updateComplete;
    await toolbar.updateComplete;
    expect(app.viewMode).toBe('diagram');
    expect(toolbar.outlineOpen).toBe(false);
    expect(viewer.outlineOpen).toBe(false);
  });
});
