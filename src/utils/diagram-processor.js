import { settingsService } from '../services/settings';
import { showToast } from '../utils/toast';

// Cache dynamically loaded Mermaid engine
let cachedMermaid = null;

// Rendered diagram LRU caches so unchanged diagrams are re-hydrated
// instantly instead of re-running the Mermaid/PlantUML engines on every edit.
const MERMAID_CACHE_LIMIT = 120;
const PUML_CACHE_LIMIT = 80;
const mermaidSvgCache = new Map();
const pumlSvgCache = new Map();

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.25;
const MIME_SVG = 'image/svg+xml';

function cacheGet(cache, key) {
  if (!cache.has(key)) return undefined;
  const value = cache.get(key);
  cache.delete(key);
  cache.set(key, value);
  return value;
}

function cacheSet(cache, key, value, limit) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  while (cache.size > limit) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** Fast deterministic dual-FNV hash used for cache and DOM reconciliation keys. */
function hashKey(material) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < material.length; i += 1) {
    const code = material.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}-${material.length.toString(16)}`;
}

function cssVar(name, fallback) {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return fallback;
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
  } catch {
    return fallback;
  }
}

function firstCssVar(candidates, fallback) {
  for (const name of candidates) {
    const value = cssVar(name, '');
    if (value) return value;
  }
  return fallback;
}

function getViewerFontFamily() {
  return firstCssVar(
    ['--vscode-font-family', '--viewer-font-sans'],
    "-apple-system, BlinkMacSystemFont, 'Segoe WPC', 'Segoe UI', system-ui, 'Ubuntu', 'Droid Sans', sans-serif"
  );
}

function getSpectreMermaidThemeVariables(isDarkMode) {
  const bgPrimary = cssVar('--bg-primary', isDarkMode ? '#161a22' : '#f5f6f8');
  const bgSecondary = cssVar('--bg-secondary', isDarkMode ? '#1d212b' : '#ffffff');
  const bgTertiary = cssVar('--bg-tertiary', isDarkMode ? '#252a36' : '#e9ebef');
  const textPrimary = cssVar('--text-primary', isDarkMode ? '#e3e6ec' : '#1c2430');
  const textSecondary = cssVar('--text-secondary', isDarkMode ? '#9aa3b2' : '#667085');
  const accent = cssVar('--accent-color', '#14b8a6');
  const border = cssVar('--border-color', isDarkMode ? '#2a303c' : '#d9dde4');
  return {
    darkMode: isDarkMode,
    background: bgPrimary,
    mainBkg: bgSecondary,
    primaryColor: isDarkMode ? '#173c3b' : '#ccfbf1',
    primaryTextColor: textPrimary,
    primaryBorderColor: accent,
    secondaryColor: bgTertiary,
    secondaryTextColor: textPrimary,
    secondaryBorderColor: border,
    tertiaryColor: bgSecondary,
    tertiaryTextColor: textPrimary,
    tertiaryBorderColor: border,
    lineColor: textSecondary,
    textColor: textPrimary,
    nodeTextColor: textPrimary,
    nodeBorder: accent,
    clusterBkg: bgSecondary,
    clusterBorder: border,
    titleColor: textPrimary,
    edgeLabelBackground: bgSecondary,
    actorBkg: bgSecondary,
    actorBorder: accent,
    actorTextColor: textPrimary,
    actorLineColor: textSecondary,
    signalColor: textSecondary,
    signalTextColor: textPrimary,
    labelBoxBkgColor: bgTertiary,
    labelBoxBorderColor: border,
    labelTextColor: textPrimary,
    loopTextColor: textPrimary,
    noteBkgColor: isDarkMode ? '#2c2a1e' : '#fef9c3',
    noteBorderColor: isDarkMode ? '#6b5c1e' : '#eab308',
    noteTextColor: textPrimary,
    fontFamily: getViewerFontFamily()
  };
}

/**
 * Mirrors Markdown Preview Kit / VS Code's `vscode` Mermaid theme derivation:
 * a `base` theme whose variables adapt to the active VS Code color theme (or
 * Spectre's neutral viewer palette outside VS Code).
 */
function getVscodeMermaidThemeVariables(isDarkMode) {
  const fallbackBg = cssVar('--viewer-canvas', isDarkMode ? '#1e1f22' : '#ffffff');
  const fallbackFg = cssVar('--text-primary', isDarkMode ? '#e6edf3' : '#1f2328');
  const fallbackMuted = cssVar('--text-secondary', isDarkMode ? '#9aa3b2' : '#59636e');
  const fallbackBorder = cssVar('--viewer-border', isDarkMode ? '#373a42' : '#d1d9e0');
  const widgetBg = firstCssVar(
    ['--vscode-editorWidget-background', '--viewer-surface-raised'],
    fallbackBg
  );
  const lineColor = firstCssVar(
    ['--vscode-chart-line', '--vscode-charts-lines', '--vscode-editor-foreground'],
    fallbackMuted
  );
  const borderColor = firstCssVar(
    ['--vscode-chart-line', '--vscode-editorWidget-border', '--vscode-focusBorder'],
    fallbackBorder
  );

  const variables = {
    darkMode: isDarkMode,
    background: firstCssVar(['--vscode-editor-background', '--viewer-canvas'], fallbackBg),
    textColor: firstCssVar(
      ['--vscode-charts-foreground', '--vscode-editor-foreground', '--vscode-foreground'],
      fallbackFg
    ),
    lineColor,
    primaryColor: widgetBg,
    primaryTextColor: firstCssVar(
      ['--vscode-charts-foreground', '--vscode-editor-foreground', '--vscode-foreground'],
      fallbackFg
    ),
    primaryBorderColor: borderColor,
    mainBkg: widgetBg,
    nodeBorder: borderColor,
    secondaryColor: firstCssVar(
      ['--vscode-input-background', '--vscode-editorWidget-background'],
      widgetBg
    ),
    secondaryTextColor: firstCssVar(
      ['--vscode-input-foreground', '--vscode-foreground'],
      fallbackFg
    ),
    secondaryBorderColor: firstCssVar(
      ['--vscode-input-border', '--vscode-editorWidget-border'],
      fallbackBorder
    ),
    tertiaryColor: firstCssVar(
      ['--vscode-textBlockQuote-background', '--vscode-input-background'],
      widgetBg
    ),
    tertiaryTextColor: fallbackFg,
    tertiaryBorderColor: firstCssVar(
      ['--vscode-textBlockQuote-border', '--vscode-editorWidget-border'],
      fallbackBorder
    ),
    clusterBkg: firstCssVar(['--vscode-editor-background', '--viewer-canvas'], fallbackBg),
    clusterBorder: firstCssVar(
      ['--vscode-chart-guide', '--vscode-editorWidget-border'],
      fallbackBorder
    ),
    noteBkgColor: firstCssVar(
      ['--vscode-textBlockQuote-background', '--vscode-editorWidget-background'],
      widgetBg
    ),
    noteTextColor: fallbackFg,
    noteBorderColor: firstCssVar(
      ['--vscode-textBlockQuote-border', '--vscode-editorWidget-border'],
      fallbackBorder
    ),
    errorBkgColor: firstCssVar(
      ['--vscode-inputValidation-errorBackground', '--vscode-editorError-background'],
      'rgba(190, 17, 0, 0.08)'
    ),
    errorTextColor: firstCssVar(
      ['--vscode-editorError-foreground', '--vscode-foreground'],
      '#b31d28'
    ),
    titleColor: firstCssVar(
      ['--vscode-charts-foreground', '--vscode-editor-foreground', '--vscode-foreground'],
      fallbackFg
    ),
    edgeLabelBackground: firstCssVar(['--vscode-editor-background', '--viewer-canvas'], fallbackBg)
  };

  const chartColors = [
    '--vscode-charts-blue',
    '--vscode-charts-green',
    '--vscode-charts-orange',
    '--vscode-charts-red',
    '--vscode-charts-purple',
    '--vscode-charts-yellow'
  ];
  chartColors.forEach((name, index) => {
    const color = cssVar(name, '');
    if (color) {
      variables[`pie${index + 1}`] = color;
      variables[`cScale${index}`] = color;
    }
  });

  const fontFamily = getViewerFontFamily();
  if (fontFamily) variables.fontFamily = fontFamily;
  variables.fontSize = cssVar('--vscode-font-size', '14px') || '14px';
  return variables;
}

function getMermaidThemeConfig(isDarkMode) {
  const choice = isDarkMode
    ? settingsService.mermaidDarkTheme$.value
    : settingsService.mermaidLightTheme$.value;
  if (choice === 'vscode') {
    return {
      theme: 'base',
      themeVariables: getVscodeMermaidThemeVariables(isDarkMode)
    };
  }
  if (choice === 'spectre') {
    return {
      theme: 'base',
      themeVariables: getSpectreMermaidThemeVariables(isDarkMode)
    };
  }
  return { theme: choice || (isDarkMode ? 'dark' : 'neutral') };
}

function buildMermaidInitializeConfig(themeConfig) {
  const fontFamily = getViewerFontFamily();
  const themeVariables = {
    ...(themeConfig.themeVariables || {}),
    fontFamily
  };
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    theme: themeConfig.theme,
    themeVariables,
    look: 'classic',
    layout: 'dagre',
    htmlLabels: false,
    fontFamily,
    flowchart: { layout: 'dagre', htmlLabels: false, useMaxWidth: true },
    class: { layout: 'dagre' },
    state: { layout: 'dagre' },
    er: { layout: 'dagre' },
    requirement: { layout: 'dagre' },
    usecase: { layout: 'dagre' },
    gantt: { htmlLabels: false, useMaxWidth: true },
    sequence: {
      useMaxWidth: true,
      fontFamily,
      actorFontFamily: fontFamily,
      noteFontFamily: fontFamily,
      messageFontFamily: fontFamily
    },
    deterministicIds: true,
    deterministicIDSeed: 'spectre'
  };
}

function getMermaidCacheKey(themeConfig, isDarkMode, source) {
  return hashKey(`${JSON.stringify(themeConfig)}\u0000${isDarkMode ? '1' : '0'}\u0000${source}`);
}

function getPumlCacheKey(isDarkMode, source) {
  return hashKey(`${isDarkMode ? '1' : '0'}\u0000${source}`);
}

/**
 * Stable identity for a diagram host. The Markdown viewer uses this to reuse
 * already-hydrated diagram DOM across incremental preview updates.
 */
export function getDiagramRenderKey(kind, source, isDarkMode) {
  if (kind === 'mermaid') {
    const themeConfig = getMermaidThemeConfig(isDarkMode);
    return `m:${getMermaidCacheKey(themeConfig, isDarkMode, source)}`;
  }
  return `p:${getPumlCacheKey(isDarkMode, source)}`;
}

async function getMermaid() {
  if (!cachedMermaid) {
    const mod = await import('mermaid');
    cachedMermaid = mod.default || mod;
  }
  return cachedMermaid;
}

// Cache for the loaded PlantUML render module
let pumlModule = null;
let pumlLoadingPromise = null;

// Global queue for PlantUML rendering to prevent concurrent/overlapping TeaVM calls
let pumlQueue = Promise.resolve();

/**
 * Queue a PlantUML task to run sequentially
 * @param {Function} task Async function representing the rendering work
 * @returns {Promise} Resolves when the task completes
 */
function enqueuePuml(task) {
  const next = pumlQueue.then(() => task());
  pumlQueue = next.catch(() => {});
  return next;
}

/**
 * Promise-based loader for dynamic PlantUML javascript files
 * @returns {Promise<Object>} Resolves to the PlantUML module
 */
function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

function getPlantUmlVendorBase() {
  if (window.__ASSETS__ && window.__ASSETS__.vendorBase) {
    return window.__ASSETS__.vendorBase.endsWith('/')
      ? window.__ASSETS__.vendorBase
      : window.__ASSETS__.vendorBase + '/';
  }
  const baseUrl = import.meta.env.BASE_URL || '/';
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
  return `${cleanBase}vendor/plantuml/`;
}

function loadPlantUMLFiles() {
  if (pumlModule) return Promise.resolve(pumlModule);
  if (pumlLoadingPromise) return pumlLoadingPromise;

  const vendorBase = getPlantUmlVendorBase();
  // Bypass Vite's static import analyzer by constructing import dynamically.
  const dynamicImport = new Function('m', 'return import(m)');

  // Load the Graphviz runtime and stdlib packs in parallel, then evaluate the
  // PlantUML core module which consumes the globals they register.
  pumlLoadingPromise = Promise.all([
    window.Viz ? Promise.resolve() : loadClassicScript(`${vendorBase}viz-global.js`),
    loadClassicScript(`${vendorBase}themes.js`),
    loadClassicScript(`${vendorBase}openiconic.js`),
    loadClassicScript(`${vendorBase}emoji.js`)
  ])
    .then(() => dynamicImport(`${vendorBase}plantuml.js`))
    .then((module) => {
      pumlModule = module;
      return pumlModule;
    })
    .catch((err) => {
      pumlLoadingPromise = null;
      throw new Error('Failed to load plantuml.js module: ' + err.message);
    });

  return pumlLoadingPromise;
}

function renderPumlToString(lines, isDarkMode) {
  return new Promise((resolve, reject) => {
    if (!pumlModule || typeof pumlModule.renderToString !== 'function') {
      reject(new Error('PlantUML renderToString function is not loaded.'));
      return;
    }
    try {
      pumlModule.renderToString(
        lines,
        (svg) => resolve(svg),
        (err) => reject(new Error(err)),
        { dark: isDarkMode }
      );
    } catch (e) {
      reject(e);
    }
  });
}

/** Normalize the rendered SVG root so CSS fit modes can size it predictably. */
function normalizeDiagramSvg(svg) {
  if (!svg) return;
  let width = 0;
  let height = 0;
  const viewBox = svg.getAttribute('viewBox');
  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      width = parts[2];
      height = parts[3];
    }
  }
  if (width && height) {
    const widthAttr = (svg.getAttribute('width') || '').trim();
    const heightAttr = (svg.getAttribute('height') || '').trim();
    if (!widthAttr || widthAttr.endsWith('%')) {
      svg.setAttribute('width', String(Math.round(width * 100) / 100));
    }
    if (!heightAttr || heightAttr.endsWith('%')) {
      svg.setAttribute('height', String(Math.round(height * 100) / 100));
    }
  }
  // Inline width/max-width styles from Mermaid's useMaxWidth would fight the
  // CSS fit modes (actual / fit / stretch); keep any other style such as the
  // background colour emitted by PlantUML themes.
  svg.style.removeProperty('width');
  svg.style.removeProperty('height');
  svg.style.removeProperty('max-width');
  svg.style.removeProperty('transform');
}

const inlineDiagramStates = new WeakMap();

/**
 * Remove interactive chrome/listeners from a diagram host before its contents
 * are replaced (re-render, cache hydration, or error state). Without this a
 * stale `data-zoom-enabled` attribute would suppress re-attaching the toolbar
 * after `innerHTML`/`replaceChildren` wiped the old one.
 * @param {HTMLElement} host
 */
function teardownInlineDiagramControls(host) {
  if (!host) return;
  const previousState = inlineDiagramStates.get(host);
  if (previousState?.abortController) {
    previousState.abortController.abort();
  }
  inlineDiagramStates.delete(host);
  for (const child of Array.from(host.children)) {
    if (child.classList.contains('inline-diagram-toolbar')) child.remove();
  }
  host.classList.remove('inline-diagram-interactive', 'is-zoomed', 'is-dragging');
  host.removeAttribute('data-zoom-enabled');
}

function getDirectToolbar(host) {
  for (const child of Array.from(host.children)) {
    if (child.classList.contains('inline-diagram-toolbar')) return child;
  }
  return null;
}

/**
 * Markdown Preview Kit-style inline diagram chrome: hover toolbar with zoom
 * out / % / zoom in / Fit / 1:1 / Copy / Export, plus Ctrl/Alt+wheel zoom and
 * drag-to-pan when zoomed. Sizing itself is pure CSS (see markdown-viewer.css).
 * @param {HTMLElement} host diagram card element
 * @param {HTMLElement} viewport scrollable viewport
 * @param {HTMLElement} stage flex stage containing the SVG
 * @param {SVGSVGElement} svg rendered diagram SVG
 * @param {string} source original diagram source
 * @param {'mermaid' | 'plantuml'} kind
 */
function attachInlineDiagramControls(host, viewport, stage, svg, source, kind) {
  if (getDirectToolbar(host)) return;
  const previousState = inlineDiagramStates.get(host);
  if (previousState?.abortController) {
    previousState.abortController.abort();
  }
  host.setAttribute('data-zoom-enabled', 'true');
  host.classList.add('inline-diagram-interactive');

  const abortController = new AbortController();
  const state = {
    host,
    viewport,
    stage,
    svg,
    source,
    kind,
    fitMode: host.getAttribute('data-fit') || 'actual',
    zoom: 1,
    baseWidth: null,
    abortController
  };
  inlineDiagramStates.set(host, state);

  const toolbar = document.createElement('div');
  toolbar.className = 'inline-diagram-toolbar';
  toolbar.setAttribute('role', 'group');
  toolbar.setAttribute('aria-label', `${kind} diagram controls`);
  toolbar.innerHTML = `
    <button type="button" data-action="zoom-out" data-tooltip="Zoom out" aria-label="Zoom out">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="21" y2="21"></line><line x1="7.5" y1="10.5" x2="13.5" y2="10.5"></line></svg>
    </button>
    <button type="button" class="inline-zoom-label" data-action="reset" data-tooltip="Reset zoom (100%)" aria-label="Reset zoom to 100%">100%</button>
    <button type="button" data-action="zoom-in" data-tooltip="Zoom in" aria-label="Zoom in">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"></circle><line x1="15.5" y1="15.5" x2="21" y2="21"></line><line x1="7.5" y1="10.5" x2="13.5" y2="10.5"></line><line x1="10.5" y1="7.5" x2="10.5" y2="13.5"></line></svg>
    </button>
    <span class="inline-toolbar-sep"></span>
    <button type="button" data-action="fit" data-tooltip="Fit to width" aria-label="Fit to width">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
    </button>
    <button type="button" class="inline-actual-btn" data-action="actual" data-tooltip="Actual size (1:1)" aria-label="Actual size">1:1</button>
    <span class="inline-toolbar-sep"></span>
    <button type="button" data-action="copy" data-tooltip="Copy diagram source" aria-label="Copy diagram source">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="11" height="11" rx="2" ry="2"></rect><path d="M5 7V5a2 2 0 0 1 2-2h2"></path><rect x="3" y="9" width="11" height="11" rx="2" ry="2"></rect></svg>
    </button>
    <button type="button" data-action="export" data-tooltip="Export SVG" aria-label="Export SVG">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"></path><polyline points="7 10 12 15 17 10"></polyline><path d="M4 20h16"></path></svg>
    </button>
  `;
  host.appendChild(toolbar);
  const zoomLabel = toolbar.querySelector('.inline-zoom-label');
  const fitButton = toolbar.querySelector('button[data-action="fit"]');
  const actualButton = toolbar.querySelector('button[data-action="actual"]');

  const updateFitButtons = (mode) => {
    fitButton?.setAttribute('aria-pressed', String(mode === 'fit'));
    actualButton?.setAttribute('aria-pressed', String(mode === 'actual'));
  };

  const resetSvgZoomStyles = () => {
    svg.style.removeProperty('width');
    svg.style.removeProperty('max-width');
    svg.style.removeProperty('height');
    state.baseWidth = null;
  };

  const applyFitMode = (mode) => {
    const normalized = mode === 'fit' || mode === 'stretch' ? mode : 'actual';
    host.setAttribute('data-fit', normalized);
    state.fitMode = normalized;
    state.zoom = 1;
    resetSvgZoomStyles();
    if (zoomLabel) zoomLabel.textContent = '100%';
    viewport.classList.remove('is-zoomed');
    host.classList.remove('is-zoomed', 'is-dragging');
    updateFitButtons(normalized);
  };
  state.applyFitMode = applyFitMode;

  const applyZoom = (nextZoom) => {
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100));
    state.zoom = zoom;
    if (Math.abs(zoom - 1) < 0.001) {
      resetSvgZoomStyles();
    } else {
      if (state.baseWidth === null) {
        const measured = svg.getBoundingClientRect().width;
        const viewBoxWidth = svg.viewBox?.baseVal?.width ?? 0;
        state.baseWidth = measured > 0 ? measured : viewBoxWidth > 0 ? viewBoxWidth : 800;
      }
      svg.style.maxWidth = 'none';
      svg.style.width = `${Math.max(1, Math.round(state.baseWidth * zoom))}px`;
      svg.style.height = 'auto';
    }
    if (zoomLabel) zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    const zoomed = zoom > 1.001;
    viewport.classList.toggle('is-zoomed', zoomed);
    host.classList.toggle('is-zoomed', zoomed);
  };

  applyFitMode(state.fitMode);

  toolbar.addEventListener(
    'click',
    async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      e.stopPropagation();
      e.preventDefault();
      const action = btn.getAttribute('data-action');
      if (action === 'zoom-in') applyZoom(state.zoom * ZOOM_STEP);
      else if (action === 'zoom-out') applyZoom(state.zoom / ZOOM_STEP);
      else if (action === 'reset') applyZoom(1);
      else if (action === 'fit') applyFitMode('fit');
      else if (action === 'actual') applyFitMode('actual');
      else if (action === 'copy') {
        try {
          await navigator.clipboard.writeText(source);
          showToast('Copied diagram source', 'success');
        } catch {
          try {
            const area = document.createElement('textarea');
            area.value = source;
            area.style.position = 'fixed';
            area.style.left = '-9999px';
            document.body.appendChild(area);
            area.select();
            const ok = document.execCommand('copy');
            area.remove();
            showToast(ok ? 'Copied diagram source' : 'Copy failed', ok ? 'success' : 'error');
          } catch {
            showToast('Copy failed', 'error');
          }
        }
      } else if (action === 'export') {
        try {
          const clone = svg.cloneNode(true);
          clone.removeAttribute('style');
          const viewBox = svg.getAttribute('viewBox');
          let width = 800;
          let height = 600;
          if (viewBox) {
            const parts = viewBox.split(/[\s,]+/).map(Number);
            if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
              width = parts[2];
              height = parts[3];
            }
          }
          if (!clone.getAttribute('viewBox')) {
            clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
          }
          clone.setAttribute('width', String(Math.round(width)));
          clone.setAttribute('height', String(Math.round(height)));
          clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
          const svgString = new XMLSerializer().serializeToString(clone);
          const [{ saveFilePlatform }, { projectManager }] = await Promise.all([
            import('../services/platform'),
            import('../services/project-manager')
          ]);
          const activePath = projectManager.activeFile$.value?.path || '';
          const base = (activePath.split('/').pop() || kind)
            .replace(/\.[^/.]+$/, '')
            .replace(/[^a-z0-9_-]+/gi, '_') || kind;
          await saveFilePlatform(`${base}-${kind}.svg`, svgString, MIME_SVG);
          showToast('Exported SVG', 'success');
        } catch (err) {
          console.error('Failed to export inline diagram SVG:', err);
          showToast('Failed to export SVG', 'error');
        }
      }
    },
    { signal: abortController.signal }
  );

  viewport.addEventListener(
    'wheel',
    (e) => {
      if (!e.altKey && !e.ctrlKey) return;
      e.preventDefault();
      const factor = Math.abs(e.deltaY) < 10 ? 1 + Math.abs(e.deltaY) * 0.04 : 1.1;
      const direction = e.deltaY < 0 ? 1 : -1;
      applyZoom(state.zoom * (direction > 0 ? factor : 1 / factor));
    },
    { passive: false, signal: abortController.signal }
  );

  host.addEventListener(
    'dblclick',
    (e) => {
      if (e.target.closest('.inline-diagram-toolbar')) return;
      applyFitMode('fit');
    },
    { signal: abortController.signal }
  );

  let panning = false;
  let panPointerId = null;
  let panX = 0;
  let panY = 0;

  const listenerOptions = { signal: abortController.signal };

  viewport.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || state.zoom <= 1.001) return;
      if (e.target.closest('.inline-diagram-toolbar')) return;
      panning = true;
      panPointerId = e.pointerId;
      panX = e.clientX;
      panY = e.clientY;
      try {
        viewport.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture failures
      }
      host.classList.add('is-dragging');
      e.preventDefault();
    },
    listenerOptions
  );

  viewport.addEventListener(
    'pointermove',
    (e) => {
      if (!panning || e.pointerId !== panPointerId) return;
      viewport.scrollLeft -= e.clientX - panX;
      viewport.scrollTop -= e.clientY - panY;
      panX = e.clientX;
      panY = e.clientY;
    },
    listenerOptions
  );

  const endPan = (e) => {
    if (!panning || e.pointerId !== panPointerId) return;
    panning = false;
    panPointerId = null;
    host.classList.remove('is-dragging');
    try {
      viewport.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };
  viewport.addEventListener('pointerup', endPan, listenerOptions);
  viewport.addEventListener('pointercancel', endPan, listenerOptions);
}

/**
 * Updates the fit mode of already-rendered inline diagrams without re-running
 * Mermaid/PlantUML or rebuilding the preview DOM.
 */
export function applyDiagramFitMode(root, fitMode) {
  if (!root) return;
  const normalized = fitMode === 'fit' || fitMode === 'stretch' ? fitMode : 'actual';
  root.querySelectorAll('.mermaid, .plantuml-svg-container').forEach((host) => {
    host.setAttribute('data-fit', normalized);
    const state = inlineDiagramStates.get(host);
    if (state?.applyFitMode) state.applyFitMode(normalized);
  });
}

/**
 * Render a compact, accessible diagram error card instead of raw red text.
 * Error messages are inserted via textContent so malformed diagrams can never
 * inject markup into the preview or exported HTML.
 */
function showDiagramError(element, kind, message) {
  if (!element) return;
  const title = kind === 'mermaid' ? 'Mermaid diagram error' : 'PlantUML diagram error';
  const card = document.createElement('div');
  card.className = `diagram-error-card diagram-error-${kind}`;
  card.setAttribute('role', 'alert');

  const header = document.createElement('div');
  header.className = 'diagram-error-header';
  header.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg><span class="diagram-error-title"></span>`;
  const titleEl = header.querySelector('.diagram-error-title');
  if (titleEl) titleEl.textContent = title;

  const pre = document.createElement('pre');
  pre.className = 'diagram-error-message';
  pre.textContent = String(message || 'Unknown diagram error.').trim();

  card.appendChild(header);
  card.appendChild(pre);
  element.classList.add('has-diagram-error');
  element.removeAttribute('data-diagram-rendering');
  element.setAttribute('data-diagram-rendered', 'true');
  element.replaceChildren(card);
}

