import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import {
  settingsService,
  DEFAULT_TINT_COLOR,
  MERMAID_THEME_CHOICES,
  MERMAID_FIT_MODES,
  type MermaidThemeChoice,
  type MermaidFitMode
} from '../services/settings';
import { TABLE_STYLES, type TableStyle } from '../utils/markdown-render';

export interface DbmlBreadcrumb {
  project?: string;
  group?: string;
  entity?: string;
  groupPath?: string;
}

interface ExportOption {
  label: string;
  event: string;
  icon: TemplateResult;
}

export class ToolBar extends LitElement {
  static properties = {
    menuOpen: { type: Boolean },
    styleMenuOpen: { type: Boolean },
    contentType: { type: String }, // 'mermaid', 'plantuml', 'markdown', 'swagger', 'dbml', 'html', 'yaml', 'json'
    filename: { type: String },
    fileKey: { type: String },
    viewMode: { type: String }, // 'document' | 'diagram' (for DBML)
    yjvNodeCount: { type: Number },
    yjvParseOk: { type: Boolean },
    zoomPercent: { type: Number },
    breadcrumb: { type: Object }
  };

  menuOpen: boolean;
  styleMenuOpen: boolean;
  contentType: string;
  filename: string;
  fileKey: string;
  viewMode: string;
  yjvNodeCount: number;
  yjvParseOk: boolean;
  zoomPercent: number;
  declare breadcrumb: DbmlBreadcrumb | null;
  private _clickOutsideHandler?: (e: Event) => void;
  private _settingsSubs: Subscription[] = [];

