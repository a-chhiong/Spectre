// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectManager } from '../packages/workspace/src/services/project-manager';
import type { TabBar } from '../packages/ui/src/features/editor/tab-bar.js';
import type { WorkspaceFile } from '../packages/core/src/types/workspace';
import '../packages/ui/src/features/editor/tab-bar.js';

function makeFile(path: string, content = ''): WorkspaceFile {
  return { projectKey: 'test', path, content, type: 'file' };
}

async function createBar(): Promise<TabBar> {
  const el = document.createElement('tab-bar') as TabBar;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

interface DialogCall {
  options: { title: string; message: string; type: string };
  resolve: (value: unknown) => void;
}

interface TabBarInternals {
  _wordStats: () => { words: number; chars: number; lines: number };
  _formatPaletteOpen: boolean;
  _statsOpen: boolean;
  _formatPinned: boolean;
  _overflowLeft: boolean;
  _overflowRight: boolean;
}

function internals(el: TabBar): TabBarInternals {
  return el as unknown as TabBarInternals;
}

async function answerNextDialog<T>(
  el: TabBar,
  answer: unknown,
  action: () => Promise<T>
): Promise<{ calls: DialogCall[]; result: T }> {
  const calls: DialogCall[] = [];
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<DialogCall>).detail;
    calls.push(detail);
    detail.resolve(answer);
  };
  el.addEventListener('show-global-dialog', listener);
  try {
    const result = await action();
    return { calls, result };
  } finally {
    el.removeEventListener('show-global-dialog', listener);
  }
}

