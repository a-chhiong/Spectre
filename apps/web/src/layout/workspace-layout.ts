import { LitElement, html, css, type PropertyValues, type TemplateResult } from 'lit';
import { quietScrollbarStyles } from '../../../../packages/ui/styles/scrollbars';

export type WorkspacePanel = 'tree' | 'editor' | 'preview';

const STORAGE_WIDTH_KEY = 'spectre_explorer_width';
const STORAGE_RATIO_KEY = 'spectre_split_ratio';
const MIN_TREE_WIDTH = 160;
const MAX_TREE_WIDTH = 450;
const MIN_RATIO = 0.1;
const MAX_RATIO = 0.9;

function readNumber(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value)) return fallback;
    return Math.max(min, Math.min(max, value));
  } catch {
    return fallback;
  }
}

function writeNumber(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // ignore storage failures
  }
}

export class WorkspaceLayout extends LitElement {
  static properties = {
    treeVisible: { type: Boolean },
    editorVisible: { type: Boolean },
    previewVisible: { type: Boolean },
    phoneMode: { type: Boolean },
    isMobileLayout: { type: Boolean, state: true }
  };

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: grid;
      flex: 1 1 auto;
      width: 100%;
      height: 100%;
      min-width: 0;
      min-height: 0;
      background-color: var(--border, #e3e6ea);
      position: relative;
      overflow: hidden;
    }

    :host([hidden]) {
      display: none !important;
    }

    :host(.layout-vertical) {
      display: flex;
      flex-direction: column-reverse;
    }