function applyDiagramResult(host, result, source, kind, fitMode, enableZoom, extraAttrs = {}) {
  host.removeAttribute('data-diagram-rendering');
  teardownInlineDiagramControls(host);
  if (result.error) {
    showDiagramError(host, kind, result.error);
    for (const [name, value] of Object.entries(extraAttrs)) host.setAttribute(name, value);
    return;
  }
  host.classList.remove('has-diagram-error');
  host.innerHTML = result.svg;
  const svg = host.querySelector('svg');
  if (!svg) {
    showDiagramError(host, kind, 'Rendered output did not contain an SVG element.');
    for (const [name, value] of Object.entries(extraAttrs)) host.setAttribute(name, value);
    return;
  }
  normalizeDiagramSvg(svg);
  if (enableZoom) {
    const viewport = document.createElement('div');
    viewport.className = 'inline-diagram-viewport';
    const stage = document.createElement('div');
    stage.className = 'inline-diagram-stage';
    svg.remove();
    stage.appendChild(svg);
    viewport.appendChild(stage);
    host.replaceChildren(viewport);
    host.setAttribute('data-fit', fitMode);
    attachInlineDiagramControls(host, viewport, stage, svg, source, kind);
  } else {
    host.replaceChildren(svg);
    host.setAttribute('data-fit', fitMode);
  }
  host.setAttribute('data-diagram-rendered', 'true');
  host.setAttribute('data-processed', 'true');
  for (const [name, value] of Object.entries(extraAttrs)) host.setAttribute(name, value);
}

