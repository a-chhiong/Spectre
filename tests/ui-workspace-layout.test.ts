// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkspaceLayout } from '../apps/web/src/layout/workspace-layout.js';
import '../apps/web/src/layout/workspace-layout.js';

function setViewportWidth(width: number): void {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width
  });
}

function installMatchMedia(initialMatches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mql = {
    matches: initialMatches,
    media: '(max-width: 1023px)',
    onchange: null,
    addEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.add(listener);
    }),
    removeEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    }),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => true)
  } as unknown as MediaQueryList;
  const matchMedia = vi.fn(() => mql);
  vi.stubGlobal('matchMedia', matchMedia);
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
  return { mql, listeners, matchMedia };
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({})
  } as DOMRect;
}

function pointerEvent(type: string, init: { clientX?: number; clientY?: number; button?: number } = {}): MouseEvent {
  return new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    button: init.button ?? 0
  });
}

async function createLayout(): Promise<WorkspaceLayout> {
  const el = document.createElement('workspace-layout') as WorkspaceLayout;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

describe('workspace-layout', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setViewportWidth(1280);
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

  it('hydrates widths and split ratio from localStorage with clamping', async () => {
    localStorage.setItem('spectre_explorer_width', '999');
    localStorage.setItem('spectre_split_ratio', '0.99');
    const el = await createLayout();
    expect(el.treeWidth).toBe(450);
    expect(el.editorWidthPercent).toBeCloseTo(90);
    expect(el.previewWidthPercent).toBeCloseTo(10);
    expect(el.previewHeightPercent).toBe(50);
    expect(el.editorHeightPercent).toBe(50);
  });

  it('uses safe defaults for missing or invalid storage values', async () => {
    localStorage.setItem('spectre_explorer_width', 'not-a-number');
    localStorage.setItem('spectre_split_ratio', '0.01');
    const el = await createLayout();
    expect(el.treeWidth).toBe(236);
    expect(el.editorWidthPercent).toBeCloseTo(10);
    expect(el.previewWidthPercent).toBeCloseTo(90);
  });

  it('falls back to defaults when localStorage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const el = await createLayout();
    expect(el.treeWidth).toBe(236);
    expect(el.editorWidthPercent).toBeCloseTo(46);
  });

  it('applies desktop grid columns and updates them as panels toggle', async () => {
    const el = await createLayout();
    await el.updateComplete;
    expect(el.classList.contains('layout-vertical')).toBe(false);
    expect(el.style.gridTemplateColumns).toBe('236px 1px 46fr 1px 54fr');

    el.treeVisible = false;
    await el.updateComplete;
    expect(el.style.gridTemplateColumns).toBe('0px 0px 46fr 1px 54fr');

    el.previewVisible = false;
    await el.updateComplete;
    expect(el.style.gridTemplateColumns).toBe('0px 0px 1fr 0px 0px');

    el.treeVisible = true;
    el.previewVisible = true;
    el.editorVisible = false;
    await el.updateComplete;
    expect(el.style.gridTemplateColumns).toBe('236px 1px 0px 0px 1fr');

    el.treeVisible = false;
    el.editorVisible = true;
    await el.updateComplete;
    expect(el.style.gridTemplateColumns).toBe('0px 0px 46fr 1px 54fr');
  });

  it('uses full-width tree when only the tree is visible', async () => {
    const el = await createLayout();
    el.editorVisible = false;
    el.previewVisible = false;
    await el.updateComplete;
    expect(el.style.gridTemplateColumns).toBe('1fr 0px 0px 0px 0px');
  });

  it('shows the placeholder when all panels are hidden and emits toggle-panel from its buttons', async () => {
    const el = await createLayout();
    const events: string[] = [];
    el.addEventListener('toggle-panel', (e) => events.push((e as CustomEvent).detail.panel));
    el.treeVisible = false;
    el.editorVisible = false;
    el.previewVisible = false;
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.workspace-placeholder h3')?.textContent).toBe('All Panels Hidden');
    const buttons = Array.from(el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.placeholder-btn'));
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(['Show Files', 'Show Editor', 'Show Preview']);
    buttons.forEach((button) => button.click());
    expect(events).toEqual(['tree', 'editor', 'preview']);
  });

  it('emits toggle-panel on splitter double clicks', async () => {
    const el = await createLayout();
    const events: string[] = [];
    el.addEventListener('toggle-panel', (e) => events.push((e as CustomEvent).detail.panel));
    const splitter1 = el.shadowRoot!.querySelector<HTMLElement>('.splitter-1')!;
    const splitter2 = el.shadowRoot!.querySelector<HTMLElement>('.splitter-2')!;
    splitter1.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    splitter2.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(events).toEqual(['tree', 'preview']);
  });

  it('activates mobile layout from viewport width and media query changes', async () => {
    setViewportWidth(800);
    installMatchMedia(true);
    const el = await createLayout();
    expect(el.isMobileLayout).toBe(true);
    expect(el.classList.contains('layout-vertical')).toBe(true);
    // Tablet docks the Explorer column and stacks Editor/Preview in a grid.
    expect(el.style.gridTemplateColumns).toBe('236px 1fr');
    expect(el.style.gridTemplateRows).toBe('50fr 1px 50fr');

    const editorCol = el.shadowRoot!.querySelector<HTMLElement>('.editor-col')!;
    const previewCol = el.shadowRoot!.querySelector<HTMLElement>('.previewer-col')!;
    expect(editorCol.style.gridRow).toBe('3');
    expect(previewCol.style.gridRow).toBe('1');

    el.previewVisible = false;
    await el.updateComplete;
    expect(el.style.gridTemplateRows).toBe('1fr');
    expect(editorCol.style.gridRow).toBe('1');
    expect(previewCol.style.gridRow).toBe('1');
    el.previewVisible = true;
    el.editorVisible = false;
    await el.updateComplete;
    expect(el.style.gridTemplateRows).toBe('1fr');
    expect(editorCol.style.gridRow).toBe('1');
    expect(previewCol.style.gridRow).toBe('1');
  });

  it('responds to media query changes and cleans up its listener on disconnect', async () => {
    const { mql, listeners } = installMatchMedia(false);
    const el = await createLayout();
    expect(el.isMobileLayout).toBe(false);
    const resize = vi.fn();
    el.addEventListener('workspace-resize', resize);

    (mql as { matches: boolean }).matches = true;
    for (const listener of listeners) listener({ matches: true } as MediaQueryListEvent);
    expect(el.isMobileLayout).toBe(true);
    expect(resize).toHaveBeenCalledTimes(1);

    el.remove();
    expect(mql.removeEventListener).toHaveBeenCalled();
    expect(listeners.size).toBe(0);
  });

  it('renders phone layout classes, backdrop, and closes the drawer on backdrop click', async () => {
    const el = await createLayout();
    el.phoneMode = true;
    const events: string[] = [];
    el.addEventListener('toggle-panel', (e) => events.push((e as CustomEvent).detail.panel));
    await el.updateComplete;
    expect(el.classList.contains('layout-vertical')).toBe(true);
    expect(el.classList.contains('phone-layout')).toBe(true);
    const backdrop = el.shadowRoot!.querySelector<HTMLElement>('.drawer-backdrop');
    expect(backdrop).not.toBeNull();
    backdrop!.click();
    expect(events).toEqual(['tree']);

    el.phoneMode = false;
    await el.updateComplete;
    expect(el.classList.contains('phone-layout')).toBe(false);
    expect(el.shadowRoot!.querySelector('.drawer-backdrop')).toBeNull();
  });

  it('docks the tablet sidebar like desktop without an overlay backdrop', async () => {
    setViewportWidth(800);
    installMatchMedia(true);
    const el = await createLayout();
    expect(el.classList.contains('layout-vertical')).toBe(true);
    expect(el.classList.contains('phone-layout')).toBe(false);
    // Tablet keeps the Editor/Preview vertical stacking, but the Explorer is
    // docked in flow (no scrim/backdrop).
    expect(el.shadowRoot!.querySelector('.drawer-backdrop')).toBeNull();
    const css = String((el.constructor as typeof WorkspaceLayout).styles);
    expect(css).toMatch(
      /\.layout-vertical:not\(\.phone-layout\)\)\s*\.folder-tree-col\s*\{[^}]*position:\s*static/
    );
    expect(css).toMatch(
      /\.layout-vertical:not\(\.phone-layout\)\)\s*\{[^}]*display:\s*grid/
    );
    // Phone keeps its slide-over drawer + backdrop effect untouched.
    expect(css).toMatch(/\.phone-layout\)\s*\.folder-tree-col\s*\{[^}]*position:\s*absolute/);
    expect(css).toMatch(/\.phone-layout\)\s*\.folder-tree-col\s*\{[^}]*animation:\s*phone-drawer-in/);
  });

  it('drags splitter 1 within clamp bounds and persists width', async () => {
    const el = await createLayout();
    el.getBoundingClientRect = () => rect(100, 0, 1000, 600);
    const resize = vi.fn();
    el.addEventListener('workspace-resize', resize);
    const splitter = el.shadowRoot!.querySelector<HTMLElement>('.splitter-1')!;

    splitter.dispatchEvent(pointerEvent('pointerdown', { clientX: 300 }));
    expect(splitter.classList.contains('dragging')).toBe(true);
    expect(document.body.classList.contains('is-resizing')).toBe(true);

    window.dispatchEvent(pointerEvent('pointermove', { clientX: 50 }));
    expect(el.treeWidth).toBe(160);

    window.dispatchEvent(pointerEvent('pointermove', { clientX: 400 }));
    expect(el.treeWidth).toBe(300);

    window.dispatchEvent(pointerEvent('pointermove', { clientX: 2000 }));
    expect(el.treeWidth).toBe(450);

    window.dispatchEvent(pointerEvent('pointermove', { clientX: 100 + 275 }));
    expect(el.treeWidth).toBe(275);

    window.dispatchEvent(pointerEvent('pointerup'));
    expect(splitter.classList.contains('dragging')).toBe(false);
    expect(document.body.classList.contains('is-resizing')).toBe(false);
    expect(localStorage.getItem('spectre_explorer_width')).toBe('275');
    expect(resize).toHaveBeenCalledTimes(1);

    // Pointer move after release must be ignored.
    window.dispatchEvent(pointerEvent('pointermove', { clientX: 100 + 400 }));
    expect(el.treeWidth).toBe(275);
  });

  it('drags splitter 2 horizontally on desktop and persists ratio', async () => {
    const el = await createLayout();
    el.treeWidth = 236;
    el.treeVisible = true;
    el.getBoundingClientRect = () => rect(0, 0, 1000, 600);
    const resize = vi.fn();
    el.addEventListener('workspace-resize', resize);
    const splitter = el.shadowRoot!.querySelector<HTMLElement>('.splitter-2')!;

    splitter.dispatchEvent(pointerEvent('pointerdown', { clientX: 600 }));
    const split1Width = 236 + 1;
    const available = 1000 - split1Width - 1;
    window.dispatchEvent(pointerEvent('pointermove', { clientX: split1Width + available * 0.3 }));
    expect(el.editorWidthPercent).toBeCloseTo(30, 5);
    expect(el.previewWidthPercent).toBeCloseTo(70, 5);

    // Clamp to minimum and maximum ratios.
    window.dispatchEvent(pointerEvent('pointermove', { clientX: 0 }));
    expect(el.editorWidthPercent).toBeCloseTo(10);
    window.dispatchEvent(pointerEvent('pointermove', { clientX: 5000 }));
    expect(el.editorWidthPercent).toBeCloseTo(90);

    window.dispatchEvent(pointerEvent('pointermove', { clientX: split1Width + available * 0.4 }));
    window.dispatchEvent(pointerEvent('pointerup'));
    expect(localStorage.getItem('spectre_split_ratio')).toBe('0.4');
    expect(resize).toHaveBeenCalledTimes(1);
  });

  it('drags splitter 2 vertically in mobile layout without persisting ratio', async () => {
    setViewportWidth(800);
    installMatchMedia(true);
    const el = await createLayout();
    el.getBoundingClientRect = () => rect(0, 0, 600, 501);
    const splitter = el.shadowRoot!.querySelector<HTMLElement>('.splitter-2')!;
    splitter.dispatchEvent(pointerEvent('pointerdown', { clientY: 200 }));
    window.dispatchEvent(pointerEvent('pointermove', { clientY: 250 }));
    expect(el.previewHeightPercent).toBeCloseTo(50);
    expect(el.editorHeightPercent).toBeCloseTo(50);

    window.dispatchEvent(pointerEvent('pointermove', { clientY: 0 }));
    expect(el.previewHeightPercent).toBe(15);
    expect(el.editorHeightPercent).toBe(85);

    window.dispatchEvent(pointerEvent('pointermove', { clientY: 1000 }));
    expect(el.previewHeightPercent).toBe(85);
    expect(el.editorHeightPercent).toBe(15);

    window.dispatchEvent(pointerEvent('pointerup'));
    expect(localStorage.getItem('spectre_split_ratio')).toBeNull();
  });

  it('does not persist splitter 1 width when writeNumber throws', async () => {
    const el = await createLayout();
    el.getBoundingClientRect = () => rect(0, 0, 1000, 600);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    const splitter = el.shadowRoot!.querySelector<HTMLElement>('.splitter-1')!;
    splitter.dispatchEvent(pointerEvent('pointerdown', { clientX: 300 }));
    window.dispatchEvent(pointerEvent('pointermove', { clientX: 300 }));
    expect(() => window.dispatchEvent(pointerEvent('pointerup'))).not.toThrow();
  });

  it('emits workspace-resize when visibility props change but not for unrelated props', async () => {
    const el = await createLayout();
    const resize = vi.fn();
    el.addEventListener('workspace-resize', resize);
    el.treeVisible = false;
    await el.updateComplete;
    expect(resize).toHaveBeenCalledTimes(1);
    el.updateLayoutColumns();
    expect(resize).toHaveBeenCalledTimes(1);
  });
});
