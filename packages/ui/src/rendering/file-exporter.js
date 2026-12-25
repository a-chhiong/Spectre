import variablesCss from '../styles/variables.css?raw';
import syntaxTokensCss from '../styles/syntax-tokens.css?raw';
import markdownCss from '../components/markdown-viewer.css?raw';
import dbdocsCss from '../components/dbml-viewer.css?raw';
import { sanitizeSpec } from '../../../core/src/domain/openapi/spec-resolver.js';
import { formatDocument } from '../../../core/src/domain/markdown/format-document';
import { saveFilePlatform } from '../../../workspace/src/services/platform';
import { isTauri } from '../../../workspace/src/services/storage/runtime';
import { fetchRemoteImages, isRemoteImageSource } from '../../../workspace/src/services/remote-image-fetcher';
import { dirname } from '../../../core/src/domain/workspace/path-utils';

const SWAGGER_UI_VERSION = '5.36.0';
const SWAGGER_UI_CDN_CSS = `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${SWAGGER_UI_VERSION}/swagger-ui.css`;
const SWAGGER_UI_CDN_CSS_SRI = 'sha384-z/AtSaOHGn5MJ5auAHXUypohywlIWLBZo1jeGmhdpVIbCnFhxAH92cwdV41oyINc';
const SWAGGER_UI_CDN_JS = `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${SWAGGER_UI_VERSION}/swagger-ui-bundle.js`;
const SWAGGER_UI_CDN_JS_SRI = 'sha384-fUpRgC19yPykTqzdrUbdAg8NTiu16NEKf9U12J+IJWCg8/1mEI8f2+PEIz60Wyd+';
const HIGHLIGHT_CDN_CSS = 'https://cdn.jsdelivr.net/npm/highlight.js@11.12.0/styles/github.min.css';
const HIGHLIGHT_CDN_CSS_SRI = 'sha384-eFTL69TLRZTkNfYZOLM+G04821K1qZao/4QLJbet1pP4tcF+fdXq/9CdqAbWRl/L';
const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@300;400;500;600;700;800&family=Fira+Code:wght@400;500&display=swap';

function normalizeExportMode(mode) {
  return mode === 'cdn' ? 'cdn' : 'offline';
}

function getCdnHeadTags(mode) {
  if (normalizeExportMode(mode) !== 'cdn') return '';
  return [
    '  <link rel="preconnect" href="https://fonts.googleapis.com" />',
    '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />',
    `  <link rel="stylesheet" href="${GOOGLE_FONTS_HREF}" />`,
    `  <link rel="stylesheet" href="${HIGHLIGHT_CDN_CSS}" integrity="${HIGHLIGHT_CDN_CSS_SRI}" crossorigin="anonymous" />`
  ].join('\n');
}

/**
 * Helper: Make a filename segment safe on Windows/macOS/Linux while keeping
 * Unicode document names (e.g. CJK) and their original casing intact.
 * @param {string} value Raw filename segment
 * @returns {string}
 */
function sanitizeFilenameSegment(value) {
  return String(value || '')
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, 120);
}

/**
 * Helper: Get a filename safe for saving, derived from the active document
 * name (falling back to the project name).
 * @param {string} projectName Name of the active project
 * @param {Object|null} activeFile Active file object
 * @param {string} suffix Suffix to append (e.g. ".html" or "-diagram.svg")
 * @param {string|null} [scope] Optional override for the base name (e.g. a DBML table path)
 * @returns {string}
 */
export function getExportFilename(projectName, activeFile, suffix, scope = null) {
  let baseName = '';
  if (scope) {
    baseName = sanitizeFilenameSegment(scope).replace(/\./g, '_');
  } else if (activeFile && activeFile.path) {
    const filename = String(activeFile.path).split(/[\\/]/).pop() || '';
    baseName = sanitizeFilenameSegment(filename.replace(/\.[^/.]+$/, ''));
  }

  if (baseName) {
    return `${baseName}${suffix}`;
  }
  const cleanProjName = sanitizeFilenameSegment(projectName) || 'project';
  return `${cleanProjName}${suffix}`;
}

/**
 * Resolve a default save path for native (Tauri) save dialogs. Physical
 * projects save beside the active document inside the project folder so the
 * dialog opens in the document's directory instead of the process cwd.
 * @param {Object|null} activeFile
 * @param {string} filename
 * @returns {Promise<{ defaultPath?: string }>}
 */
