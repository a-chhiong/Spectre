import { LitElement, html, type PropertyValues } from 'lit';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { highlightCodeBlock } from '../utils/hljs-core';
import { renderDiagrams } from '../utils/diagram-processor.js';
import type { WorkspaceFile } from '../types/workspace';
import './markdown-viewer.css';

const ALERT_META = {
  note: {
    label: 'Note',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6.25"/><line x1="8" y1="7.2" x2="8" y2="11.2"/><circle cx="8" cy="4.9" r="0.6" fill="currentColor" stroke="none"/></svg>`
  },
  tip: {
    label: 'Tip',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.75 11.5h4.5M6.5 13.5h3M8 2a4.25 4.25 0 0 0-2.45 7.72c.48.35.75.87.75 1.44v.34h3.4v-.34c0-.57.27-1.09.75-1.44A4.25 4.25 0 0 0 8 2Z"/></svg>`
  },
  important: {
    label: 'Important',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.25A1.25 1.25 0 0 1 3.75 2h8.5a1.25 1.25 0 0 1 1.25 1.25v7.5A1.25 1.25 0 0 1 12.25 12H6.5l-2.75 2.25V12h-.01A1.25 1.25 0 0 1 2.5 10.75v-7.5Z"/><line x1="8" y1="4.7" x2="8" y2="8.1"/><circle cx="8" cy="10" r="0.6" fill="currentColor" stroke="none"/></svg>`
  },
  warning: {
    label: 'Warning',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.15 2.55a1 1 0 0 1 1.7 0l5.4 9.35A1 1 0 0 1 13.4 13.4H2.6a1 1 0 0 1-.85-1.5l5.4-9.35Z"/><line x1="8" y1="6" x2="8" y2="9.1"/><circle cx="8" cy="11.1" r="0.6" fill="currentColor" stroke="none"/></svg>`
  },
  caution: {
    label: 'Caution',
    icon: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5.4 2 10.6 2 14 5.4 14 10.6 10.6 14 5.4 14 2 10.6 2 5.4"/><line x1="8" y1="5" x2="8" y2="8.7"/><circle cx="8" cy="10.9" r="0.6" fill="currentColor" stroke="none"/></svg>`
  }
} as const;