function stubMatchMedia(reducedMotion = false): void {
  const mql = {
    matches: reducedMotion,
    media: '(prefers-reduced-motion: reduce)',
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

describe('tab-bar', () => {
  let setActiveFile: ReturnType<typeof vi.spyOn>;
  let closeTab: ReturnType<typeof vi.spyOn>;
  let closeAllTabs: ReturnType<typeof vi.spyOn>;
  let closeOtherTabs: ReturnType<typeof vi.spyOn>;
  let reorderTabs: ReturnType<typeof vi.spyOn>;
  let getDirtyPaths: ReturnType<typeof vi.spyOn>;
  let savePathsNow: ReturnType<typeof vi.spyOn>;
  let discardUnsavedChanges: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
    localStorage.clear();
    projectManager.openTabs$.next([]);
    projectManager.activeFile$.next(null);
    projectManager.dirtyPaths$.next([]);
    projectManager.locked$.next(true);
    stubMatchMedia(false);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    setActiveFile = vi.spyOn(projectManager, 'setActiveFile').mockImplementation(() => {});
    closeTab = vi.spyOn(projectManager, 'closeTab').mockImplementation(() => {});
    closeAllTabs = vi.spyOn(projectManager, 'closeAllTabs').mockImplementation(() => {});
    closeOtherTabs = vi.spyOn(projectManager, 'closeOtherTabs').mockImplementation(() => {});
    reorderTabs = vi.spyOn(projectManager, 'reorderTabs').mockImplementation(() => {});
    getDirtyPaths = vi.spyOn(projectManager, 'getDirtyPaths').mockReturnValue([]);
    savePathsNow = vi.spyOn(projectManager, 'savePathsNow').mockResolvedValue(true);
    discardUnsavedChanges = vi
      .spyOn(projectManager, 'discardUnsavedChanges')
      .mockResolvedValue(undefined);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders an empty state and disabled actions without an active file', async () => {
    const el = await createBar();
    expect(el.tabs).toEqual([]);
    expect(el.activeFile).toBeNull();
    expect(el.locked).toBe(true);
    const root = el.shadowRoot!;
    expect(root.querySelector('.tabs-empty')?.textContent).toBe('No open files');
    const statChip = root.querySelector<HTMLButtonElement>('.stat-chip')!;
    const fmtToggle = root.querySelector<HTMLButtonElement>('.fmt-toggle')!;
    expect(statChip.disabled).toBe(true);
    expect(statChip.textContent?.trim()).toBe('0 words');
    expect(fmtToggle.disabled).toBe(true);
    expect(internals(el)._wordStats()).toEqual({ words: 0, chars: 0, lines: 0 });
    el.activeFile = makeFile('a.md', '  ');
    expect(internals(el)._wordStats()).toEqual({ words: 0, chars: 2, lines: 1 });
    el.activeFile = makeFile('a.md', 'Hello\nworld test');
    expect(internals(el)._wordStats()).toEqual({ words: 3, chars: 16, lines: 2 });
  });

  it('subscribes to open tabs, active file, dirty paths, and lock state', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md', 'dir/b.ts', 'c.json']);
    projectManager.activeFile$.next(makeFile('dir/b.ts', 'one two three'));
    projectManager.dirtyPaths$.next(['a.md']);
    projectManager.locked$.next(false);
    await el.updateComplete;
    await vi.advanceTimersByTimeAsync(20);

    const root = el.shadowRoot!;
    const tabs = Array.from(root.querySelectorAll<HTMLElement>('.tab'));
    expect(tabs.map((t) => t.querySelector('.tab-name')?.textContent)).toEqual([
      'a.md',
      'b.ts',
      'c.json'
    ]);
    expect(tabs[0].classList.contains('active')).toBe(false);
    expect(tabs[1].classList.contains('active')).toBe(true);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].querySelector('.dirty-dot')).not.toBeNull();
    expect(tabs[1].querySelector('.dirty-dot')).toBeNull();
    expect(root.querySelector('.stat-chip')?.textContent).toContain('3 words');
    expect(root.querySelector<HTMLButtonElement>('.fmt-toggle')!.disabled).toBe(false);
  });

  it('unsubscribes from project state on disconnect', async () => {
    const el = await createBar();
    el.remove();
    projectManager.openTabs$.next(['after.md']);
    projectManager.activeFile$.next(makeFile('after.md'));
    expect(el.tabs).toEqual([]);
    expect(el.activeFile).toBeNull();
  });

  it('activates tabs on click and closes clean tabs without selecting them', async () => {
    const tabs = ['a.md', 'b.md'];
    const el = await createBar();
    projectManager.openTabs$.next(tabs);
    projectManager.activeFile$.next(makeFile('a.md'));
    await el.updateComplete;
    const root = el.shadowRoot!;
    const tabEls = Array.from(root.querySelectorAll<HTMLElement>('.tab'));
    tabEls[1].click();
    expect(setActiveFile).toHaveBeenCalledWith('b.md');

    setActiveFile.mockClear();
    const closeButton = tabEls[0].querySelector<HTMLButtonElement>('.tab-close')!;
    closeButton.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(closeTab).toHaveBeenCalledWith('a.md');
    expect(setActiveFile).not.toHaveBeenCalled();
  });

  it('asks for unsaved changes and handles save, save failure, discard, and cancel', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md']);
    projectManager.dirtyPaths$.next(['a.md']);
    await el.updateComplete;
    getDirtyPaths.mockReturnValue(['a.md']);

    let result = await answerNextDialog(el, 'save', () =>
      el.handleTabClose(new Event('click'), 'a.md')
    );
    expect(result.calls[0].options.title).toBe('Unsaved Changes');
    expect(result.calls[0].options.type).toBe('unsaved-close');
    expect(result.calls[0].options.message).toBe(
      'Save changes to "a.md" before closing? Your changes will be lost if you don\'t save them.'
    );
    expect(savePathsNow).toHaveBeenCalledWith(['a.md']);
    expect(closeTab).toHaveBeenCalledWith('a.md');

    closeTab.mockClear();
    savePathsNow.mockResolvedValueOnce(false);
    const failedSave = await answerNextDialog(el, 'save', () =>
      el.handleTabClose(new Event('click'), 'a.md')
    );
    expect(failedSave.calls).toHaveLength(1);
    expect(closeTab).not.toHaveBeenCalled();

    const discarded = await answerNextDialog(el, 'discard', () =>
      el.handleTabClose(new Event('click'), 'a.md')
    );
    expect(discarded.calls).toHaveLength(1);
    expect(discardUnsavedChanges).toHaveBeenCalledWith(['a.md']);
    expect(closeTab).toHaveBeenCalledWith('a.md');

    closeTab.mockClear();
    const cancelled = await answerNextDialog(el, null, () =>
      el.handleTabClose(new Event('click'), 'a.md')
    );
    expect(cancelled.calls).toHaveLength(1);
    expect(closeTab).not.toHaveBeenCalled();
  });

  it('summarizes multiple unsaved files with truncation', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md', 'dir/b.md', 'c.md', 'd.md']);
    await el.updateComplete;
    getDirtyPaths.mockReturnValue(['a.md', 'dir/b.md', 'c.md', 'd.md']);
    const { calls } = await answerNextDialog(el, null, () =>
      el.handleTabClose(new Event('click'), 'a.md')
    );
    expect(calls[0].options.message).toBe(
      'You have 4 unsaved files (a.md, b.md, c.md, ...). Save changes before closing?'
    );
  });

  it('handles context menu close, close others, close all, and outside click', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md', 'b.md', 'c.md']);
    projectManager.activeFile$.next(makeFile('a.md'));
    await el.updateComplete;

    let result = await answerNextDialog(el, null, async () => {
      el.handleContextMenu(new MouseEvent('contextmenu', { clientX: 12, clientY: 34 }), 'a.md');
      await el.updateComplete;
      const menu = el.shadowRoot!.querySelector<HTMLElement>('.context-menu')!;
      expect(menu.style.left).toBe('12px');
      expect(menu.style.top).toBe('34px');
      const items = Array.from(menu.querySelectorAll<HTMLElement>('.context-menu-item'));
      expect(items.map((i) => i.textContent)).toEqual(['Close', 'Close Others', 'Close All']);
      items[0].click();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.calls).toHaveLength(0);
    expect(closeTab).toHaveBeenCalledWith('a.md');

    el.handleContextMenu(new MouseEvent('contextmenu', { clientX: 1, clientY: 2 }), 'b.md');
    await el.updateComplete;
    el.shadowRoot!.querySelectorAll<HTMLElement>('.context-menu-item')[1].click();
    await vi.advanceTimersByTimeAsync(0);
    expect(closeOtherTabs).toHaveBeenCalledWith('b.md');

    el.handleContextMenu(new MouseEvent('contextmenu', { clientX: 1, clientY: 2 }), 'b.md');
    await el.updateComplete;
    el.shadowRoot!.querySelectorAll<HTMLElement>('.context-menu-item')[2].click();
    await vi.advanceTimersByTimeAsync(0);
    expect(closeAllTabs).toHaveBeenCalled();

    el.handleContextMenu(new MouseEvent('contextmenu', { clientX: 1, clientY: 2 }), 'b.md');
    await el.updateComplete;
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await el.updateComplete;
    expect(el.contextMenu).toBeNull();
    expect(el.shadowRoot!.querySelector('.context-menu')).toBeNull();
  });

  it('confirms dirty files before close-others, close-all, and menu close', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md', 'b.md', 'c.md']);
    await el.updateComplete;
    getDirtyPaths.mockImplementation((paths?: string[]) => paths || []);
    let result = await answerNextDialog(el, 'discard', () => el.handleMenuClose('a.md'));
    expect(result.calls).toHaveLength(1);
    expect(discardUnsavedChanges).toHaveBeenCalledWith(['a.md']);
    expect(closeTab).toHaveBeenCalledWith('a.md');

    result = await answerNextDialog(el, 'discard', () => el.handleMenuCloseOthers('a.md'));
    expect(result.calls[0].options.message).toContain('You have 2 unsaved files (b.md, c.md)');
    expect(closeOtherTabs).toHaveBeenCalledWith('a.md');

    result = await answerNextDialog(el, null, () => el.handleMenuCloseAll());
    expect(result.calls).toHaveLength(1);
    expect(discardUnsavedChanges).toHaveBeenCalledTimes(2);
    expect(closeAllTabs).not.toHaveBeenCalled();
  });

  it('handles drag start/over/leave/end/drop and reorders tabs', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md', 'b.md', 'c.md']);
    await el.updateComplete;
    const tabEls = Array.from(el.shadowRoot!.querySelectorAll<HTMLElement>('.tab'));
    const transfer = {
      effectAllowed: '',
      setData: vi.fn(),
      getData: vi.fn(() => '0')
    };
    const dragStart = {
      dataTransfer: transfer,
      currentTarget: tabEls[0]
    } as unknown as DragEvent;
    el.handleDragStart(dragStart, 0);
    expect(el).toBeTruthy();
    expect(tabEls[0].style.opacity).toBe('0.5');
    expect(transfer.effectAllowed).toBe('move');
    expect(transfer.setData).toHaveBeenCalledWith('text/plain', '0');

    const over = { preventDefault: vi.fn(), currentTarget: tabEls[2] } as unknown as DragEvent;
    el.handleDragOver(over, 2);
    expect(over.preventDefault).toHaveBeenCalled();
    expect(tabEls[2].classList.contains('drag-over')).toBe(true);
    el.handleDragLeave({ currentTarget: tabEls[2] } as unknown as DragEvent);
    expect(tabEls[2].classList.contains('drag-over')).toBe(false);

    el.handleDrop(
      {
        preventDefault: vi.fn(),
        dataTransfer: { getData: () => '0' }
      } as unknown as DragEvent,
      2
    );
    expect(reorderTabs).toHaveBeenCalledWith(['b.md', 'c.md', 'a.md']);

    reorderTabs.mockClear();
    el.handleDrop(
      {
        preventDefault: vi.fn(),
        dataTransfer: { getData: () => '0' }
      } as unknown as DragEvent,
      0
    );
    el.handleDrop(
      {
        preventDefault: vi.fn(),
        dataTransfer: { getData: () => 'bad' }
      } as unknown as DragEvent,
      1
    );
    expect(reorderTabs).not.toHaveBeenCalled();

    tabEls[2].classList.add('drag-over');
    el.handleDragEnd({ currentTarget: tabEls[0] } as unknown as DragEvent);
    expect(tabEls[0].style.opacity).toBe('1');
    expect(tabEls[2].classList.contains('drag-over')).toBe(false);
  });

  it('toggles statistics and closes them on outside click or Escape', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md']);
    projectManager.activeFile$.next(makeFile('a.md', 'one two\nthree'));
    await el.updateComplete;
    el.handleStatsToggle();
    await el.updateComplete;
    const root = el.shadowRoot!;
    expect(root.querySelector('.stats-pop')?.textContent).toContain('Document');
    expect(root.querySelector('.stats-pop')?.textContent).toContain('3words');
    expect(root.querySelector('.stats-pop')?.textContent).toContain('13chars');
    expect(root.querySelector('.stats-pop')?.textContent).toContain('2lines');

    // Clicking inside the stat wrapper must not close it.
    root.querySelector<HTMLElement>('.stat-wrap')!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true })
    );
    expect(root.querySelector('.stats-pop')).not.toBeNull();

    window.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await el.updateComplete;
    expect(root.querySelector('.stats-pop')).toBeNull();

    el.handleStatsToggle();
    await el.updateComplete;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await el.updateComplete;
    expect(root.querySelector('.stats-pop')).toBeNull();
  });

  it('opens, pins, unpins, and closes the formatting palette', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md']);
    projectManager.activeFile$.next(makeFile('a.md'));
    projectManager.locked$.next(false);
    await el.updateComplete;
    const root = el.shadowRoot!;

    el.handleFormatToggle();
    await el.updateComplete;
    expect(root.querySelector('.format-palette')).not.toBeNull();
    expect(root.querySelector('format-toolbar')?.getAttribute('mode')).toBe('palette');
    expect(root.querySelector<HTMLButtonElement>('.fmt-toggle')!.getAttribute('aria-expanded')).toBe(
      'true'
    );

    el.handleStatsToggle();
    expect(internals(el)._formatPaletteOpen).toBe(false);
    expect(internals(el)._statsOpen).toBe(true);
    el.handleFormatToggle();
    expect(internals(el)._statsOpen).toBe(false);
    expect(internals(el)._formatPaletteOpen).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(internals(el)._formatPaletteOpen).toBe(false);

    el.handlePinFormat();
    await el.updateComplete;
    expect(internals(el)._formatPinned).toBe(true);
    expect(localStorage.getItem('spectre_format_pinned')).toBe('true');
    expect(root.querySelector('.format-palette')).toBeNull();
    expect(root.querySelector('format-toolbar')?.getAttribute('mode')).toBe('pinned');
    expect(root.querySelector<HTMLButtonElement>('.fmt-toggle')!.getAttribute('aria-pressed')).toBe(
      'true'
    );

    el.handleUnpinFormat();
    await el.updateComplete;
    expect(internals(el)._formatPinned).toBe(false);
    expect(localStorage.getItem('spectre_format_pinned')).toBe('false');
    expect(root.querySelector('format-toolbar')).toBeNull();

    el.handleFormatToggle();
    expect(internals(el)._formatPaletteOpen).toBe(true);
    el.handlePinFormat();
    await el.updateComplete;
    expect(internals(el)._formatPinned).toBe(true);
    expect(localStorage.getItem('spectre_format_pinned')).toBe('true');
    expect(root.querySelector('format-toolbar')?.getAttribute('mode')).toBe('pinned');

    // Clicking the toggle while pinned unpins it.
    el.handleFormatToggle();
    await el.updateComplete;
    expect(internals(el)._formatPinned).toBe(false);
    expect(localStorage.getItem('spectre_format_pinned')).toBe('false');

    el.handleFormatToggle();
    await el.updateComplete;
    expect(root.querySelector('.format-palette')).not.toBeNull();
    projectManager.locked$.next(true);
    await el.updateComplete;
    expect(internals(el)._formatPaletteOpen).toBe(false);
    el.handleFormatToggle();
    expect(internals(el)._formatPaletteOpen).toBe(false);
  });

  it('hydrates the pinned preference and falls back safely when storage throws', async () => {
    localStorage.setItem('spectre_format_pinned', 'true');
    const el = await createBar();
    expect(internals(el)._formatPinned).toBe(true);
    el.remove();

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const el2 = await createBar();
    expect(internals(el2)._formatPinned).toBe(false);
  });

  it('closes palette via outside click but ignores clicks inside format controls', async () => {
    const el = await createBar();
    projectManager.activeFile$.next(makeFile('a.md'));
    projectManager.locked$.next(false);
    await el.updateComplete;
    el.handleFormatToggle();
    await el.updateComplete;
    const root = el.shadowRoot!;
    root.querySelector<HTMLElement>('.fmt-wrap')!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true })
    );
    expect(internals(el)._formatPaletteOpen).toBe(true);
    window.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(internals(el)._formatPaletteOpen).toBe(false);
  });

  it('computes overflow flags and handles horizontal wheel scrolling', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md', 'b.md']);
    await el.updateComplete;
    const container = el.shadowRoot!.querySelector<HTMLElement>('.tabs')!;
    Object.defineProperty(container, 'scrollWidth', { configurable: true, value: 250 });
    Object.defineProperty(container, 'clientWidth', { configurable: true, value: 100 });
    container.scrollLeft = 50;
    el.handleTabsScroll();
    await el.updateComplete;
    expect(internals(el)._overflowLeft).toBe(true);
    expect(internals(el)._overflowRight).toBe(true);
    expect(container.classList.contains('is-overflow-left')).toBe(true);
    expect(container.classList.contains('is-overflow-right')).toBe(true);

    container.scrollLeft = 0;
    el.handleTabsScroll();
    await el.updateComplete;
    expect(internals(el)._overflowLeft).toBe(false);
    expect(container.classList.contains('is-overflow-left')).toBe(false);

    container.scrollLeft = 150;
    el.handleTabsScroll();
    expect(internals(el)._overflowRight).toBe(false);

    container.scrollLeft = 10;
    const prevent = vi.fn();
    el.handleTabsWheel({
      currentTarget: container,
      deltaY: 30,
      deltaX: 5,
      preventDefault: prevent
    } as unknown as WheelEvent);
    expect(prevent).toHaveBeenCalled();
    expect(container.scrollLeft).toBe(40);

    const preventHorizontal = vi.fn();
    el.handleTabsWheel({
      currentTarget: container,
      deltaY: 5,
      deltaX: 30,
      preventDefault: preventHorizontal
    } as unknown as WheelEvent);
    expect(preventHorizontal).not.toHaveBeenCalled();
    expect(container.scrollLeft).toBe(40);
  });

  it('scrolls the active tab into view using smooth or reduced motion', async () => {
    const el = await createBar();
    projectManager.openTabs$.next(['a.md', 'b.md']);
    projectManager.activeFile$.next(makeFile('b.md'));
    await el.updateComplete;
    await vi.advanceTimersByTimeAsync(20);
    const container = el.shadowRoot!.querySelector<HTMLElement>('.tabs')!;
    const active = container.querySelector<HTMLElement>('.tab.active')!;
    container.getBoundingClientRect = () =>
      ({ left: 0, right: 100, top: 0, bottom: 20, width: 100, height: 20 }) as DOMRect;
    active.getBoundingClientRect = () =>
      ({ left: -30, right: 10, top: 0, bottom: 20, width: 40, height: 20 }) as DOMRect;
    const scrollTo = vi.fn();
    container.scrollTo = scrollTo;
    container.scrollLeft = 100;

    el.scrollToActiveTab();
    expect(scrollTo).toHaveBeenCalledWith({ left: 62, behavior: 'smooth' });

    stubMatchMedia(true);
    scrollTo.mockClear();
    el.scrollToActiveTab();
    expect(scrollTo).toHaveBeenCalledWith({ left: 62, behavior: 'auto' });

    active.getBoundingClientRect = () =>
      ({ left: 10, right: 30, top: 0, bottom: 20, width: 20, height: 20 }) as DOMRect;
    scrollTo.mockClear();
    el.scrollToActiveTab();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('observes overflow with ResizeObserver and disconnects cleanly', async () => {
    let callback: ResizeObserverCallback | null = null;
    const observe = vi.fn();
    const disconnect = vi.fn();
    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        callback = cb;
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver);
    const el = await createBar();
    expect(observe).toHaveBeenCalledWith(el.shadowRoot!.querySelector('.tabs'));
    expect(callback).not.toBeNull();
    (callback as unknown as ResizeObserverCallback)([], {} as ResizeObserver);
    el.remove();
    expect(disconnect).toHaveBeenCalled();
  });

  it('cleans up window listeners on disconnect', async () => {
    const el = await createBar();
    projectManager.activeFile$.next(makeFile('a.md'));
    projectManager.locked$.next(false);
    await el.updateComplete;
    el.handleFormatToggle();
    await el.updateComplete;
    el.remove();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(internals(el)._formatPaletteOpen).toBe(true);

    const el2 = await createBar();
    projectManager.activeFile$.next(makeFile('a.md'));
    await el2.updateComplete;
    el2.handleStatsToggle();
    await el2.updateComplete;
    el2.remove();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(internals(el2)._statsOpen).toBe(true);
  });
});