async function getExportSaveOptions(activeFile, filename) {
  if (!isTauri()) return {};
  try {
    const { projectManager } = await import('../../../workspace/src/services/project-manager');
    const projectKey = projectManager.currentProjectKey$?.value;
    const projects = projectManager.projects$?.value || [];
    const project = projects.find((entry) => entry.key === projectKey);
    const rootPath = project && project.rootPath;
    if (!rootPath) return {};
    const separator = rootPath.includes('\\') && !rootPath.includes('/') ? '\\' : '/';
    const relativeDir = dirname(String(activeFile?.path || ''));
    const cleanRoot = String(rootPath).replace(/[\\/]+$/, '');
    const directory = relativeDir
      ? `${cleanRoot}${separator}${relativeDir.split('/').join(separator)}`
      : cleanRoot;
    return { defaultPath: `${directory}${separator}${filename}` };
  } catch {
    return {};
  }
}

async function saveExportFile(activeFile, filename, data, mime) {
  const options = await getExportSaveOptions(activeFile, filename);
  return saveFilePlatform(filename, data, mime, options);
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (ch) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[ch] || ch;
  });
}

function getExportTintOverrideCss() {
  if (typeof document === 'undefined') return '';
  const inline = document.documentElement.style;
  const tint = inline.getPropertyValue('--accent-color').trim();
  const rgb = inline.getPropertyValue('--accent-color-rgb').trim();
  const hover = inline.getPropertyValue('--accent-hover').trim();
  if (!tint && !rgb && !hover) return '';
  const declarations = [];
  if (tint) declarations.push(`--accent-color: ${tint}; --viewer-link: ${tint};`);
  if (rgb) declarations.push(`--accent-color-rgb: ${rgb};`);
  if (hover) declarations.push(`--accent-hover: ${hover}; --accent-color-hover: ${hover};`);
  return `html:root, html[data-theme="dark"] { ${declarations.join(' ')} }`;
}

/**
 * Self-contained base styles shared by exported HTML documents, plus the
 * Markdown Preview Kit-compatible export page layout (fluid 1680px content
 * column, clamp() gutters, and matching vertical rhythm).
 */
