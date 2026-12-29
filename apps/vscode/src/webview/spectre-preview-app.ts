import { LitElement, html, type TemplateResult } from 'lit';
import type { WorkspaceFile } from '../../../../packages/core/types/workspace';
import { exporterService, extractExportableContent } from '../../../../packages/preview/rendering/file-exporter.js';
import { resolverService } from '../../../../packages/core/openapi/spec-resolver.js';
import { copyPlainText, copyRichHtml } from '../../../../packages/ui/clipboard';
import { showToast } from '../../../../packages/ui/toast';
import {
  classifyStructuredDocument,
  countStructuredNodes,
  parseStructuredContent
} from '../../../../packages/core/openapi/structured-document';
import { findWorkspaceFile, resolvePath } from '../../../../packages/core/workspace/path-utils';
import { postToHost } from './bridge';
import { setShimActiveFile } from './shims/project-manager-shim';

import '../../../../packages/preview/viewers/markdown-viewer';
import '../../../../packages/preview/viewers/dbml-viewer.js';
import '../../../../packages/preview/viewers/diagram-viewer.js';
import '../../../../packages/preview/viewers/swagger-viewer';
import '../../../../packages/preview/viewers/html-viewer';
import '../../../../packages/preview/viewers/yaml-json-viewer';
import '../../../../packages/ui/tool-bar';
import type { DbmlBreadcrumb } from '../../../../packages/ui/tool-bar';
import '../../../../packages/preview/code-viewer.css';
import './preview-shell.css';

interface HostActiveFile {
  path: string;
  content: string;
  type?: 'file' | 'dir';
  projectKey?: string;
}

interface HostActiveMessage {
  type?: string;
  activeFile: HostActiveFile | null;
  unsupportedFile?: string;
  theme?: string;
  settings?: unknown;
  projectName?: string;
}

interface HostWorkspaceMessage {
  type?: string;
  files?: WorkspaceFile[];
  truncated?: boolean;
}

type PlaceholderKind = 'loading' | 'empty' | 'unsupported';

const SUPPORTED_FORMATS = [
  'Markdown',
  'OpenAPI / Swagger',
  'DBML',
  'Mermaid',
  'PlantUML',
  'YAML / JSON',
  'HTML'
];

type DiagramViewerElement = HTMLElement & {
  zoomIn?: () => void;
  zoomOut?: () => void;
  resetZoom?: () => void;
  fitToScreen?: () => void;
  getSVGElement?: () => Element | null;
  renderRoot?: ParentNode;
};

type YamlJsonViewerElement = HTMLElement & {
  resetView?: () => void;
  setFilter?: (query: string) => void;
  expandAll?: () => void;
  collapseAll?: () => void;
  copyFormatted?: () => Promise<void>;
};

function resolveContentType(files: WorkspaceFile[], file: WorkspaceFile | null): string {
  if (!file) return '';
  const path = file.path.toLowerCase();
  if (path.endsWith('.md') || path.endsWith('.markdown')) return 'markdown';
  if (
    path.endsWith('.puml') ||
    path.endsWith('.plantuml') ||
    path.endsWith('.wsd') ||
    path.endsWith('.pu') ||
    path.endsWith('.iuml')
  ) {
    return 'plantuml';
  }
  if (path.endsWith('.mermaid') || path.endsWith('.mmd')) return 'mermaid';
  if (path.endsWith('.yaml') || path.endsWith('.yml') || path.endsWith('.json')) {
    return classifyStructuredDocument(files, file);
  }
  if (path.endsWith('.html') || path.endsWith('.htm')) return 'html';
  if (path.endsWith('.dbml')) return 'dbml';
  return '';
}