    .column {
      height: 100%;
      overflow: hidden;
      background-color: var(--bg-chrome, #f7f8fa);
      position: relative;
      min-height: 0;
      min-width: 0;
    }

    .folder-tree-col {
      grid-column: 1;
      background-color: var(--bg-chrome, #f7f8fa);
      overflow: visible;
    }

    .editor-col {
      grid-column: 3;
      background-color: var(--bg-editor, #ffffff);
    }

    .previewer-col {
      grid-column: 5;
      background-color: var(--bg-preview, #ffffff);
    }

    :host(.layout-vertical) .editor-col,
    :host(.layout-vertical) .previewer-col {
      width: 100%;
      height: auto;
      border-left: none;
    }

    :host(.layout-vertical) .previewer-col {
      border-bottom: 1px solid var(--border, #e3e6ea);
    }

    /* Tablet (721–1023px): docked Explorer sidebar like desktop, while the
       Editor/Preview panes remain stacked vertically in the remaining space. */
    :host(.layout-vertical:not(.phone-layout)) {
      display: grid;
      grid-template-columns: 280px 1fr;
      grid-template-rows: 1fr 1px 1fr;
    }

    :host(.layout-vertical:not(.phone-layout)) .folder-tree-col {
      grid-column: 1;
      grid-row: 1 / -1;
      position: static;
      width: auto;
      height: auto;
      z-index: auto;
      border-right: 1px solid var(--border, #e3e6ea);
      box-shadow: none;
      overflow: hidden;
      animation: none;
    }

    :host(.layout-vertical:not(.phone-layout)) .editor-col,
    :host(.layout-vertical:not(.phone-layout)) .previewer-col {
      grid-column: 2;
      height: auto;
      min-height: 0;
    }

    :host(.layout-vertical:not(.phone-layout)) .previewer-col {
      grid-row: 1;
    }

    :host(.layout-vertical:not(.phone-layout)) .editor-col {
      grid-row: 3;
    }

    :host(.layout-vertical:not(.phone-layout)) .splitter-2 {
      grid-column: 2;
      grid-row: 2;
    }

    .drawer-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(10, 12, 16, 0.38);
      backdrop-filter: blur(1px);
      -webkit-backdrop-filter: blur(1px);
      z-index: 65;
    }

    /* 1px hairline splitters with an 8px forgiving hit area */
    .splitter {
      height: 100%;
      width: 1px;
      background-color: var(--border, #e3e6ea);
      cursor: col-resize;
      position: relative;
      z-index: 20;
      touch-action: none;
    }

    .splitter-1 {
      grid-column: 2;
    }

    .splitter-2 {
      grid-column: 4;
    }

    .splitter::before {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: -4px;
      right: -4px;
      z-index: 1;
    }

    .splitter::after {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      width: 1px;
      background: var(--accent, #0ea5b4);
      opacity: 0;
      transition: opacity 0.12s ease;
      z-index: 2;
    }

    .splitter:hover::after,
    .splitter.dragging::after {
      opacity: 1;
    }

    body.is-resizing {
      cursor: col-resize;
      user-select: none;
    }

    :host(.layout-vertical) .splitter-1 {
      display: none !important;
    }

    :host(.layout-vertical) .splitter-2 {
      width: 100%;
      height: 1px;
      flex: 0 0 1px;
      cursor: row-resize;
    }

    :host(.layout-vertical) .splitter-2::before {
      top: -4px;
      bottom: -4px;
      left: 0;
      right: 0;
    }

    :host(.layout-vertical) .splitter-2::after {
      top: 0;
      left: 0;
      width: 100%;
      height: 1px;
    }

    .hidden {
      display: none !important;
    }

    /* Phone breakpoint: vertical Split/Write/Read panes; Explorer becomes a slide-over sheet */
    :host(.phone-layout) .editor-col,
    :host(.phone-layout) .previewer-col {
      z-index: 1;
    }

    :host(.phone-layout) .folder-tree-col {
      position: absolute;
      left: 0;
      right: auto;
      top: 0;
      bottom: 0;
      width: min(320px, 86%);
      z-index: 70;
      border-right: 1px solid var(--border, #e3e6ea);
      box-shadow: var(--shadow-pop, 0 14px 36px rgba(18, 22, 28, 0.14));
      overflow: visible;
      animation: phone-drawer-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }

    :host(.phone-layout) .drawer-backdrop {
      display: block;
      position: absolute;
      inset: 0;
      z-index: 65;
      background: rgba(10, 12, 16, 0.38);
    }

    @keyframes phone-drawer-in {
      from { transform: translateX(-100%); opacity: 0.6; }
      to { transform: translateX(0); opacity: 1; }
    }

    .workspace-placeholder {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background-color: var(--bg-primary);
      color: var(--text-secondary);
      z-index: 20;
      padding: 2rem;
      text-align: center;
    }

    .placeholder-icon {
      width: 64px;
      height: 64px;
      margin-bottom: 1.5rem;
      color: var(--accent-color);
      opacity: 0.8;
      background: var(--bg-tertiary);
      border-radius: var(--border-radius-lg);
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--border-color);
    }

    .placeholder-icon svg {
      width: 32px;
      height: 32px;
    }

    .workspace-placeholder h3 {
      font-size: 1.5rem;
      font-weight: 600;
      color: var(--text-primary);
      margin-bottom: 0.5rem;
    }

    .workspace-placeholder p {
      font-size: 0.95rem;
      max-width: 400px;
      margin-bottom: 2rem;
      line-height: 1.5;
    }

    .placeholder-actions {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      justify-content: center;
    }

    .placeholder-btn {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 18px;
      background-color: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-md);
      color: var(--text-primary);
      font-size: 0.9rem;
      font-weight: 500;
      cursor: pointer;
    }

    .placeholder-btn:hover {
      background-color: var(--bg-tertiary);
      border-color: var(--accent-color);
    }

    .placeholder-btn svg {
      width: 16px;
      height: 16px;
    }

    @media (prefers-reduced-motion: reduce) {
      :host(.phone-layout) .folder-tree-col {
        animation: none;
      }
    }

    @media print {
      .folder-tree-col,
      .editor-col,
      .splitter {
        display: none !important;
      }

      .previewer-col {
        grid-column: 1 / -1 !important;
        border: none !important;
        position: static !important;
        width: 100% !important;
      }

      :host {
        display: block !important;
        height: auto !important;
        overflow: visible !important;
      }

      .workspace-placeholder {
        display: none !important;
      }
    }
  `;

  treeVisible = true;
  editorVisible = true;
  previewVisible = true;
  phoneMode = false;
  isMobileLayout = false;
  treeWidth: number;
  editorWidthPercent: number;
  previewWidthPercent: number;
  previewHeightPercent: number;
  editorHeightPercent: number;
  private _mediaQuery: MediaQueryList | null = null;
  private _syncBreakpoint: (() => void) | null = null;

  constructor() {
    super();
    this.treeVisible = true;
    this.editorVisible = true;
    this.previewVisible = true;
    this.phoneMode = false;
    this.isMobileLayout =
      typeof window !== 'undefined' && !this.phoneMode ? window.innerWidth < 1024 : false;

    this.treeWidth = readNumber(STORAGE_WIDTH_KEY, 236, MIN_TREE_WIDTH, MAX_TREE_WIDTH);
    const ratio = readNumber(STORAGE_RATIO_KEY, 0.46, MIN_RATIO, MAX_RATIO);
    this.editorWidthPercent = ratio * 100;
    this.previewWidthPercent = 100 - this.editorWidthPercent;
    this.previewHeightPercent = 50;
    this.editorHeightPercent = 50;
  }

  connectedCallback(): void {
    super.connectedCallback();
    const mediaQuery = window.matchMedia('(max-width: 1023px)');
    this._mediaQuery = mediaQuery;
    this._syncBreakpoint = () => {
      const nextMobile = this.phoneMode ? false : mediaQuery.matches;
      if (this.isMobileLayout !== nextMobile) {
        this.isMobileLayout = nextMobile;
      }
      this._applyLayoutClasses();
      this.updateLayoutColumns();
      this.dispatchEvent(new CustomEvent('workspace-resize', { bubbles: true, composed: true }));
    };
    mediaQuery.addEventListener('change', this._syncBreakpoint);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._mediaQuery && this._syncBreakpoint) {
      this._mediaQuery.removeEventListener('change', this._syncBreakpoint);
    }
  }

  firstUpdated(): void {
    this._applyLayoutClasses();
    this.updateLayoutColumns();
    requestAnimationFrame(() => {
      if (this.isConnected && this._syncBreakpoint) this._syncBreakpoint();
    });
  }

  updated(changedProperties: PropertyValues): void {
    if (changedProperties.has('phoneMode') || changedProperties.has('isMobileLayout')) {
      this._applyLayoutClasses();
    }
    if (
      changedProperties.has('treeVisible') ||
      changedProperties.has('editorVisible') ||
      changedProperties.has('previewVisible') ||
      changedProperties.has('isMobileLayout') ||
      changedProperties.has('phoneMode')
    ) {
      this.updateLayoutColumns();
      this.dispatchEvent(new CustomEvent('workspace-resize', { bubbles: true, composed: true }));
    }
  }

  private _applyLayoutClasses(): void {
    const vertical = this.phoneMode || this.isMobileLayout;
    this.classList.toggle('layout-vertical', vertical);
    this.classList.toggle('phone-layout', !!this.phoneMode);
  }

  updateLayoutColumns(): void {
    const editorCol = this.renderRoot?.querySelector<HTMLElement>('.editor-col');
    const previewCol = this.renderRoot?.querySelector<HTMLElement>('.previewer-col');

    if (this.phoneMode) {
      this.style.gridTemplateColumns = '';
      this.style.gridTemplateRows = '';
      if (editorCol) {
        editorCol.style.gridRow = '';
        editorCol.style.flex = '';
      }
      if (previewCol) {
        previewCol.style.gridRow = '';
        previewCol.style.flex = '';
      }
      if (editorCol && previewCol) {
        if (this.editorVisible && this.previewVisible) {
          previewCol.style.flex = `${this.previewHeightPercent} 1 0%`;
          editorCol.style.flex = `${this.editorHeightPercent} 1 0%`;
        } else {
          previewCol.style.flex = this.previewVisible ? '1 1 0%' : '';
          editorCol.style.flex = this.editorVisible ? '1 1 0%' : '';
        }
      }
      return;
    }

    // Tablet: docked sidebar column + vertically stacked Editor/Preview panes.
    if (this.isMobileLayout) {
      this.style.gridTemplateColumns = this.treeVisible
        ? `${this.treeWidth}px 1fr`
        : '0px 1fr';
      if (editorCol) editorCol.style.flex = '';
      if (previewCol) previewCol.style.flex = '';
      if (editorCol && previewCol) {
        if (this.editorVisible && this.previewVisible) {
          this.style.gridTemplateRows = `${this.previewHeightPercent}fr 1px ${this.editorHeightPercent}fr`;
          previewCol.style.gridRow = '1';
          editorCol.style.gridRow = '3';
        } else {
          this.style.gridTemplateRows = '1fr';
          previewCol.style.gridRow = '1';
          editorCol.style.gridRow = '1';
        }
      }
      return;
    }

    this.style.gridTemplateRows = '';
    if (editorCol) {
      editorCol.style.flex = '';
      editorCol.style.gridRow = '';
    }
    if (previewCol) {
      previewCol.style.flex = '';
      previewCol.style.gridRow = '';
    }

    let treeSpec = '0px';
    let split1Spec = '0px';
    let editorSpec = '0px';
    let split2Spec = '0px';
    let previewSpec = '0px';

    if (this.treeVisible) {
      treeSpec = !this.editorVisible && !this.previewVisible ? '1fr' : `${this.treeWidth}px`;
    }

    if (this.treeVisible && (this.editorVisible || this.previewVisible)) {
      split1Spec = '1px';
    }

    if (this.editorVisible) {
      editorSpec = this.previewVisible ? `${this.editorWidthPercent}fr` : '1fr';
    }

    if (this.editorVisible && this.previewVisible) {
      split2Spec = '1px';
    }

    if (this.previewVisible) {
      previewSpec = this.editorVisible ? `${this.previewWidthPercent}fr` : '1fr';
    }

    this.style.gridTemplateColumns = `${treeSpec} ${split1Spec} ${editorSpec} ${split2Spec} ${previewSpec}`;
  }

  startSplitter1Drag(e: PointerEvent): void {
    e.preventDefault();
    const splitter = e.currentTarget as HTMLElement;
    splitter.classList.add('dragging');
    document.body.classList.add('is-resizing');

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const containerRect = this.getBoundingClientRect();
      const newWidth = moveEvent.clientX - containerRect.left;
      this.treeWidth = Math.max(MIN_TREE_WIDTH, Math.min(MAX_TREE_WIDTH, newWidth));
      this.updateLayoutColumns();
    };

    const handlePointerUp = () => {
      splitter.classList.remove('dragging');
      document.body.classList.remove('is-resizing');
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      writeNumber(STORAGE_WIDTH_KEY, Math.round(this.treeWidth));
      this.dispatchEvent(new CustomEvent('workspace-resize', { bubbles: true, composed: true }));
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  }

  startSplitter2Drag(e: PointerEvent): void {
    e.preventDefault();
    const splitter = e.currentTarget as HTMLElement;
    splitter.classList.add('dragging');
    document.body.classList.add('is-resizing');

    const handlePointerMove = (moveEvent: PointerEvent) => {
      const containerRect = this.getBoundingClientRect();

      if (this.isMobileLayout || this.phoneMode) {
        const totalAvailableHeight = Math.max(1, containerRect.height - 1);
        const dragRelativeY = moveEvent.clientY - containerRect.top;
        const previewPercent = Math.max(15, Math.min(85, (dragRelativeY / totalAvailableHeight) * 100));
        this.previewHeightPercent = previewPercent;
        this.editorHeightPercent = 100 - previewPercent;
        this.updateLayoutColumns();
        return;
      }

      const split1Width = this.treeVisible ? this.treeWidth + 1 : 0;
      const editorClientLeft = containerRect.left + split1Width;
      const totalAvailableWidth = Math.max(1, containerRect.width - split1Width - 1);
      const dragRelativeX = moveEvent.clientX - editorClientLeft;
      const ratio = Math.max(MIN_RATIO, Math.min(MAX_RATIO, dragRelativeX / totalAvailableWidth));
      this.editorWidthPercent = ratio * 100;
      this.previewWidthPercent = 100 - ratio * 100;
      this.updateLayoutColumns();
    };

    const handlePointerUp = () => {
      splitter.classList.remove('dragging');
      document.body.classList.remove('is-resizing');
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      if (!this.isMobileLayout && !this.phoneMode) {
        writeNumber(STORAGE_RATIO_KEY, Number((this.editorWidthPercent / 100).toFixed(4)));
      }
      this.dispatchEvent(new CustomEvent('workspace-resize', { bubbles: true, composed: true }));
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  }

  handleSplitter1DoubleClick(): void {
    this.dispatchEvent(
      new CustomEvent('toggle-panel', {
        detail: { panel: 'tree' },
        bubbles: true,
        composed: true
      })
    );
  }

  handleSplitter2DoubleClick(): void {
    this.dispatchEvent(
      new CustomEvent('toggle-panel', {
        detail: { panel: 'preview' },
        bubbles: true,
        composed: true
      })
    );
  }

  togglePanel(panel: WorkspacePanel): void {
    this.dispatchEvent(
      new CustomEvent('toggle-panel', {
        detail: { panel },
        bubbles: true,
        composed: true
      })
    );
  }

  render(): TemplateResult {
    const allHidden = !this.treeVisible && !this.editorVisible && !this.previewVisible;
    const showBackdrop = this.phoneMode && this.treeVisible;

    if (allHidden) {
      return html`
        <div class="workspace-placeholder">
          <div class="placeholder-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="9" y1="3" x2="9" y2="21"></line>
              <line x1="15" y1="3" x2="15" y2="21"></line>
            </svg>
          </div>
          <h3>All Panels Hidden</h3>
          <p>Bring them back using the buttons below or the activity rail controls.</p>
          <div class="placeholder-actions">
            <button class="placeholder-btn" @click=${() => this.togglePanel('tree')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
              Show Files
            </button>
            <button class="placeholder-btn" @click=${() => this.togglePanel('editor')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>
              Show Editor
            </button>
            <button class="placeholder-btn" @click=${() => this.togglePanel('preview')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>
              Show Preview
            </button>
          </div>
        </div>
      `;
    }

    return html`
      ${showBackdrop
        ? html`<div class="drawer-backdrop" @click=${() => this.togglePanel('tree')}></div>`
        : ''}

      <div class="column folder-tree-col ${this.treeVisible ? '' : 'hidden'}">
        <slot name="tree"></slot>
      </div>

      <div
        class="splitter splitter-1 ${this.treeVisible && (this.editorVisible || this.previewVisible) ? '' : 'hidden'}"
        @pointerdown=${this.startSplitter1Drag}
        @dblclick=${this.handleSplitter1DoubleClick}
      ></div>

      <div class="column editor-col ${this.editorVisible ? '' : 'hidden'}">
        <slot name="editor"></slot>
      </div>

      <div
        class="splitter splitter-2 ${this.previewVisible && this.editorVisible ? '' : 'hidden'}"
        @pointerdown=${this.startSplitter2Drag}
        @dblclick=${this.handleSplitter2DoubleClick}
      ></div>

      <div class="column previewer-col ${this.previewVisible ? '' : 'hidden'}">
        <slot name="preview"></slot>
      </div>
    `;
  }
}

customElements.define('workspace-layout', WorkspaceLayout);