function getExportBaseCss() {
  const safeVariables = String(variablesCss || '').replace(/@import[^;]+;\s*/g, '');
  return `
${safeVariables}
${syntaxTokensCss}
${markdownCss}
${dbdocsCss}
${getExportTintOverrideCss()}

/* ── Spectre standalone export page ── */
:root {
  color-scheme: light;
  --spectre-content-max-width: 1680px;
  --spectre-page-pad-inline: clamp(0.25rem, 5vw - 2rem, 4rem);
}
* { box-sizing: border-box; }
html {
  -webkit-text-size-adjust: 100%;
  scroll-behavior: smooth;
}
html, body {
  margin: 0;
  padding: 0;
  background: var(--viewer-canvas);
  color: var(--text-primary);
  font-family: var(--viewer-font-sans);
  font-size: 14px;
  line-height: 1.5;
}
body.spectre-export { padding: 0; }
.spectre-export-page {
  width: 100%;
  padding-block: 14px clamp(2rem, 3vw, 3rem);
}
.spectre-export-page > .markdown-body {
  max-width: calc(var(--spectre-content-max-width) + var(--spectre-page-pad-inline) + var(--spectre-page-pad-inline));
  margin-inline: auto;
  padding-block: 0;
  padding-left: max(var(--spectre-page-pad-inline), env(safe-area-inset-left, 0px));
  padding-right: max(var(--spectre-page-pad-inline), env(safe-area-inset-right, 0px));
  background: transparent;
}
.spectre-export-page > .markdown-preview.markdown-body {
  max-width: calc(var(--spectre-content-max-width) + var(--spectre-page-pad-inline) + var(--spectre-page-pad-inline)) !important;
  margin: 0 auto !important;
  padding-top: 0 !important;
  padding-bottom: 0 !important;
  padding-left: max(var(--spectre-page-pad-inline), env(safe-area-inset-left, 0px)) !important;
  padding-right: max(var(--spectre-page-pad-inline), env(safe-area-inset-right, 0px)) !important;
}

/* Markdown export rhythm aligned with Markdown Preview Kit exports */
.spectre-export-page .markdown-preview {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe WPC", "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji";
  font-size: 14px;
  line-height: 1.5;
  word-wrap: break-word;
  color: var(--text-primary);
}
.spectre-export-page .markdown-preview > :first-child { margin-top: 0 !important; }
.spectre-export-page .markdown-preview > :last-child { margin-bottom: 0 !important; }
.spectre-export-page .markdown-preview h1,
.spectre-export-page .markdown-preview h2,
.spectre-export-page .markdown-preview h3,
.spectre-export-page .markdown-preview h4,
.spectre-export-page .markdown-preview h5,
.spectre-export-page .markdown-preview h6 {
  margin-top: 24px;
  margin-bottom: 16px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: normal;
  color: var(--text-primary);
}
.spectre-export-page .markdown-preview h1 {
  font-size: 2em;
  padding-bottom: 0.3em;
  border-bottom: 1px solid var(--viewer-border);
}
.spectre-export-page .markdown-preview h2 {
  font-size: 1.5em;
  padding-bottom: 0.3em;
  border-bottom: 1px solid var(--viewer-border);
}
.spectre-export-page .markdown-preview h3 { font-size: 1.25em; }
.spectre-export-page .markdown-preview h4 { font-size: 1em; }
.spectre-export-page .markdown-preview h5 { font-size: 0.875em; }
.spectre-export-page .markdown-preview h6 { font-size: 0.85em; color: var(--text-secondary); }
.spectre-export-page .markdown-preview p,
.spectre-export-page .markdown-preview blockquote,
.spectre-export-page .markdown-preview ul,
.spectre-export-page .markdown-preview ol,
.spectre-export-page .markdown-preview dl,
.spectre-export-page .markdown-preview table,
.spectre-export-page .markdown-preview pre,
.spectre-export-page .markdown-preview details {
  margin-top: 0;
  margin-bottom: 16px;
}
.spectre-export-page .markdown-preview ul,
.spectre-export-page .markdown-preview ol {
  margin-left: 0;
  padding-left: 2em;
  margin-bottom: 0.7em;
}
.spectre-export-page .markdown-preview li { margin-bottom: 0; }
.spectre-export-page .markdown-preview li + li { margin-top: 0.25em; }
.spectre-export-page .markdown-preview li > p { margin-top: 1em; }
.spectre-export-page .markdown-preview li > p:first-child { margin-top: 0; }
.spectre-export-page .markdown-preview blockquote {
  margin: 0 0 16px;
  padding: 0 16px 0 10px;
  border-left: 5px solid var(--viewer-link);
  border-radius: 2px;
  background: var(--viewer-code-bg);
  color: inherit;
  font-style: normal;
}
.spectre-export-page .markdown-preview hr {
  height: 0.25em;
  margin: 1.5em 0;
  padding: 0;
  border: 0;
  background: var(--viewer-border);
}
.spectre-export-page .markdown-preview pre {
  padding: 16px;
  overflow: auto;
  font-size: 1em;
  line-height: 1.357em;
  border-radius: 3px;
  background: var(--viewer-code-bg);
  border: 1px solid var(--viewer-border);
  word-wrap: normal;
}
.spectre-export-page .markdown-preview code,
.spectre-export-page .markdown-preview code.hljs {
  padding: 0.15em 0.35em;
  margin: 0;
  font-size: 1em;
  line-height: 1.3;
  border-radius: 3px;
  background: var(--viewer-code-bg);
  font-family: var(--viewer-font-mono);
  white-space: break-spaces;
}
.spectre-export-page .markdown-preview pre code,
.spectre-export-page .markdown-preview pre code.hljs {
  display: inline;
  padding: 0;
  margin: 0;
  font-size: 1em;
  line-height: inherit;
  background: transparent;
  border: 0;
  border-radius: 0;
  white-space: pre;
}
.spectre-export-page .markdown-preview table {
  margin-bottom: 0.7em;
}
.spectre-export-page .markdown-preview .md-table-frame {
  margin-bottom: 0.7em;
}
.spectre-export-page .markdown-preview .markdown-alert,
.spectre-export-page .markdown-preview .alert-callout {
  margin: 1em 0;
  padding: 0.55em 1em;
  border-left-width: 0.25em;
  border-radius: 0 4px 4px 0;
}
.spectre-export-page .markdown-preview img {
  max-width: 100%;
  box-sizing: content-box;
}
.spectre-export-page .markdown-preview .mermaid,
.spectre-export-page .markdown-preview .plantuml-svg-container {
  display: block;
  margin: 1em 0;
  padding: 0;
  overflow-x: auto;
  border: 0;
  border-radius: 0;
  background: transparent;
  text-align: center;
}
.spectre-export-page .markdown-preview .mermaid {
  padding: 0.75rem;
  border: 1px solid var(--viewer-border);
  border-radius: 6px;
  background: var(--viewer-canvas);
}
.spectre-export-page .markdown-preview .mermaid > svg,
.spectre-export-page .markdown-preview .plantuml-svg-container > svg {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0 auto;
}
.spectre-export-page .markdown-preview .mermaid[data-fit="actual"] > svg,
.spectre-export-page .markdown-preview .plantuml-svg-container[data-fit="actual"] > svg {
  width: auto;
  max-width: 100%;
}
.spectre-export-page .markdown-preview .mermaid[data-fit="fit"] > svg,
.spectre-export-page .markdown-preview .plantuml-svg-container[data-fit="fit"] > svg {
  width: 100%;
  max-width: 100%;
}
.spectre-export-page .markdown-preview .mermaid[data-fit="stretch"] > svg,
.spectre-export-page .markdown-preview .plantuml-svg-container[data-fit="stretch"] > svg {
  width: 100%;
  max-width: none;
}
.spectre-export-page .markdown-preview .mermaid.has-diagram-error,
.spectre-export-page .markdown-preview .plantuml-svg-container.has-diagram-error {
  margin: 1em 0;
  padding: 0;
  overflow: visible;
  border: 0;
  background: transparent;
}
.spectre-export-page .markdown-preview .diagram-error-card {
  margin: 0;
}
.spectre-export-page .inline-diagram-toolbar,
.spectre-export-page .mermaid-zoom-reset-btn,
.spectre-export-page .render-loader-overlay {
  display: none !important;
}
.spectre-export-page .export-cover {
  text-align: left;
  border-bottom: 1px solid var(--viewer-border);
  margin-bottom: 2rem;
  padding-bottom: 1.25rem;
}
.spectre-export-page .export-cover-kicker {
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--text-secondary);
  margin-bottom: 0.5rem;
}
.spectre-export-page .export-cover h1 {
  border: none !important;
  margin: 0 0 0.35rem !important;
  padding: 0 !important;
  font-size: 2rem !important;
}
.spectre-export-page .export-cover-meta {
  font-size: 0.8rem;
  color: var(--text-secondary);
}
@media print {
  @page { size: A4; margin: 14mm 13mm; }
  html, body {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .spectre-export-page { padding-block: 0; }
  .spectre-export-page > .markdown-body,
  .spectre-export-page > .markdown-preview.markdown-body {
    max-width: none !important;
    padding-left: 0 !important;
    padding-right: 0 !important;
  }
  h1, h2, h3, h4 { break-after: avoid; page-break-after: avoid; }
  pre, table, .md-table-frame, .mermaid, .plantuml-svg-container,
  .markdown-alert, .alert-callout, .dbdocs-table-container, .diagram-error-card {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  pre code { white-space: pre-wrap; word-break: break-word; }
  .md-table-wide .md-table-scroll > table > thead > tr > th:first-child,
  .md-table-wide .md-table-scroll > table > tbody > tr > td:first-child {
    position: static;
    box-shadow: none;
  }
  a { color: inherit; text-decoration: underline; }
}
@media (max-width: 767px) {
  .spectre-export-page {
    padding-block: 1rem 2rem;
  }
}
`;
}