function ensureSwaggerCss(): void {
  const href = window.__ASSETS__?.swaggerCssUri;
  if (!href) return;
  if (document.getElementById('spectre-swagger-css')) return;
  const link = document.createElement('link');
  link.id = 'spectre-swagger-css';
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

export class SpectrePreviewApp extends LitElement {
  static properties = {
    activeFile: { attribute: false },
    files: { attribute: false },
    theme: { attribute: false },
    contentType: { state: true },
    projectName: { attribute: false },
    viewMode: { state: true },
    _dbmlBreadcrumb: { state: true },
    _diagramZoom: { state: true },
    _outlineOpen: { state: true },
    placeholderKind: { state: true },
    unsupportedFile: { state: true },
    workspaceReady: { state: true }
  };

  declare activeFile: WorkspaceFile | null;
  declare files: WorkspaceFile[];
  declare theme: string;
  declare contentType: string;
  declare projectName: string;
  declare viewMode: string;
  declare _dbmlBreadcrumb: DbmlBreadcrumb | null;
  declare _diagramZoom: number;
  declare _outlineOpen: boolean;
  declare placeholderKind: PlaceholderKind;
  declare unsupportedFile: string;
  truncated: boolean;
  declare workspaceReady: boolean;

  private _lastPath = '';
  private _yjvSummary: { key: string; ok: boolean; nodeCount: number } = {
    key: '',
    ok: true,
    nodeCount: 0
  };

  createRenderRoot(): this {
    return this;
  }

  constructor() {
    super();
    this.activeFile = null;
    this.files = [];
    this.theme = 'light';
    this.contentType = '';
    this.projectName = 'workspace';
    this.viewMode = 'document';
    this._dbmlBreadcrumb = null;
    this._diagramZoom = 100;
    this._outlineOpen = false;
    this.placeholderKind = 'loading';
    this.unsupportedFile = '';
    this.truncated = false;
    this.workspaceReady = false;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('click', this._handleClick);
    this.addEventListener('open-tab', this._handleOpenTab);
    this.addEventListener('outline-open-change', this._handleOutlineOpenChange);
    window.addEventListener('keydown', this._diagramKeyHandler);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('click', this._handleClick);
    this.removeEventListener('open-tab', this._handleOpenTab);
    this.removeEventListener('outline-open-change', this._handleOutlineOpenChange);
    window.removeEventListener('keydown', this._diagramKeyHandler);
  }

  public setTheme(theme: string): void {
    const next = theme === 'dark' ? 'dark' : 'light';
    this.theme = next;
    document.documentElement.setAttribute('data-theme', next);
  }

  public applyActiveMessage(message: HostActiveMessage): void {
    if (message.theme === 'dark' || message.theme === 'light') {
      this.setTheme(message.theme);
    }
    if (typeof message.projectName === 'string' && message.projectName) {
      this.projectName = message.projectName;
    }

    const active = message.activeFile;
    if (!active || !active.path) {
      this.activeFile = null;
      this.contentType = '';
      this.viewMode = 'document';
      this._dbmlBreadcrumb = null;
      this._diagramZoom = 100;
      this._outlineOpen = false;
      this._lastPath = '';
      setShimActiveFile(null);
      const unsupported =
        typeof message.unsupportedFile === 'string' ? message.unsupportedFile : '';
      this.unsupportedFile = unsupported;
      this.placeholderKind = unsupported ? 'unsupported' : 'empty';
      return;
    }

    const activeFile: WorkspaceFile = {
      projectKey: 'workspace',
      path: active.path,
      content: active.content || '',
      type: 'file'
    };
    const files = this.files.slice();
    const existingIndex = files.findIndex((file) => file.path === activeFile.path);
    if (existingIndex >= 0) {
      files[existingIndex] = activeFile;
    } else {
      files.push(activeFile);
    }

    const pathChanged = this._lastPath !== activeFile.path;
    this.files = files;
    this.activeFile = activeFile;
    this.contentType = resolveContentType(files, activeFile);
    this.unsupportedFile = '';
    if (pathChanged) {
      this._lastPath = activeFile.path;
      this.viewMode = 'document';
      this._dbmlBreadcrumb = null;
      this._diagramZoom = 100;
      this._outlineOpen = false;
      void this.updateComplete.then(() => {
        this.getYamlJsonViewer()?.resetView?.();
      });
    }
    setShimActiveFile({ path: activeFile.path, content: activeFile.content });
    if (this.contentType === 'swagger') ensureSwaggerCss();
  }

  public applyWorkspaceMessage(message: HostWorkspaceMessage): void {
    const files: WorkspaceFile[] = Array.isArray(message.files)
      ? message.files.map((file) => ({ ...file }))
      : [];
    const active = this.activeFile;
    if (active) {
      const existingIndex = files.findIndex((file) => file.path === active.path);
      if (existingIndex >= 0) {
        files[existingIndex] = active;
      } else {
        files.push(active);
      }
    }
    this.truncated = Boolean(message.truncated);
    this.workspaceReady = true;
    this.files = files;
    if (active) {
      this.contentType = resolveContentType(files, active);
      if (this.contentType === 'swagger') ensureSwaggerCss();
    }
  }

  private _handleClick = (e: Event): void => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const workspaceLink = target.closest('.workspace-link') as HTMLElement | null;
    if (workspaceLink) {
      e.preventDefault();
      const refPath = workspaceLink.getAttribute('data-href') || '';
      if (!refPath || refPath.startsWith('#')) return;
      const rawPath = refPath.split('#')[0].split('?')[0];
      if (/^(https?:|mailto:|data:|blob:)/i.test(rawPath)) {
        postToHost({ type: 'open-external', href: refPath });
        return;
      }
      const activePath = this.activeFile?.path || '';
      const clean = rawPath.startsWith('/')
        ? rawPath.replace(/^\/+/, '')
        : resolvePath(activePath, rawPath);
      const found = findWorkspaceFile(this.files, clean, rawPath);
      postToHost({ type: 'open-file', path: found ? found.path : clean || rawPath });
      return;
    }

    const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
    if (anchor) {
      const href = anchor.getAttribute('href') || '';
      if (href.startsWith('#')) {
        e.preventDefault();
        let id = href.slice(1);
        try {
          id = decodeURIComponent(id);
        } catch {
          // keep raw id
        }
        const container = this.querySelector('#previewer-target');
        const heading = id && container
          ? Array.from(container.querySelectorAll<HTMLElement>('[id]')).find((el) => el.id === id)
          : null;
        if (heading && typeof heading.scrollIntoView === 'function') {
          heading.scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
        return;
      }
      if (/^(https?:|mailto:)/i.test(href)) {
        e.preventDefault();
        postToHost({ type: 'open-external', href });
      }
    }
  };

  private _handleOpenTab = (e: Event): void => {
    const detail = (e as CustomEvent<{ path?: string }>).detail;
    if (detail?.path) {
      postToHost({ type: 'open-file', path: detail.path });
    }
  };

  private _handleOutlineOpenChange = (e: Event): void => {
    const open = Boolean((e as CustomEvent<{ open?: boolean }>).detail?.open);
    this._outlineOpen = open;
  };

  private _handleOutlineToggle = (): void => {
    this._outlineOpen = !this._outlineOpen;
  };

  private _handleViewModeChange = (e: CustomEvent<{ mode: string }>): void => {
    this.viewMode = e.detail.mode;
    if (this.viewMode === 'diagram') this._outlineOpen = false;
  };

  private _diagramKeyHandler = (e: KeyboardEvent): void => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (this.contentType !== 'mermaid' && this.contentType !== 'plantuml') return;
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

  private getActiveDiagramViewer(): DiagramViewerElement | null {
    return this.querySelector('#previewer-target diagram-viewer') as DiagramViewerElement | null;
  }

  private getYamlJsonViewer(): YamlJsonViewerElement | null {
    return this.querySelector('#previewer-target yaml-json-viewer') as YamlJsonViewerElement | null;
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
    const text = this.activeFile?.content || '';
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

  private getProjectName(): string {
    return this.projectName || 'workspace';
  }

  private findRootSpecFile(): WorkspaceFile | undefined {
    return this.files.find(
      (file) =>
        file.type === 'file' &&
        (file.path === 'openapi.yaml' ||
          file.path.endsWith('/openapi.yaml') ||
          file.path === 'swagger.yaml' ||
          file.path.endsWith('/swagger.yaml') ||
          file.path === 'openapi.json' ||
          file.path.endsWith('/openapi.json') ||
          file.path === 'swagger.json' ||
          file.path.endsWith('/swagger.json'))
    );
  }

  private resolveSpecEntrypoint(): string {
    let entrypoint = this.activeFile?.path || '';
    const lower = entrypoint.toLowerCase();
    const isRootCandidate =
      lower.endsWith('/openapi.yaml') ||
      lower.endsWith('/openapi.json') ||
      lower.endsWith('/swagger.yaml') ||
      lower.endsWith('/swagger.json') ||
      lower === 'openapi.yaml' ||
      lower === 'openapi.json' ||
      lower === 'swagger.yaml' ||
      lower === 'swagger.json';
    if (!isRootCandidate) {
      const rootFile = this.findRootSpecFile();
      if (rootFile) entrypoint = rootFile.path;
    }
    return entrypoint;
  }

  private handleExportHTML = (): void => {
    void this.exportHTML('offline');
  };

  private handleExportHTMLOffline = (): void => {
    void this.exportHTML('offline');
  };

  private handleExportHTMLCdn = (): void => {
    void this.exportHTML('cdn');
  };

  private async exportHTML(mode: 'offline' | 'cdn'): Promise<void> {
    if (!this.activeFile) return;
    const path = this.activeFile.path.toLowerCase();
    const isMarkdown = path.endsWith('.md') || path.endsWith('.markdown');
    const isPuml =
      path.endsWith('.puml') ||
      path.endsWith('.plantuml') ||
      path.endsWith('.wsd') ||
      path.endsWith('.pu') ||
      path.endsWith('.iuml');
    const isMermaid = path.endsWith('.mermaid') || path.endsWith('.mmd');
    const isHtml = path.endsWith('.html') || path.endsWith('.htm');
    const isDbml = path.endsWith('.dbml');

    const container = this.querySelector('#previewer-target');
    const renderedHtml = await extractExportableContent(container, this.activeFile.path, mode);
    const projectName = this.getProjectName();

    let scope: string | null | undefined = null;
    if (isDbml && container) {
      const dbmlViewer = (container.querySelector('#active-dbml-viewer') ||
        container.querySelector('dbml-viewer')) as { activeEntityPath?: string | null } | null;
      if (dbmlViewer) scope = dbmlViewer.activeEntityPath;
    }

    if (isMarkdown || isDbml) {
      await exporterService.exportMarkdownHTML(projectName, this.activeFile, renderedHtml, scope as null, mode);
    } else if (isPuml || isMermaid) {
      await exporterService.exportDiagramHTML(projectName, this.activeFile, renderedHtml, mode);
    } else if (isHtml) {
      await exporterService.exportRawHTML(projectName, this.activeFile);
    } else if (this.contentType === 'yaml' || this.contentType === 'json') {
      await exporterService.exportStructuredHTML(projectName, this.activeFile, mode);
    } else {
      const entrypoint = this.resolveSpecEntrypoint();
      const { spec } = resolverService.resolve(this.files, entrypoint) as {
        spec?: Record<string, unknown>;
      };
      if (!spec) {
        showToast('Could not resolve spec to export.', 'error');
        return;
      }
      await exporterService.exportSwaggerHTML(projectName, this.activeFile, spec, null, mode);
    }
  }

  private handleExportPDF = (): void => {
    void this.exportPDF(false);
  };

  private handleExportPDFCover = (): void => {
    void this.exportPDF(true);
  };

  private async exportPDF(cover: boolean): Promise<void> {
    if (!this.activeFile) return;
    if (this.contentType === 'swagger') {
      const entrypoint = this.resolveSpecEntrypoint();
      const { spec } = resolverService.resolve(this.files, entrypoint) as {
        spec?: Record<string, unknown>;
      };
      if (!spec) {
        showToast('Could not resolve spec to export.', 'error');
        return;
      }
      await exporterService.exportSwaggerPDF(this.getProjectName(), this.activeFile, spec);
    } else {
      let scope: string | null | undefined = null;
      if (this.activeFile.path.toLowerCase().endsWith('.dbml')) {
        const container = this.querySelector('#previewer-target');
        const dbmlViewer = (container?.querySelector('#active-dbml-viewer') ||
          container?.querySelector('dbml-viewer')) as { activeEntityPath?: string | null } | null;
        if (dbmlViewer) scope = dbmlViewer.activeEntityPath;
      }
      await exporterService.exportDocumentPDF(
        this.getProjectName(),
        this.activeFile,
        scope as null,
        { cover }
      );
    }
  }

  private handleExportSVG = (): void => {
    void this.exportSVG();
  };

  private async exportSVG(): Promise<void> {
    const container = this.querySelector('#previewer-target');
    const viewer = container?.querySelector('diagram-viewer') as DiagramViewerElement | null;
    const svg = viewer?.getSVGElement ? viewer.getSVGElement() : container?.querySelector('svg');
    await exporterService.exportDiagramSVG(this.getProjectName(), this.activeFile, svg);
  }

  private handleExportPNG = (): void => {
    void this.exportPNG();
  };

  private async exportPNG(): Promise<void> {
    const container = this.querySelector('#previewer-target');
    const viewer = container?.querySelector('diagram-viewer') as DiagramViewerElement | null;
    const svg = viewer?.getSVGElement ? viewer.getSVGElement() : container?.querySelector('svg');
    await exporterService.exportDiagramPNG(this.getProjectName(), this.activeFile, svg);
  }

  private handleCopyRich = (): void => {
    void this.copyRichText();
  };

  private handleCopyMarkdown = (): void => {
    void this.copyMarkdown();
  };

  private async copyMarkdown(): Promise<void> {
    if (!this.activeFile) return;
    const container = this.querySelector('#previewer-target');
    const dbmlViewer = (container?.querySelector('#active-dbml-viewer') ||
      container?.querySelector('dbml-viewer')) as { getExportMarkdown?: () => string } | null;
    const markdown = dbmlViewer?.getExportMarkdown?.() || '';
    if (!markdown) {
      showToast('Nothing to copy', 'error');
      return;
    }
    const ok = await copyPlainText(markdown);
    showToast(ok ? 'Copied preview as Markdown' : 'Copy failed', ok ? 'success' : 'error');
  }

  private async copyRichText(): Promise<void> {
    if (!this.activeFile) return;
    const container = this.querySelector('#previewer-target');
    if (!container) return;
    const selectors = [
      '.markdown-preview',
      '.dbml-main-content',
      '.swagger-ui',
      '.yaml-json-content',
      '.yjv-viewer',
      '.diagram-viewer-canvas'
    ];
    let target: HTMLElement | null = null;
    for (const selector of selectors) {
      const candidate = Array.from(container.querySelectorAll<HTMLElement>(selector)).find(
        (el) => !el.closest('[hidden]')
      );
      if (candidate) {
        target = candidate;
        break;
      }
    }
    target = target || (container as HTMLElement);
    const clone = target.cloneNode(true) as HTMLElement;
    clone
      .querySelectorAll('.render-loader-overlay, .inline-diagram-toolbar, .mermaid-zoom-reset-btn, .copy-btn')
      .forEach((el) => el.remove());
    const htmlContent = clone.innerHTML;
    const plain = target.innerText || target.textContent || '';
    const ok = await copyRichHtml(htmlContent, plain);
    if (ok) {
      showToast('Copied rendered content as rich text', 'success');
    } else {
      showToast('Could not copy rich text (clipboard unavailable)', 'error');
    }
  }

  private renderViewerLoading(message: string): TemplateResult {
    return html`
      <div class="spectre-vsix-placeholder viewer-pending">
        <div class="spectre-vsix-spinner" aria-hidden="true"></div>
        <p class="spectre-vsix-placeholder-title">${message}</p>
      </div>
    `;
  }

  private renderViewer(): TemplateResult {
    const ct = this.contentType;
    if (!this.activeFile) return html``;

    // Multi-file viewers need the workspace map before resolving $ref/include
    // targets; otherwise the first render briefly shows false missing-file
    // warnings until the workspace payload arrives.
    if (!this.workspaceReady && (ct === 'swagger' || ct === 'dbml')) {
      return this.renderViewerLoading(
        ct === 'swagger' ? 'Resolving OpenAPI workspace\u2026' : 'Resolving DBML workspace\u2026'
      );
    }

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
          .code=${this.activeFile.content || ''}
          .type=${ct}
          .theme=${this.theme}
          .files=${this.files}
          .activeFilePath=${this.activeFile.path || ''}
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
        <html-viewer .activeFile=${this.activeFile} .theme=${this.theme}></html-viewer>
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
          @breadcrumb-change=${(e: CustomEvent<DbmlBreadcrumb>) => {
            this._dbmlBreadcrumb = e.detail;
          }}
        ></dbml-viewer>
      `;
    }

    return html``;
  }

  private renderPlaceholder(): TemplateResult {
    if (this.placeholderKind === 'loading') {
      return html`
        <div class="code-viewer-container">
          <div class="spectre-vsix-placeholder">
            <div class="spectre-vsix-spinner" aria-hidden="true"></div>
            <p class="spectre-vsix-placeholder-title">Preparing preview…</p>
          </div>
        </div>
      `;
    }

    const isUnsupported = this.placeholderKind === 'unsupported';
    const title = isUnsupported
      ? html`No preview for <code>${this.unsupportedFile}</code>`
      : 'No file preview open';
    const message = isUnsupported
      ? 'Spectre does not have a viewer for this file type. Select a supported file to preview it here.'
      : html`Open a supported file and click the Spectre preview icon, or run <strong>Spectre: Open Preview</strong>.`;

    return html`
      <div class="code-viewer-container">
        <div class="spectre-vsix-placeholder">
          <div class="spectre-vsix-card">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="9" y1="15" x2="15" y2="15"></line>
            </svg>
            <h2>${title}</h2>
            <p class="spectre-vsix-message">${message}</p>
            <div class="spectre-vsix-label">Supported formats</div>
            <div class="spectre-vsix-formats">
              ${SUPPORTED_FORMATS.map(
                (format) => html`<span class="spectre-vsix-format">${format}</span>`
              )}
            </div>
            <p class="spectre-vsix-hint">
              You can also choose <strong>Spectre Viewer</strong> from
              <em>Reopen Editor With…</em>.
            </p>
          </div>
        </div>
      </div>
    `;
  }

  render(): TemplateResult {
    if (!this.activeFile) {
      return this.renderPlaceholder();
    }
    const filename = this.activeFile.path.split('/').pop() || '';
    const isStructured = this.contentType === 'yaml' || this.contentType === 'json';
    const yjvSummary = isStructured
      ? this.getYjvSummary(this.activeFile)
      : { ok: true, nodeCount: 0 };
    return html`
      <div class="code-viewer-container">
        <tool-bar
          .filename=${filename}
          .fileKey=${isStructured ? this.activeFile.path || '' : ''}
          .contentType=${this.contentType}
          .viewMode=${this.viewMode}
          .outlineOpen=${this._outlineOpen}
          .zoomPercent=${this._diagramZoom}
          .breadcrumb=${this._dbmlBreadcrumb}
          .yjvNodeCount=${yjvSummary.nodeCount}
          .yjvParseOk=${yjvSummary.ok}
          @breadcrumb-navigate=${(e: CustomEvent) => {
            const viewer = this.querySelector('#active-dbml-viewer') as
              | (HTMLElement & { handleBreadcrumbNavigation?: (detail: unknown) => void })
              | null;
            if (viewer && viewer.handleBreadcrumbNavigation) {
              viewer.handleBreadcrumbNavigation(e.detail);
            }
          }}
          @view-mode-change=${this._handleViewModeChange}
          @outline-toggle=${this._handleOutlineToggle}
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
        <div id="previewer-target">${this.renderViewer()}</div>
      </div>
    `;
  }
}

customElements.define('spectre-preview-app', SpectrePreviewApp);
