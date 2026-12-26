import { LitElement, html, type PropertyValues } from 'lit';
import { resolverService, sanitizeSpec } from '../../core/openapi/spec-resolver.js';
import { htmlToFragment } from '../../ui/dom-safe';
import type { WorkspaceFile } from '../../core/types/workspace';
import './swagger-viewer.css';

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    return map[ch] || ch;
  });
}

type SwaggerFactory = (config: Record<string, unknown>) => {
  preauthorizeApiKey?: () => void;
};

let cachedSwaggerUI: SwaggerFactory | null = null;
async function getSwaggerUI(): Promise<SwaggerFactory> {
  if (!cachedSwaggerUI) {
    const mod = await import('swagger-ui-dist/swagger-ui-bundle.js');
    cachedSwaggerUI = (mod.default || mod) as SwaggerFactory;
  }
  return cachedSwaggerUI;
}

/**
 * swagger-viewer — Renders OpenAPI/Swagger specifications:
 * - Resolves multi-file specs via resolverService
 * - Detects child spec fragments (shows placeholder with link to parent)
 * - Manages Swagger UI lifecycle (mount/unmount/cleanup)
 * - Handles dark theme via CSS filter
 */
export class SwaggerViewer extends LitElement {
  static properties = {
    activeFile: { type: Object },
    files: { type: Array },
    theme: { type: String }
  };

  activeFile: WorkspaceFile | null;
  files: WorkspaceFile[];
  theme: string;
  private swaggerInstance: { preauthorizeApiKey?: () => void } | null;
  private _renderSeq = 0;

  createRenderRoot(): this {
    return this; // Light DOM — Swagger UI requires global CSS access
  }

  constructor() {
    super();
    this.activeFile = null;
    this.files = [];
    this.theme = 'light';
    this.swaggerInstance = null;
  }