function buildStandaloneHtml({
  title,
  bodyHtml,
  extraCss = '',
  mode = 'offline',
  articleClass = 'markdown-body markdown-preview crossnote'
}) {
  const exportMode = normalizeExportMode(mode);
  return `<!DOCTYPE html>
<html lang="en" data-spectre-export-mode="${exportMode}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <meta name="generator" content="Spectre" />
  <title>${escapeHtml(title)}</title>
${getCdnHeadTags(exportMode)}
  <style>
${getExportBaseCss()}
${extraCss}
  </style>
</head>
<body for="html-export" class="spectre-export" data-spectre-mode="${exportMode}">
  <main class="spectre-export-page">
    <article class="${articleClass}">
${bodyHtml}
    </article>
  </main>
</body>
</html>`;
}

async function inlineImagesInRoot(root) {
  if (!root || typeof document === 'undefined' || typeof fetch !== 'function') return;
  const images = Array.from(root.querySelectorAll('img[src]'));
  const sources = [];
  for (const img of images) {
    const src = img.getAttribute('src') || '';
    if (!src || /^data:/i.test(src) || !isRemoteImageSource(src)) continue;
    sources.push(src);
  }
  if (sources.length === 0) return;

  // Fetch through the network guard (private/link-local hosts, content-type,
  // per-image/total byte budgets, timeout, count, and concurrency limits).
  const results = await fetchRemoteImages(sources);
  for (const img of images) {
    const src = img.getAttribute('src') || '';
    const resolution = results.get(src);
    if (resolution?.dataUri) {
      img.setAttribute('src', resolution.dataUri);
    } else if (resolution?.warning) {
      console.warn('[Spectre] Offline export could not embed image:', resolution.warning);
    }
  }
}

