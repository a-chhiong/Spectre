import { LitElement, html, type PropertyValues, type TemplateResult } from 'lit';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { skip } from 'rxjs/operators';
import type { Subscription } from 'rxjs';
import type { Database } from '@dbml/core';
import { settingsService } from '../../state/settings';
import { highlightCodeBlock } from '../../ui/hljs-core';
import { htmlToFragment } from '../../ui/dom-safe';
import {
  compileDbmlToMarkdown,
  compileDbmlToPlantUml
} from '../../core/dbml/dbml-converter.js';
import type { WorkspaceFile } from '../../core/types/workspace';
import type { DbmlMenu } from './dbml-menu.js';
import type { DiagramViewer } from './diagram-viewer.js';

type Rgb = [number, number, number];

interface PlantUmlTheme {
  entityBackground: string;
  entityBorder: string;
  textColor: string;
  lineColor: string;
}

interface DbmlBreadcrumbDetail {
  target?: string;
  path?: string;
}

function normalizeDbmlPath(rawPath: string): string {
  return rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
}

function dbmlDirname(normPath: string): string {
  const idx = normPath.lastIndexOf('/');
  return idx === -1 ? '' : normPath.slice(0, idx);
}

function resolveDbmlImport(fromPath: string, spec: string): string {
  const base = dbmlDirname(fromPath);
  const parts = base ? base.split('/') : [];
  for (const seg of spec.replace(/\\/g, '/').split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (parts.length > 0) parts.pop();
    } else {
      parts.push(seg);
    }
  }
  return parts.join('/');
}

function findParentIndexDbml(activePath: string, files: WorkspaceFile[]): WorkspaceFile | undefined {
  const normActive = normalizeDbmlPath(activePath);
  const lowerActive = normActive.toLowerCase();
  if (lowerActive === 'index.dbml' || lowerActive.endsWith('/index.dbml')) {
    return undefined;
  }

  const byPath = new Map<string, WorkspaceFile>();
  const candidates: Array<{ file: WorkspaceFile; norm: string; dir: string }> = [];
  for (const file of files) {
    if (file.type !== 'file') continue;
    const norm = normalizeDbmlPath(file.path);
    byPath.set(norm, file);
    const lower = norm.toLowerCase();
    if (lower === 'index.dbml' || lower.endsWith('/index.dbml')) {
      const dir = dbmlDirname(norm);
      if (dir === '' || normActive.startsWith(dir + '/')) {
        candidates.push({ file, norm, dir });
      }
    }
  }

  candidates.sort((a, b) => b.dir.length - a.dir.length);
  const useRe = /\buse\s+[^'"\n]*from\s+['"]([^'"]+)['"]/g;

  for (const candidate of candidates) {
    const visited = new Set<string>([candidate.norm]);
    const queue = [candidate.file];
    while (queue.length > 0) {
      const current = queue.shift()!;
      const currentNorm = normalizeDbmlPath(current.path);
      const content = current.content || '';
      useRe.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = useRe.exec(content)) !== null) {
        const resolved = resolveDbmlImport(currentNorm, match[1]);
        const target =
          byPath.get(resolved) ||
          byPath.get(`${resolved}.dbml`);
        if (!target) continue;
        const targetNorm = normalizeDbmlPath(target.path);
        if (targetNorm === normActive) {
          return candidate.file;
        }
        if (!visited.has(targetNorm)) {
          visited.add(targetNorm);
          queue.push(target);
        }
      }
    }
  }

  return undefined;
}

function cssVar(name: string): string {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return '';
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  } catch {
    return '';
  }
}

function parseRgbColor(value: unknown): Rgb | null {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(
    String(value || '').trim()
  );
  if (!match) return null;
  return [match[1], match[2], match[3]].map((part) =>
    Math.max(0, Math.min(255, Math.round(Number(part))))
  ) as Rgb;
}

