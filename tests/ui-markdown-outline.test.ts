// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceFile } from '../packages/core/types/workspace';
import type { MarkdownOutline, MarkdownOutlineItem } from '../packages/preview/viewers/markdown-outline.js';
import type { MarkdownViewer } from '../packages/preview/viewers/markdown-viewer.js';
import '../packages/preview/viewers/markdown-outline.js';
import '../packages/preview/viewers/markdown-viewer.js';

vi.mock('../packages/preview/rendering/diagram-processor.js', () => ({
  renderDiagrams: vi.fn().mockResolvedValue(undefined),
  applyDiagramFitMode: vi.fn(),
  getDiagramRenderKey: vi.fn(() => 'diagram-key')
}));

vi.mock('../packages/ui/hljs-core.js', () => ({
  highlightCodeBlock: vi.fn()
}));

const HEADINGS: MarkdownOutlineItem[] = [
  { id: 'intro', label: 'Introduction', level: 1 },
  { id: 'setup', label: 'Setup', level: 2 },
  { id: 'advanced', label: 'Advanced', level: 3 }
];

function installMatchMedia(matches: boolean): void {
  const mql = {
    matches,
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

function mdFile(content: string): WorkspaceFile {
  return { projectKey: 'test', path: 'docs/guide.md', content, type: 'file' };
}

async function mountOutline(props: Partial<Pick<MarkdownOutline, 'headings' | 'isOpen' | 'activeId'>> = {}): Promise<MarkdownOutline> {
  const el = document.createElement('markdown-outline') as MarkdownOutline;
  el.headings = props.headings ?? HEADINGS;
  el.isOpen = props.isOpen ?? true;
  el.activeId = props.activeId ?? '';
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

describe('markdown-outline panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    installMatchMedia(false);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders headings with indentation, active state, and filters through search', async () => {
    const el = await mountOutline({ activeId: 'setup' });
    const panel = el.shadowRoot!.querySelector<HTMLElement>('.markdown-outline-panel')!;
    expect(panel.classList.contains('open')).toBe(true);
    expect(panel.getAttribute('aria-hidden')).toBe('false');
    expect(panel.getAttribute('aria-label')).toBe('Document outline');

    const getItems = () =>
      Array.from(el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.outline-item'));
    expect(getItems().map((item) => item.textContent?.trim())).toEqual([
      'Introduction',
      'Setup',
      'Advanced'
    ]);
    expect(getItems()[0].style.paddingLeft).toBe('8px');
    expect(getItems()[1].style.paddingLeft).toBe('20px');
    expect(getItems()[2].style.paddingLeft).toBe('32px');
    expect(getItems()[1].classList.contains('active')).toBe(true);

    const input = el.shadowRoot!.querySelector<HTMLInputElement>('.panel-search input')!;
    input.value = 'adv';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    expect(getItems().map((item) => item.textContent?.trim())).toEqual(['Advanced']);

    input.value = 'missing';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    expect(getItems()).toHaveLength(0);
    expect(el.shadowRoot!.querySelector('.empty')?.textContent).toContain('No matching headings.');

    el.shadowRoot!.querySelector<HTMLButtonElement>('.search-clear')!.click();
    await el.updateComplete;
    expect(getItems()).toHaveLength(3);
  });

  it('emits heading-click and closes from close button, scrim, and Escape', async () => {
    const el = await mountOutline();
    const clicked: string[] = [];
    const changes: boolean[] = [];
    el.addEventListener('heading-click', (e) => clicked.push((e as CustomEvent).detail.id));
    el.addEventListener('outline-open-change', (e) =>
      changes.push((e as CustomEvent<{ open: boolean }>).detail.open)
    );

    const advanced = Array.from(el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.outline-item')).find(
      (item) => item.textContent?.includes('Advanced')
    )!;
    advanced.click();
    expect(clicked).toEqual(['advanced']);

    el.shadowRoot!.querySelector<HTMLButtonElement>('.panel-close')!.click();
    await el.updateComplete;
    expect(el.isOpen).toBe(false);
    expect(changes).toEqual([false]);

    el.isOpen = true;
    await el.updateComplete;
    el.shadowRoot!.querySelector<HTMLElement>('.markdown-outline-scrim')!.click();
    await el.updateComplete;
    expect(el.isOpen).toBe(false);
    expect(changes).toEqual([false, false]);

    el.isOpen = true;
    await el.updateComplete;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await el.updateComplete;
    expect(el.isOpen).toBe(false);
    expect(changes).toEqual([false, false, false]);
  });

  it('closes the outline on phones after selecting a heading', async () => {
    installMatchMedia(true);
    const el = await mountOutline();
    const clicked: string[] = [];
    el.addEventListener('heading-click', (e) => clicked.push((e as CustomEvent).detail.id));
    el.shadowRoot!.querySelector<HTMLButtonElement>('.outline-item')!.click();
    expect(clicked).toEqual(['intro']);
    expect(el.isOpen).toBe(false);
  });

  it('shows an empty state when the document has no headings', async () => {
    const el = await mountOutline({ headings: [] });
    expect(el.shadowRoot!.querySelector('.empty')?.textContent).toContain(
      'No headings in this document.'
    );
  });
});

describe('markdown-viewer outline integration', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    installMatchMedia(false);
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

  it('builds an outline from rendered headings and scrolls to the selected heading', async () => {
    const active = mdFile('# Intro\n\n## Details\n\n### Deep\n\n## End\n');
    const el = document.createElement('markdown-viewer') as MarkdownViewer;
    el.activeFile = active;
    el.files = [active];
    el.theme = 'light';
    el.outlineOpen = true;
    document.body.appendChild(el);
    await vi.waitFor(() => {
      expect(el.querySelectorAll('.markdown-preview h1').length).toBe(1);
    });

    const outline = el.querySelector<MarkdownOutline>('markdown-outline')!;
    expect(outline).not.toBeNull();
    await vi.waitFor(() => expect(outline.headings.length).toBe(4));
    expect(outline.headings.map((item) => [item.level, item.label])).toEqual([
      [1, 'Intro'],
      [2, 'Details'],
      [3, 'Deep'],
      [2, 'End']
    ]);
    expect(outline.isOpen).toBe(true);
    await outline.updateComplete;

    const host = el.querySelector<HTMLElement>('.markdown-viewer-host')!;
    host.scrollTop = 100;
    host.scrollTo = vi.fn();
    vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({
      top: 20,
      bottom: 600,
      left: 0,
      right: 400,
      width: 400,
      height: 580,
      x: 0,
      y: 20,
      toJSON: () => ({})
    });
    const deepEl = el.querySelector<HTMLElement>('.markdown-preview h3')!;
    vi.spyOn(deepEl, 'getBoundingClientRect').mockReturnValue({
      top: 260,
      bottom: 280,
      left: 0,
      right: 200,
      width: 200,
      height: 20,
      x: 0,
      y: 260,
      toJSON: () => ({})
    });
    const deepItem = Array.from(
      outline.shadowRoot!.querySelectorAll<HTMLButtonElement>('.outline-item')
    ).find((item) => item.textContent?.includes('Deep'))!;
    deepItem.click();
    expect(host.scrollTo).toHaveBeenCalledWith({ top: 328, behavior: 'smooth' });
    await el.updateComplete;
    await outline.updateComplete;
    expect(
      Array.from(outline.shadowRoot!.querySelectorAll<HTMLButtonElement>('.outline-item.active')).map(
        (item) => item.textContent?.trim()
      )
    ).toEqual(['Deep']);

    el.outlineOpen = false;
    await el.updateComplete;
    await outline.updateComplete;
    expect(outline.isOpen).toBe(false);
  });

  it('clears the outline when no document is active', async () => {
    const el = document.createElement('markdown-viewer') as MarkdownViewer;
    document.body.appendChild(el);
    await el.updateComplete;
    const outline = el.querySelector<MarkdownOutline>('markdown-outline')!;
    expect(outline.headings).toEqual([]);
    expect(outline.isOpen).toBe(false);
  });
});