function decodeSourceAttr(value) {
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Convert legacy `<pre><code class="language-...">` diagram fences in place. */
function convertLegacyDiagramFences(container) {
  container.querySelectorAll('pre > code.language-mermaid').forEach((codeNode) => {
    const preNode = codeNode.parentElement;
    if (!preNode) return;
    const div = document.createElement('div');
    div.className = 'mermaid';
    div.setAttribute('data-diagram-kind', 'mermaid');
    div.setAttribute('data-source', encodeURIComponent(codeNode.textContent.trim()));
    div.textContent = 'Rendering Mermaid\u2026';
    preNode.replaceWith(div);
  });
  container
    .querySelectorAll('pre > code.language-plantuml, pre > code.language-puml')
    .forEach((codeNode) => {
      const preNode = codeNode.parentElement;
      if (!preNode) return;
      const div = document.createElement('div');
      div.className = 'plantuml-svg-container plantuml puml';
      div.setAttribute('data-diagram-kind', 'plantuml');
      div.setAttribute('data-source', encodeURIComponent(codeNode.textContent.trim()));
      div.textContent = 'Rendering PlantUML\u2026';
      preNode.replaceWith(div);
    });
}

/** Track the last mermaid theme to avoid unnecessary re-initialization */
let _lastMermaidTheme = null;

/**
 * Process a preview container to render Mermaid and PlantUML diagrams.
 * Placeholders emitted by markdown-render are hydrated in place; legacy
 * `<pre><code>` blocks (standalone diagram viewer / DBML docs) are converted first.
 * @param {HTMLElement} container
 * @param {boolean} isDarkMode
 * @param {Object} [options]
 * @param {boolean} [options.enableZoom]
 * @param {'actual'|'fit'|'stretch'} [options.fitMode]
 */
export async function renderDiagrams(container, isDarkMode, options = {}) {
  if (!container) return;
  const requestedFit = options.fitMode || settingsService.mermaidFit$.value || 'actual';
  const fitMode = requestedFit === 'fit' || requestedFit === 'stretch' ? requestedFit : 'actual';
  const enableZoom = Boolean(options.enableZoom);

  convertLegacyDiagramFences(container);

  const themeConfig = getMermaidThemeConfig(isDarkMode);
  const themeKey = JSON.stringify({ themeConfig, isDarkMode });

  const mermaidHosts = Array.from(
    container.querySelectorAll('.mermaid[data-diagram-kind="mermaid"]')
  ).filter((host) => {
    if (host.classList.contains('has-diagram-error')) return false;
    if (host.getAttribute('data-diagram-rendering') === 'true') return false;
    return !(
      host.getAttribute('data-diagram-rendered') === 'true' &&
      host.getAttribute('data-diagram-theme-key') === themeKey
    );
  });

  const pumlHosts = Array.from(
    container.querySelectorAll('.plantuml-svg-container[data-diagram-kind="plantuml"]')
  ).filter((host) => {
    if (host.classList.contains('has-diagram-error')) return false;
    if (host.getAttribute('data-diagram-rendering') === 'true') return false;
    const themeKeyAttr = isDarkMode ? '1' : '0';
    return !(
      host.getAttribute('data-diagram-rendered') === 'true' &&
      host.getAttribute('data-diagram-theme-key') === themeKeyAttr
    );
  });

  const renderMermaidHosts = async () => {
    if (mermaidHosts.length === 0) return;
    const pending = [];
    for (const host of mermaidHosts) {
      const source = decodeSourceAttr(host.getAttribute('data-source') || '');
      const cacheKey = getMermaidCacheKey(themeConfig, isDarkMode, source);
      const cached = cacheGet(mermaidSvgCache, cacheKey);
      if (cached) {
        applyDiagramResult(host, cached, source, 'mermaid', fitMode, enableZoom, {
          'data-diagram-theme-key': themeKey
        });
      } else {
        host.setAttribute('data-diagram-rendering', 'true');
        pending.push({ host, source, cacheKey });
      }
    }
    if (pending.length === 0) return;

    try {
      const mermaid = await getMermaid();
      if (_lastMermaidTheme !== themeKey) {
        mermaid.initialize(buildMermaidInitializeConfig(themeConfig));
        _lastMermaidTheme = themeKey;
      }
      for (const item of pending) {
        const id = 'mermaid-svg-' + Math.random().toString(36).substring(2, 9);
        try {
          const { svg } = await mermaid.render(id, item.source);
          const result = { svg };
          cacheSet(mermaidSvgCache, item.cacheKey, result, MERMAID_CACHE_LIMIT);
          applyDiagramResult(item.host, result, item.source, 'mermaid', fitMode, enableZoom, {
            'data-diagram-theme-key': themeKey
          });
        } catch (renderErr) {
          const tempDiv = document.getElementById('d' + id);
          if (tempDiv) tempDiv.remove();
          console.error('Error rendering Mermaid block:', renderErr);
          const message = renderErr?.str || renderErr?.message || String(renderErr);
          const result = { error: message };
          cacheSet(mermaidSvgCache, item.cacheKey, result, MERMAID_CACHE_LIMIT);
          applyDiagramResult(item.host, result, item.source, 'mermaid', fitMode, enableZoom, {
            'data-diagram-theme-key': themeKey
          });
        }
      }
    } catch (err) {
      console.error('Error initializing Mermaid:', err);
      const message = err?.message || String(err);
      for (const item of pending) {
        applyDiagramResult(
          item.host,
          { error: `Failed to load Mermaid renderer: ${message}` },
          item.source,
          'mermaid',
          fitMode,
          enableZoom,
          { 'data-diagram-theme-key': themeKey }
        );
      }
    }
  };

  const renderPumlHosts = async () => {
    if (pumlHosts.length === 0) return;
    const darkKey = isDarkMode ? '1' : '0';
    const pending = [];
    for (const host of pumlHosts) {
      const source = decodeSourceAttr(host.getAttribute('data-source') || '');
      const cacheKey = getPumlCacheKey(isDarkMode, source);
      const cached = cacheGet(pumlSvgCache, cacheKey);
      if (cached) {
        applyDiagramResult(host, cached, source, 'plantuml', fitMode, enableZoom, {
          'data-diagram-theme-key': darkKey
        });
      } else {
        host.setAttribute('data-diagram-rendering', 'true');
        pending.push({ host, source, cacheKey });
      }
    }
    if (pending.length === 0) return;

    try {
      await loadPlantUMLFiles();
      for (const item of pending) {
        await enqueuePuml(async () => {
          try {
            const lines = item.source.split(/\r\n|\r|\n/);
            const svg = await renderPumlToString(lines, isDarkMode);
            const result = { svg };
            cacheSet(pumlSvgCache, item.cacheKey, result, PUML_CACHE_LIMIT);
            applyDiagramResult(item.host, result, item.source, 'plantuml', fitMode, enableZoom, {
              'data-diagram-theme-key': darkKey
            });
          } catch (renderError) {
            const message = renderError?.message || String(renderError);
            const result = { error: message };
            cacheSet(pumlSvgCache, item.cacheKey, result, PUML_CACHE_LIMIT);
            applyDiagramResult(item.host, result, item.source, 'plantuml', fitMode, enableZoom, {
              'data-diagram-theme-key': darkKey
            });
          }
        });
      }
    } catch (err) {
      console.error('Error loading or running PlantUML:', err);
      for (const item of pending) {
        applyDiagramResult(
          item.host,
          {
            error:
              'Failed to load offline PlantUML engine. Make sure static assets exist in public/vendor/plantuml/.'
          },
          item.source,
          'plantuml',
          fitMode,
          enableZoom,
          { 'data-diagram-theme-key': darkKey }
        );
      }
    }
  };

  await Promise.all([renderMermaidHosts(), renderPumlHosts()]);
}
