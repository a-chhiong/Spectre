import { LitElement, html, type PropertyValues } from 'lit';
import type { Subscription } from 'rxjs';
import { skip } from 'rxjs/operators';
import DOMPurify from 'dompurify';
import { highlightCodeBlock } from './hljs-core';
import {
  applyDiagramFitMode,
  getDiagramRenderKey,
  renderDiagrams
} from '../rendering/diagram-processor.js';
import { MARKDOWN_ADD_ATTR, renderMarkdownToHtml } from '../../../core/src/domain/markdown/markdown-render';
import { htmlToFragment } from './dom-safe';
import { resolvePlantUmlFences } from '../../../core/src/domain/diagrams/plantuml-includes';
import { isImagePath } from '../../../core/src/domain/workspace/path-utils';
import { findWorkspaceImageFile, getWorkspaceImageDataUrl } from '../../../core/src/domain/workspace/workspace-images';
import { settingsService, type MermaidFitMode } from '../../../workspace/src/services/settings';
import type { WorkspaceFile } from '../../../core/src/types/workspace';
import './markdown-viewer.css';

function hashRenderKey(material: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < material.length; i += 1) {
    const code = material.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * markdown-viewer — Renders GitHub-flavored Markdown documents with:
 * - Embedded diagram rendering (mermaid/plantuml fences)
 * - GitHub extras: Alerts, Task Lists, Footnotes, Emoji shortcodes, heading anchors
 * - Generated [TOC] / [[toc]] table of contents
 * - Configurable responsive table styles
 * - Standard relative workspace link navigation (open-ref-file events)
 * - Syntax highlighting via highlight.js
 *
 * Rendering is incremental: unchanged blocks (including already-rendered
 * diagrams and highlighted code) are reused instead of replacing the entire
 * preview DOM on every edit.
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
  private _previewEl: HTMLElement | null = null;
  private _nodeKeys = new WeakMap<Node, string>();
  private _lastSignature = '';
  private _lastPath = '';
  private _renderSeq = 0;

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
      settingsService.tableStyle$.pipe(skip(1)).subscribe(() => {
        void this.renderContent();
      }),
      settingsService.mermaidLightTheme$.pipe(skip(1)).subscribe(() => {
        void this.renderContent();
      }),
      settingsService.mermaidDarkTheme$.pipe(skip(1)).subscribe(() => {
        void this.renderContent();
      }),
      settingsService.mermaidFit$.pipe(skip(1)).subscribe((fit) => {
        this.applyDiagramFit(fit);
      }),
      settingsService.plantumlMaxSvgSize$.pipe(skip(1)).subscribe(() => {
        void this.renderContent();
      })
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    this.teardownTableObservers();
    this._previewEl = null;
  }

  private applyDiagramFit(fit: MermaidFitMode): void {
    if (!this._previewEl) return;
    applyDiagramFitMode(this._previewEl, fit);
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

  private updateTableScrollState(scroll: HTMLElement): void {
    const frame = scroll.closest<HTMLElement>('.md-table-frame');
    if (!frame) return;
    const maxScroll = scroll.scrollWidth - scroll.clientWidth;
    const overflowing = maxScroll > 1;
    frame.classList.toggle('md-table-overflowing', overflowing);
    frame.classList.toggle('md-table-scrolled-start', !overflowing || scroll.scrollLeft <= 2);
    frame.classList.toggle('md-table-scrolled-end', !overflowing || scroll.scrollLeft >= maxScroll - 2);
  }

  private refreshTableOverflow(): void {
    const preview = this._previewEl;
    if (!preview) return;
    preview.querySelectorAll<HTMLElement>('.md-table-frame .md-table-scroll').forEach((scroll) => {
      this.updateTableScrollState(scroll);
    });
  }

  private setupPreviewObservers(previewEl: HTMLElement): void {
    this.teardownTableObservers();
    const abort = new AbortController();
    this._tableScrollAbort = abort;

    previewEl.addEventListener(
      'scroll',
      (event) => {
        const target = event.target as HTMLElement | null;
        if (!target || !target.classList?.contains('md-table-scroll')) return;
        this.updateTableScrollState(target);
        target.classList.add('is-scrolling');
        const previous = this._tableScrollTimers.get(target);
        if (previous) clearTimeout(previous);
        const timer = setTimeout(() => {
          target.classList.remove('is-scrolling');
          this._tableScrollTimers.delete(target);
        }, 900);
        this._tableScrollTimers.set(target, timer);
      },
      { capture: true, passive: true, signal: abort.signal }
    );

    if (typeof ResizeObserver !== 'undefined') {
      this._tableResizeObserver = new ResizeObserver(() => this.refreshTableOverflow());
      this._tableResizeObserver.observe(previewEl);
    }

    this.refreshTableOverflow();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (this._previewEl === previewEl) this.refreshTableOverflow();
      });
    }
    this._tableOverflowFrame = requestAnimationFrame(() => {
      this._tableOverflowFrame = undefined;
      this.refreshTableOverflow();
    });
  }

  updated(changedProperties: PropertyValues): void {
    if (
      changedProperties.has('activeFile') ||
      changedProperties.has('files') ||
      changedProperties.has('theme')
    ) {
      void this.renderContent();
    }
  }

  showLoaderOverlay(): void {
    // Kept for API compatibility with earlier callers. Incremental rendering
    // never covers the preview with a blocking overlay.
  }

  hideLoaderOverlay(): void {
    this.querySelector('.render-loader-overlay')?.remove();
  }

  /**
   * Assigns stable reconciliation keys to direct children of a detached
   * incoming preview tree. Diagram placeholders key on their source + active
   * theme; other blocks key on a hash of their sanitized markup.
   */
  private computeRenderKeys(root: HTMLElement, isDark: boolean): void {
    for (const child of Array.from(root.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        this._nodeKeys.set(child, `t:${child.nodeValue || ''}`);
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) {
        this._nodeKeys.set(child, `n:${child.nodeValue || ''}`);
        continue;
      }
      const el = child as Element;
      const diagramKind = el.getAttribute('data-diagram-kind');
      if (
        (diagramKind === 'mermaid' || diagramKind === 'plantuml') &&
        el.hasAttribute('data-source')
      ) {
        const source = el.getAttribute('data-source') || '';
        this._nodeKeys.set(el, `dg:${getDiagramRenderKey(diagramKind, source, isDark)}`);
      } else {
        this._nodeKeys.set(el, `e:${hashRenderKey(el.outerHTML)}`);
      }
    }
  }

  /**
   * Minimal keyed reconciliation: unchanged nodes (matched by key) are kept
   * verbatim, changed nodes are replaced, and new nodes are inserted in order.
   */
  private reconcileChildren(parent: HTMLElement, incomingParent: HTMLElement): void {
    const oldChildren = Array.from(parent.childNodes);
    const oldByKey = new Map<string, Node[]>();
    for (const child of oldChildren) {
      const key = this._nodeKeys.get(child) || '';
      const list = oldByKey.get(key);
      if (list) list.push(child);
      else oldByKey.set(key, [child]);
    }

    const desired: Node[] = [];
    const keep = new Set<Node>();
    for (const incoming of Array.from(incomingParent.childNodes)) {
      const key = this._nodeKeys.get(incoming) || '';
      const list = oldByKey.get(key);
      const existing = list && list.length > 0 ? list.shift() : undefined;
      if (existing && existing.nodeType === incoming.nodeType) {
        keep.add(existing);
        desired.push(existing);
      } else {
        desired.push(incoming);
      }
    }

    for (const old of oldChildren) {
      if (!keep.has(old)) {
        old.parentNode?.removeChild(old);
      }
    }

    let cursor = parent.firstChild;
    for (const node of desired) {
      if (node === cursor) {
        cursor = cursor.nextSibling;
      } else {
        parent.insertBefore(node, cursor);
      }
    }
    while (cursor) {
      const next = cursor.nextSibling;
      cursor.parentNode?.removeChild(cursor);
      cursor = next;
    }
  }

  private resolveWorkspaceImages(root: HTMLElement, activePath: string): void {
    root.querySelectorAll<HTMLImageElement>('img[src]').forEach((img) => {
      const source = img.getAttribute('src') || '';
      const file = findWorkspaceImageFile(this.files, activePath, source);
      if (!file) return;
      const dataUrl = getWorkspaceImageDataUrl(file);
      if (dataUrl) img.setAttribute('src', dataUrl);
    });
  }

  private highlightNewCodeBlocks(previewEl: HTMLElement): void {
    previewEl.querySelectorAll<HTMLElement>('pre > code').forEach((block) => {
      if (block.getAttribute('data-spectre-highlighted') === 'true') return;
      block.setAttribute('data-spectre-highlighted', 'true');
      if (
        block.classList.contains('language-mermaid') ||
        block.classList.contains('language-plantuml') ||
        block.classList.contains('language-puml')
      ) {
        return;
      }
      highlightCodeBlock(block);
    });
  }

  private renderEmptyPlaceholder(host: HTMLElement): void {
    this.teardownTableObservers();
    this._previewEl = null;
    host.replaceChildren(
      htmlToFragment(`
      <div class="markdown-viewer-placeholder">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
          <line x1="9" y1="15" x2="15" y2="15"></line>
        </svg>
        <span>No active preview. Select a document.</span>
      </div>
    `, host.ownerDocument)
    );
  }

  async renderContent(): Promise<void> {
    if (!this.activeFile) {
      this._renderSeq += 1;
      this._lastSignature = '';
      this._lastPath = '';
      const host = this.querySelector<HTMLElement>('.markdown-viewer-host');
      if (host) this.renderEmptyPlaceholder(host);
      return;
    }

    const host = this.querySelector<HTMLElement>('.markdown-viewer-host');
    if (!host) return;
    const renderPath = this.activeFile.path;
    const renderContent = this.activeFile.content;
    let seq = -1;

    try {
      const resolvedMarkdown = resolvePlantUmlFences(renderContent || '', renderPath, this.files);
      const tableStyle = settingsService.tableStyle$.value;
      const mermaidLight = settingsService.mermaidLightTheme$.value;
      const mermaidDark = settingsService.mermaidDarkTheme$.value;
      const plantumlMaxSvgSize = settingsService.plantumlMaxSvgSize$.value;
      const imageSignature = this.files
        .filter((file) => file.type === 'file' && isImagePath(file.path))
        .map((file) => `${file.path}:${file.content.length}`)
        .join('|');
      const signature = [
        renderPath,
        this.theme,
        tableStyle,
        mermaidLight,
        mermaidDark,
        plantumlMaxSvgSize,
        imageSignature,
        resolvedMarkdown
      ].join('\u0000');

      if (signature === this._lastSignature) {
        this.refreshTableOverflow();
        return;
      }

      seq = ++this._renderSeq;
      const rawHtml = renderMarkdownToHtml(resolvedMarkdown, { tableStyle });
      const htmlContent = DOMPurify.sanitize(rawHtml, {
        ADD_ATTR: MARKDOWN_ADD_ATTR
      });

      // Avoid clobbering newer renders if the user switched files while parsing.
      if (seq !== this._renderSeq) return;

      this._lastSignature = signature;
      const pathChanged = this._lastPath !== renderPath;
      this._lastPath = renderPath;

      let previewEl = host.querySelector<HTMLElement>(':scope > .markdown-preview');
      if (!previewEl) {
        previewEl = document.createElement('div');
        previewEl.className = 'markdown-preview';
        host.replaceChildren(previewEl);
        this._previewEl = previewEl;
        this.setupPreviewObservers(previewEl);
      }

      if (pathChanged) host.scrollTop = 0;

      const isDark = this.theme === 'dark';
      const incoming = document.createElement('div');
      incoming.replaceChildren(htmlToFragment(htmlContent, host.ownerDocument));
      this.resolveWorkspaceImages(incoming, renderPath);
      this.computeRenderKeys(incoming, isDark);

      if (previewEl.childNodes.length === 0) {
        previewEl.replaceChildren(...Array.from(incoming.childNodes));
      } else {
        this.reconcileChildren(previewEl, incoming);
      }

      this.highlightNewCodeBlocks(previewEl);
      previewEl.setAttribute('data-rendering', 'true');
      await renderDiagrams(previewEl, isDark, { enableZoom: true });
      if (seq !== this._renderSeq) return;
      previewEl.removeAttribute('data-rendering');
      this.refreshTableOverflow();
    } catch (err) {
      if (seq !== -1 && seq !== this._renderSeq) return;
      this._renderSeq += 1;
      this._lastSignature = '';
      this.teardownTableObservers();
      this._previewEl = null;
      const message = err instanceof Error ? err.message : String(err);
      const errorEl = document.createElement('div');
      errorEl.className = 'markdown-viewer-error';
      errorEl.textContent = `Error rendering Markdown document: ${message}`;
      host.replaceChildren(errorEl);
    }
  }

  render() {
    return html`
      <div class="markdown-viewer-host"></div>
    `;
  }
}

customElements.define('markdown-viewer', MarkdownViewer);
