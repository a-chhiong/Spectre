import { LitElement, html, css } from 'lit';
import { BehaviorSubject } from 'rxjs';

export class WorkspaceLayout extends LitElement {
  static properties = {
    treeVisible: { type: Boolean },
    editorVisible: { type: Boolean },
    previewVisible: { type: Boolean },
    isMobileLayout: { type: Boolean, state: true }
  };

  static styles = css`
    :host {
      display: grid;
      width: 100%;
      height: calc(100dvh - var(--header-height) - var(--footer-height, 22px) - env(safe-area-inset-bottom, 0px));
      background-color: var(--bg-primary);
      transition: grid-template-columns 0.05s linear;
      position: relative;
      overflow: hidden;
    }

    :host(.layout-vertical) {
      display: flex;
      flex-direction: column-reverse;
    }

    :host(.focus-mode) {
      display: block !important;
      height: 100dvh !important;
      background: var(--bg-primary);
    }

    :host(.focus-mode) .editor-col {
      grid-column: 1 / -1 !important;
      width: 100%;
      max-width: 900px;
      margin: 0 auto;
      border: none !important;
      background: var(--bg-primary);
    }

    :host(.focus-mode) .splitter,
    :host(.focus-mode) .previewer-col,
    :host(.focus-mode) .folder-tree-col {
      display: none !important;
    }

    /* Column declarations */
    .column {
      height: 100%;
      overflow: hidden;
      background-color: var(--bg-secondary);
      position: relative;
      min-height: 0;
      min-width: 0;
    }

    :host(.layout-vertical) .editor-col,
    :host(.layout-vertical) .previewer-col {
      width: 100%;
      height: auto;
      border-left: none;
    }

    :host(.layout-vertical) .previewer-col {
      border-bottom: 1px solid var(--border-color);
    }

    /* Slide-over drawer for FolderTree on < 1024px */
    :host(.layout-vertical) .folder-tree-col {
      position: absolute;
      top: 0;
      left: 0;
      bottom: 0;
      width: 280px;
      z-index: 60;
      border-right: 1px solid var(--border-color);
      box-shadow: var(--glass-shadow, 0 8px 32px rgba(0, 0, 0, 0.2));
    }

    @media (max-width: 767px) {
      :host(.layout-vertical) .folder-tree-col {
        width: 85vw;
        max-width: 320px;
      }
    }

    .drawer-backdrop {
      position: absolute;
      inset: 0;
      background: rgba(15, 23, 42, 0.35);
      backdrop-filter: blur(2px);
      z-index: 55;
    }

    .folder-tree-col {
      grid-column: 1;
      border-right: 1px solid var(--border-color);
    }

    .editor-col {
      grid-column: 3;
    }

    .previewer-col {
      grid-column: 5;
      border-left: 1px solid var(--border-color);
    }

    /* Splitter Handles */
    .splitter {
      height: 100%;
      background-color: var(--border-color);
      cursor: col-resize;
      position: relative;
      z-index: 10;
      transition: background-color var(--transition-normal);
    }

    .splitter-1 {
      grid-column: 2;
      width: 4px;
    }

    .splitter-2 {
      grid-column: 4;
      width: 4px;
    }

    .splitter:hover, .splitter.dragging {
      background-color: var(--accent-color);
    }

    /* Small hover indicator pill */
    .splitter::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 2px;
      height: 24px;
      border-radius: 1px;
      background-color: var(--text-secondary);
      opacity: 0.3;
      transition: opacity var(--transition-normal);
    }

    .splitter:hover::after, .splitter.dragging::after {
      opacity: 1;
      background-color: var(--text-primary);
    }

    /* Chartre-style horizontal row-resize splitter on < 1024px */
    :host(.layout-vertical) .splitter-1 {
      display: none !important;
    }

    :host(.layout-vertical) .splitter-2 {
      width: 100%;
      height: 4px;
      cursor: row-resize;
      flex-shrink: 0;
      touch-action: none;
    }

    :host(.layout-vertical) .splitter-2::after {
      width: 36px;
      height: 16px;
      border-radius: 2px;
      background-color: transparent;
      border-top: 2px solid var(--text-secondary);
      opacity: 0.35;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -1px);
    }

    :host(.layout-vertical) .splitter-2:hover::after,
    :host(.layout-vertical) .splitter-2.dragging::after {
      opacity: 1;
      border-top-color: var(--text-primary);
    }

    /* Hiding classes */
    .hidden {
      display: none !important;
    }

    /* Workspace placeholder style */
    .workspace-placeholder {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background-color: var(--bg-primary);
      color: var(--text-secondary);
      z-index: 20;
      padding: 2rem;
      text-align: center;
      animation: fadeIn 0.3s ease-out;
    }

    @keyframes fadeIn {
      from { opacity: 0; transform: scale(0.98); }
      to { opacity: 1; transform: scale(1); }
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
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05);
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
      transition: all var(--transition-normal);
    }

    .placeholder-btn:hover {
      background-color: var(--bg-tertiary);
      border-color: var(--accent-color);
      transform: translateY(-1px);
    }

    .placeholder-btn svg {
      width: 16px;
      height: 16px;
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

  constructor() {
    super();
    this.treeVisible = true;
    this.editorVisible = true;
    this.previewVisible = true;
    this.isMobileLayout = typeof window !== 'undefined' ? window.innerWidth < 1024 : false;

    // Default column widths / vertical split percentages
    this.treeWidth = 260;
    this.editorWidthPercent = 40;
    this.previewWidthPercent = 40;
    this.previewHeightPercent = 50;
    this.editorHeightPercent = 50;
  }

  connectedCallback() {
    super.connectedCallback();
    this._mediaQuery = window.matchMedia('(max-width: 1023px)');
    this._syncBreakpoint = () => {
      const mobile = this._mediaQuery.matches;
      if (this.isMobileLayout !== mobile) {
        this.isMobileLayout = mobile;
      }
      this.classList.toggle('layout-vertical', mobile);
      this.updateLayoutColumns();
      this.dispatchEvent(new CustomEvent('workspace-resize', { bubbles: true, composed: true }));
    };
    this._mediaQuery.addEventListener('change', this._syncBreakpoint);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this._mediaQuery && this._syncBreakpoint) {
      this._mediaQuery.removeEventListener('change', this._syncBreakpoint);
    }
  }

  firstUpdated() {
    if (this._syncBreakpoint) {
      this._syncBreakpoint();
    } else {
      this.updateLayoutColumns();
    }
  }

  updated(changedProperties) {
    if (
      changedProperties.has('treeVisible') ||
      changedProperties.has('editorVisible') ||
      changedProperties.has('previewVisible') ||
      changedProperties.has('isMobileLayout')
    ) {
      this.updateLayoutColumns();
      this.dispatchEvent(new CustomEvent('workspace-resize', { bubbles: true, composed: true }));
    }
  }

  /**
   * Recalculate grid columns (desktop) or vertical flex ratios (< 1024px)
   */
  updateLayoutColumns() {
    const editorCol = this.renderRoot?.querySelector('.editor-col');
    const previewCol = this.renderRoot?.querySelector('.previewer-col');

    if (this.isMobileLayout) {
      this.style.gridTemplateColumns = '';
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

    if (editorCol) editorCol.style.flex = '';
    if (previewCol) previewCol.style.flex = '';

    let treeSpec = '0px';
    let split1Spec = '0px';
    let editorSpec = '0px';
    let split2Spec = '0px';
    let previewSpec = '0px';

    if (this.treeVisible) {
      if (!this.editorVisible && !this.previewVisible) {
        treeSpec = '1fr';
      } else {
        treeSpec = `${this.treeWidth}px`;
      }
    }

    if (this.treeVisible && (this.editorVisible || this.previewVisible)) {
      split1Spec = '4px';
    }

    if (this.editorVisible) {
      if (this.previewVisible) {
        editorSpec = `${this.editorWidthPercent}fr`;
      } else {
        editorSpec = '1fr'; // fills remainder
      }
    }

    if (this.editorVisible && this.previewVisible) {
      split2Spec = '4px';
    }

    if (this.previewVisible) {
      if (this.editorVisible) {
        previewSpec = `${this.previewWidthPercent}fr`;
      } else {
        previewSpec = '1fr'; // fills remainder
      }
    }

    this.style.gridTemplateColumns = `${treeSpec} ${split1Spec} ${editorSpec} ${split2Spec} ${previewSpec}`;
  }

  /**
   * Handle dragging on Splitter 1 (Tree <-> Editor)
   */
  startSplitter1Drag(e) {
    e.preventDefault();
    const splitter = e.target;
    splitter.classList.add('dragging');

    const handlePointerMove = (moveEvent) => {
      const containerRect = this.getBoundingClientRect();
      const newWidth = moveEvent.clientX - containerRect.left;
      
      // Clamp tree width between 160px and 450px
      this.treeWidth = Math.max(160, Math.min(450, newWidth));
      this.updateLayoutColumns();
    };

    const handlePointerUp = () => {
      splitter.classList.remove('dragging');
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      // Trigger event to notify editors (like CodeMirror) to refresh layout sizes
      this.dispatchEvent(new CustomEvent('workspace-resize', { bubbles: true, composed: true }));
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  }

  /**
   * Handle dragging on Splitter 2 (Desktop: Editor <-> Previewer; Vertical: Preview <-> Editor)
   */
  startSplitter2Drag(e) {
    e.preventDefault();
    const splitter = e.target;
    splitter.classList.add('dragging');

    const handlePointerMove = (moveEvent) => {
      const containerRect = this.getBoundingClientRect();

      if (this.isMobileLayout) {
        const totalAvailableHeight = Math.max(1, containerRect.height - 4);
        const dragRelativeY = moveEvent.clientY - containerRect.top;
        const previewPercent = Math.max(15, Math.min(85, (dragRelativeY / totalAvailableHeight) * 100));
        this.previewHeightPercent = previewPercent;
        this.editorHeightPercent = 100 - previewPercent;
        this.updateLayoutColumns();
        return;
      }

      // Find position of Splitter 1 in pixels
      const split1Width = this.treeVisible ? this.treeWidth + 4 : 0;

      const editorClientLeft = containerRect.left + split1Width;
      const totalAvailableWidth = containerRect.right - editorClientLeft - 4; // remaining workspace

      const dragRelativeX = moveEvent.clientX - editorClientLeft;

      // Calculate split percentage
      const editorPercent = Math.max(10, Math.min(90, (dragRelativeX / totalAvailableWidth) * 100));
      const previewPercent = 100 - editorPercent;

      this.editorWidthPercent = editorPercent;
      this.previewWidthPercent = previewPercent;

      this.updateLayoutColumns();
    };

    const handlePointerUp = () => {
      splitter.classList.remove('dragging');
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      this.dispatchEvent(new CustomEvent('workspace-resize', { bubbles: true, composed: true }));
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  }

  /**
   * Double-clicking splitters toggles/collapses adjacent panels
   */
  handleSplitter1DoubleClick() {
    this.dispatchEvent(new CustomEvent('toggle-panel', {
      detail: { panel: 'tree' },
      bubbles: true,
      composed: true
    }));
  }

  handleSplitter2DoubleClick() {
    this.dispatchEvent(new CustomEvent('toggle-panel', {
      detail: { panel: 'preview' },
      bubbles: true,
      composed: true
    }));
  }

  togglePanel(panel) {
    this.dispatchEvent(new CustomEvent('toggle-panel', {
      detail: { panel },
      bubbles: true,
      composed: true
    }));
  }

  render() {
    const allHidden = !this.treeVisible && !this.editorVisible && !this.previewVisible;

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
          <p>Bring them back using the buttons below or the header controls.</p>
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
      ${this.isMobileLayout && this.treeVisible ? html`
        <div class="drawer-backdrop" @click=${() => this.togglePanel('tree')}></div>
      ` : ''}

      <!-- Column 1: Folder Tree (or Slide-Over Drawer on < 1024px) -->
      <div class="column folder-tree-col ${this.treeVisible ? '' : 'hidden'}">
        <slot name="tree"></slot>
      </div>

      <!-- Splitter 1 -->
      <div 
        class="splitter splitter-1 ${(this.treeVisible && (this.editorVisible || this.previewVisible)) ? '' : 'hidden'}"
        @pointerdown=${this.startSplitter1Drag}
        @dblclick=${this.handleSplitter1DoubleClick}
      ></div>

      <!-- Column 2: Code Editor -->
      <div class="column editor-col ${this.editorVisible ? '' : 'hidden'}">
        <slot name="editor"></slot>
      </div>

      <!-- Splitter 2 -->
      <div 
        class="splitter splitter-2 ${(this.previewVisible && this.editorVisible) ? '' : 'hidden'}"
        @pointerdown=${this.startSplitter2Drag}
        @dblclick=${this.handleSplitter2DoubleClick}
      ></div>

      <!-- Column 3: Previewer -->
      <div class="column previewer-col ${this.previewVisible ? '' : 'hidden'}">
        <slot name="preview"></slot>
      </div>
    `;
  }
}
customElements.define('workspace-layout', WorkspaceLayout);