function removeCommentNodes(root) {
  const doc = root.ownerDocument || document;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const comments = [];
  while (walker.nextNode()) comments.push(walker.currentNode);
  comments.forEach((node) => node.remove());
}

/**
 * Clones a rendered preview subtree and strips viewer-only chrome (loader
 * overlays, zoom toolbars, transforms, Lit comment markers) so exported HTML
 * contains only document content.
 */
function sanitizePreviewCloneForExport(source) {
  const clone = source.cloneNode(true);
  clone.querySelectorAll(
    '.render-loader-overlay, .inline-diagram-toolbar, .mermaid-zoom-reset-btn, .copy-btn, .spectre-toast, .no-print'
  ).forEach((el) => el.remove());
  removeCommentNodes(clone);
  clone.querySelectorAll('[data-spectre-highlighted]').forEach((el) => {
    el.removeAttribute('data-spectre-highlighted');
  });
  const diagramBlocks = clone.querySelectorAll('.mermaid, .plantuml-svg-container');
  diagramBlocks.forEach((block) => {
    block.removeAttribute('style');
    block.classList.remove(
      'inline-diagram-interactive',
      'is-zoomed',
      'is-dragging',
      'is-pinching'
    );
    for (const attr of [
      'data-zoom-enabled',
      'data-processed',
      'data-diagram-rendered',
      'data-diagram-rendering',
      'data-diagram-theme-key',
      'data-diagram-kind',
      'data-source'
    ]) {
      block.removeAttribute(attr);
    }
    if (!block.hasAttribute('data-fit')) block.setAttribute('data-fit', 'actual');
    if (block.classList.contains('has-diagram-error')) return;

    let svg = null;
    for (const child of Array.from(block.children)) {
      if (child.tagName.toLowerCase() === 'svg') {
        svg = child;
        break;
      }
      const stageSvg = child.querySelector('.inline-diagram-stage > svg');
      if (stageSvg) {
        svg = stageSvg;
        break;
      }
    }
    if (!svg) return;
    svg.style.removeProperty('width');
    svg.style.removeProperty('height');
    svg.style.removeProperty('max-width');
    svg.style.removeProperty('transform');
    if (!svg.getAttribute('style')) svg.removeAttribute('style');
    svg.removeAttribute('transform');
    block.replaceChildren(svg);
  });
  return clone;
}

