import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../services/project-manager';
import { resolverService } from '../../utils/spec-resolver.js';
import { exporterService } from '../../utils/file-exporter.js';
import type { WorkspaceFile } from '../../types/workspace';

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
      this.host.activeFile = af;
      this.triggerPreviewUpdate();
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
   * Determines the content type from the active file extension
   * and sets host.currentContentType for declarative rendering.
   */
  updatePreview(): void {
    if (!this.host.activeFile) {
      this.host.currentContentType = '';
      this.host.requestUpdate();
      return;
    }

    const path = this.host.activeFile.path.toLowerCase();
    const isMarkdown = path.endsWith('.md') || path.endsWith('.markdown');
    const isPuml = path.endsWith('.puml') || path.endsWith('.plantuml') || path.endsWith('.pu');
    const isMermaid = path.endsWith('.mermaid') || path.endsWith('.mmd');
    const isYamlOrJson = path.endsWith('.yaml') || path.endsWith('.yml') || path.endsWith('.json');
    const isHtml = path.endsWith('.html') || path.endsWith('.htm');
    const isDbml = path.endsWith('.dbml');

    if (isMarkdown) {
      this.host.currentContentType = 'markdown';
    } else if (isPuml) {
      this.host.currentContentType = 'plantuml';
    } else if (isMermaid) {
      this.host.currentContentType = 'mermaid';
    } else if (isYamlOrJson) {
      this.host.currentContentType = 'swagger';
    } else if (isHtml) {
      this.host.currentContentType = 'html';
    } else if (isDbml) {
      this.host.currentContentType = 'dbml';
    } else {
      this.host.currentContentType = '';
    }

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

  async handleExportHTML(): Promise<void> {
    if (!this.host.activeFile) return;

    const path = this.host.activeFile.path.toLowerCase();
    const isMarkdown = path.endsWith('.md') || path.endsWith('.markdown');
    const isPuml = path.endsWith('.puml') || path.endsWith('.plantuml') || path.endsWith('.pu');
    const isMermaid = path.endsWith('.mermaid') || path.endsWith('.mmd');
    const isHtml = path.endsWith('.html') || path.endsWith('.htm');
    const isDbml = path.endsWith('.dbml');

    const container = this.host.querySelector('#previewer-target');
    let renderedHtml = '';
    if (container) {
      const viewer = container.querySelector('diagram-viewer') as (HTMLElement & { renderRoot?: ParentNode }) | null;
      const dbmlViewer = (container.querySelector('#active-dbml-viewer') || container.querySelector('dbml-viewer')) as (HTMLElement & {
        getExportHtml?: () => Promise<string>;
        activeEntityPath?: string | null;
      }) | null;
      if (viewer) {
        const canvas = viewer.renderRoot?.querySelector('.diagram-viewer-canvas') || viewer.querySelector('.diagram-viewer-canvas');
        renderedHtml = canvas ? canvas.innerHTML : container.innerHTML;
      } else if (isDbml && dbmlViewer && typeof dbmlViewer.getExportHtml === 'function') {
        renderedHtml = await dbmlViewer.getExportHtml();
      } else {
        renderedHtml = container.innerHTML;
      }
    }
    const projectName = this.getProjectName();

    let scope: string | null | undefined = null;
    if (isDbml && container) {
      const dbmlViewer = (container.querySelector('#active-dbml-viewer') || container.querySelector('dbml-viewer')) as {
        activeEntityPath?: string | null;
      } | null;
      if (dbmlViewer) scope = dbmlViewer.activeEntityPath;
    }

    if (isMarkdown || isDbml) {
      exporterService.exportMarkdownHTML(projectName, this.host.activeFile, renderedHtml, scope as null);
    } else if (isPuml || isMermaid) {
      exporterService.exportDiagramHTML(projectName, this.host.activeFile, renderedHtml);
    } else if (isHtml) {
      exporterService.exportRawHTML(projectName, this.host.activeFile);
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
      exporterService.exportSwaggerHTML(projectName, this.host.activeFile, spec);
    }
  }

  handleExportPDF(): void {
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
      exporterService.exportSwaggerPDF(projectName, this.host.activeFile, spec);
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
      exporterService.exportDocumentPDF(this.getProjectName(), this.host.activeFile, scope as null);
    }
  }

  handleExportSVG(): void {
    const container = this.host.querySelector('#previewer-target');
    const viewer = container?.querySelector('diagram-viewer') as (HTMLElement & {
      getSVGElement?: () => Element | null;
    }) | null;
    const svg = viewer?.getSVGElement ? viewer.getSVGElement() : container?.querySelector('svg');
    const projectName = this.getProjectName();
    exporterService.exportDiagramSVG(projectName, this.host.activeFile, svg);
  }

  handleExportPNG(): void {
    const container = this.host.querySelector('#previewer-target');
    const viewer = container?.querySelector('diagram-viewer') as (HTMLElement & {
      getSVGElement?: () => Element | null;
    }) | null;
    const svg = viewer?.getSVGElement ? viewer.getSVGElement() : container?.querySelector('svg');
    const projectName = this.getProjectName();
    exporterService.exportDiagramPNG(projectName, this.host.activeFile, svg);
  }
}
