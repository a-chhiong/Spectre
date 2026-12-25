import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../workspace/src/services/project-manager';
import { resolverService } from '../../../../core/src/domain/openapi/spec-resolver.js';
import { exporterService, extractExportableContent } from '../../rendering/file-exporter.js';
import { copyPlainText, copyRichHtml } from '../../clipboard';
import { showToast } from '../../components/toast';
import { classifyStructuredDocument } from '../../../../core/src/domain/openapi/structured-document';
import type { WorkspaceFile } from '../../../../core/src/types/workspace';

export interface ViewerHost extends ReactiveControllerHost, HTMLElement {
  files: WorkspaceFile[];
  activeFile: WorkspaceFile | null;
  theme: string;
  currentContentType: string;
}

/**
 * ViewerController — Slim coordinator for the viewer system.
 *
 * Responsibilities:
 * - State subscriptions: files$, activeFile$, theme$ → pushes to host
 * - File-type routing: Determines currentContentType based on extension
 * - Export dispatch: Forwards export actions to active child viewer
 * - open-ref-file link interception: Workspace-level cross-file navigation
 */
export class ViewerController implements ReactiveController {
  private host: ViewerHost;
  private subs: Subscription[];
  private _updateTimeout: ReturnType<typeof setTimeout> | null;
  private _clickHandler?: (e: Event) => void;
  private _openTabHandler?: (e: Event) => void;

  constructor(host: ViewerHost) {
    (this.host = host).addController(this);
    
    this.subs = [];
    this._updateTimeout = null;
  }

  hostConnected(): void {
    this.subs.push(projectManager.files$.subscribe(f => {
      this.host.files = f;
      this.triggerPreviewUpdate();
    }));

    this.subs.push(projectManager.activeFile$.subscribe(af => {
      // Classify synchronously so the render that follows never pairs the new file
      // with the previous file's viewer/content type (which caused diagram flashes).
      this.host.currentContentType = this.resolveContentType(af);
      this.host.activeFile = af;
      this.host.requestUpdate();
    }));

    this.subs.push(projectManager.theme$.subscribe(t => {
      this.host.theme = t;
      this.triggerPreviewUpdate();
    }));

    // Intercept clicks on workspace links for cross-file navigation
    this._clickHandler = (e: Event) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const link = target.closest('.workspace-link');
      if (link) {
        e.preventDefault();
        const refPath = link.getAttribute('data-href');

        this.host.dispatchEvent(new CustomEvent('open-ref-file', {
          detail: { refPath },
          bubbles: true,
          composed: true
        }));
      }
    };
    this.host.addEventListener('click', this._clickHandler);