  updated(changedProperties: PropertyValues): void {
    if (changedProperties.has('activeFile') ||
        changedProperties.has('files') ||
        changedProperties.has('theme')) {
      void this.renderContent();
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.cleanupSwagger();
  }

  cleanupSwagger(): void {
    if (this.swaggerInstance) {
      try {
        this.swaggerInstance.preauthorizeApiKey && this.swaggerInstance.preauthorizeApiKey();
      } catch { /* ignore cleanup errors */ }
      this.swaggerInstance = null;
    }
  }

  isRootCandidate(path: string): boolean {
    return path === 'openapi.yaml' || path.endsWith('/openapi.yaml') ||
           path === 'swagger.yaml' || path.endsWith('/swagger.yaml') ||
           path === 'openapi.json' || path.endsWith('/openapi.json') ||
           path === 'swagger.json' || path.endsWith('/swagger.json');
  }

  findParentRootSpec(targetPath: string): WorkspaceFile | undefined {
    const candidates = this.files
      .filter(f => f.type === 'file' && f.path !== targetPath && this.isRootCandidate(f.path))
      .sort((a, b) => {
        const aYaml = /\.(?:ya?ml)$/i.test(a.path) ? 0 : 1;
        const bYaml = /\.(?:ya?ml)$/i.test(b.path) ? 0 : 1;
        return aYaml - bYaml || a.path.localeCompare(b.path);
      });
    for (const candidate of candidates) {
      const rootResult = resolverService.resolve(this.files, candidate.path) as {
        spec?: Record<string, unknown>;
        resolvedFiles?: Set<string>;
      } | null;
      if (rootResult && rootResult.spec && rootResult.resolvedFiles &&
          rootResult.resolvedFiles.has(targetPath)) {
        return candidate;
      }
    }
    return undefined;
  }

  async renderContent(): Promise<void> {
    const seq = ++this._renderSeq;
    const host = this.querySelector('.swagger-viewer-host');
    if (!host) return;

    if (!this.activeFile) {
      this.cleanupSwagger();
      host.replaceChildren(
        htmlToFragment(
          `
        <div class="swagger-viewer-placeholder">
          <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <line x1="9" y1="15" x2="15" y2="15"></line>
          </svg>
          <span>No active preview. Select a spec or document.</span>
        </div>
      `,
          host.ownerDocument
        )
      );
      return;
    }

    const entrypoint = this.activeFile.path;
    const filename = this.activeFile.path.split('/').pop() || '';

    // Check if this is a child spec fragment referenced by any root spec
    if (!this.isRootCandidate(entrypoint)) {
      const rootFile = this.findParentRootSpec(this.activeFile.path);
      if (rootFile) {
        // This is a child fragment — show placeholder
        this.cleanupSwagger();
        const parentName = rootFile.path.split('/').pop() || '';
        host.replaceChildren(
          htmlToFragment(
            `
          <div class="swagger-viewer-placeholder">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/>
              <path d="M14 2v4a2 2 0 0 0 2 2h4"/>
              <path d="M9 15h6"/>
              <path d="M12 12v6"/>
            </svg>
            <h3>Child Reference Fragment</h3>
            <p>
              This file (<code>${escapeHtml(filename)}</code>) is a fragment referenced by the main OpenAPI specification.
              It is not a standalone Swagger root document.
            </p>
            <button class="btn-primary" id="open-parent-btn">
              Open Parent Swagger (${escapeHtml(parentName)})
            </button>
          </div>
        `,
            host.ownerDocument
          )
        );
        const btn = host.querySelector('#open-parent-btn');
        if (btn) {
          btn.addEventListener('click', () => {
            this.dispatchEvent(new CustomEvent('open-tab', {
              detail: { path: rootFile.path },
              bubbles: true,
              composed: true
            }));
          });
        }
        return;
      }
    }

    // Resolve and render the full spec
    const resolvedResult = resolverService.resolve(this.files, entrypoint) as {
      spec?: Record<string, unknown>;
      errors?: string[];
    } | null;
    const { spec } = resolvedResult || {};

    const isValidSpec = spec && typeof spec === 'object' &&
                        (spec.openapi || spec.swagger || spec.paths);

    if (!isValidSpec) {
      this.cleanupSwagger();
      host.replaceChildren(
        htmlToFragment(
          `
        <div class="swagger-viewer-placeholder">
          <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
            <polyline points="14 2 14 8 20 8"></polyline>
            <line x1="9" y1="15" x2="15" y2="15"></line>
          </svg>
          <span>No preview available for "${escapeHtml(filename)}".</span>
        </div>
      `,
          host.ownerDocument
        )
      );
      return;
    }

    let errorBanner = '';
    if (resolvedResult?.errors && resolvedResult.errors.length > 0) {
      errorBanner = `
        <div style="background-color: var(--vscode-inputValidation-warningBackground, #fff3cd); color: var(--vscode-inputValidation-warningForeground, #856404); padding: 10px 15px; border-bottom: 1px solid var(--vscode-inputValidation-warningBorder, #ffeeba); font-family: var(--vscode-font-family, sans-serif); font-size: 13px;">
          <strong style="display: block; margin-bottom: 5px;">Spec Resolution Warnings:</strong>
          <ul style="margin: 0; padding-left: 20px;">
            ${resolvedResult.errors.map(e => `<li style="margin-bottom: 3px;">${escapeHtml(e)}</li>`).join('')}
          </ul>
        </div>
      `;
    }

    // Parse/sanitize before awaiting the Swagger UI bundle so stale renders can
    // be discarded without touching the visible host DOM.
    let sanitizedSpec: Record<string, unknown>;
    try {
      sanitizedSpec = sanitizeSpec(JSON.parse(JSON.stringify(spec))) as Record<string, unknown>;
    } catch (err) {
      if (seq !== this._renderSeq) return;
      const message = err instanceof Error ? err.message : String(err);
      this.cleanupSwagger();
      host.replaceChildren(
        htmlToFragment(
          `
        <div class="swagger-viewer-placeholder">
          <span>Failed to render Swagger UI: ${escapeHtml(message)}</span>
        </div>
      `,
          host.ownerDocument
        )
      );
      return;
    }

    try {
      const SwaggerUI = await getSwaggerUI();
      if (seq !== this._renderSeq || this.activeFile?.path !== entrypoint) return;
      this.cleanupSwagger();

      host.replaceChildren(
        htmlToFragment(
          `
        ${errorBanner}
        <div id="swagger-ui"></div>
      `,
          host.ownerDocument
        )
      );

      this.swaggerInstance = SwaggerUI({
        spec: sanitizedSpec,
        dom_id: '#swagger-ui',
        deepLinking: true
      });
    } catch (err) {
      if (seq !== this._renderSeq) return;
      const message = err instanceof Error ? err.message : String(err);
      this.cleanupSwagger();
      host.replaceChildren(
        htmlToFragment(
          `
        <div class="swagger-viewer-placeholder">
          <span>Failed to render Swagger UI: ${escapeHtml(message)}</span>
        </div>
      `,
          host.ownerDocument
        )
      );
    }
  }

  render() {
    return html`
      <div class="swagger-viewer-host"></div>
    `;
  }
}

customElements.define('swagger-viewer', SwaggerViewer);