async function waitForPreviewIdle(container, timeoutMs = 15000) {
  const start = Date.now();
  const isBusy = () => {
    const preview = container.querySelector('.markdown-preview');
    if (!preview) return Boolean(container.querySelector('.render-loader-overlay'));
    return (
      preview.getAttribute('data-rendering') === 'true' ||
      Boolean(preview.querySelector('[data-diagram-rendering="true"]')) ||
      Boolean(container.querySelector('.render-loader-overlay'))
    );
  };
  while (isBusy() && Date.now() - start < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

async function finalizeExtractedHtml(html, mode) {
  if (!html || typeof document === 'undefined') return html;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const wrapper = document.createElement('div');
  for (const child of Array.from(parsed.body.childNodes)) {
    wrapper.appendChild(document.importNode(child, true));
  }
  const cleaned = sanitizePreviewCloneForExport(wrapper);
  if (normalizeExportMode(mode) === 'offline') {
    await inlineImagesInRoot(cleaned);
  }
  return cleaned.innerHTML;
}

/**
 * Extracts clean, export-ready preview markup for the active viewer.
 * @param {Element | null} container The previewer target element
 * @param {string} activePath Active workspace file path
 * @param {'offline' | 'cdn'} [mode]
 * @returns {Promise<string>}
 */
export async function extractExportableContent(container, activePath, mode = 'offline') {
  if (!container) return '';
  const lower = String(activePath || '').toLowerCase();

  if (lower.endsWith('.dbml')) {
    const dbmlViewer = container.querySelector('#active-dbml-viewer') || container.querySelector('dbml-viewer');
    if (dbmlViewer && typeof dbmlViewer.getExportHtml === 'function') {
      const html = await dbmlViewer.getExportHtml();
      return finalizeExtractedHtml(html, mode);
    }
  }

  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    await waitForPreviewIdle(container);
    const preview = container.querySelector('.markdown-viewer-host .markdown-preview') ||
      container.querySelector('markdown-viewer .markdown-preview') ||
      container.querySelector('.markdown-preview');
    if (preview) {
      const clone = sanitizePreviewCloneForExport(preview);
      if (normalizeExportMode(mode) === 'offline') {
        await inlineImagesInRoot(clone);
      }
      return clone.innerHTML;
    }
  }

  const diagramViewer = container.querySelector('diagram-viewer');
  if (diagramViewer) {
    const canvas = diagramViewer.renderRoot?.querySelector('.diagram-viewer-canvas') ||
      diagramViewer.querySelector('.diagram-viewer-canvas');
    if (canvas) {
      const clone = sanitizePreviewCloneForExport(canvas);
      return clone.innerHTML;
    }
  }

  const clone = sanitizePreviewCloneForExport(container);
  if (normalizeExportMode(mode) === 'offline') {
    await inlineImagesInRoot(clone);
  }
  return clone.innerHTML;
}

/**
 * Convert SVG to Canvas for PNG export
 */
async function svgToCanvas(svg) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  const bbox = svg.getBBox?.() || { x: 0, y: 0, width: 800, height: 600 };
  const padding = 20;
  const width = Math.max(1, bbox.width + padding * 2);
  const height = Math.max(1, bbox.height + padding * 2);

  canvas.width = width;
  canvas.height = height;

  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, width, height);

  const svgString = new XMLSerializer().serializeToString(svg);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, padding, padding);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load SVG as image'));
    };
    img.src = url;
  });
}

