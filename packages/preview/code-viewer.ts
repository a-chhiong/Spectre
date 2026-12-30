import { LitElement, html, type TemplateResult } from 'lit';
import { ViewerController } from './viewer-controller';
import { projectManager } from '../state/project-manager';
import { commandService } from '../state/commands';
import { settingsService } from '../state/settings';
import { showToast } from '../ui/toast';
import { parseStructuredContent, countStructuredNodes } from '../core/openapi/structured-document';
import './code-viewer.css';
import 'highlight.js/styles/github.css';

// Import viewer components to register custom elements
import './viewers/markdown-viewer';
import './viewers/dbml-viewer.js';
import './viewers/diagram-viewer.js';
import './viewers/swagger-viewer';
import './viewers/html-viewer';
import './viewers/yaml-json-viewer';
import '../ui/tool-bar';
import type { DbmlBreadcrumb } from '../ui/tool-bar';
import type { WorkspaceFile } from '../core/types/workspace';

export class CodeViewer extends LitElement {
  static properties = {
    activeFile: { type: Object },
    files: { type: Array },
    theme: { type: String },
    viewMode: { type: String },
    suspended: { type: Boolean },
    _dbmlBreadcrumb: { type: Object, state: true },
    _diagramZoom: { type: Number, state: true },
    _outlineOpen: { type: Boolean, state: true }
  };

  activeFile: WorkspaceFile | null;
  files: WorkspaceFile[];
  theme: string;
  currentContentType: string;
  viewMode: string;
  suspended: boolean;
  _dbmlBreadcrumb: DbmlBreadcrumb | null;
  _diagramZoom: number;
  _outlineOpen: boolean;
  private _lastYjvPath = '';
  private _yjvSummary: { key: string; ok: boolean; nodeCount: number } = {
    key: '',
    ok: true,
    nodeCount: 0
  };
  private viewerController: ViewerController;
  private _commandDisposers: Array<() => void> = [];
  private _editorScrollHandler?: (e: Event) => void;
  private _diagramKeyHandler?: (e: KeyboardEvent) => void;
  private _syncingPreview = false;
  private _lastPreviewSyncAt = 0;

  // Override to render in Light DOM so global CSS (markdown.css, dbdocs.css, Swagger UI) applies directly
  createRenderRoot(): this {
    return this;
  }

  constructor() {
    super();
    this.activeFile = null;
    this.files = [];
    this.theme = 'light';
    this.currentContentType = ''; // 'markdown', 'plantuml', 'mermaid', 'swagger', 'dbml', 'html'
    this.viewMode = 'document'; // default
    this.suspended = false;
    this._dbmlBreadcrumb = null;
    this._diagramZoom = 100;
    this._outlineOpen = false;

    // Instantiate the slim coordinator controller
    this.viewerController = new ViewerController(this);
  }

  willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('activeFile')) {
      const nextPath = this.activeFile?.path || '';
      if (nextPath !== this._lastYjvPath) {
        const previousPath = this._lastYjvPath;
        this._lastYjvPath = nextPath;
        this._outlineOpen = false;
        if (previousPath) {
          this.getYamlJsonViewer()?.resetView?.();
        }
      }
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._commandDisposers.push(
      commandService.register({
        id: 'viewer.copyRichText',
        title: 'Copy Preview as Rich Text',
        category: 'Export',
        keywords: 'clipboard word google docs html',
        run: () => this.viewerController.handleCopyRichText()
      })
    );
    this._editorScrollHandler = (e: Event) => {
      if (!settingsService.scrollSync$.value) return;
      const detail = (e as CustomEvent<{ ratio?: number; path?: string }>).detail;
      if (!detail || typeof detail.ratio !== 'number') return;
      const activePath = projectManager.activeFile$.value?.path || '';
      if (detail.path && activePath && detail.path !== activePath) return;
      this.syncPreviewScroll(detail.ratio);
    };
    window.addEventListener('spectre-editor-scroll', this._editorScrollHandler);
    this.addEventListener('scroll', this._handlePreviewScroll, true);
    this.addEventListener('outline-open-change', this.handleOutlineOpenChange);

    this._diagramKeyHandler = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (this.currentContentType !== 'mermaid' && this.currentContentType !== 'plantuml') return;
      if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        this.getActiveDiagramViewer()?.zoomIn?.();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        this.getActiveDiagramViewer()?.zoomOut?.();
      } else if (e.key === '0') {
        e.preventDefault();
        this.getActiveDiagramViewer()?.resetZoom?.();
      }
    };
    window.addEventListener('keydown', this._diagramKeyHandler);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._commandDisposers.forEach((d) => d());
    this._commandDisposers = [];
    if (this._editorScrollHandler) {
      window.removeEventListener('spectre-editor-scroll', this._editorScrollHandler);
    }
    if (this._diagramKeyHandler) {
      window.removeEventListener('keydown', this._diagramKeyHandler);
    }
    this.removeEventListener('scroll', this._handlePreviewScroll, true);
    this.removeEventListener('outline-open-change', this.handleOutlineOpenChange);
  }

  private handleOutlineOpenChange = (e: Event): void => {
    const open = Boolean((e as CustomEvent<{ open?: boolean }>).detail?.open);
    this._outlineOpen = open;
  };

  private handleOutlineToggle = (): void => {
    this._outlineOpen = !this._outlineOpen;
  };

  private handleViewModeChange = (e: CustomEvent<{ mode: string }>): void => {
    this.viewMode = e.detail.mode;
    if (this.viewMode === 'diagram') this._outlineOpen = false;
  };

  private getActiveDiagramViewer(): (HTMLElement & {
    zoomIn?: () => void;
    zoomOut?: () => void;
    resetZoom?: () => void;
    fitToScreen?: () => void;
  }) | null {
    return this.querySelector('#previewer-target diagram-viewer');
  }

  private getYamlJsonViewer(): (HTMLElement & {
    resetView?: () => void;
    setFilter?: (query: string) => void;
    expandAll?: () => void;
    collapseAll?: () => void;
    copyFormatted?: () => Promise<void>;
  }) | null {
    return this.querySelector('#previewer-target yaml-json-viewer');
  }

  private handleYjvFilterChange = (e: CustomEvent<{ value: string }>): void => {
    this.getYamlJsonViewer()?.setFilter?.(e.detail?.value ?? '');
  };

  private handleYjvExpandAll = (): void => {
    this.getYamlJsonViewer()?.expandAll?.();
  };

  private handleYjvCollapseAll = (): void => {
    this.getYamlJsonViewer()?.collapseAll?.();
  };

  private handleCopyFormatted = (): void => {
    void this.getYamlJsonViewer()?.copyFormatted?.();
  };

  private getYjvSummary(file: WorkspaceFile | null): { ok: boolean; nodeCount: number } {
    if (!file) return { ok: true, nodeCount: 0 };
    const key = `${file.path}\u0000${file.content}`;
    if (this._yjvSummary.key !== key) {
      const parsed = parseStructuredContent(file.path, file.content);
      this._yjvSummary = {
        key,
        ok: parsed.ok,
        nodeCount: parsed.ok ? countStructuredNodes(parsed.data) : 0
      };
    }
    return this._yjvSummary;
  }

  private handleDiagramZoomIn = (): void => {
    this.getActiveDiagramViewer()?.zoomIn?.();
  };

  private handleDiagramZoomOut = (): void => {
    this.getActiveDiagramViewer()?.zoomOut?.();
  };

  private handleDiagramResetZoom = (): void => {
    this.getActiveDiagramViewer()?.resetZoom?.();
  };

  private handleDiagramFit = (): void => {
    this.getActiveDiagramViewer()?.fitToScreen?.();
  };

  private handleCopyDiagramSource = async (): Promise<void> => {
    const text = projectManager.activeFile$.value?.content || '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied diagram source', 'success');
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      showToast(ok ? 'Copied diagram source' : 'Copy failed', ok ? 'success' : 'error');
    }
  };

  private getPreviewScrollContainer(): HTMLElement | null {
    const target = this.querySelector('#previewer-target');
    if (!target) return null;
    const candidates = [
      '.markdown-viewer-host',
      '.dbml-main-content',
      '.swagger-viewer-host',
      '.yaml-json-viewer-host',
      '.diagram-viewer-viewport',
      '.html-viewer-host'
    ];
    for (const selector of candidates) {
      const el = Array.from(target.querySelectorAll<HTMLElement>(selector)).find(
        (candidate) => !candidate.closest('[hidden]')
      );
      if (el) return el;
    }
    return target as HTMLElement;
  }

  private syncPreviewScroll(ratio: number): void {
    const el = this.getPreviewScrollContainer();
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) return;
    const targetTop = Math.max(0, Math.min(max, ratio * max));
    if (Math.abs(el.scrollTop - targetTop) < 1) return;
    this._syncingPreview = true;
    this._lastPreviewSyncAt = Date.now();
    el.scrollTop = targetTop;
    setTimeout(() => {
      this._syncingPreview = false;
    }, 80);
  }

  private _handlePreviewScroll = (e: Event): void => {
    if (!settingsService.scrollSync$.value) return;
    if (this._syncingPreview || Date.now() - this._lastPreviewSyncAt < 80) return;
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.scrollHeight !== 'number') return;
    const max = target.scrollHeight - target.clientHeight;
    if (max <= 50) return;
    const ratio = Math.max(0, Math.min(1, target.scrollTop / max));
    window.dispatchEvent(
      new CustomEvent('spectre-preview-scroll', {
        detail: { ratio, path: projectManager.activeFile$.value?.path || '' }
      })
    );
  };

  firstUpdated(): void {
    // Safely trigger initial preview rendering once elements are mounted
    this.viewerController.updatePreview();
  }

  handleExportHTML = (): void => {
    void this.viewerController.handleExportHTML('offline');
  };

  handleExportHTMLOffline = (): void => {
    void this.viewerController.handleExportHTML('offline');
  };

  handleExportHTMLCdn = (): void => {
    void this.viewerController.handleExportHTML('cdn');
  };

  handleExportPDF = (): void => {
    void this.viewerController.handleExportPDF(false);
  };

  handleExportPDFCover = (): void => {
    void this.viewerController.handleExportPDF(true);
  };

  handleExportSVG = (): void => {
    void this.viewerController.handleExportSVG();
  };

  handleExportPNG = (): void => {
    void this.viewerController.handleExportPNG();
  };

  handleCopyRich = (): void => {
    void this.viewerController.handleCopyRichText();
  };

  handleCopyMarkdown = (): void => {
    void this.viewerController.handleCopyMarkdown();
  };

  /**
   * Renders the appropriate viewer component based on currentContentType.
   * Each viewer component is self-contained and manages its own rendering lifecycle.
   */
  renderViewer(): TemplateResult {
    const ct = this.currentContentType;

    if (ct === 'markdown') {
      return html`
        <markdown-viewer
          .activeFile=${this.activeFile}
          .files=${this.files}
          .theme=${this.theme}
          .outlineOpen=${this._outlineOpen}
        ></markdown-viewer>
      `;
    }

    if (ct === 'plantuml' || ct === 'mermaid') {
      return html`
        <diagram-viewer
          .code=${this.activeFile?.content || ''}
          .type=${ct}
          .theme=${this.theme}
          .files=${this.files}
          .activeFilePath=${this.activeFile?.path || ''}
          .hideFloatingControls=${true}
          @zoom-change=${(e: CustomEvent<{ percent: number }>) => {
            this._diagramZoom = e.detail?.percent ?? 100;
          }}
        ></diagram-viewer>
      `;
    }

    if (ct === 'swagger') {
      return html`
        <swagger-viewer
          .activeFile=${this.activeFile}
          .files=${this.files}
          .theme=${this.theme}
        ></swagger-viewer>
      `;
    }

    if (ct === 'html') {
      return html`
        <html-viewer
          .activeFile=${this.activeFile}
          .theme=${this.theme}
        ></html-viewer>
      `;
    }

    if (ct === 'yaml' || ct === 'json') {
      return html`
        <yaml-json-viewer
          .activeFile=${this.activeFile}
          .files=${this.files}
          .theme=${this.theme}
        ></yaml-json-viewer>
      `;
    }

    if (ct === 'dbml') {
      return html`
        <dbml-viewer
          id="active-dbml-viewer"
          .activeFile=${this.activeFile}
          .files=${this.files}
          .theme=${this.theme}
          .viewMode=${this.viewMode}
          .outlineOpen=${this._outlineOpen}
          @breadcrumb-change=${(e: CustomEvent<DbmlBreadcrumb>) => { this._dbmlBreadcrumb = e.detail; }}
        ></dbml-viewer>
      `;
    }

    // No matching viewer — return empty fragment
    return html``;
  }

  render() {
    // When another workspace surface (e.g. Git) is covering the editor/preview,
    // keep the heavy viewers unmounted so startup hydration never parses and
    // lays out diagrams that the user cannot even see yet.
    if (this.suspended) return html``;
    const filename = this.activeFile ? (this.activeFile.path.split('/').pop() || '') : '';
    const isStructured = this.currentContentType === 'yaml' || this.currentContentType === 'json';
    const yjvSummary = isStructured ? this.getYjvSummary(this.activeFile) : { ok: true, nodeCount: 0 };
    return html`
      <div class="code-viewer-container">
        ${this.activeFile ? html`
          <tool-bar
            .filename=${filename}
            .fileKey=${isStructured ? (this.activeFile?.path || '') : ''}
            .contentType=${this.currentContentType}
            .viewMode=${this.viewMode}
            .outlineOpen=${this._outlineOpen}
            .zoomPercent=${this._diagramZoom}
            .breadcrumb=${this._dbmlBreadcrumb}
            .yjvNodeCount=${yjvSummary.nodeCount}
            .yjvParseOk=${yjvSummary.ok}
            @breadcrumb-navigate=${(e: CustomEvent) => {
              const viewer = this.renderRoot.querySelector('#active-dbml-viewer') as (HTMLElement & {
                handleBreadcrumbNavigation?: (detail: unknown) => void;
              }) | null;
              if (viewer && viewer.handleBreadcrumbNavigation) {
                viewer.handleBreadcrumbNavigation(e.detail);
              }
            }}
            @view-mode-change=${this.handleViewModeChange}
            @outline-toggle=${this.handleOutlineToggle}
            @yjv-filter-change=${this.handleYjvFilterChange}
            @yjv-expand-all=${this.handleYjvExpandAll}
            @yjv-collapse-all=${this.handleYjvCollapseAll}
            @copy-formatted=${this.handleCopyFormatted}
            @export-html=${this.handleExportHTML}
            @export-html-offline=${this.handleExportHTMLOffline}
            @export-html-cdn=${this.handleExportHTMLCdn}
            @export-pdf=${this.handleExportPDF}
            @export-pdf-cover=${this.handleExportPDFCover}
            @export-svg=${this.handleExportSVG}
            @export-png=${this.handleExportPNG}
            @copy-rich=${this.handleCopyRich}
            @copy-markdown=${this.handleCopyMarkdown}
            @diagram-zoom-in=${this.handleDiagramZoomIn}
            @diagram-zoom-out=${this.handleDiagramZoomOut}
            @diagram-reset-zoom=${this.handleDiagramResetZoom}
            @diagram-fit=${this.handleDiagramFit}
            @diagram-copy-source=${() => void this.handleCopyDiagramSource()}
          ></tool-bar>
        ` : ''}
        <div id="previewer-target">
          ${this.renderViewer()}
        </div>
      </div>
    `;
  }
}

customElements.define('code-viewer', CodeViewer);