function parseCssColor(value: unknown): Rgb | null {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const rgb = parseRgbColor(raw);
  if (rgb) return rgb;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(raw);
  if (hex) {
    let digits = hex[1];
    if (digits.length <= 4) {
      digits = digits
        .split('')
        .map((char) => char + char)
        .join('');
    }
    return [
      parseInt(digits.slice(0, 2), 16),
      parseInt(digits.slice(2, 4), 16),
      parseInt(digits.slice(4, 6), 16)
    ];
  }
  const hsl = /^hsla?\(\s*([-\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i.exec(raw);
  if (hsl) {
    const hue = ((Number(hsl[1]) % 360) + 360) % 360;
    const saturation = Math.max(0, Math.min(100, Number(hsl[2]))) / 100;
    const lightness = Math.max(0, Math.min(100, Number(hsl[3]))) / 100;
    const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = lightness - chroma / 2;
    let rp = 0;
    let gp = 0;
    let bp = 0;
    if (hue < 60) [rp, gp, bp] = [chroma, x, 0];
    else if (hue < 120) [rp, gp, bp] = [x, chroma, 0];
    else if (hue < 180) [rp, gp, bp] = [0, chroma, x];
    else if (hue < 240) [rp, gp, bp] = [0, x, chroma];
    else if (hue < 300) [rp, gp, bp] = [x, 0, chroma];
    else [rp, gp, bp] = [chroma, 0, x];
    return [rp, gp, bp].map((channel) => Math.round((channel + m) * 255)) as Rgb;
  }
  return null;
}

function resolveThemeColor(raw: unknown, fallback: Rgb): Rgb {
  if (typeof document !== 'undefined' && document.body && raw) {
    try {
      const probe = document.createElement('span');
      probe.style.position = 'fixed';
      probe.style.left = '-9999px';
      probe.style.top = '0';
      probe.style.visibility = 'hidden';
      probe.style.color = String(raw);
      document.body.appendChild(probe);
      const computed = getComputedStyle(probe).color;
      probe.remove();
      const rgb = parseRgbColor(computed) || parseCssColor(computed);
      if (rgb) return rgb;
    } catch {
      // fall back to parsing the raw value
    }
  }
  return parseCssColor(raw) || fallback;
}

function rgbToHex(rgb: Rgb): string {
  return (
    '#' +
    rgb
      .map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixRgb(base: Rgb, tint: Rgb, amount: number): Rgb {
  return [0, 1, 2].map((index) => base[index] + (tint[index] - base[index]) * amount) as Rgb;
}

function getPlantUmlTheme(isDark: boolean): PlantUmlTheme {
  const surface = resolveThemeColor(
    cssVar('--viewer-surface-raised'),
    isDark ? [42, 44, 49] : [255, 255, 255]
  );
  const border = resolveThemeColor(
    cssVar('--viewer-border'),
    isDark ? [55, 58, 66] : [226, 230, 236]
  );
  const text = resolveThemeColor(
    cssVar('--text-primary'),
    isDark ? [227, 230, 236] : [28, 36, 48]
  );
  const muted = resolveThemeColor(
    cssVar('--text-secondary'),
    isDark ? [154, 163, 178] : [102, 112, 133]
  );
  const accent = resolveThemeColor(
    cssVar('--accent-color'),
    isDark ? [26, 212, 230] : [15, 174, 189]
  );
  return {
    entityBackground: rgbToHex(mixRgb(surface, accent, isDark ? 0.18 : 0.12)),
    entityBorder: rgbToHex(mixRgb(border, accent, 0.75)),
    textColor: rgbToHex(text),
    lineColor: rgbToHex(mixRgb(muted, border, 0.2))
  };
}

let cachedDbmlParser: typeof import('@dbml/core').Parser | null = null;
async function getDbmlParser(): Promise<typeof import('@dbml/core').Parser> {
  if (!cachedDbmlParser) {
    const mod = await import('@dbml/core');
    cachedDbmlParser = mod.Parser;
  }
  return cachedDbmlParser;
}

const DBML_SANITIZE_OPTIONS = {
  ADD_ATTR: ['target', 'rel', 'data-href', 'data-copy-text', 'data-label', 'data-table']
};
import { renderDiagrams } from '../rendering/diagram-processor.js';
import './diagram-viewer.js';
import './dbml-menu.js';
import './dbml-viewer.css';

// Incrementing ID for unique scroll spy observers
let _scrollSpyCounter = 0;

/**
 * Yields until the browser has had a chance to paint the pending loader frame.
 * A resolved-promise await only drains microtasks, so it never paints; rAF +
 * setTimeout guarantees the next task runs after the frame is presented.
 */
function yieldToPaint(): Promise<void> {
  return new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

export class DbmlViewer extends LitElement {
  static properties = {
    activeFile: { type: Object },
    files: { type: Array },
    theme: { type: String },
    viewMode: { type: String }, // 'document' | 'diagram' | 'raw'
    activeEntityPath: { type: String },
    groupingMode: { type: String },
    database: { type: Object }
  };

  activeFile: WorkspaceFile | null = null;
  files: WorkspaceFile[] = [];
  theme = 'light';
  database: Database | null = null;
  viewMode: 'document' | 'diagram' = 'document';
  private _rawContent: string | null = null;
  activeEntityPath: string | null = null;
  groupingMode = 'schema';
  private _scrollToElementId: string | null = null;
  private _docClean = false;
  private _renderToken = 0;
  private _settingsSubs: Subscription[] = [];
  private _tintTimer: ReturnType<typeof setTimeout> | null = null;

  createRenderRoot(): this {
    return this; // Render in light DOM for global CSS inheritance
  }

  constructor() {
    super();
    this.activeFile = null;
    this.files = [];
    this.theme = 'light';
    this.database = null;
    this.viewMode = 'document';
    this._rawContent = null;
    this.activeEntityPath = null;
    this.groupingMode = 'schema';
    this._scrollToElementId = null;
    this._docClean = false;
    this._renderToken = 0;
    this._settingsSubs = [];
    this._tintTimer = null;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this._settingsSubs.push(
      settingsService.tintColor$.pipe(skip(1)).subscribe(() => {
        if (this._tintTimer) clearTimeout(this._tintTimer);
        this._tintTimer = setTimeout(() => {
          this._tintTimer = null;
          this.refreshDiagramTheme();
        }, 150);
      })
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._settingsSubs.forEach((sub) => sub.unsubscribe());
    this._settingsSubs = [];
    if (this._tintTimer) {
      clearTimeout(this._tintTimer);
      this._tintTimer = null;
    }
    // Invalidate any in-flight async render when the viewer is removed.
    this._renderToken += 1;
  }

  refreshDiagramTheme(): void {
    this._docClean = false;
    if (this.viewMode === 'document') {
      this.renderContent();
    } else {
      this.requestUpdate();
    }
  }

  updated(changedProperties: PropertyValues): void {
    const viewModeChanged = changedProperties.has('viewMode');
    const contentChanged =
      changedProperties.has('activeFile') ||
      changedProperties.has('files') ||
      changedProperties.has('theme');

    if (viewModeChanged && this.viewMode === 'diagram') {
      // Cancel an in-flight document render and clear its loader so the ERD
      // view is never covered by a stale overlay.
      this._renderToken += 1;
      this.hideLoaderOverlay(this.renderRoot.querySelector('.dbml-viewer-layout'));
    }

    const needsDocumentRender =
      viewModeChanged && this.viewMode === 'document' && !this._docClean;

    if (contentChanged || needsDocumentRender) {
      this.renderContent();
    }
  }

  // Exposed method for toolbar to call when view mode changes
  setViewMode(mode: string): void {
    if (mode === 'document' || mode === 'diagram') {
      this.viewMode = mode;
      this.requestUpdate();
    }
  }

  handleBreadcrumbNavigation(detail: DbmlBreadcrumbDetail): void {
    if (detail.target === 'root') {
      this.activeEntityPath = null;
    } else if (detail.target === 'group') {
      this.activeEntityPath = detail.path ?? null;
    }
    this._emitBreadcrumb();
    this.renderContent();
  }

  handleSidebarNodeClick(e: Event): void {
    const detail = (e as CustomEvent<{ path: string }>).detail;
    this._scrollToElementId = detail.path;
    this.activeEntityPath = detail.path;
    this.requestUpdate();
    this.renderContent();
  }

  handleGroupingModeChange(e: Event): void {
    this.groupingMode = (e as CustomEvent<{ mode: string }>).detail.mode;
    this.activeEntityPath = null;
    this.requestUpdate();
    this.renderContent();
  }

  private _emitBreadcrumb(): void {
    const projectName = this.database && this.database.name ? this.database.name : 'Project';
    const b = { project: projectName, group: '', entity: '', groupPath: '' };

    if (this.activeEntityPath) {
      const parts = this.activeEntityPath.split('-');
      if (this.activeEntityPath.startsWith('schema-')) {
        b.group = parts.slice(1).join('-');
        b.groupPath = this.activeEntityPath;
      } else if (this.activeEntityPath.startsWith('tablegroup-')) {
        b.group = parts.slice(1).join('-');
        b.groupPath = this.activeEntityPath;
      } else if (this.activeEntityPath.startsWith('table-')) {
        b.group = parts[1];
        b.entity = parts.slice(2).join('-');
        b.groupPath = this.groupingMode === 'group' ? `tablegroup-${b.group}` : `schema-${b.group}`;
      } else if (this.activeEntityPath.startsWith('enum-')) {
        b.group = parts[1];
        b.entity = parts.slice(2).join('-');
        b.groupPath = this.groupingMode === 'group' ? `tablegroup-${b.group}` : `schema-${b.group}`;
      }
    }
    this.dispatchEvent(new CustomEvent('breadcrumb-change', { detail: b }));
  }

  async renderContent(): Promise<void> {
    if (!this.activeFile) return;

    const mainContainer = this.renderRoot.querySelector<HTMLElement>('.dbml-main-content');
    const layout = this.renderRoot.querySelector<HTMLElement>('.dbml-viewer-layout');
    if (!mainContainer || !layout) return;

    const token = ++this._renderToken;
    const renderDocument = this.viewMode !== 'diagram';
    // Any input change marks the document stale until a full document render
    // completes; in ERD mode that render is deferred until Doc is shown.
    this._docClean = false;

    try {
      if (renderDocument) {
        this.showLoaderOverlay(layout);
        // Let the browser paint the loader before the synchronous parse/sanitize
        // work; awaiting a cached promise would only yield a microtask.
        await yieldToPaint();
        if (token !== this._renderToken) return;
      }

      const Parser = await getDbmlParser();
      if (token !== this._renderToken) return;

      const parser = new Parser();
      
      // Register all virtual workspace files
      for (const file of this.files) {
        if (file.type === 'file') {
          const absPath = file.path.startsWith('/') ? file.path : '/' + file.path;
          parser.setDbmlSource(absPath, file.content || '');
          if (absPath.endsWith('.dbml')) {
            const extensionless = absPath.slice(0, -5);
            parser.setDbmlSource(extensionless, file.content || '');
          }
        }
      }

      const activeAbsPath = this.activeFile.path.startsWith('/') ? this.activeFile.path : '/' + this.activeFile.path;
      const filename = this.activeFile.path.split('/').pop() || 'schema.dbml';

      // Look for an ancestor/sibling index.dbml that actually imports this file
      const parentFile = findParentIndexDbml(this.activeFile.path, this.files);
      let compilePath = activeAbsPath;
      if (parentFile) {
        compilePath = parentFile.path.startsWith('/') ? parentFile.path : '/' + parentFile.path;
      }

      const database = parser.parseDbmlProject(compilePath);
      if (token !== this._renderToken) return;
      this.database = database;
      
      // Notify sidebar of update if it exists
      const sidebar = this.querySelector<DbmlMenu>('dbml-menu') || this.renderRoot.querySelector<DbmlMenu>('dbml-menu');
      if (sidebar) {
        sidebar.database = this.database;
        sidebar.requestUpdate();
      }
      
      this._emitBreadcrumb(); // Make sure breadcrumb reflects initial/updated project state

      // ERD mode only needs the refreshed database/sidebar; the hidden Doc DOM
      // is rebuilt lazily when the user switches back to Doc.
      if (!renderDocument) {
        return;
      }
      
      const markdownContent = compileDbmlToMarkdown(this.database, filename, this.activeEntityPath, {
        groupingMode: this.groupingMode,
        plantUmlTheme: getPlantUmlTheme(this.theme === 'dark')
      }) as string;
      
      // Store raw DBML content for Raw view mode
      this._rawContent = markdownContent;
      
      const rawHtml = marked.parse(markdownContent || '');
      const htmlContent = DOMPurify.sanitize(String(rawHtml), DBML_SANITIZE_OPTIONS);
      const previewContainer = document.createElement('div');
      previewContainer.className = 'markdown-preview dbml-preview';
      previewContainer.replaceChildren(htmlToFragment(htmlContent, mainContainer.ownerDocument));
      mainContainer.replaceChildren(previewContainer);
      
      mainContainer.querySelectorAll<HTMLElement>('.markdown-preview pre code').forEach((block) => {
        if (
          !block.classList.contains('language-plantuml') &&
          !block.classList.contains('language-puml')
        ) {
          highlightCodeBlock(block);
        }
      });

      const isDark = this.theme === 'dark';
      const previewEl = mainContainer.querySelector<HTMLElement>('.markdown-preview');
      if (previewEl) {
        await renderDiagrams(previewEl, isDark, { enableZoom: true });
      }
      if (token !== this._renderToken) return;

      // Handle scrolling: scroll to target table if navigating from a reference, otherwise scroll to top (original)
      let scrolled = false;
      if (this._scrollToElementId) {
        const targetEl = mainContainer.querySelector(`#${this._scrollToElementId}`);
        if (targetEl) {
          const containerRect = mainContainer.getBoundingClientRect();
          const targetRect = targetEl.getBoundingClientRect();
          // On phones the floating outline button sits above the scrolling
          // content; keep the selected card title clear of it.
          const topInset =
            typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches
              ? 62
              : 0;
          const offset = targetRect.top - containerRect.top + mainContainer.scrollTop - topInset;
          mainContainer.scrollTo({ top: Math.max(0, offset), behavior: 'auto' });
          scrolled = true;
        }
        this._scrollToElementId = null; // Clear the flag
      }
      if (!scrolled) {
        mainContainer.scrollTop = 0;
      }
      this._docClean = true;

    } catch (err) {
      console.error(err);
      if (token !== this._renderToken) return;
      if (renderDocument) {
        const errorEl = document.createElement('div');
        errorEl.style.padding = '2rem';
        errorEl.style.color = 'var(--color-error)';
        errorEl.style.fontFamily = 'monospace';
        errorEl.textContent = `Error compiling DBML: ${err instanceof Error ? err.message : String(err)}`;
        mainContainer.replaceChildren(errorEl);
      }
    } finally {
      if (renderDocument && token === this._renderToken) {
        this.hideLoaderOverlay(layout);
      }
    }
  }

  showLoaderOverlay(container: HTMLElement | null): void {
    if (!container) return;
    this.hideLoaderOverlay(container);
    const overlay = document.createElement('div');
    overlay.className = 'render-loader-overlay';
    overlay.replaceChildren(
      htmlToFragment(`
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
    `, container.ownerDocument)
    );
    container.style.position = 'relative';
    container.appendChild(overlay);
  }

  hideLoaderOverlay(container: HTMLElement | null): void {
    if (!container) return;
    const existing = container.querySelector('.render-loader-overlay');
    if (existing) {
      existing.remove();
    }
  }



  // Copy to Clipboard functionality
  async copyToClipboard(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.showToast('Copied to clipboard!');
    } catch (err) {
      console.error('Copy failed:', err);
    }
  }

  showToast(message: string, type = 'success'): void {
    // Remove existing toasts
    document.querySelectorAll('.toast').forEach(toast => toast.remove());

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  // Handle copy, link, and modal note clicks from rendered content
  private _handleContentClick(e: Event): void {
    const target = e.target as Element | null;
    if (!target) return;
    // 1. Handle copy
    const btn = target.closest<HTMLElement>('.copy-btn');
    if (btn && btn.dataset.copyText) {
      const text = btn.dataset.copyText;
      const originalLabel = btn.textContent || '';
      btn.classList.add('copied');
      btn.textContent = '✓ Copied';
      
      this.copyToClipboard(text);
      
      setTimeout(() => {
        btn.classList.remove('copied');
        btn.textContent = originalLabel;
      }, 2000);
      return;
    }

    // 2. Handle internal links to tables
    const link = target.closest('a');
    const href = link?.getAttribute('href');
    if (link && href && href.startsWith('#table-')) {
      e.preventDefault();
      const targetPath = href.substring(1); // removes '#'
      this._scrollToElementId = targetPath;
      this.activeEntityPath = targetPath;
      
      // Also notify sidebar so it can highlight if needed
      const sidebar = this.renderRoot.querySelector<DbmlMenu>('dbml-menu') || this.querySelector<DbmlMenu>('dbml-menu');
      if (sidebar) {
        sidebar.activeNodePath = targetPath;
        sidebar.requestUpdate();
      }
      
      this.requestUpdate();
      this.renderContent();
      return;
    }

    // 3. Handle column note dialog opening (bypasses CSP on inline onclick)
    const noteBtn = target.closest('.dbdocs-note-text-btn') || target.closest('.dbdocs-note-icon-btn');
    if (noteBtn) {
      e.preventDefault();
      const dialog = noteBtn.nextElementSibling as HTMLDialogElement | null;
      if (dialog && dialog.tagName === 'DIALOG') {
        dialog.showModal();
      }
      return;
    }

    // 4. Handle column note dialog close button (bypasses CSP on inline onclick)
    const closeBtn = target.closest('.dbdocs-modal-close');
    if (closeBtn) {
      e.preventDefault();
      const dialog = closeBtn.closest<HTMLDialogElement>('dialog');
      if (dialog) {
        dialog.close();
      }
      return;
    }

    // 5. Handle dialog backdrop click to close (bypasses CSP on inline onclick)
    const dialog = target.closest<HTMLDialogElement>('dialog.dbdocs-modal');
    if (dialog && target === dialog) {
      dialog.close();
    }
  }

  // Get view mode specific class for styling
  private _getViewModeClass(): string {
    return `view-mode-${this.viewMode || 'document'}`;
  }

  getExportMarkdown(): string {
    if (!this.database) return '';
    const filename = this.activeFile ? this.activeFile.path.split('/').pop() || 'schema.dbml' : 'schema.dbml';
    return compileDbmlToMarkdown(this.database, filename, this.activeEntityPath, {
      groupingMode: this.groupingMode,
      isExport: true,
      plantUmlTheme: getPlantUmlTheme(this.theme === 'dark')
    }) as string;
  }

  async getExportHtml(): Promise<string> {
    if (this.viewMode === 'diagram') {
      const diagramViewer = this.renderRoot.querySelector<DiagramViewer>('diagram-viewer') || this.querySelector<DiagramViewer>('diagram-viewer');
      if (diagramViewer) {
        const canvas = diagramViewer.renderRoot?.querySelector<HTMLElement>('.diagram-viewer-canvas') || diagramViewer.querySelector<HTMLElement>('.diagram-viewer-canvas');
        return canvas ? canvas.innerHTML : '';
      }
      return '';
    } else {
      const md = this.getExportMarkdown();
      if (!md) return '';
      
      const tempDiv = document.createElement('div');
      tempDiv.className = 'markdown-preview dbml-preview';
      const rawHtml = marked.parse(md || '');
      tempDiv.replaceChildren(
        htmlToFragment(DOMPurify.sanitize(String(rawHtml), DBML_SANITIZE_OPTIONS), document)
      );
      
      tempDiv.querySelectorAll<HTMLElement>('pre code').forEach((block) => {
        if (
          !block.classList.contains('language-plantuml') &&
          !block.classList.contains('language-puml')
        ) {
          highlightCodeBlock(block);
        }
      });

      // Render PlantUML diagrams to inline SVG so the exported HTML is self-contained/offline.
      tempDiv.style.position = 'fixed';
      tempDiv.style.left = '-99999px';
      tempDiv.style.top = '0';
      tempDiv.style.width = '1000px';
      document.body.appendChild(tempDiv);
      let html = '';
      try {
        await renderDiagrams(tempDiv, this.theme === 'dark', { enableZoom: false });
        html = tempDiv.innerHTML;
      } finally {
        tempDiv.remove();
      }
      return html;
    }
  }

  render(): TemplateResult {
    const diagramCode = this.database
      ? compileDbmlToPlantUml(this.database, this.activeEntityPath, this.groupingMode, {
          plantUmlTheme: getPlantUmlTheme(this.theme === 'dark')
        }) as string
      : '';

    return html`
      <div class="dbml-viewer-layout" style="position: relative;">
        <dbml-menu
          .database=${this.database}
          .activeNodePath=${this.activeEntityPath}
          .groupingMode=${this.groupingMode}
          @node-click=${this.handleSidebarNodeClick}
          @grouping-mode-change=${this.handleGroupingModeChange}
        ></dbml-menu>
        <div class="dbml-viewer-main" ?hidden=${this.viewMode === 'diagram'}>
          <div class="dbml-main-content" id="main-content-dbml" @click=${this._handleContentClick}></div>
        </div>
        ${this.viewMode === 'diagram'
          ? html`
              <diagram-viewer
                class="dbml-diagram-viewer"
                .code=${diagramCode}
                .type=${'plantuml'}
                .theme=${this.theme}
              ></diagram-viewer>
            `
          : ''
        }
      </div>
    `;
  }
}

customElements.define('dbml-viewer', DbmlViewer);