  static styles = css`
    :host {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 0 10px !important;
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border-color);
      height: var(--tabbar-height);
      user-select: none;
      flex-shrink: 0;
      width: 100%;
      min-width: 0;
      box-sizing: border-box;
      container-type: inline-size;
    }

    .filename {
      font-size: 0.78rem;
      font-weight: 600;
      color: var(--text-primary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
      min-width: 0;
    }

    .dbml-breadcrumb {
      display: flex;
      align-items: center;
      font-size: 0.78rem;
      font-weight: 500;
      color: var(--text-secondary);
      gap: 5px;
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .dbml-breadcrumb-item {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    
    .dbml-breadcrumb-item {
      cursor: pointer;
      color: var(--text-secondary);
      transition: color 0.15s;
    }
    
    .dbml-breadcrumb-item:hover {
      color: var(--text-primary);
      text-decoration: underline;
    }

    .dbml-breadcrumb-item.active {
      color: var(--text-primary);
      font-weight: 600;
      cursor: default;
      text-decoration: none;
    }

    .dbml-breadcrumb-sep {
      color: var(--border-color);
      user-select: none;
    }

    .format-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 22px;
      padding: 0 8px;
      border: none;
      border-radius: 6px;
      background: var(--bg-tertiary);
      background: color-mix(in srgb, var(--format-color, var(--accent-color)) 13%, transparent);
      color: var(--format-color, var(--accent-color));
      font-family: var(--font-sans);
      font-size: 0.63rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      white-space: nowrap;
      flex-shrink: 0;
      box-sizing: border-box;
      position: relative;
      cursor: default;
    }

    .format-chip > span {
      line-height: 1.2;
      display: inline-block;
    }

    .format-icon {
      width: 15px;
      height: 15px;
      flex-shrink: 0;
      display: block;
      color: var(--format-color, var(--accent-color));
      stroke: currentColor;
      fill: none;
    }

    [data-tooltip] {
      position: relative;
    }

    [data-tooltip]:hover::after,
    [data-tooltip]:focus-visible::after {
      content: attr(data-tooltip);
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 10050;
      background: var(--bg-primary);
      color: var(--text-primary);
      border: 1px solid var(--border-color);
      border-radius: 5px;
      padding: 3px 7px;
      font-family: var(--font-sans);
      font-size: 0.68rem;
      font-weight: 500;
      letter-spacing: 0;
      text-transform: none;
      white-space: nowrap;
      box-shadow: var(--glass-shadow, 0 6px 18px rgba(0, 0, 0, 0.18));
      pointer-events: none;
      animation: spectre-tooltip-fade 3s ease forwards;
    }

    .view-switcher-btn[data-tooltip]:hover::after,
    .view-switcher-btn[data-tooltip]:focus-visible::after {
      right: auto;
      left: 50%;
      transform: translateX(-50%);
    }

    .view-switcher-btn:last-child[data-tooltip]:hover::after,
    .view-switcher-btn:last-child[data-tooltip]:focus-visible::after {
      right: 0;
      left: auto;
      transform: none;
    }

    @keyframes spectre-tooltip-fade {
      0% { opacity: 0; }
      6% { opacity: 1; }
      85% { opacity: 1; }
      100% { opacity: 0; visibility: hidden; }
    }

    .style-container {
      position: relative;
      display: inline-block;
      flex-shrink: 0;
    }

    .structured-tools {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 0 1 auto;
      min-width: 0;
    }

    .structured-count {
      font-family: var(--font-sans);
      font-size: 0.66rem;
      font-weight: 500;
      color: var(--text-secondary);
      white-space: nowrap;
      flex-shrink: 0;
      font-variant-numeric: tabular-nums;
    }

    .structured-filter {
      flex: 0 1 210px;
      width: 210px;
      min-width: 64px;
      max-width: 240px;
      height: 24px;
      padding: 0 9px;
      border: 1px solid var(--border-color);
      border-radius: 6px;
      background: var(--bg-primary);
      color: var(--text-primary);
      font-family: var(--font-sans);
      font-size: 0.72rem;
      outline: none;
      box-sizing: border-box;
      transition: border-color 0.15s, box-shadow 0.15s;
    }

    .structured-filter::placeholder {
      color: var(--text-secondary);
      opacity: 0.78;
    }

    .structured-filter:focus {
      border-color: var(--accent-color);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent-color) 18%, transparent);
    }

    .structured-detail-btn svg {
      width: 15px;
      height: 15px;
    }

    @container (max-width: 620px) {
      .structured-count {
        display: none;
      }
    }

    @container (max-width: 480px) {
      .structured-tools {
        gap: 4px;
      }

      .structured-filter {
        flex-basis: 110px;
        width: 110px;
        height: 22px;
        padding: 0 7px;
        font-size: 0.7rem;
      }
    }

    @container (max-width: 380px) {
      .structured-filter {
        flex-basis: 64px;
        width: 64px;
        padding: 0 6px;
        font-size: 0.68rem;
      }
    }

    .diagram-actions {
      display: inline-flex;
      align-items: center;
      gap: 1px;
      flex-shrink: 0;
      margin-right: 2px;
      padding-right: 4px;
      border-right: 1px solid var(--border-color);
    }

    .diagram-zoom-btn {
      height: 24px;
      min-width: 48px;
      padding: 0 6px;
      border: 1px solid var(--border-color);
      border-radius: 5px;
      background: var(--bg-primary);
      color: var(--text-secondary);
      font-family: var(--font-sans);
      font-size: 0.68rem;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.01em;
      cursor: pointer;
      white-space: nowrap;
      transition: border-color 0.15s, color 0.15s, background 0.15s;
    }

    .diagram-zoom-btn:hover {
      border-color: var(--accent-color);
      color: var(--accent-color);
      background: var(--bg-tertiary);
    }

    .style-popover {
      position: absolute;
      top: 100%;
      right: 0;
      margin-top: 4px;
      width: 236px;
      padding: 8px 10px;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-md, 8px);
      box-shadow: var(--glass-shadow);
      display: flex;
      flex-direction: column;
      gap: 6px;
      z-index: 9999;
      font-family: var(--font-sans);
      color: var(--text-primary);
      animation: os-slide-down 0.15s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .style-title {
      font-size: 0.62rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--text-secondary);
      padding-bottom: 2px;
      border-bottom: 1px solid var(--border-color);
    }

    .style-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 0.74rem;
      color: var(--text-secondary);
    }

    .style-row select {
      max-width: 130px;
      padding: 2px 4px;
      border: 1px solid var(--border-color);
      border-radius: 4px;
      background: var(--bg-primary);
      color: var(--text-primary);
      font-size: 0.7rem;
      font-family: var(--font-sans);
      outline: none;
    }

    .style-row select:focus {
      border-color: var(--accent-color);
    }

    .tint-color-control {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .tint-color-input {
      width: 30px;
      height: 22px;
      padding: 0;
      border: 1px solid var(--border-color);
      border-radius: 4px;
      background: transparent;
      cursor: pointer;
    }

    .tint-color-input:hover {
      border-color: var(--accent-color);
    }

    .tint-reset-btn {
      border: 1px solid var(--border-color);
      border-radius: 4px;
      background: var(--bg-primary);
      color: var(--text-secondary);
      font-family: inherit;
      font-size: 0.64rem;
      padding: 2px 6px;
      cursor: pointer;
    }

    .tint-reset-btn:hover {
      color: var(--accent-color);
      border-color: var(--accent-color);
    }

    .os-export-container {
      position: relative;
      display: inline-block;
      flex-shrink: 0;
    }

    .os-toolbar-btn {
      background: none;
      border: 1px solid transparent;
      border-radius: 6px;
      width: 26px;
      height: 26px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      color: var(--text-secondary);
      font-size: 14px;
      padding: 0;
      flex-shrink: 0;
      transition: background 0.15s, border-color 0.15s, color 0.15s;
    }

    .os-toolbar-btn:hover,
    .os-toolbar-btn.active {
      background: var(--bg-tertiary);
      border-color: var(--border-color);
      color: var(--text-primary);
    }

    .os-toolbar-btn svg {
      width: 17px;
      height: 17px;
      padding: 0;
      display: block;
      stroke-width: 2.1;
    }

    .os-export-menu {
      position: absolute;
      top: 100%;
      right: 0;
      margin-top: 4px;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-md);
      box-shadow: var(--glass-shadow);
      min-width: 150px;
      padding: 5px;
      animation: os-slide-down 0.15s cubic-bezier(0.16, 1, 0.3, 1);
      z-index: 9999;
    }

    .os-export-item {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 7px 11px;
      background: none;
      border: none;
      border-radius: 7px;
      color: var(--text-primary);
      font-size: 0.78rem;
      font-family: inherit;
      text-align: left;
      cursor: pointer;
      transition: background 0.12s, color 0.12s;
    }

    .os-export-item:hover {
      background: var(--bg-tertiary);
      color: var(--accent-color);
    }

    .os-export-item svg {
      width: 13px;
      height: 13px;
      flex-shrink: 0;
    }

    .view-switcher {
      --switcher-accent: #8b5cf6;
      position: relative;
      display: inline-flex;
      align-items: center;
      height: 26px;
      padding: 2px;
      margin-left: 3px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--text-primary) 6%, var(--bg-secondary));
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--border-color) 50%, transparent);
      box-sizing: border-box;
      flex-shrink: 0;
      isolation: isolate;
    }

    .view-switcher-thumb {
      position: absolute;
      top: 2px;
      bottom: 2px;
      left: 2px;
      width: calc(50% - 2px);
      border-radius: 6px;
      background: color-mix(in srgb, var(--switcher-accent) 14%, var(--bg-primary));
      box-shadow:
        inset 0 0 0 1px color-mix(in srgb, var(--switcher-accent) 26%, transparent),
        0 1px 2px rgba(15, 23, 42, 0.08);
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
      pointer-events: none;
      z-index: 0;
    }

    .view-switcher.is-erd .view-switcher-thumb {
      transform: translateX(100%);
    }

    .view-switcher-btn {
      position: relative;
      z-index: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 22px;
      background: transparent;
      border: none;
      border-radius: 6px;
      padding: 0;
      font-family: var(--font-sans);
      font-size: 0.65rem;
      font-weight: 600;
      letter-spacing: 0.02em;
      color: var(--text-secondary);
      cursor: pointer;
      line-height: 1;
      white-space: nowrap;
      transition: color 0.15s, background 0.15s;
    }

    .view-switcher-btn > span {
      display: inline-flex;
      align-items: center;
      line-height: 1;
    }

    .view-switcher-btn svg {
      width: 15px;
      height: 15px;
      flex-shrink: 0;
      display: block;
    }

    .view-switcher-btn:hover {
      color: var(--text-primary);
      background: color-mix(in srgb, var(--bg-primary) 40%, transparent);
    }

    .view-switcher-btn.active,
    .view-switcher-btn.active:hover {
      background: transparent;
      color: color-mix(in srgb, var(--switcher-accent) 78%, var(--text-primary));
    }

    .view-switcher-btn:focus-visible {
      outline: 2px solid color-mix(in srgb, var(--switcher-accent) 55%, transparent);
      outline-offset: 1px;
    }

    @keyframes os-slide-down {
      from { opacity: 0; transform: translateY(-6px); }
      to { opacity: 1; transform: none; }
    }

    @media print {
      :host {
        display: none !important;
      }
    }
  `;

