import { LitElement, html, type PropertyValues } from 'lit';
import type { Subscription } from 'rxjs';
import DOMPurify from 'dompurify';
import { highlightCodeBlock } from '../utils/hljs-core';
import { renderDiagrams } from '../utils/diagram-processor.js';
import { MARKDOWN_ADD_ATTR, renderMarkdownToHtml } from '../utils/markdown-render';
import { resolvePlantUmlFences } from '../utils/plantuml-includes';
import { settingsService } from '../services/settings';
import type { WorkspaceFile } from '../types/workspace';
import './markdown-viewer.css';

/**
 * markdown-viewer — Renders standard GitHub-flavored Markdown documents with:
 * - Embedded diagram rendering (mermaid/plantuml fences)
 * - GitHub extras: Alerts, Task Lists, Footnotes, Emoji shortcodes, heading anchors
 * - Generated [TOC] / [[toc]] table of contents
 * - Configurable responsive table styles
 * - Standard relative workspace link navigation (open-ref-file events)
 * - Syntax highlighting via highlight.js
 */
export class MarkdownViewer extends LitElement {
  static properties = {
    activeFile: { type: Object },
    files: { type: Array },
    theme: { type: String }
  };

  activeFile: WorkspaceFile | null;
  files: WorkspaceFile[];
  theme: string;
  private subs: Subscription[] = [];
  private _tableResizeObserver?: ResizeObserver;
  private _tableScrollAbort?: AbortController;
  private _tableScrollTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
  private _tableOverflowFrame?: number;

  createRenderRoot(): this {
    return this; // Light DOM to inherit global .markdown-preview styles
  }

  constructor() {
    super();
    this.activeFile = null;
    this.files = [];
    this.theme = 'light';
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      settingsService.tableStyle$.subscribe(() => {
        void this.renderContent();
      }),
      settingsService.mermaidLightTheme$.subscribe(() => {
        void this.renderContent();
      }),
      settingsService.mermaidDarkTheme$.subscribe(() => {
        void this.renderContent();
      }),
      settingsService.mermaidFit$.subscribe(() => {
        void this.renderContent();
      })
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    this.teardownTableObservers();
  }

  private teardownTableObservers(): void {
    if (this._tableResizeObserver) {
      this._tableResizeObserver.disconnect();
      this._tableResizeObserver = undefined;
    }
    if (this._tableScrollAbort) {
      this._tableScrollAbort.abort();
      this._tableScrollAbort = undefined;
    }
    if (this._tableOverflowFrame != null) {
      cancelAnimationFrame(this._tableOverflowFrame);
      this._tableOverflowFrame = undefined;
    }
  }

  private refreshTableOverflow(): void {
    const preview = this.querySelector<HTMLElement>('.markdown-preview');
    if (!preview) return;
    preview.querySelectorAll<HTMLElement>('.md-table-frame').forEach((frame) => {
      const scroll = frame.querySelector<HTMLElement>('.md-table-scroll');
      if (!scroll) return;
      const overflowing = scroll.scrollWidth > scroll.clientWidth + 1;
      frame.classList.toggle('md-table-overflowing', overflowing);
    });
  }

