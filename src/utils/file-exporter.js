import variablesCss from '../styles/variables.css?raw';
import syntaxTokensCss from '../styles/syntax-tokens.css?raw';
import markdownCss from '../components/markdown-viewer.css?raw';
import dbdocsCss from '../components/dbml-viewer.css?raw';
import { sanitizeSpec } from './spec-resolver.js';
import { formatDocument } from './format-document';
import { saveFilePlatform } from '../services/platform';

/**
 * Helper: Normalize a filename segment to lowercase alphanumerics, underscores and dashes.
 * @param {string} value Raw filename segment
 * @returns {string}
 */
function sanitizeFilenameSegment(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Helper: Get filename safe for saving, prefixed by the project name
 * @param {string} projectName Name of the active project
 * @param {Object|null} activeFile Active file object
 * @param {string} suffix Suffix to append (e.g. "-diagram.svg")
 * @param {string|null} [scope] Optional override for the base name (e.g. a DBML table path)
 * @returns {string}
 */
export function getExportFilename(projectName, activeFile, suffix, scope = null) {
  const cleanProjName = sanitizeFilenameSegment(projectName) || 'project';
  
  let baseName = '';
  if (scope) {
    baseName = sanitizeFilenameSegment(scope);
  } else if (activeFile && activeFile.path) {
    baseName = sanitizeFilenameSegment(activeFile.path.split('/').pop().replace(/\.[^/.]+$/, ''));
  }
    
  if (baseName) {
    return `${cleanProjName}_${baseName}${suffix}`;
  }
  return `${cleanProjName}${suffix}`;
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (ch) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[ch] || ch;
  });
}

/**
 * Self-contained base styles shared by exported HTML documents. No CDN,
 * external fonts, or network requests are referenced.
 */
function getExportBaseCss() {
  const safeVariables = String(variablesCss || '').replace(/@import[^;]+;\s*/g, '');
  return `
${safeVariables}
${syntaxTokensCss}
${markdownCss}
${dbdocsCss}

html, body {
  margin: 0;
  padding: 0;
  background: #ffffff;
  color: #1a1a1a;
  font-family: var(--font-sans);
  line-height: 1.65;
}
body.spectre-export {
  padding: 0;
}
.spectre-export-shell {
  max-width: 1120px;
  margin: 0 auto;
  padding: 2.25rem 2.5rem 3rem;
  box-sizing: border-box;
}
.markdown-preview {
  max-width: none !important;
  padding: 0 !important;
  margin: 0 !important;
}
.export-cover {
  text-align: left;
  border-bottom: 1px solid #d1d5db;
  margin-bottom: 2rem;
  padding-bottom: 1.25rem;
}
.export-cover-kicker {
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #6b7280;
  margin-bottom: 0.5rem;
}
.export-cover h1 {
  border: none !important;
  margin: 0 0 0.35rem !important;
  padding: 0 !important;
  font-size: 2rem !important;
}
.export-cover-meta {
  font-size: 0.8rem;
  color: #6b7280;
}
@media print {
  @page { size: A4; margin: 18mm 16mm; }
  html, body {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .spectre-export-shell {
    max-width: none;
    padding: 0;
  }
  h1, h2, h3, h4 { break-after: avoid; page-break-after: avoid; }
  pre, table, .md-table-frame, .mermaid, .plantuml-svg-container, .alert-callout, .dbdocs-table-container {
    break-inside: avoid;
    page-break-inside: avoid;
  }
  pre code { white-space: pre-wrap; word-break: break-word; }
  a { color: inherit; text-decoration: underline; }
}
`;
}