    // Intercept open-tab events emitted by core components (like swagger-viewer)
    this._openTabHandler = (e: Event) => {
      const detail = (e as CustomEvent<{ path?: string }>).detail;
      if (detail?.path) {
        projectManager.openTab(detail.path);
      }
    };
    this.host.addEventListener('open-tab', this._openTabHandler);
  }

  hostDisconnected(): void {
    this.subs.forEach(s => s.unsubscribe());
    this.subs = [];
    if (this._clickHandler) {
      this.host.removeEventListener('click', this._clickHandler);
    }
    if (this._openTabHandler) {
      this.host.removeEventListener('open-tab', this._openTabHandler);
    }
    if (this._updateTimeout) clearTimeout(this._updateTimeout);
  }

  triggerPreviewUpdate(): void {
    if (this._updateTimeout) clearTimeout(this._updateTimeout);
    this._updateTimeout = setTimeout(() => this.updatePreview(), 50);
  }

  /**
   * Resolves the viewer content type for a file (extension first, then
   * OpenAPI vs generic YAML/JSON classification).
   */
  private resolveContentType(file: WorkspaceFile | null): string {
    if (!file) return '';

    const path = file.path.toLowerCase();
    const isMarkdown = path.endsWith('.md') || path.endsWith('.markdown');
    const isPuml =
      path.endsWith('.puml') ||
      path.endsWith('.plantuml') ||
      path.endsWith('.wsd') ||
      path.endsWith('.pu') ||
      path.endsWith('.iuml');
    const isMermaid = path.endsWith('.mermaid') || path.endsWith('.mmd');
    const isYamlOrJson = path.endsWith('.yaml') || path.endsWith('.yml') || path.endsWith('.json');
    const isHtml = path.endsWith('.html') || path.endsWith('.htm');
    const isDbml = path.endsWith('.dbml');

    if (isMarkdown) return 'markdown';
    if (isPuml) return 'plantuml';
    if (isMermaid) return 'mermaid';
    if (isYamlOrJson) return classifyStructuredDocument(this.host.files, file);
    if (isHtml) return 'html';
    if (isDbml) return 'dbml';
    return '';
  }

  /**
   * Determines the content type from the active file extension
   * and sets host.currentContentType for declarative rendering.
   */
  updatePreview(): void {
    this.host.currentContentType = this.resolveContentType(this.host.activeFile);
    this.host.requestUpdate();
  }

  // ── EXPORT HANDLERS ──

  getProjectName(): string {
    const project = projectManager.projects$.value.find(p => p.key === projectManager.currentProjectKey$.value);
    return project ? project.name : 'project';
  }

  findRootSpecFile(): WorkspaceFile | undefined {
    return this.host.files.find(f =>
      f.type === 'file' &&
      (f.path === 'openapi.yaml' || f.path.endsWith('/openapi.yaml') ||
       f.path === 'swagger.yaml' || f.path.endsWith('/swagger.yaml') ||
       f.path === 'openapi.json' || f.path.endsWith('/openapi.json') ||
       f.path === 'swagger.json' || f.path.endsWith('/swagger.json'))
    );
  }

  async handleExportHTML(mode: 'offline' | 'cdn' = 'offline'): Promise<void> {
    if (!this.host.activeFile) return;

    const path = this.host.activeFile.path.toLowerCase();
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

    const container = this.host.querySelector('#previewer-target') as HTMLElement | null;
    const renderedHtml = await extractExportableContent(container, this.host.activeFile.path, mode);
    const projectName = this.getProjectName();

    let scope: string | null | undefined = null;
    if (isDbml && container) {
      const dbmlViewer = (container.querySelector('#active-dbml-viewer') || container.querySelector('dbml-viewer')) as {
        activeEntityPath?: string | null;
      } | null;
      if (dbmlViewer) scope = dbmlViewer.activeEntityPath;
    }

    if (isMarkdown || isDbml) {
      await exporterService.exportMarkdownHTML(projectName, this.host.activeFile, renderedHtml, scope as null, mode);
    } else if (isPuml || isMermaid) {
      await exporterService.exportDiagramHTML(projectName, this.host.activeFile, renderedHtml, mode);
    } else if (isHtml) {
      await exporterService.exportRawHTML(projectName, this.host.activeFile);
    } else if (this.host.currentContentType === 'yaml' || this.host.currentContentType === 'json') {
      await exporterService.exportStructuredHTML(projectName, this.host.activeFile, mode);
    } else {
      // Swagger spec export
      let entrypoint = this.host.activeFile.path;
      const isRootCandidate = entrypoint === 'openapi.yaml' || entrypoint.endsWith('/openapi.yaml') ||
        entrypoint === 'swagger.yaml' || entrypoint.endsWith('/swagger.yaml') ||
        entrypoint === 'openapi.json' || entrypoint.endsWith('/openapi.json') ||
        entrypoint === 'swagger.json' || entrypoint.endsWith('/swagger.json');
      if (!isRootCandidate) {
        const rootFile = this.findRootSpecFile();
        if (rootFile) entrypoint = rootFile.path;
      }
      const { spec } = resolverService.resolve(this.host.files, entrypoint) as { spec?: Record<string, unknown> };
      if (!spec) {
        alert('Could not resolve spec to export.');
        return;
      }
      await exporterService.exportSwaggerHTML(projectName, this.host.activeFile, spec, null, mode);
    }
  }

  async handleExportPDF(cover = false): Promise<void> {
    if (!this.host.activeFile) return;

    if (this.host.currentContentType === 'swagger') {
      const projectName = this.getProjectName();
      let entrypoint = this.host.activeFile.path;
      const isRootCandidate = entrypoint === 'openapi.yaml' || entrypoint.endsWith('/openapi.yaml') ||
        entrypoint === 'swagger.yaml' || entrypoint.endsWith('/swagger.yaml') ||
        entrypoint === 'openapi.json' || entrypoint.endsWith('/openapi.json') ||
        entrypoint === 'swagger.json' || entrypoint.endsWith('/swagger.json');
      if (!isRootCandidate) {
        const rootFile = this.findRootSpecFile();
        if (rootFile) entrypoint = rootFile.path;
      }
      const { spec } = resolverService.resolve(this.host.files, entrypoint) as { spec?: Record<string, unknown> };
      if (!spec) {
        alert('Could not resolve spec to export.');
        return;
      }
      await exporterService.exportSwaggerPDF(projectName, this.host.activeFile, spec);
    } else {
      let scope: string | null | undefined = null;
      const path = this.host.activeFile.path.toLowerCase();
      if (path.endsWith('.dbml')) {
        const container = this.host.querySelector('#previewer-target');
        const dbmlViewer = (container?.querySelector('#active-dbml-viewer') || container?.querySelector('dbml-viewer')) as {
          activeEntityPath?: string | null;
        } | null;
        if (dbmlViewer) scope = dbmlViewer.activeEntityPath;
      }
      await exporterService.exportDocumentPDF(this.getProjectName(), this.host.activeFile, scope as null, { cover });
    }
  }

  async handleExportSVG(): Promise<void> {
    const container = this.host.querySelector('#previewer-target');
    const viewer = container?.querySelector('diagram-viewer') as (HTMLElement & {
      getSVGElement?: () => Element | null;
    }) | null;
    const svg = viewer?.getSVGElement ? viewer.getSVGElement() : container?.querySelector('svg');
    const projectName = this.getProjectName();
    await exporterService.exportDiagramSVG(projectName, this.host.activeFile, svg);
  }

  async handleExportPNG(): Promise<void> {
    const container = this.host.querySelector('#previewer-target');
    const viewer = container?.querySelector('diagram-viewer') as (HTMLElement & {
      getSVGElement?: () => Element | null;
    }) | null;
    const svg = viewer?.getSVGElement ? viewer.getSVGElement() : container?.querySelector('svg');
    const projectName = this.getProjectName();
    await exporterService.exportDiagramPNG(projectName, this.host.activeFile, svg);
  }

  async handleCopyMarkdown(): Promise<void> {
    if (!this.host.activeFile) return;
    const container = this.host.querySelector('#previewer-target');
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

  async handleCopyRichText(): Promise<void> {
    if (!this.host.activeFile) return;
    const container = this.host.querySelector('#previewer-target');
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
      .querySelectorAll(
        '.render-loader-overlay, .inline-diagram-toolbar, .mermaid-zoom-reset-btn, .copy-btn'
      )
      .forEach((el) => el.remove());
    const html = clone.innerHTML;
    const plain = target.innerText || target.textContent || '';
    const ok = await copyRichHtml(html, plain);
    if (ok) {
      showToast('Copied rendered content as rich text', 'success');
    } else {
      showToast('Could not copy rich text (clipboard unavailable)', 'error');
    }
  }
}