  constructor() {
    super();
    this.menuOpen = false;
    this.styleMenuOpen = false;
    this.contentType = ''; // default
    this.filename = 'Preview';
    this.fileKey = '';
    this.viewMode = 'document'; // 'document' | 'diagram' (for DBML)
    this.yjvNodeCount = 0;
    this.yjvParseOk = true;
    this.zoomPercent = 100;
  }

  protected updated(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('fileKey')) {
      const input = this.renderRoot.querySelector<HTMLInputElement>('.structured-filter');
      if (input) input.value = '';
    }
  }

  private isStructuredViewer(): boolean {
    return this.contentType === 'yaml' || this.contentType === 'json';
  }

  private handleStructuredFilter(e: Event): void {
    const value = (e.target as HTMLInputElement).value;
    this.dispatchEvent(
      new CustomEvent('yjv-filter-change', { detail: { value }, bubbles: true, composed: true })
    );
  }

  private dispatchViewerEvent(name: string): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
  }

  private handleCopyAction(): void {
    if (this.isStructuredViewer()) {
      this.dispatchViewerEvent('copy-formatted');
      return;
    }
    this.handleCopyRich();
  }

  private renderStructuredControls(): TemplateResult {
    const nodeLabel = this.yjvParseOk
      ? `${this.yjvNodeCount} node${this.yjvNodeCount === 1 ? '' : 's'}`
      : 'Parse error';
    return html`
      <div class="structured-tools" role="group" aria-label="Structured data controls">
        <span class="structured-count">${nodeLabel}</span>
        <input
          class="structured-filter"
          type="text"
          placeholder="Filter keys or values..."
          aria-label="Filter keys or values"
          spellcheck="false"
          autocomplete="off"
          @input=${this.handleStructuredFilter}
        />
        ${this.yjvParseOk
          ? html`
              <button
                class="os-toolbar-btn structured-detail-btn"
                data-tooltip="Expand all nodes"
                aria-label="Expand all nodes"
                @click=${() => this.dispatchViewerEvent('yjv-expand-all')}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 13 12 18 17 13"></polyline><polyline points="7 6 12 11 17 6"></polyline></svg>
              </button>
              <button
                class="os-toolbar-btn structured-detail-btn"
                data-tooltip="Collapse all nodes"
                aria-label="Collapse all nodes"
                @click=${() => this.dispatchViewerEvent('yjv-collapse-all')}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 11 12 6 17 11"></polyline><polyline points="7 18 12 13 17 18"></polyline></svg>
              </button>
            `
          : ''}
      </div>
    `;
  }

  private isStandaloneDiagram(): boolean {
    return this.contentType === 'mermaid' || this.contentType === 'plantuml';
  }

  private dispatchDiagramEvent(name: string): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
  }

  private renderDiagramActions(): TemplateResult {
    return html`
      <div class="diagram-actions" role="group" aria-label="Diagram controls">
        <button
          class="os-toolbar-btn"
          data-tooltip="Zoom out (Ctrl/Cmd+-)"
          aria-label="Zoom out"
          @click=${() => this.dispatchDiagramEvent('diagram-zoom-out')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="21" y2="21"></line><line x1="7.5" y1="10.5" x2="13.5" y2="10.5"></line></svg>
        </button>
        <button
          class="diagram-zoom-btn"
          data-tooltip="Reset zoom (100%)"
          aria-label="Reset zoom to 100%"
          @click=${() => this.dispatchDiagramEvent('diagram-reset-zoom')}
        >${Math.round(this.zoomPercent)}%</button>
        <button
          class="os-toolbar-btn"
          data-tooltip="Zoom in (Ctrl/Cmd+=)"
          aria-label="Zoom in"
          @click=${() => this.dispatchDiagramEvent('diagram-zoom-in')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="21" y2="21"></line><line x1="7.5" y1="10.5" x2="13.5" y2="10.5"></line><line x1="10.5" y1="7.5" x2="10.5" y2="13.5"></line></svg>
        </button>
        <button
          class="os-toolbar-btn"
          data-tooltip="Fit to screen"
          aria-label="Fit to screen"
          @click=${() => this.dispatchDiagramEvent('diagram-fit')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
        </button>
        <button
          class="os-toolbar-btn"
          data-tooltip="Copy diagram source"
          aria-label="Copy diagram source"
          @click=${() => this.dispatchDiagramEvent('diagram-copy-source')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="11" height="11" rx="2" ry="2"></rect><path d="M5 7V5a2 2 0 0 1 2-2h2"></path><rect x="3" y="9" width="11" height="11" rx="2" ry="2"></rect></svg>
        </button>
        <button
          class="os-toolbar-btn"
          data-tooltip="Export SVG"
          aria-label="Export SVG"
          @click=${() => this.handleExport('export-svg')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"></path><polyline points="7 10 12 15 17 10"></polyline><path d="M4 20h16"></path></svg>
        </button>
      </div>
    `;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._clickOutsideHandler = (e: Event) => {
      if ((this.menuOpen || this.styleMenuOpen) && !e.composedPath().includes(this)) {
        this.menuOpen = false;
        this.styleMenuOpen = false;
      }
    };
    window.addEventListener('click', this._clickOutsideHandler);
    this._settingsSubs.push(
      settingsService.tableStyle$.subscribe(() => this.requestUpdate()),
      settingsService.mermaidLightTheme$.subscribe(() => this.requestUpdate()),
      settingsService.mermaidDarkTheme$.subscribe(() => this.requestUpdate()),
      settingsService.mermaidFit$.subscribe(() => this.requestUpdate()),
      settingsService.tintColor$.subscribe(() => this.requestUpdate())
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._clickOutsideHandler) {
      window.removeEventListener('click', this._clickOutsideHandler);
    }
    this._settingsSubs.forEach((s) => s.unsubscribe());
    this._settingsSubs = [];
  }

  private handleTableStyleChange(e: Event): void {
    settingsService.setTableStyle((e.target as HTMLSelectElement).value as TableStyle);
  }

  private handleMermaidLightChange(e: Event): void {
    settingsService.setMermaidLightTheme((e.target as HTMLSelectElement).value as MermaidThemeChoice);
  }

  private handleMermaidDarkChange(e: Event): void {
    settingsService.setMermaidDarkTheme((e.target as HTMLSelectElement).value as MermaidThemeChoice);
  }

  private handleMermaidFitChange(e: Event): void {
    settingsService.setMermaidFit((e.target as HTMLSelectElement).value as MermaidFitMode);
  }

  private handleTintColorChange(e: Event): void {
    settingsService.setTintColor((e.target as HTMLInputElement).value);
  }

  private handleTintColorReset = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    settingsService.resetTintColor();
  };

  private showStyleButton(): boolean {
    return Boolean(this.contentType);
  }

  private getFormatIcon(contentType: string): TemplateResult {
    switch (contentType) {
      case 'markdown':
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.5" width="12" height="11" rx="2"></rect><path d="M5 10V6l2 2 2-2v4M11.2 6v4m0 0-1.3-1.4m1.3 1.4 1.3-1.4"></path></svg>`;
      case 'swagger':
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 3c-1 0-1.5.5-1.5 1.5V6c0 .8-.4 1.3-1 1.5.6.2 1 .7 1 1.5v1.5c0 1 .5 1.5 1.5 1.5M10.5 3c1 0 1.5.5 1.5 1.5V6c0 .8.4 1.3 1 1.5-.6.2-1 .7-1 1.5v1.5c0 1-.5 1.5-1.5 1.5"></path><circle cx="8" cy="8" r="1.2"></circle></svg>`;
      case 'yaml':
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2M7 4h6M3 8h2M7 8h6M3 12h2M7 12h6"></path></svg>`;
      case 'json':
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3c-1.2 0-1.8.6-1.8 1.8V6c0 .8-.5 1.3-1.2 1.5.7.2 1.2.7 1.2 1.5v1.2c0 1.2.6 1.8 1.8 1.8M10 3c1.2 0 1.8.6 1.8 1.8V6c0 .8.5 1.3 1.2 1.5-.7.2-1.2.7-1.2 1.5v1.2c0 1.2-.6 1.8-1.8 1.8"></path><circle cx="8" cy="8" r="0.8" fill="currentColor"></circle></svg>`;
      case 'dbml':
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="8" cy="4" rx="5" ry="2"></ellipse><path d="M3 4v4c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8v4c0 1.1 2.2 2 5 2s5-.9 5-2V8"></path></svg>`;
      case 'mermaid':
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="4" height="3" rx="1"></rect><rect x="10" y="10" width="4" height="3" rx="1"></rect><rect x="10" y="3" width="4" height="3" rx="1"></rect><path d="M6 4.5h4M4 6v5h6"></path></svg>`;
      case 'plantuml':
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="4" cy="3.5" r="1.5"></circle><circle cx="4" cy="12.5" r="1.5"></circle><circle cx="12" cy="8" r="1.5"></circle><path d="M4 5v6M4 7l6.5 1M4 9l6.5-1"></path></svg>`;
      case 'html':
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 5 2.5 8l3 3M10.5 5l3 3-3 3M9 3.5 7 12.5"></path></svg>`;
      default:
        return html`<svg class="format-icon" viewBox="0 0 16 16" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2.5h5l3 3V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z"></path><path d="M9 2.5v3h3"></path></svg>`;
    }
  }

  setViewMode(mode: string): void {
    this.viewMode = mode;
    this.dispatchEvent(new CustomEvent('view-mode-change', { detail: { mode } }));
  }

  getExportOptions(): ExportOption[] {
    const isDiagram = this.contentType === 'mermaid' || this.contentType === 'plantuml' || (this.contentType === 'dbml' && this.viewMode === 'diagram');
    
    if (isDiagram) {
      const options: ExportOption[] = [];
      if (!this.isStandaloneDiagram()) {
        options.push({ label: 'Export SVG', event: 'export-svg', icon: this.getSvgIcon() });
      }
      options.push(
        { label: 'Export PNG', event: 'export-png', icon: this.getPngIcon() },
        { label: 'Export PDF', event: 'export-pdf', icon: this.getPdfIcon() }
      );
      return options;
    }
    if (this.contentType === 'html') {
      return [
        { label: 'Export HTML', event: 'export-html', icon: this.getHtmlIcon() },
        { label: 'Export PDF', event: 'export-pdf', icon: this.getPdfIcon() },
        { label: 'Export PDF (cover page)', event: 'export-pdf-cover', icon: this.getPdfIcon() }
      ];
    }
    return [
      { label: 'Export HTML (Offline)', event: 'export-html-offline', icon: this.getHtmlIcon() },
      { label: 'Export HTML (CDN Hosted)', event: 'export-html-cdn', icon: this.getHtmlIcon() },
      { label: 'Export PDF', event: 'export-pdf', icon: this.getPdfIcon() },
      { label: 'Export PDF (cover page)', event: 'export-pdf-cover', icon: this.getPdfIcon() }
    ];
  }

  handleCopyRich(): void {
    this.dispatchEvent(new CustomEvent('copy-rich', { bubbles: true, composed: true }));
  }

  handleExport(eventName: string): void {
    this.menuOpen = false;
    this.dispatchEvent(new CustomEvent(eventName, { bubbles: true, composed: true }));
  }

  getExportIcon(): TemplateResult {
    return html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>`;
  }

  getSvgIcon(): TemplateResult {
    return html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`;
  }

  getPngIcon(): TemplateResult {
    return html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;
  }

  getHtmlIcon(): TemplateResult {
    return html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`;
  }

  getPdfIcon(): TemplateResult {
    return html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`;
  }

  getFormatMeta(): { label: string; color: string } {
    const formats: Record<string, { label: string; color: string }> = {
      markdown: { label: 'MARKDOWN', color: '#3b82f6' },
      swagger: { label: 'OPENAPI', color: '#10b981' },
      yaml: { label: 'YAML', color: '#f59e0b' },
      json: { label: 'JSON', color: '#eab308' },
      dbml: { label: 'DBML', color: '#8b5cf6' },
      mermaid: { label: 'MERMAID', color: '#14b8a6' },
      plantuml: { label: 'PLANTUML', color: '#f97316' },
      html: { label: 'HTML', color: '#ef4444' }
    };
    return formats[this.contentType] || {
      label: this.contentType.toUpperCase(),
      color: 'var(--text-secondary)'
    };
  }

  private renderStylePopover(): TemplateResult {
    const themeLabel = (value: string) => {
      if (value === 'vscode') return 'VS Code (auto)';
      if (value === 'spectre') return 'Spectre (auto)';
      return value.charAt(0).toUpperCase() + value.slice(1);
    };
    const fitLabel = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
    const showMermaid =
      this.contentType === 'markdown' ||
      this.contentType === 'mermaid' ||
      (this.contentType === 'dbml' && this.viewMode === 'diagram');
    const tint = settingsService.tintColor$.value;
    return html`
      <div class="style-popover" @click=${(e: Event) => e.stopPropagation()}>
        <div class="style-title">Preview Style</div>
        <label class="style-row">
          <span>Tint color</span>
          <span class="tint-color-control">
            <input
              type="color"
              class="tint-color-input"
              .value=${tint || DEFAULT_TINT_COLOR}
              @input=${this.handleTintColorChange}
              aria-label="Preview tint color"
              title="Accent tint used for links, highlights, and controls"
            />
            ${tint
              ? html`<button
                  type="button"
                  class="tint-reset-btn"
                  @click=${this.handleTintColorReset}
                  title="Reset to default tint"
                  aria-label="Reset tint color"
                >Reset</button>`
              : ''}
          </span>
        </label>
        ${this.contentType === 'markdown'
          ? html`
              <label class="style-row">
                <span>Table style</span>
                <select @change=${this.handleTableStyleChange} aria-label="Markdown table style">
                  ${TABLE_STYLES.map(
                    (style) => html`<option value=${style} ?selected=${settingsService.tableStyle$.value === style}>${fitLabel(style)}</option>`
                  )}
                </select>
              </label>
            `
          : ''}
        ${showMermaid
          ? html`
              <label class="style-row">
                <span>Mermaid light</span>
                <select @change=${this.handleMermaidLightChange} aria-label="Mermaid light theme">
                  ${MERMAID_THEME_CHOICES.map(
                    (choice) => html`<option value=${choice} ?selected=${settingsService.mermaidLightTheme$.value === choice}>${themeLabel(choice)}</option>`
                  )}
                </select>
              </label>
              <label class="style-row">
                <span>Mermaid dark</span>
                <select @change=${this.handleMermaidDarkChange} aria-label="Mermaid dark theme">
                  ${MERMAID_THEME_CHOICES.map(
                    (choice) => html`<option value=${choice} ?selected=${settingsService.mermaidDarkTheme$.value === choice}>${themeLabel(choice)}</option>`
                  )}
                </select>
              </label>
            `
          : ''}
        ${this.contentType === 'markdown'
          ? html`
              <label class="style-row">
                <span>Diagram fit</span>
                <select @change=${this.handleMermaidFitChange} aria-label="Diagram fit mode">
                  ${MERMAID_FIT_MODES.map(
                    (fit) => html`<option value=${fit} ?selected=${settingsService.mermaidFit$.value === fit}>${fitLabel(fit)}</option>`
                  )}
                </select>
              </label>
            `
          : ''}
      </div>
    `;
  }

  render() {
    if (!this.contentType) {
      return html``;
    }

    const options = this.getExportOptions();
    const format = this.getFormatMeta();

    let titleContent;
    if (this.contentType === 'dbml' && this.breadcrumb) {
      titleContent = html`
        <div class="dbml-breadcrumb">
          <span class="dbml-breadcrumb-item" @click=${() => this.dispatchEvent(new CustomEvent('breadcrumb-navigate', { detail: { target: 'root' } }))}>
            ${this.breadcrumb.project || 'ROOT'}
          </span>
          ${this.breadcrumb.group ? html`
            <span class="dbml-breadcrumb-sep">/</span>
            <span class="dbml-breadcrumb-item ${!this.breadcrumb.entity ? 'active' : ''}" @click=${() => this.dispatchEvent(new CustomEvent('breadcrumb-navigate', { detail: { target: 'group', path: this.breadcrumb?.groupPath } }))}>
              ${this.breadcrumb.group}
            </span>
          ` : ''}
          ${this.breadcrumb.entity ? html`
            <span class="dbml-breadcrumb-sep">/</span>
            <span class="dbml-breadcrumb-item active">
              ${this.breadcrumb.entity}
            </span>
          ` : ''}
        </div>
      `;
    } else {
      titleContent = html`<span class="filename">${this.filename}</span>`;
    }

    return html`
      ${titleContent}

      ${this.isStructuredViewer() ? this.renderStructuredControls() : ''}

      ${this.isStandaloneDiagram() ? this.renderDiagramActions() : ''}

      ${this.showStyleButton()
        ? html`
            <div class="style-container" @click=${(e: Event) => e.stopPropagation()}>
              <button
                class="os-toolbar-btn ${this.styleMenuOpen ? 'active' : ''}"
                data-tooltip="Preview style & tint color"
                aria-label="Preview style and tint color"
                @click=${() => {
                  this.menuOpen = false;
                  this.styleMenuOpen = !this.styleMenuOpen;
                }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"></line><line x1="4" y1="10" x2="4" y2="3"></line><line x1="12" y1="21" x2="12" y2="12"></line><line x1="12" y1="8" x2="12" y2="3"></line><line x1="20" y1="21" x2="20" y2="16"></line><line x1="20" y1="12" x2="20" y2="3"></line><line x1="1" y1="14" x2="7" y2="14"></line><line x1="9" y1="8" x2="15" y2="8"></line><line x1="17" y1="16" x2="23" y2="16"></line></svg>
              </button>
              ${this.styleMenuOpen ? this.renderStylePopover() : ''}
            </div>
          `
        : ''}

      ${!this.isStandaloneDiagram()
        ? html`
            <button
              class="os-toolbar-btn"
              data-tooltip=${this.isStructuredViewer() ? 'Copy formatted document' : 'Copy preview as rich text'}
              aria-label=${this.isStructuredViewer() ? 'Copy formatted document' : 'Copy preview as rich text'}
              @click=${() => this.handleCopyAction()}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="11" height="11" rx="2" ry="2"></rect><path d="M5 7V5a2 2 0 0 1 2-2h2"></path><rect x="3" y="9" width="11" height="11" rx="2" ry="2"></rect></svg>
            </button>
          `
        : ''}
      
      <div class="os-export-container">
        <button 
          class="os-toolbar-btn os-export-btn ${this.menuOpen ? 'active' : ''}" 
          data-tooltip="Export options"
          aria-label="Export options"
          @click=${(e: Event) => {
            e.stopPropagation();
            this.styleMenuOpen = false;
            this.menuOpen = !this.menuOpen;
          }}
          aria-label="Export options"
        >
          ${this.getExportIcon()}
        </button>
        
        ${this.menuOpen ? html`
          <div class="os-export-menu">
            ${options.map(option => html`
              <button 
                class="os-export-item" 
                @click=${() => this.handleExport(option.event)}
                title=${option.label}
              >
                ${option.icon}
                <span>${option.label}</span>
              </button>
            `)}
          </div>
        ` : ''}
      </div>

      ${this.contentType === 'dbml' ? html`
        <div
          class="view-switcher ${this.viewMode === 'diagram' ? 'is-erd' : 'is-doc'}"
          role="group"
          aria-label="DBML view mode"
        >
          <span class="view-switcher-thumb" aria-hidden="true"></span>
          <button
            class="view-switcher-btn ${this.viewMode !== 'diagram' ? 'active' : ''}"
            @click=${() => this.setViewMode('document')}
            data-tooltip="Document view"
            aria-label="Document view"
            aria-pressed=${this.viewMode !== 'diagram'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>
          </button>
          <button
            class="view-switcher-btn ${this.viewMode === 'diagram' ? 'active' : ''}"
            @click=${() => this.setViewMode('diagram')}
            data-tooltip="ERD diagram view"
            aria-label="ERD diagram view"
            aria-pressed=${this.viewMode === 'diagram'}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="9" height="7" rx="1.6"/><path d="M3 7.2h9"/><rect x="12" y="13" width="9" height="7" rx="1.6"/><path d="M12 16.2h9"/><path d="M12 7.5h2a2 2 0 0 1 2 2v3.5"/></svg>
          </button>
        </div>
      ` : ''}

      <span class="format-chip" data-tooltip="Document format: ${format.label.toUpperCase()}" style="--format-color: ${format.color}">
        ${this.getFormatIcon(this.contentType)}<span>${format.label.toUpperCase()}</span>
      </span>
    `;
  }
}

customElements.define('tool-bar', ToolBar);
