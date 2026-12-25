import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../workspace/src/services/project-manager';
import { formatColorForPath, formatIconForPath, shellIcon } from '../../components/shell-icons';
import type { WorkspaceFile } from '../../../../core/src/types/workspace';
import '../../components/format-toolbar';

interface TabContextMenu {
  x: number;
  y: number;
  path: string;
}

interface WordStats {
  words: number;
  chars: number;
  lines: number;
}

export class TabBar extends LitElement {
  static properties = {
    tabs: { type: Array },
    activeFile: { type: Object },
    dirtyPaths: { type: Array },
    locked: { type: Boolean },
    contextMenu: { type: Object },
    _statsOpen: { state: true },
    _formatPaletteOpen: { state: true },
    _formatPinned: { state: true },
    _overflowLeft: { state: true },
    _overflowRight: { state: true }
  };

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      position: relative;
      z-index: 30;
      width: 100%;
      flex-shrink: 0;
      user-select: none;
      font-family: var(--font-sans);
      color: var(--text, #1c2026);
    }

    .strip {
      height: var(--strip-h, 32px);
      flex: 0 0 var(--strip-h, 32px);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding: 0 5px;
      background: var(--bg-chrome, #f7f8fa);
      border-bottom: 1px solid var(--border, #e3e6ea);
      box-sizing: border-box;
      position: relative;
    }

    .tabs {
      flex: 1;
      min-width: 0;
      height: 100%;
      display: flex;
      align-items: center;
      gap: 2px;
      overflow-x: auto;
      overflow-y: hidden;
      overscroll-behavior-x: contain;
      scrollbar-width: none;
      -ms-overflow-style: none;
    }
    .tabs::-webkit-scrollbar {
      display: none;
    }
    .tabs.is-overflow-left {
      -webkit-mask-image: linear-gradient(to right, transparent 0, #000 14px, #000 100%);
      mask-image: linear-gradient(to right, transparent 0, #000 14px, #000 100%);
    }
    .tabs.is-overflow-right {
      -webkit-mask-image: linear-gradient(to right, #000 0, #000 calc(100% - 14px), transparent 100%);
      mask-image: linear-gradient(to right, #000 0, #000 calc(100% - 14px), transparent 100%);
    }
    .tabs.is-overflow-left.is-overflow-right {
      -webkit-mask-image: linear-gradient(to right, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%);
      mask-image: linear-gradient(to right, transparent 0, #000 14px, #000 calc(100% - 14px), transparent 100%);
    }
    .tabs-empty {
      padding: 0 8px;
      font-size: 11px;
      color: var(--text-3, #8a93a0);
      white-space: nowrap;
    }

    .tab {
      display: flex;
      align-items: center;
      gap: 5px;
      flex: 0 0 auto;
      height: 25px;
      max-width: 162px;
      padding: 0 5px 0 7px;
      border: 1px solid transparent;
      border-radius: 6px;
      background: transparent;
      color: var(--text-2, #5b6471);
      font-family: var(--font-sans);
      font-size: 11.5px;
      font-weight: 500;
      position: relative;
      cursor: pointer;
      user-select: none;
      transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
      box-sizing: border-box;
    }
    .tab:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .tab.active {
      background: var(--tab-active, #ffffff);
      border-color: var(--border, #e3e6ea);
      color: var(--text, #1c2026);
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
    }
    .tab-fmt {
      display: inline-grid;
      place-items: center;
      flex: 0 0 14px;
    }
    .tab .fmt-ico {
      width: 14px;
      height: 14px;
      flex: 0 0 14px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .tab-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .tab-close {
      width: 16px;
      height: 16px;
      flex: 0 0 16px;
      margin-left: 1px;
      padding: 0;
      border: 0;
      border-radius: 4px;
      background: transparent;
      color: var(--text-3, #8a93a0);
      display: grid;
      place-items: center;
      opacity: 0;
      cursor: pointer;
      transition: opacity 0.1s ease, background 0.1s ease, color 0.1s ease;
    }
    .tab-close svg {
      width: 10px;
      height: 10px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 2.2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .tab:hover .tab-close,
    .tab.active .tab-close,
    .tab-close:focus-visible {
      opacity: 1;
    }
    .tab-close:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .tab .dirty-dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--amber, #f59e0b);
      flex: 0 0 auto;
    }
    .tab.drag-over {
      border-left: 2px solid var(--accent, #0ea5b4);
      background: var(--bg-hover, #ebeef2);
    }

    .strip-actions {
      display: flex;
      align-items: center;
      gap: 2px;
      flex: 0 0 auto;
    }
    .stat-wrap,
    .fmt-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
    }
    .stat-chip {
      height: 24px;
      padding: 0 7px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-3, #8a93a0);
      font-family: var(--font-sans);
      font-size: 10.5px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }
    .stat-chip:hover,
    .stat-chip[aria-expanded='true'] {
      background: var(--bg-hover, #ebeef2);
      color: var(--text-2, #5b6471);
    }
    .stat-chip:disabled {
      opacity: 0.45;
      cursor: default;
    }
    .fmt-toggle {
      width: auto;
      min-width: 35px;
      height: 24px;
      flex: 0 0 auto;
      padding: 0 5px 0 6px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-2, #5b6471);
      font-family: var(--font-sans);
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: -0.02em;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 2px;
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }
    .fmt-toggle:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .fmt-toggle .chev {
      width: 10px;
      height: 10px;
      color: var(--text-3, #8a93a0);
      stroke-width: 2.2;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      transition: transform 0.14s ease, color 0.14s ease;
    }
    .fmt-toggle:hover:not(:disabled) {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .fmt-toggle:hover:not(:disabled) .chev {
      color: var(--text-2, #5b6471);
    }
    .fmt-toggle.is-active,
    .fmt-toggle[aria-expanded='true'],
    .fmt-toggle[aria-pressed='true'] {
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      color: var(--accent-fg, #087f8c);
    }
    .fmt-toggle[aria-expanded='true'] .chev,
    .fmt-toggle[aria-pressed='true'] .chev {
      transform: rotate(180deg);
      color: var(--accent-fg, #087f8c);
    }
    .stat-chip:focus-visible,
    .fmt-toggle:focus-visible,
    .tab-close:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: 1px;
    }

    .stats-pop {
      position: absolute;
      top: calc(100% + 6px);
      right: -4px;
      width: 222px;
      padding: 8px;
      border: 1px solid var(--border-strong, #cfd4db);
      border-radius: 11px;
      background: var(--bg-raised, #ffffff);
      box-shadow: var(--shadow-pop, 0 14px 36px rgba(18, 22, 28, 0.14));
      z-index: 300;
      box-sizing: border-box;
      animation: pop-in 0.13s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .pop-label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 0 6px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.085em;
      text-transform: uppercase;
      color: var(--text-3, #8a93a0);
    }
    .wp-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      padding: 2px 4px 6px;
    }
    .wp-stats div {
      display: flex;
      flex-direction: column;
      gap: 1px;
      padding: 6px 7px;
      border-radius: 7px;
      background: var(--bg-canvas-muted, #f5f6f8);
    }
    .wp-stats strong {
      font-size: 13px;
      font-weight: 650;
      font-variant-numeric: tabular-nums;
      letter-spacing: -0.01em;
    }
    .wp-stats span {
      font-size: 9px;
      font-weight: 650;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: var(--text-3, #8a93a0);
    }

    .format-palette {
      position: absolute;
      top: calc(var(--strip-h, 32px) + 4px);
      right: 8px;
      width: min(492px, calc(100% - 16px));
      padding: 6px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      background: var(--bg-raised, #ffffff);
      border: 1px solid var(--border-strong, #cfd4db);
      border-radius: 12px;
      box-shadow: var(--shadow-pop, 0 14px 36px rgba(18, 22, 28, 0.14));
      z-index: 40;
      box-sizing: border-box;
      animation: pop-in 0.14s cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes pop-in {
      from { opacity: 0; transform: translateY(-4px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    .context-menu {
      position: fixed;
      background: var(--bg-raised, #ffffff);
      border: 1px solid var(--border-strong, #cfd4db);
      border-radius: 8px;
      box-shadow: var(--shadow-pop, 0 14px 36px rgba(18, 22, 28, 0.14));
      padding: 4px;
      min-width: 150px;
      z-index: 1000;
      font-family: var(--font-sans);
    }
    .context-menu-item {
      padding: 7px 9px;
      border-radius: 6px;
      font-size: 11.5px;
      color: var(--text, #1c2026);
      cursor: pointer;
    }
    .context-menu-item:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--accent-fg, #087f8c);
    }

    @media (max-width: 720px) {
      .strip {
        padding: 0 6px;
        gap: 4px;
      }
      .strip-actions {
        gap: 4px;
      }
      .tabs {
        gap: 4px;
      }
      .tab {
        height: 30px;
        max-width: 146px;
        padding: 0 6px 0 8px;
        gap: 6px;
        font-size: 12.5px;
        border-radius: 8px;
      }
      .tab .fmt-ico {
        width: 15px;
        height: 15px;
        flex-basis: 15px;
      }
      .tab-close {
        width: 20px;
        height: 20px;
        flex-basis: 20px;
      }
      .stat-chip {
        display: none;
      }
      .fmt-toggle {
        min-width: 42px;
        height: 32px;
        font-size: 12.5px;
        border-radius: 8px;
      }
      .fmt-toggle .chev {
        width: 11px;
        height: 11px;
      }
      .format-palette {
        position: fixed;
        top: auto;
        left: 0;
        right: 0;
        bottom: 0;
        width: 100%;
        max-height: 46dvh;
        overflow-y: auto;
        padding: 10px 8px calc(12px + env(safe-area-inset-bottom));
        border-radius: 14px 14px 0 0;
        border-left: 0;
        border-right: 0;
        border-bottom: 0;
        box-shadow: 0 -12px 32px rgba(0, 0, 0, 0.2);
        z-index: 900;
        animation: none;
      }
      .format-palette format-toolbar {
        display: block;
      }
      .stats-pop {
        display: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .format-palette,
      .stats-pop {
        animation: none;
      }
    }
  `;

  tabs: string[] = [];
  activeFile: WorkspaceFile | null = null;
  dirtyPaths: string[] = [];
  locked = true;
  contextMenu: TabContextMenu | null = null;
  private _statsOpen = false;
  private _formatPaletteOpen = false;
  private _formatPinned = false;
  private _overflowLeft = false;
  private _overflowRight = false;
  private subs: Subscription[] = [];
  private draggedIndex: number | null = null;
  private _overflowRaf = 0;
  private _clickOutside?: (e: MouseEvent) => void;
  private _keydown?: (e: KeyboardEvent) => void;
  private _closeMenuHandler?: () => void;
  private _resizeObserver?: ResizeObserver;

  constructor() {
    super();
    this.tabs = [];
    this.activeFile = null;
    this.dirtyPaths = [];
    this.locked = true;
    this.contextMenu = null;
    this._statsOpen = false;
    this._formatPaletteOpen = false;
    this._formatPinned = false;
    this._overflowLeft = false;
    this._overflowRight = false;
    this.subs = [];
    this.draggedIndex = null;
    this._overflowRaf = 0;
    try {
      this._formatPinned = localStorage.getItem('spectre_format_pinned') === 'true';
    } catch {
      // ignore storage failures
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(projectManager.openTabs$.subscribe((t) => (this.tabs = t)));
    this.subs.push(
      projectManager.activeFile$.subscribe((af) => {
        const prevPath = this.activeFile?.path || '';
        const nextPath = af?.path || '';
        this.activeFile = af;
        if (nextPath !== prevPath) {
          this._formatPaletteOpen = false;
          this._statsOpen = false;
          setTimeout(() => this.scrollToActiveTab(), 10);
        }
      })
    );
    this.subs.push(projectManager.dirtyPaths$.subscribe((dp) => (this.dirtyPaths = dp)));
    this.subs.push(
      projectManager.locked$.subscribe((locked) => {
        this.locked = locked;
        if (locked) this._formatPaletteOpen = false;
      })
    );

    this._clickOutside = (e: MouseEvent) => {
      const path = e.composedPath ? e.composedPath() : [];
      const inside = (classes: string[], tags: string[] = []) =>
        path.some(
          (el) =>
            el instanceof Element &&
            ((el.classList && classes.some((c) => el.classList.contains(c))) ||
              tags.includes(el.tagName))
        );
      if (this._statsOpen && !inside(['stat-wrap', 'stats-pop'])) {
        this._statsOpen = false;
      }
      if (
        this._formatPaletteOpen &&
        !inside(['fmt-wrap', 'format-palette', 'format-bar'], ['FORMAT-TOOLBAR'])
      ) {
        this._formatPaletteOpen = false;
      }
    };
    window.addEventListener('click', this._clickOutside);

    this._keydown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (this._formatPaletteOpen) {
        e.preventDefault();
        this._formatPaletteOpen = false;
      } else if (this._statsOpen) {
        e.preventDefault();
        this._statsOpen = false;
      }
    };
    window.addEventListener('keydown', this._keydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._clickOutside) window.removeEventListener('click', this._clickOutside);
    if (this._keydown) window.removeEventListener('keydown', this._keydown);
    if (this._closeMenuHandler) window.removeEventListener('click', this._closeMenuHandler);
    if (this._resizeObserver) this._resizeObserver.disconnect();
    if (this._overflowRaf) cancelAnimationFrame(this._overflowRaf);
  }

  firstUpdated(): void {
    const container = this.shadowRoot?.querySelector('.tabs');
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this._updateOverflow());
      if (container) this._resizeObserver.observe(container);
    }
    this._scheduleOverflowUpdate();
  }

  updated(): void {
    this._scheduleOverflowUpdate();
  }

  private _scheduleOverflowUpdate(): void {
    if (typeof requestAnimationFrame === 'undefined') {
      this._updateOverflow();
      return;
    }
    if (this._overflowRaf) return;
    this._overflowRaf = requestAnimationFrame(() => {
      this._overflowRaf = 0;
      this._updateOverflow();
    });
  }

  private _updateOverflow(): void {
    const container = this.shadowRoot?.querySelector<HTMLElement>('.tabs');
    if (!container) return;
    const max = container.scrollWidth - container.clientWidth;
    const left = max > 1 && container.scrollLeft > 1;
    const right = max > 1 && container.scrollLeft < max - 1;
    if (left !== this._overflowLeft) this._overflowLeft = left;
    if (right !== this._overflowRight) this._overflowRight = right;
  }

  handleTabsScroll(): void {
    this._updateOverflow();
  }

  handleTabsWheel(e: WheelEvent): void {
    const container = e.currentTarget as HTMLElement;
    const max = container.scrollWidth - container.clientWidth;
    if (max <= 1) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      container.scrollLeft += e.deltaY;
    }
  }

  private _wordStats(): WordStats {
    const content =
      this.activeFile && typeof this.activeFile.content === 'string' ? this.activeFile.content : '';
    const trimmed = content.trim();
    return {
      words: trimmed ? trimmed.split(/\s+/).length : 0,
      chars: content.length,
      lines: content.length === 0 ? 0 : content.split('\n').length
    };
  }

  persistPinned(): void {
    try {
      localStorage.setItem('spectre_format_pinned', String(this._formatPinned));
    } catch {
      // ignore storage failures
    }
  }

  handleStatsToggle(): void {
    if (!this.activeFile) return;
    this._statsOpen = !this._statsOpen;
    if (this._statsOpen) this._formatPaletteOpen = false;
  }

  handleFormatToggle(): void {
    if (!this.activeFile || this.locked) return;
    if (this._formatPinned) {
      this._formatPinned = false;
      this.persistPinned();
      this._formatPaletteOpen = false;
      return;
    }
    this._formatPaletteOpen = !this._formatPaletteOpen;
    if (this._formatPaletteOpen) this._statsOpen = false;
  }

  handlePinFormat(): void {
    this._formatPinned = true;
    this._formatPaletteOpen = false;
    this.persistPinned();
  }

  handleUnpinFormat(): void {
    this._formatPinned = false;
    this._formatPaletteOpen = false;
    this.persistPinned();
  }

  handleTabClick(path: string): void {
    projectManager.setActiveFile(path);
  }

  private _requestUnsavedCloseDialog(dirtyPaths: string[]): Promise<string | null> {
    const names = dirtyPaths.slice(0, 3).map((p) => p.split('/').pop() || p);
    const message =
      dirtyPaths.length === 1
        ? `Save changes to "${names[0]}" before closing? Your changes will be lost if you don't save them.`
        : `You have ${dirtyPaths.length} unsaved files (${names.join(', ')}${dirtyPaths.length > 3 ? ', ...' : ''}). Save changes before closing?`;

    return new Promise<string | null>((resolve) => {
      this.dispatchEvent(
        new CustomEvent('show-global-dialog', {
          detail: {
            options: {
              title: 'Unsaved Changes',
              message,
              type: 'unsaved-close'
            },
            resolve: resolve as (value: unknown) => void
          },
          bubbles: true,
          composed: true
        })
      );
    });
  }

  private async _confirmClosePaths(pathsToClose: string[]): Promise<boolean> {
    const dirty = projectManager.getDirtyPaths(pathsToClose);
    if (dirty.length === 0) return true;

    const choice = await this._requestUnsavedCloseDialog(dirty);
    if (choice === 'save') {
      return await projectManager.savePathsNow(dirty);
    }
    if (choice === 'discard') {
      await projectManager.discardUnsavedChanges(dirty);
      return true;
    }
    return false;
  }

  async handleTabClose(e: Event, path: string): Promise<void> {
    e.stopPropagation();
    if (await this._confirmClosePaths([path])) {
      projectManager.closeTab(path);
    }
  }

  handleDragStart(e: DragEvent, index: number): void {
    this.draggedIndex = index;
    const dataTransfer = e.dataTransfer;
    if (dataTransfer) {
      dataTransfer.effectAllowed = 'move';
      dataTransfer.setData('text/plain', String(index));
    }
    (e.currentTarget as HTMLElement).style.opacity = '0.5';
  }

  handleDragEnd(e: DragEvent): void {
    (e.currentTarget as HTMLElement).style.opacity = '1';
    this.draggedIndex = null;
    const allTabs = this.shadowRoot?.querySelectorAll('.tab');
    allTabs?.forEach((t) => t.classList.remove('drag-over'));
  }

  handleDragOver(e: DragEvent, index: number): void {
    e.preventDefault();
    if (this.draggedIndex === index) return;
    (e.currentTarget as HTMLElement).classList.add('drag-over');
  }

  handleDragLeave(e: DragEvent): void {
    (e.currentTarget as HTMLElement).classList.remove('drag-over');
  }

  handleDrop(e: DragEvent, targetIndex: number): void {
    e.preventDefault();
    const sourceIndex = parseInt(e.dataTransfer?.getData('text/plain') || '');
    if (isNaN(sourceIndex) || sourceIndex === targetIndex) return;

    const rearranged = [...this.tabs];
    const [draggedTab] = rearranged.splice(sourceIndex, 1);
    rearranged.splice(targetIndex, 0, draggedTab);
    projectManager.reorderTabs(rearranged);
  }

  scrollToActiveTab(): void {
    if (!this.activeFile) return;
    const container = this.shadowRoot?.querySelector<HTMLElement>('.tabs');
    const activeTab = container && container.querySelector<HTMLElement>('.tab.active');
    if (!container || !activeTab) return;
    const cRect = container.getBoundingClientRect();
    const tRect = activeTab.getBoundingClientRect();
    const pad = 8;
    let delta = 0;
    if (tRect.left < cRect.left + pad) delta = tRect.left - (cRect.left + pad);
    else if (tRect.right > cRect.right - pad) delta = tRect.right - (cRect.right - pad);
    if (delta === 0) return;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = container.scrollLeft + delta;
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ left: target, behavior: reduceMotion ? 'auto' : 'smooth' });
    } else {
      container.scrollLeft = target;
    }
  }

  render(): TemplateResult {
    const stats = this._wordStats();
    const hasFile = !!this.activeFile;
    const contextMenu = this.contextMenu;
    const paletteOpen = this._formatPaletteOpen && !this._formatPinned && hasFile && !this.locked;
    const pinned = this._formatPinned && hasFile && !this.locked;
    const formatActive = paletteOpen || pinned;
    const formatTitle = pinned
      ? 'Formatting bar pinned — click to unpin'
      : paletteOpen
        ? 'Formatting palette open — Esc to close'
        : 'Formatting palette';

    return html`
      <div class="strip">
        <div
          class="tabs ${this._overflowLeft ? 'is-overflow-left' : ''} ${this._overflowRight ? 'is-overflow-right' : ''}"
          role="tablist"
          aria-label="Open files"
          @scroll=${this.handleTabsScroll}
          @wheel=${this.handleTabsWheel}
        >
          ${this.tabs.length === 0
            ? html`<div class="tabs-empty">No open files</div>`
            : this.tabs.map((tabPath, index) => {
                const isActive = this.activeFile && this.activeFile.path === tabPath;
                const isDirty = this.dirtyPaths.includes(tabPath);
                const filename = tabPath.split('/').pop();
                return html`
                  <div
                    class="tab ${isActive ? 'active' : ''}"
                    role="tab"
                    aria-selected=${isActive}
                    draggable="true"
                    title=${tabPath}
                    @dragstart=${(e: DragEvent) => this.handleDragStart(e, index)}
                    @dragend=${this.handleDragEnd}
                    @dragover=${(e: DragEvent) => this.handleDragOver(e, index)}
                    @dragleave=${this.handleDragLeave}
                    @drop=${(e: DragEvent) => this.handleDrop(e, index)}
                    @click=${() => this.handleTabClick(tabPath)}
                    @contextmenu=${(e: MouseEvent) => this.handleContextMenu(e, tabPath)}
                  >
                    <span class="tab-fmt" style="color: ${formatColorForPath(tabPath)}">
                      ${formatIconForPath(tabPath, 'ic fmt-ico')}
                    </span>
                    <span class="tab-name">${filename}</span>
                    ${isDirty ? html`<span class="dirty-dot" title="Unsaved changes"></span>` : ''}
                    <button
                      type="button"
                      class="tab-close"
                      title="Close ${filename}"
                      aria-label="Close ${filename}"
                      @click=${(e: Event) => this.handleTabClose(e, tabPath)}
                    >${shellIcon('close')}</button>
                  </div>
                `;
              })}
        </div>

        <div class="strip-actions">
          <div class="stat-wrap">
            <button
              class="stat-chip"
              aria-haspopup="dialog"
              aria-expanded=${this._statsOpen}
              title="Document statistics"
              ?disabled=${!hasFile}
              @click=${this.handleStatsToggle}
            >${stats.words} words</button>
            ${this._statsOpen && hasFile
              ? html`
                  <div class="stats-pop" role="dialog" aria-label="Document statistics">
                    <div class="pop-label">Document</div>
                    <div class="wp-stats">
                      <div><strong>${stats.words}</strong><span>words</span></div>
                      <div><strong>${stats.chars}</strong><span>chars</span></div>
                      <div><strong>${stats.lines}</strong><span>lines</span></div>
                    </div>
                  </div>
                `
              : ''}
          </div>
          <div class="fmt-wrap">
            <button
              class="fmt-toggle ${formatActive ? 'is-active' : ''}"
              aria-haspopup="dialog"
              aria-expanded=${paletteOpen}
              aria-pressed=${pinned}
              aria-label=${pinned ? 'Unpin formatting bar' : 'Formatting palette'}
              title=${formatTitle}
              ?disabled=${!hasFile || this.locked}
              @click=${this.handleFormatToggle}
            >
              <span>Aa</span>
              ${shellIcon('chev-down', 'chev')}
            </button>
          </div>
        </div>
      </div>

      ${paletteOpen
        ? html`
            <div
              class="format-palette"
              role="dialog"
              aria-label="Formatting palette"
              @click=${(e: Event) => e.stopPropagation()}
            >
              <format-toolbar mode="palette" @format-pin=${this.handlePinFormat}></format-toolbar>
            </div>
          `
        : ''}
      ${pinned
        ? html`<format-toolbar mode="pinned" @format-unpin=${this.handleUnpinFormat}></format-toolbar>`
        : ''}

      ${contextMenu
        ? html`
            <div
              class="context-menu"
              style="left: ${contextMenu.x}px; top: ${contextMenu.y}px;"
            >
              <div class="context-menu-item" @click=${() => this.handleMenuClose(contextMenu.path)}>Close</div>
              <div class="context-menu-item" @click=${() => this.handleMenuCloseOthers(contextMenu.path)}>Close Others</div>
              <div class="context-menu-item" @click=${() => this.handleMenuCloseAll()}>Close All</div>
            </div>
          `
        : ''}
    `;
  }

  handleContextMenu(e: MouseEvent, path: string): void {
    e.preventDefault();
    this.contextMenu = { x: e.clientX, y: e.clientY, path };
    if (this._closeMenuHandler) window.removeEventListener('click', this._closeMenuHandler);
    this._closeMenuHandler = () => {
      this.contextMenu = null;
      if (this._closeMenuHandler) window.removeEventListener('click', this._closeMenuHandler);
    };
    setTimeout(() => {
      if (this._closeMenuHandler) window.addEventListener('click', this._closeMenuHandler);
    }, 0);
  }

  async handleMenuClose(path: string): Promise<void> {
    this.contextMenu = null;
    if (await this._confirmClosePaths([path])) {
      projectManager.closeTab(path);
    }
  }

  async handleMenuCloseOthers(path: string): Promise<void> {
    this.contextMenu = null;
    const toClose = this.tabs.filter((t) => t !== path);
    if (await this._confirmClosePaths(toClose)) {
      projectManager.closeOtherTabs(path);
    }
  }

  async handleMenuCloseAll(): Promise<void> {
    this.contextMenu = null;
    if (await this._confirmClosePaths([...this.tabs])) {
      projectManager.closeAllTabs();
    }
  }
}

customElements.define('tab-bar', TabBar);