  private setupTableOverflowTracking(preview: HTMLElement): void {
    this.teardownTableObservers();
    const abort = new AbortController();
    this._tableScrollAbort = abort;

    preview.querySelectorAll<HTMLElement>('.md-table-scroll').forEach((scroll) => {
      scroll.addEventListener(
        'scroll',
        () => {
          scroll.classList.add('is-scrolling');
          const previous = this._tableScrollTimers.get(scroll);
          if (previous) clearTimeout(previous);
          const timer = setTimeout(() => {
            scroll.classList.remove('is-scrolling');
            this._tableScrollTimers.delete(scroll);
          }, 900);
          this._tableScrollTimers.set(scroll, timer);
        },
        { passive: true, signal: abort.signal }
      );
    });

    if (typeof ResizeObserver !== 'undefined') {
      this._tableResizeObserver = new ResizeObserver(() => this.refreshTableOverflow());
      this._tableResizeObserver.observe(preview);
    }

    this.refreshTableOverflow();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => this.refreshTableOverflow());
    }
    this._tableOverflowFrame = requestAnimationFrame(() => {
      this._tableOverflowFrame = undefined;
      this.refreshTableOverflow();
    });
  }

  updated(changedProperties: PropertyValues): void {
    if (changedProperties.has('activeFile') ||
        changedProperties.has('files') ||
        changedProperties.has('theme')) {
      void this.renderContent();
    }
  }

  showLoaderOverlay(): void {
    this.hideLoaderOverlay();
    const container = this.querySelector<HTMLElement>('.markdown-viewer-host');
    if (!container) return;
    const overlay = document.createElement('div');
    overlay.className = 'render-loader-overlay';
    overlay.innerHTML = `
      <svg class="spinner" xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="12" y1="2" x2="12" y2="6"></line>
        <line x1="12" y1="18" x2="12" y2="22"></line>
        <line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>
        <line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>
        <line x1="2" y1="12" x2="6" y2="12"></line>
        <line x1="18" y1="12" x2="22" y2="12"></line>
        <line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>
        <line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>
      </svg>
      <div class="render-loader-text">Rendering...</div>
    `;
    container.style.position = 'relative';
    container.appendChild(overlay);
  }

  hideLoaderOverlay(): void {
    const container = this.querySelector('.markdown-viewer-host');
    if (!container) return;
    const existing = container.querySelector('.render-loader-overlay');
    if (existing) existing.remove();
  }

  async renderContent(): Promise<void> {
    if (!this.activeFile) {
      this.teardownTableObservers();
      const host = this.querySelector('.markdown-viewer-host');
      if (host) {
        host.innerHTML = `
          <div class="markdown-viewer-placeholder">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="9" y1="15" x2="15" y2="15"></line>
            </svg>
            <span>No active preview. Select a document.</span>
          </div>
        `;
      }
      return;
    }

    const host = this.querySelector('.markdown-viewer-host');
    if (!host) return;
    const renderPath = this.activeFile.path;
    const renderContent = this.activeFile.content;

    try {
      const chainResolved = resolvePlantUmlFences(renderContent || '', renderPath, this.files);
      const rawHtml = renderMarkdownToHtml(chainResolved, {
        tableStyle: settingsService.tableStyle$.value
      });
      const htmlContent = DOMPurify.sanitize(rawHtml, {
        ADD_ATTR: MARKDOWN_ADD_ATTR
      });

      // Avoid clobbering newer renders if the user switched files while parsing.
      if (!this.activeFile || this.activeFile.path !== renderPath) return;

      host.innerHTML = `<div class="markdown-preview">${htmlContent}</div>`;

      const previewEl = host.querySelector<HTMLElement>('.markdown-preview');
      if (previewEl) {
        this.setupTableOverflowTracking(previewEl);
      }

      // Syntax highlight code blocks (skip diagram blocks)
      host.querySelectorAll<HTMLElement>('.markdown-preview pre code').forEach((block) => {
        const isDiagram = block.classList.contains('language-mermaid') ||
          block.classList.contains('language-plantuml') ||
          block.classList.contains('language-puml');
        if (!isDiagram) {
          highlightCodeBlock(block);
        }
      });

      this.showLoaderOverlay();
      await new Promise(r => setTimeout(r, 10));

      const isDark = this.theme === 'dark';
      if (previewEl) {
        await renderDiagrams(previewEl, isDark, { enableZoom: true });
        this.refreshTableOverflow();
      }
    } catch (err) {
      this.teardownTableObservers();
      const message = err instanceof Error ? err.message : String(err);
      host.innerHTML = `
        <div class="markdown-viewer-error">
          Error rendering Markdown document: ${message}
        </div>
      `;
    } finally {
      this.hideLoaderOverlay();
    }
  }

  render() {
    return html`
      <div class="markdown-viewer-host"></div>
    `;
  }
}

customElements.define('markdown-viewer', MarkdownViewer);