/**
 * markdown-viewer — Renders Markdown documents with:
 * - @import statement preprocessing
 * - Obsidian-style transclusions ![[path]]
 * - Embedded diagram rendering (mermaid/plantuml)
 * - Cross-file workspace link navigation (open-ref-file events)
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

  createRenderRoot(): this {
    return this; // Light DOM to inherit global .markdown-preview styles
  }

  constructor() {
    super();
    this.activeFile = null;
    this.files = [];
    this.theme = 'light';

    // Configure marked custom link rendering for cross-references with protocol/attribute sanitization
    const escapeMap: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    };
    const escapeAttr = (val: string): string =>
      String(val || '').replace(/[&<>"']/g, (ch) => escapeMap[ch] || ch);

    const isUnsafeProtocol = (url: string): boolean => {
      const normalized = String(url || '').replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
      return /^(javascript|vbscript|data):/i.test(normalized);
    };

    const renderer = new marked.Renderer();
    renderer.link = (href: string, title: string | null | undefined, text: string): string => {
      const rawHref = typeof href === 'string' ? href.trim() : '';
      if (!rawHref || isUnsafeProtocol(rawHref)) {
        return `<span>${text}</span>`;
      }
      const safeHref = escapeAttr(rawHref);
      const titleAttr = title ? ` title="${escapeAttr(title)}"` : '';
      if (!/^https?:\/\//i.test(rawHref) && !rawHref.startsWith('#') && !/^mailto:/i.test(rawHref)) {
        return `<a href="${safeHref}" class="workspace-link" data-href="${safeHref}"${titleAttr}>${text}</a>`;
      }
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer"${titleAttr}>${text}</a>`;
    };

    const alertRegex = /^\s*<p>\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:\s*<br\s*\/?>|\s*\n|\s+)?([\s\S]*?)<\/p>([\s\S]*)$/i;
    renderer.blockquote = (quote: string): string => {
      const match = quote.match(alertRegex);
      if (match) {
        const kind = match[1].toLowerCase() as keyof typeof ALERT_META;
        const meta = ALERT_META[kind];
        const firstPara = match[2].trim() ? `<p>${match[2].trim()}</p>` : '';
        const body = `${firstPara}${match[3] || ''}`;
        return `<div class="alert-callout alert-${kind}"><div class="alert-title">${meta.icon}<span>${meta.label}</span></div><div class="alert-body">${body}</div></div>\n`;
      }
      return `<blockquote>\n${quote}</blockquote>\n`;
    };

    marked.setOptions({ renderer });
  }

  updated(changedProperties: PropertyValues): void {
    if (changedProperties.has('activeFile') ||
        changedProperties.has('files') ||
        changedProperties.has('theme')) {
      void this.renderContent();
    }
  }

  resolvePath(basePath: string, relativePath: string): string {
    const baseSegments = basePath ? basePath.split('/') : [];
    baseSegments.pop();
    const relSegments = relativePath.split('/');

    for (const seg of relSegments) {
      if (seg === '.' || seg === '') continue;
      if (seg === '..') {
        if (baseSegments.length > 0) baseSegments.pop();
      } else {
        baseSegments.push(seg);
      }
    }
    return baseSegments.join('/');
  }

  preprocessImports(content: string, basePath: string, visited: Set<string> = new Set()): string {
    if (!content) return '';
    if (visited.has(basePath)) {
      return `*Error: Circular import detected for "${basePath}"*`;
    }
    const nextVisited = new Set(visited);
    nextVisited.add(basePath);

    // Process @import statements
    let processed = content.replace(/^@import\s+['"]?([^'"]+)['"]?\s*$/gm, (_match, relPath: string) => {
      const resolvedPath = this.resolvePath(basePath, relPath);
      return this.getImportedContent(resolvedPath, relPath, nextVisited);
    });

    // Process Obsidian-style transclusions ![[path]]
    processed = processed.replace(/!\[\[(.*?)\]\]/g, (_match, relPath: string) => {
      const resolvedPath = this.resolvePath(basePath, relPath);
      return this.getImportedContent(resolvedPath, relPath, nextVisited);
    });

    return processed;
  }

  getImportedContent(resolvedPath: string, originalPath: string, visited: Set<string>): string {
    let importedFile = this.files.find(f => f.path === resolvedPath && f.type === 'file');

    if (!importedFile) {
      const filename = originalPath.split('/').pop() || '';
      importedFile = this.files.find(f => f.type === 'file' && (f.path === filename || f.path.endsWith('/' + filename)));
    }

    if (importedFile) {
      const ext = (importedFile.path.split('.').pop() || '').toLowerCase();
      if (ext === 'md' || ext === 'markdown') {
        return this.preprocessImports(importedFile.content, importedFile.path, visited);
      }

      let lang = '';
      if (ext === 'puml' || ext === 'plantuml' || ext === 'pu') {
        lang = 'plantuml';
      } else if (ext === 'mermaid' || ext === 'mmd') {
        lang = 'mermaid';
      } else if (ext === 'yaml' || ext === 'yml') {
        lang = 'yaml';
      } else {
        lang = ext;
      }
      return `\`\`\`${lang}\n${importedFile.content}\n\`\`\``;
    }
    return `*Error: Imported file not found at "${resolvedPath}"*`;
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

    try {
      const preprocessedText = this.preprocessImports(this.activeFile.content, this.activeFile.path);
      const rawHtml = await marked.parse(preprocessedText || '');
      const htmlContent = DOMPurify.sanitize(String(rawHtml), {
        ADD_ATTR: ['target', 'rel', 'data-href']
      });

      host.innerHTML = `<div class="markdown-preview">${htmlContent}</div>`;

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
      const previewEl = host.querySelector<HTMLElement>('.markdown-preview');
      if (previewEl) {
        await renderDiagrams(previewEl, isDark);
      }
    } catch (err) {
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