function buildStandaloneHtml({ title, bodyHtml, extraCss = '' }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
${getExportBaseCss()}
${extraCss}
  </style>
</head>
<body class="spectre-export">
  <div class="spectre-export-shell">
    ${bodyHtml}
  </div>
</body>
</html>`;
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
      const filename = getExportFilename(projectName, activeFile, '-diagram.svg');
      await saveFilePlatform(filename, svgString, 'image/svg+xml');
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
      const filename = getExportFilename(projectName, activeFile, '-diagram.png');
      await saveFilePlatform(filename, blob, 'image/png');
    } catch (err) {
      console.error('Error exporting PNG:', err);
      alert('Failed to export PNG: ' + err.message);
    }
  },

  /**
   * Export Markdown / DBML content to a self-contained standalone HTML
   */
  async exportMarkdownHTML(projectName, activeFile, renderedHtml, scope = null) {
    if (!renderedHtml) {
      alert('Markdown preview content is empty.');
      return;
    }

    const filename = getExportFilename(projectName, activeFile, '-preview.html', scope);
    const title = (activeFile && activeFile.path ? activeFile.path.split('/').pop() : 'Spectre Document') || 'Spectre Document';
    const bodyHtml = `<div class="markdown-preview dbml-preview">${renderedHtml}</div>`;
    const standaloneHtml = buildStandaloneHtml({ title, bodyHtml });
    await saveFilePlatform(filename, standaloneHtml, 'text/html');
  },

  /**
   * Export Diagram content to a self-contained standalone HTML
   */
  async exportDiagramHTML(projectName, activeFile, renderedHtml) {
    if (!renderedHtml) {
      alert('Diagram preview content is empty.');
      return;
    }

    const filename = getExportFilename(projectName, activeFile, '-diagram.html');
    const title = (activeFile && activeFile.path ? activeFile.path.split('/').pop() : 'Spectre Diagram') || 'Spectre Diagram';
    const bodyHtml = `<div class="diagram-container" style="display:flex;justify-content:center;align-items:center;min-height:60vh;">${renderedHtml}</div>`;
    const standaloneHtml = buildStandaloneHtml({
      title,
      bodyHtml,
      extraCss: `
.diagram-container svg { max-width: 100%; height: auto; }
.plantuml-svg-container { padding: 1rem; }
`
    });
    await saveFilePlatform(filename, standaloneHtml, 'text/html');
  },

  /**
   * Export raw HTML file directly
   */
  async exportRawHTML(projectName, activeFile) {
    if (!activeFile) {
      alert('No HTML file selected to export.');
      return;
    }
    const filename = getExportFilename(projectName, activeFile, '.html');
    await saveFilePlatform(filename, activeFile.content || '', 'text/html');
  },

  /**
   * Export formatted YAML/JSON data to a self-contained standalone HTML
   */
  async exportStructuredHTML(projectName, activeFile) {
    if (!activeFile) {
      alert('No data file selected to export.');
      return;
    }
    const filename = getExportFilename(projectName, activeFile, '-preview.html');
    const formatted = formatDocument(activeFile.path, activeFile.content);
    if (formatted.error) {
      alert('Could not format document: ' + formatted.error);
      return;
    }
    const isJson = activeFile.path.toLowerCase().endsWith('.json');
    const kind = isJson ? 'JSON' : 'YAML';
    const title = activeFile.path.split('/').pop() || 'Spectre Data';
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
.structured-export-header { display:flex; flex-wrap:wrap; align-items:center; gap:10px; border-bottom:1px solid #d1d5db; padding-bottom:0.75rem; margin-bottom:1rem; }
.structured-export-header h1 { border:none !important; margin:0 !important; padding:0 !important; font-size:1.35rem !important; }
.structured-export-badge { font-family:var(--font-mono); font-size:0.68rem; font-weight:700; letter-spacing:0.06em; color:#0f766e; border:1px solid #0f766e; border-radius:4px; padding:2px 6px; }
.structured-export-meta { width:100%; font-size:0.78rem; color:#6b7280; }
.structured-export-code { background:#f8fafc !important; border:1px solid #e2e8f0; border-radius:8px; padding:1rem 1.1rem; font-family:var(--font-mono); font-size:0.82rem; line-height:1.55; white-space:pre; overflow-x:auto; }
@media print { .structured-export-code { white-space:pre-wrap; word-break:break-word; } }
`;
    const standaloneHtml = buildStandaloneHtml({ title, bodyHtml, extraCss });
    await saveFilePlatform(filename, standaloneHtml, 'text/html');
  },

  /**
   * Export Swagger/OpenAPI spec to a self-contained standalone HTML with inlined Swagger UI assets
   */
  async exportSwaggerHTML(projectName, activeFile, spec, scope = null) {
    if (!spec) {
      alert('Could not resolve spec to export.');
      return;
    }

    const filename = getExportFilename(projectName, activeFile, '-preview.html', scope);
    const sanitizedSpec = sanitizeSpec(JSON.parse(JSON.stringify(spec)));
    const specJson = JSON.stringify(sanitizedSpec).replace(/</g, '\\u003c');

    let swaggerCss = '';
    let swaggerJs = '';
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

    const inlinedTitle = escapeHtml(filename.replace(/\.html$/i, ''));
    const standaloneHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${inlinedTitle} - Standalone Swagger Preview</title>
  <style>${swaggerCss}
    body { margin: 0; padding: 0; background: #fafafa; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script>${swaggerJs}</script>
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

    await saveFilePlatform(filename, standaloneHtml, 'text/html');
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
    const filename = getExportFilename(projectName, activeFile, '-preview.pdf', scope);
    const originalTitle = document.title;
    document.title = filename.replace(/\.pdf$/i, '');

    let coverEl = null;
    if (options.cover && activeFile) {
      const target = document.getElementById('previewer-target');
      if (target) {
        const docName = (activeFile.path.split('/').pop() || 'Document').replace(/\.[^/.]+$/, '');
        coverEl = document.createElement('div');
        coverEl.className = 'print-cover';
        coverEl.innerHTML = `
          <div class="print-cover-kicker">Spectre Document</div>
          <h1 class="print-cover-title">${escapeHtml(docName)}</h1>
          <div class="print-cover-subtitle">${escapeHtml(projectName || 'Project')}</div>
          <div class="print-cover-meta">${escapeHtml(activeFile.path)} · ${new Date().toLocaleDateString()}</div>
        `;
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