export const exporterService = {
  /**
   * Export diagram as SVG
   */
  async exportDiagramSVG(projectName, activeFile, svg) {
    try {
      if (!svg) {
        alert('No diagram found to export');
        return;
      }

      const svgClone = svg.cloneNode(true);

      if (!svgClone.hasAttribute('viewBox')) {
        const bbox = svg.getBBox?.();
        if (bbox) {
          svgClone.setAttribute('viewBox', `${bbox.x} ${bbox.y} ${bbox.width} ${bbox.height}`);
        }
      }

      if (!svgClone.hasAttribute('xmlns')) {
        svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      }

      const svgString = new XMLSerializer().serializeToString(svgClone);
      const filename = getExportFilename(projectName, activeFile, '.svg');
      await saveExportFile(activeFile, filename, svgString, 'image/svg+xml');
    } catch (err) {
      console.error('Error exporting SVG:', err);
      alert('Failed to export SVG: ' + err.message);
    }
  },

  /**
   * Export diagram as PNG
   */
  async exportDiagramPNG(projectName, activeFile, svg) {
    try {
      if (!svg) {
        alert('No diagram found to export');
        return;
      }

      const canvas = await svgToCanvas(svg);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Failed to encode PNG');
      const filename = getExportFilename(projectName, activeFile, '.png');
      await saveExportFile(activeFile, filename, blob, 'image/png');
    } catch (err) {
      console.error('Error exporting PNG:', err);
      alert('Failed to export PNG: ' + err.message);
    }
  },

  /**
   * Export Markdown / DBML content to a standalone HTML document.
   * @param {string} projectName
   * @param {Object} activeFile
   * @param {string} renderedHtml Clean inner HTML extracted from the preview
   * @param {string|null} [scope]
   * @param {'offline' | 'cdn'} [mode]
   */
  async exportMarkdownHTML(projectName, activeFile, renderedHtml, scope = null, mode = 'offline') {
    if (!renderedHtml) {
      alert('Markdown preview content is empty.');
      return;
    }

    const filename = getExportFilename(projectName, activeFile, '.html', scope);
    const title =
      (activeFile && activeFile.path ? activeFile.path.split(/[\\/]/).pop() : 'Spectre Document') ||
      'Spectre Document';
    const isDbml = Boolean(activeFile && String(activeFile.path || '').toLowerCase().endsWith('.dbml'));
    const standaloneHtml = buildStandaloneHtml({
      title,
      bodyHtml: renderedHtml,
      mode,
      articleClass: isDbml
        ? 'markdown-body markdown-preview dbml-preview crossnote'
        : 'markdown-body markdown-preview crossnote'
    });
    await saveExportFile(activeFile, filename, standaloneHtml, 'text/html');
  },

  /**
   * Export Diagram content to a standalone HTML document
   */
  async exportDiagramHTML(projectName, activeFile, renderedHtml, mode = 'offline') {
    if (!renderedHtml) {
      alert('Diagram preview content is empty.');
      return;
    }

    const filename = getExportFilename(projectName, activeFile, '.html');
    const title =
      (activeFile && activeFile.path ? activeFile.path.split(/[\\/]/).pop() : 'Spectre Diagram') ||
      'Spectre Diagram';
    const bodyHtml = `<div class="diagram-container" style="display:flex;justify-content:center;align-items:center;min-height:60vh;">${renderedHtml}</div>`;
    const standaloneHtml = buildStandaloneHtml({
      title,
      bodyHtml,
      mode,
      articleClass: 'markdown-body spectre-export-body',
      extraCss: `
.diagram-container svg { max-width: 100%; height: auto; }
.plantuml-svg-container { padding: 1rem; }
`
    });
    await saveExportFile(activeFile, filename, standaloneHtml, 'text/html');
  },

  /**
   * Export raw HTML file directly
   */
  async exportRawHTML(projectName, activeFile) {
    if (!activeFile) {
      alert('No HTML file selected to export.');
      return;
    }
    const lowerPath = String(activeFile.path || '').toLowerCase();
    const suffix = lowerPath.endsWith('.html') || lowerPath.endsWith('.htm') ? '-export.html' : '.html';
    const filename = getExportFilename(projectName, activeFile, suffix);
    await saveExportFile(activeFile, filename, activeFile.content || '', 'text/html');
  },

  /**
   * Export formatted YAML/JSON data to a standalone HTML document
   */
  async exportStructuredHTML(projectName, activeFile, mode = 'offline') {
    if (!activeFile) {
      alert('No data file selected to export.');
      return;
    }
    const filename = getExportFilename(projectName, activeFile, '.html');
    const formatted = formatDocument(activeFile.path, activeFile.content);
    if (formatted.error) {
      alert('Could not format document: ' + formatted.error);
      return;
    }
    const isJson = activeFile.path.toLowerCase().endsWith('.json');
    const kind = isJson ? 'JSON' : 'YAML';
    const title = activeFile.path.split(/[\\/]/).pop() || 'Spectre Data';
    const bodyHtml = `
      <div class="structured-export">
        <div class="structured-export-header">
          <span class="structured-export-badge">${kind}</span>
          <h1>${escapeHtml(title)}</h1>
          <div class="structured-export-meta">${escapeHtml(activeFile.path)} · ${escapeHtml(projectName || 'Project')}</div>
        </div>
        <pre class="structured-export-code">${escapeHtml(formatted.content)}</pre>
      </div>`;
    const extraCss = `
.structured-export-header { display:flex; flex-wrap:wrap; align-items:center; gap:10px; border-bottom:1px solid var(--viewer-border); padding-bottom:0.75rem; margin-bottom:1rem; }
.structured-export-header h1 { border:none !important; margin:0 !important; padding:0 !important; font-size:1.35rem !important; }
.structured-export-badge { font-family:var(--font-mono); font-size:0.68rem; font-weight:700; letter-spacing:0.06em; color:var(--accent-color); border:1px solid var(--accent-color); border-radius:4px; padding:2px 6px; }
.structured-export-meta { width:100%; font-size:0.78rem; color:var(--text-secondary); }
.structured-export-code { background:var(--viewer-code-bg) !important; border:1px solid var(--viewer-border); border-radius:8px; padding:1rem 1.1rem; font-family:var(--font-mono); font-size:0.82rem; line-height:1.55; white-space:pre; overflow-x:auto; }
@media print { .structured-export-code { white-space:pre-wrap; word-break:break-word; } }
`;
    const standaloneHtml = buildStandaloneHtml({
      title,
      bodyHtml,
      extraCss,
      mode,
      articleClass: 'markdown-body spectre-export-body'
    });
    await saveExportFile(activeFile, filename, standaloneHtml, 'text/html');
  },

  /**
   * Export Swagger/OpenAPI spec to a standalone HTML document.
   * Offline mode inlines Swagger UI CSS/JS; CDN mode uses pinned jsDelivr assets with SRI.
   * @param {string} projectName
   * @param {Object} activeFile
   * @param {Object} spec
   * @param {string|null} [scope]
   * @param {'offline' | 'cdn'} [mode]
   */
  async exportSwaggerHTML(projectName, activeFile, spec, scope = null, mode = 'offline') {
    if (!spec) {
      alert('Could not resolve spec to export.');
      return;
    }

    const exportMode = normalizeExportMode(mode);
    const filename = getExportFilename(projectName, activeFile, '.html', scope);
    const sanitizedSpec = sanitizeSpec(JSON.parse(JSON.stringify(spec)));
    const specJson = JSON.stringify(sanitizedSpec).replace(/</g, '\\u003c');

    let swaggerCss = '';
    let swaggerJs = '';
    let cdnHead = '';
    let cdnScript = '';
    if (exportMode === 'offline') {
      try {
        const [cssMod, jsMod] = await Promise.all([
          import('swagger-ui-dist/swagger-ui.css?raw'),
          import('swagger-ui-dist/swagger-ui-bundle.js?raw')
        ]);
        swaggerCss = String(cssMod.default || '');
        swaggerJs = String(jsMod.default || '').replace(/<\/script/gi, '<\\/script');
      } catch (err) {
        console.warn('Failed to inline Swagger UI assets:', err);
      }
    } else {
      cdnHead = `  <link rel="stylesheet" href="${SWAGGER_UI_CDN_CSS}" integrity="${SWAGGER_UI_CDN_CSS_SRI}" crossorigin="anonymous" />`;
      cdnScript = `  <script src="${SWAGGER_UI_CDN_JS}" integrity="${SWAGGER_UI_CDN_JS_SRI}" crossorigin="anonymous"></script>`;
    }

    const inlinedTitle = escapeHtml(filename.replace(/\.html$/i, ''));
    const standaloneHtml = `<!DOCTYPE html>
<html lang="en" data-spectre-export-mode="${exportMode}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="generator" content="Spectre" />
  <title>${inlinedTitle} - Standalone Swagger Preview</title>
${cdnHead}
  <style>${swaggerCss}
    body { margin: 0; padding: 0; background: var(--viewer-canvas, #ffffff); }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
${cdnScript}
${exportMode === 'offline' ? `  <script>${swaggerJs}</script>` : ''}
  <script>
    window.addEventListener('load', function () {
      window.ui = SwaggerUIBundle({
        spec: ${specJson},
        dom_id: '#swagger-ui',
        deepLinking: true
      });
    });
  </script>
</body>
</html>`;

    await saveExportFile(activeFile, filename, standaloneHtml, 'text/html');
  },

  /**
   * Export Swagger/OpenAPI spec to PDF using native browser print (which supports CJK natively)
   */
  async exportSwaggerPDF(projectName, activeFile, spec) {
    void spec;
    await this.exportDocumentPDF(projectName, activeFile, 'swagger');
  },

  /**
   * Export Document / DBML to PDF with optional cover page, using native print.
   */
  async exportDocumentPDF(projectName, activeFile, scope = null, options = {}) {
    const filename = getExportFilename(projectName, activeFile, '.pdf', scope);
    const originalTitle = document.title;
    document.title = filename.replace(/\.pdf$/i, '');

    let coverEl = null;
    if (options.cover && activeFile) {
      const target = document.getElementById('previewer-target');
      if (target) {
        const docName = (activeFile.path.split(/[\\/]/).pop() || 'Document').replace(
          /\.[^/.]+$/,
          ''
        );
        coverEl = document.createElement('div');
        coverEl.className = 'print-cover';
        const kicker = document.createElement('div');
        kicker.className = 'print-cover-kicker';
        kicker.textContent = 'Spectre Document';
        const title = document.createElement('h1');
        title.className = 'print-cover-title';
        title.textContent = docName;
        const subtitle = document.createElement('div');
        subtitle.className = 'print-cover-subtitle';
        subtitle.textContent = projectName || 'Project';
        const meta = document.createElement('div');
        meta.className = 'print-cover-meta';
        meta.textContent = `${activeFile.path} · ${new Date().toLocaleDateString()}`;
        coverEl.append(kicker, title, subtitle, meta);
        target.prepend(coverEl);
      }
    }

    const cleanup = () => {
      document.title = originalTitle;
      if (coverEl) {
        coverEl.remove();
        coverEl = null;
      }
    };

    try {
      window.print();
    } finally {
      window.addEventListener('afterprint', cleanup, { once: true });
      setTimeout(cleanup, 1500);
    }
  }
};
