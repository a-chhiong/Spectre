import { settingsService } from '../../../workspace/src/services/settings';
import { showToast } from '../components/toast';
import { parseAndSanitizeSvg, sanitizeSvgString } from './svg-sanitizer';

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

function getPumlCacheKey(isDarkMode, source, maxSvgSize) {
  return hashKey(
    `${isDarkMode ? '1' : '0'}\u0000${normalizeMaxSvgSize(maxSvgSize)}\u0000${source}`
  );
}

function getPumlThemeKey(isDarkMode, maxSvgSize) {
  return `${isDarkMode ? '1' : '0'}:${normalizeMaxSvgSize(maxSvgSize)}`;
}

function normalizeMaxSvgSize(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 8192;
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
  return `p:${getPumlCacheKey(
    isDarkMode,
    source,
    settingsService.plantumlMaxSvgSize$.value
  )}`;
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
  // Load the pure-JS Graphviz runtime (wasm2js) and stdlib packs in parallel,
  // then evaluate the PlantUML core module which consumes the globals they register.
  // The runtime URL is dynamic; @vite-ignore keeps Vite from rewriting it.
  const dynamicImport = (url) => import(/* @vite-ignore */ url);

  // Prevent PlantUML from injecting dynamic <script> tags under Strict CSP.
  if (typeof window.PLANTUML_STDLIB_LOADER !== 'function') {
    window.PLANTUML_STDLIB_LOADER = (url, ok, err) => {
      const match = /^([a-z0-9_.-]+)\.min\.js$/i.exec(url);
      if (match && match[1] && window.PLANTUML_STDLIB && window.PLANTUML_STDLIB[match[1]]) {
        ok();
        return true;
      }
      err(`Offline stdlib pack is not bundled: ${url}`);
      return true;
    };
  }

  pumlLoadingPromise = Promise.all([
    window.Viz ? Promise.resolve() : loadClassicScript(`${vendorBase}viz-global-nowasm.js`),
    loadClassicScript(`${vendorBase}themes.js`),
    loadClassicScript(`${vendorBase}openiconic.js`),
    loadClassicScript(`${vendorBase}emoji.js`)
  ])
    .then(() => {
      if (window.Viz && !window.PLANTUML_VIZ) {
        window.PLANTUML_VIZ = window.Viz;
      }
      return dynamicImport(`${vendorBase}plantuml.js`);
    })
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

function renderPumlToString(lines, isDarkMode, maxSvgSize) {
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
        { dark: isDarkMode, maxSvgSize: normalizeMaxSvgSize(maxSvgSize) }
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
  try {
    previousState?.closeLightbox?.();
  } catch {
    // ignore lightbox cleanup failures during teardown
  }
  inlineDiagramStates.delete(host);
  for (const child of Array.from(host.children)) {
    if (
      child.classList.contains('inline-diagram-toolbar') ||
      child.classList.contains('inline-diagram-lightbox-trigger')
    ) {
      child.remove();
    }
  }
  host.classList.remove(
    'inline-diagram-interactive',
    'is-zoomed',
    'is-dragging',
    'is-pinching'
  );
  host.removeAttribute('data-zoom-enabled');
}

function getDirectToolbar(host) {
  for (const child of Array.from(host.children)) {
    if (child.classList.contains('inline-diagram-toolbar')) return child;
  }
  return null;
}

const TOOLBAR_ICON_SVG_NS = 'http://www.w3.org/2000/svg';

function createIconSvg(shapes, extraAttrs = {}) {
  const svg = document.createElementNS(TOOLBAR_ICON_SVG_NS, 'svg');
  const attrs = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    ...extraAttrs
  };
  for (const [name, value] of Object.entries(attrs)) {
    svg.setAttribute(name, String(value));
  }
  for (const shape of shapes) {
    const [tag, attrsObj] = shape;
    const el = document.createElementNS(TOOLBAR_ICON_SVG_NS, tag);
    for (const [name, value] of Object.entries(attrsObj)) {
      el.setAttribute(name, String(value));
    }
    svg.appendChild(el);
  }
  return svg;
}

function createToolbarButton({
  action,
  tooltip,
  ariaLabel,
  text,
  icon,
  className,
  touchLabel
}) {
  const button = document.createElement('button');
  button.type = 'button';
  if (className) button.className = className;
  button.setAttribute('data-action', action);
  button.setAttribute('data-tooltip', tooltip);
  button.setAttribute('aria-label', ariaLabel);
  if (text) button.textContent = text;
  if (icon) button.appendChild(icon);
  if (touchLabel) {
    // Touch devices have no hover tooltips, so the expanded controls panel
    // shows compact visible labels under each action instead.
    const label = document.createElement('span');
    label.className = 'inline-toolbar-btn-label';
    label.textContent = touchLabel;
    label.setAttribute('aria-hidden', 'true');
    button.appendChild(label);
  }
  return button;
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

  // Gesture state is shared by the inline card and the full-screen lightbox.
  // It is reset on fit/zoom changes, views, and lightbox transitions so a
  // stale pointer can never keep capturing wheel/touch scrolling.
  const TAP_SLOP = 10;
  let panning = false;
  let panPointerId = null;
  let panX = 0;
  let panY = 0;
  const activePointers = new Map();
  let pinchState = null;
  let tapCandidate = null;
  const resetGestureState = () => {
    panning = false;
    panPointerId = null;
    activePointers.clear();
    pinchState = null;
    tapCandidate = null;
    host.classList.remove('is-dragging', 'is-pinching');
    viewport.classList.remove('is-dragging', 'is-pinching');
  };
  const viewportHasOverflow = () =>
    viewport.scrollWidth > viewport.clientWidth + 1 ||
    viewport.scrollHeight > viewport.clientHeight + 1;

  const toolbar = document.createElement('div');
  toolbar.className = 'inline-diagram-toolbar';
  toolbar.setAttribute('role', 'group');
  toolbar.setAttribute('aria-label', `${kind} diagram controls`);
  const addSeparator = () => {
    const sep = document.createElement('span');
    sep.className = 'inline-toolbar-sep';
    toolbar.appendChild(sep);
  };
  toolbar.appendChild(
    createToolbarButton({
      action: 'zoom-out',
      tooltip: 'Zoom out',
      ariaLabel: 'Zoom out',
      touchLabel: 'Zoom out',
      icon: createIconSvg([
        ['circle', { cx: '10.5', cy: '10.5', r: '6.5' }],
        ['line', { x1: '15.5', y1: '15.5', x2: '21', y2: '21' }],
        ['line', { x1: '7.5', y1: '10.5', x2: '13.5', y2: '10.5' }]
      ])
    })
  );
  toolbar.appendChild(
    createToolbarButton({
      action: 'reset',
      className: 'inline-zoom-label',
      tooltip: 'Reset zoom (100%)',
      ariaLabel: 'Reset zoom to 100%',
      text: '100%',
      touchLabel: 'Reset'
    })
  );
  toolbar.appendChild(
    createToolbarButton({
      action: 'zoom-in',
      tooltip: 'Zoom in',
      ariaLabel: 'Zoom in',
      touchLabel: 'Zoom in',
      icon: createIconSvg([
        ['circle', { cx: '10.5', cy: '10.5', r: '6.5' }],
        ['line', { x1: '15.5', y1: '15.5', x2: '21', y2: '21' }],
        ['line', { x1: '7.5', y1: '10.5', x2: '13.5', y2: '10.5' }],
        ['line', { x1: '10.5', y1: '7.5', x2: '10.5', y2: '13.5' }]
      ])
    })
  );
  addSeparator();
  toolbar.appendChild(
    createToolbarButton({
      action: 'fit',
      tooltip: 'Fit to width',
      ariaLabel: 'Fit to width',
      touchLabel: 'Fit width',
      icon: createIconSvg([
        ['polyline', { points: '15 3 21 3 21 9' }],
        ['polyline', { points: '9 21 3 21 3 15' }],
        ['line', { x1: '21', y1: '3', x2: '14', y2: '10' }],
        ['line', { x1: '3', y1: '21', x2: '10', y2: '14' }]
      ])
    })
  );
  toolbar.appendChild(
    createToolbarButton({
      action: 'actual',
      className: 'inline-actual-btn',
      tooltip: 'Actual size (1:1)',
      ariaLabel: 'Actual size',
      text: '1:1',
      touchLabel: 'Actual'
    })
  );
  addSeparator();
  toolbar.appendChild(
    createToolbarButton({
      action: 'copy',
      tooltip: 'Copy diagram source',
      ariaLabel: 'Copy diagram source',
      touchLabel: 'Copy',
      icon: createIconSvg([
        ['rect', { x: '9', y: '2', width: '11', height: '11', rx: '2', ry: '2' }],
        ['path', { d: 'M5 7V5a2 2 0 0 1 2-2h2' }],
        ['rect', { x: '3', y: '9', width: '11', height: '11', rx: '2', ry: '2' }]
      ])
    })
  );
  toolbar.appendChild(
    createToolbarButton({
      action: 'export',
      tooltip: 'Export SVG',
      ariaLabel: 'Export SVG',
      touchLabel: 'Export',
      icon: createIconSvg([
        ['path', { d: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8' }],
        ['polyline', { points: '16 6 12 2 8 6' }],
        ['line', { x1: '12', y1: '2', x2: '12', y2: '15' }]
      ])
    })
  );
  toolbar.appendChild(
    createToolbarButton({
      action: 'close',
      className: 'inline-close-btn',
      tooltip: 'Close diagram preview',
      ariaLabel: 'Close diagram preview',
      touchLabel: 'Close',
      icon: createIconSvg([
        ['line', { x1: '6', y1: '6', x2: '18', y2: '18' }],
        ['line', { x1: '18', y1: '6', x2: '6', y2: '18' }]
      ])
    })
  );

  host.appendChild(toolbar);

  // Lighthouse chrome for the touch full-screen view. Modelled on the
  // standalone .puml/.mmd viewer: close top-left, copy/export top-right,
  // scaling docked at the bottom.
  const createLightboxButton = ({ action, className, ariaLabel, text, textClass, icon }) => {
    const button = document.createElement('button');
    button.type = 'button';
    if (className) button.className = className;
    button.setAttribute('data-action', action);
    button.setAttribute('aria-label', ariaLabel || text || action);
    if (icon) button.appendChild(icon);
    if (text) {
      const span = document.createElement('span');
      if (textClass) span.className = textClass;
      span.textContent = text;
      button.appendChild(span);
    }
    return button;
  };
  const iconAttrs = { 'aria-hidden': 'true' };

  const lightboxChrome = document.createElement('div');
  lightboxChrome.className = 'diagram-lightbox-chrome';
  const dlTop = document.createElement('div');
  dlTop.className = 'dl-top';
  const dlTopActions = document.createElement('div');
  dlTopActions.className = 'dl-top-actions';
  const dlClose = createLightboxButton({
    action: 'close',
    className: 'dl-chip dl-close',
    ariaLabel: 'Close diagram preview',
    text: 'Close',
    textClass: 'dl-chip-label',
    icon: createIconSvg(
      [
        ['line', { x1: '6', y1: '6', x2: '18', y2: '18' }],
        ['line', { x1: '18', y1: '6', x2: '6', y2: '18' }]
      ],
      iconAttrs
    )
  });
  const dlCopy = createLightboxButton({
    action: 'copy',
    className: 'dl-chip',
    ariaLabel: 'Copy diagram source',
    text: 'Copy',
    textClass: 'dl-chip-label',
    icon: createIconSvg(
      [
        ['rect', { x: '9', y: '2', width: '11', height: '11', rx: '2', ry: '2' }],
        ['path', { d: 'M5 7V5a2 2 0 0 1 2-2h2' }],
        ['rect', { x: '3', y: '9', width: '11', height: '11', rx: '2', ry: '2' }]
      ],
      iconAttrs
    )
  });
  const dlExport = createLightboxButton({
    action: 'export',
    className: 'dl-chip',
    ariaLabel: 'Export SVG',
    text: 'Export',
    textClass: 'dl-chip-label',
    icon: createIconSvg(
      [
        ['path', { d: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8' }],
        ['polyline', { points: '16 6 12 2 8 6' }],
        ['line', { x1: '12', y1: '2', x2: '12', y2: '15' }]
      ],
      iconAttrs
    )
  });
  dlTop.append(dlClose, dlTopActions);
  dlTopActions.append(dlCopy, dlExport);

  const dlBottom = document.createElement('div');
  dlBottom.className = 'dl-bottom';
  dlBottom.setAttribute('role', 'group');
  dlBottom.setAttribute('aria-label', `${kind} diagram zoom controls`);
  const dlZoomOut = createLightboxButton({
    action: 'zoom-out',
    className: 'dl-icon-btn',
    ariaLabel: 'Zoom out',
    icon: createIconSvg(
      [
        ['circle', { cx: '10.5', cy: '10.5', r: '6.5' }],
        ['line', { x1: '15.5', y1: '15.5', x2: '21', y2: '21' }],
        ['line', { x1: '7.5', y1: '10.5', x2: '13.5', y2: '10.5' }]
      ],
      iconAttrs
    )
  });
  const dlZoomLabel = createLightboxButton({
    action: 'reset',
    className: 'dl-zoom-value',
    ariaLabel: 'Reset zoom to 100%',
    text: '100%',
    textClass: 'dl-zoom-text'
  });
  const dlZoomIn = createLightboxButton({
    action: 'zoom-in',
    className: 'dl-icon-btn',
    ariaLabel: 'Zoom in',
    icon: createIconSvg(
      [
        ['circle', { cx: '10.5', cy: '10.5', r: '6.5' }],
        ['line', { x1: '15.5', y1: '15.5', x2: '21', y2: '21' }],
        ['line', { x1: '7.5', y1: '10.5', x2: '13.5', y2: '10.5' }],
        ['line', { x1: '10.5', y1: '7.5', x2: '10.5', y2: '13.5' }]
      ],
      iconAttrs
    )
  });
  const dlDivider = document.createElement('span');
  dlDivider.className = 'dl-divider';
  dlDivider.setAttribute('aria-hidden', 'true');
  const dlActual = createLightboxButton({
    action: 'actual',
    className: 'dl-actual-btn',
    ariaLabel: 'Actual size (1:1)',
    text: '1:1',
    textClass: 'dl-actual-text'
  });
  const dlFit = createLightboxButton({
    action: 'fit',
    className: 'dl-icon-btn',
    ariaLabel: 'Fit to screen',
    icon: createIconSvg(
      [
        ['polyline', { points: '15 3 21 3 21 9' }],
        ['polyline', { points: '9 21 3 21 3 15' }],
        ['line', { x1: '21', y1: '3', x2: '14', y2: '10' }],
        ['line', { x1: '3', y1: '21', x2: '10', y2: '14' }]
      ],
      iconAttrs
    )
  });
  dlBottom.append(dlZoomOut, dlZoomLabel, dlZoomIn, dlDivider, dlActual, dlFit);
  lightboxChrome.append(dlTop, dlBottom);

  const zoomLabel = toolbar.querySelector('.inline-zoom-label');
  const fitButton = toolbar.querySelector('button[data-action="fit"]');
  const actualButton = toolbar.querySelector('button[data-action="actual"]');

  const updateFitButtons = (mode) => {
    fitButton?.setAttribute('aria-pressed', String(mode === 'fit'));
    actualButton?.setAttribute('aria-pressed', String(mode === 'actual'));
    dlFit.setAttribute('aria-pressed', String(mode === 'fit'));
    dlActual.setAttribute('aria-pressed', String(mode === 'actual'));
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
    dlZoomLabel.querySelector('.dl-zoom-text').textContent = '100%';
    resetGestureState();
    viewport.classList.remove('is-zoomed');
    host.classList.remove('is-zoomed');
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
    const label = `${Math.round(zoom * 100)}%`;
    if (zoomLabel) zoomLabel.textContent = label;
    dlZoomLabel.querySelector('.dl-zoom-text').textContent = label;
    const zoomed = zoom > 1.001;
    viewport.classList.toggle('is-zoomed', zoomed);
    host.classList.toggle('is-zoomed', zoomed);
    if (lightboxDialog) {
      const isFit =
        lightboxFitZoom != null && Math.abs(zoom - lightboxFitZoom) < 0.005;
      const isActual = Math.abs(zoom - 1) < 0.001;
      dlFit.setAttribute('aria-pressed', String(isFit));
      dlActual.setAttribute('aria-pressed', String(isActual));
    }
  };

  applyFitMode(state.fitMode);

  const getNaturalSvgSize = () => {
    const viewBox = svg.getAttribute('viewBox');
    if (viewBox) {
      const parts = viewBox.split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        return { width: parts[2], height: parts[3] };
      }
    }
    const attrW = Number.parseFloat(svg.getAttribute('width') || '');
    const attrH = Number.parseFloat(svg.getAttribute('height') || '');
    if (attrW > 0 && attrH > 0) return { width: attrW, height: attrH };
    const rect = svg.getBoundingClientRect();
    return { width: rect.width || 800, height: rect.height || 600 };
  };

  let lightboxDialog = null;
  let lightboxPrevious = null;
  let lightboxObserver = null;
  let lightboxPaper = null;
  let lightboxFitZoom = null;

  const fitLightbox = () => {
    if (!lightboxDialog) return;
    const natural = getNaturalSvgSize();
    const rect = viewport.getBoundingClientRect();
    const styles = getComputedStyle(viewport);
    const padX = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
    const padY = (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);
    const availW = Math.max(120, rect.width - padX - 32);
    const availH = Math.max(120, rect.height - padY - 32);
    const fit = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Math.min(availW / natural.width, availH / natural.height, 2.5))
    );
    lightboxFitZoom = fit;
    resetSvgZoomStyles();
    state.baseWidth = natural.width;
    applyZoom(fit);
  };

  const closeLightbox = () => {
    if (!lightboxDialog) return;
    const dialog = lightboxDialog;
    lightboxDialog = null;
    lightboxObserver?.disconnect();
    lightboxObserver = null;
    // Restore the live viewport + stage back inside the diagram card so
    // event listeners, inline fit mode and zoom state survive.
    if (lightboxPaper) {
      viewport.appendChild(stage);
      lightboxPaper.remove();
      lightboxPaper = null;
    }
    host.insertBefore(viewport, host.firstChild);
    if (dialog.open) {
      try {
        dialog.close();
      } catch {
        // ignore close failures
      }
    }
    dialog.remove();
    lightboxFitZoom = null;
    const previous = lightboxPrevious;
    lightboxPrevious = null;
    if (previous) {
      host.style.minHeight = previous.minHeight;
      applyFitMode(previous.fitMode);
      if (Math.abs(previous.zoom - 1) > 0.001) applyZoom(previous.zoom);
    }
  };

  const openLightbox = () => {
    if (lightboxDialog || !host.isConnected) return;
    lightboxPrevious = {
      fitMode: state.fitMode,
      zoom: state.zoom,
      minHeight: host.style.minHeight
    };
    // Keep the card's footprint while its contents live in the dialog so the
    // document behind the lightbox does not jump.
    host.style.minHeight = `${host.offsetHeight}px`;
    resetGestureState();

    // Wrap the stage in the same paper card treatment as the standalone
    // .puml/.mmd diagram-viewer.
    const paper = document.createElement('div');
    paper.className = 'diagram-lightbox-paper';
    if (stage.parentElement === viewport) {
      viewport.replaceChild(paper, stage);
      paper.appendChild(stage);
    } else {
      paper.appendChild(stage);
    }
    lightboxPaper = paper;

    const dialog = document.createElement('dialog');
    dialog.className = 'diagram-lightbox';
    dialog.setAttribute('aria-label', `${kind} diagram preview`);
    dialog.appendChild(viewport);
    dialog.appendChild(lightboxChrome);
    document.body.appendChild(dialog);
    lightboxDialog = dialog;

    dialog.addEventListener(
      'cancel',
      (e) => {
        e.preventDefault();
        closeLightbox();
      },
      { signal: abortController.signal }
    );
    dialog.addEventListener(
      'click',
      (e) => {
        if (e.target === dialog) closeLightbox();
      },
      { signal: abortController.signal }
    );

    dialog.showModal();
    fitLightbox();

    // If the diagram card is removed (file switch / preview re-render) while
    // the lightbox is open, tear the dialog down instead of leaving it orphaned.
    lightboxObserver = new MutationObserver(() => {
      if (!host.isConnected) closeLightbox();
    });
    lightboxObserver.observe(document.body, { childList: true, subtree: true });
  };

  state.closeLightbox = closeLightbox;

  // Touch devices hide the hover toolbar on the card, so provide a focusable
  // (visually hidden until keyboard-focused) trigger for screen readers/keyboards.
  const touchUi = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  if (touchUi) {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'inline-diagram-lightbox-trigger';
    trigger.textContent = `Open ${kind} diagram preview`;
    trigger.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        openLightbox();
      },
      { signal: abortController.signal }
    );
    host.appendChild(trigger);
  }

  const handleChromeAction = async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      e.stopPropagation();
      e.preventDefault();
      const action = btn.getAttribute('data-action');
      if (action === 'zoom-in') applyZoom(state.zoom * ZOOM_STEP);
      else if (action === 'zoom-out') applyZoom(state.zoom / ZOOM_STEP);
      else if (action === 'reset') applyZoom(1);
      else if (action === 'fit') {
        if (lightboxDialog) fitLightbox();
        else applyFitMode('fit');
      } else if (action === 'actual') {
        if (lightboxDialog) applyZoom(1);
        else applyFitMode('actual');
      } else if (action === 'close') {
        closeLightbox();
      } else if (action === 'copy') {
        closeLightbox();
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
        closeLightbox();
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
            import('../../../workspace/src/services/platform'),
            import('../../../workspace/src/services/project-manager')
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
  };
  toolbar.addEventListener('click', handleChromeAction, { signal: abortController.signal });
  lightboxChrome.addEventListener('click', handleChromeAction, { signal: abortController.signal });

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
      if (e.target.closest('.inline-diagram-toolbar, .inline-diagram-lightbox-trigger')) return;
      if (!lightboxDialog) applyFitMode('fit');
    },
    { signal: abortController.signal }
  );

  const listenerOptions = { signal: abortController.signal };

  const startPan = (e) => {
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
    viewport.classList.add('is-dragging');
  };

  viewport.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target.closest('.inline-diagram-toolbar, .inline-diagram-lightbox-trigger')) return;

      if (e.pointerType === 'touch') {
        if (activePointers.size > 0) {
          // A second finger down means pinch, not a tap.
          tapCandidate = null;
        } else if (!e.target.closest('a, button')) {
          tapCandidate = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size === 2) {
          const [a, b] = Array.from(activePointers.values()).slice(0, 2);
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          pinchState = {
            distance: Math.max(distance, 1),
            zoom: state.zoom
          };
          panning = false;
          panPointerId = null;
          host.classList.remove('is-dragging');
          viewport.classList.remove('is-dragging');
          host.classList.add('is-pinching');
          viewport.classList.add('is-pinching');
          for (const pointerId of activePointers.keys()) {
            try {
              viewport.setPointerCapture(pointerId);
            } catch {
              // ignore pointer capture failures
            }
          }
          if (e.cancelable) e.preventDefault();
          return;
        }

        // Inline cards leave single-finger drags to native browser scrolling
        // (page/document scroll, or the zoomed viewport's horizontal scroll).
        // Only the fixed full-screen lightbox pans with JS.
        if (activePointers.size === 1 && lightboxDialog && viewportHasOverflow()) {
          startPan(e);
          if (e.cancelable) e.preventDefault();
        }
        return;
      }

      if (e.button !== 0) return;
      if (!viewportHasOverflow()) return;
      startPan(e);
      e.preventDefault();
    },
    listenerOptions
  );

  viewport.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' && activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (tapCandidate && tapCandidate.id === e.pointerId) {
          if (Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) > TAP_SLOP) {
            tapCandidate = null;
          }
        }
        if (pinchState && activePointers.size >= 2) {
          const [a, b] = Array.from(activePointers.values()).slice(0, 2);
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          const viewportRect = viewport.getBoundingClientRect();
          const localX = (a.x + b.x) / 2 - viewportRect.left;
          const localY = (a.y + b.y) / 2 - viewportRect.top;
          const previousZoom = state.zoom;
          const scrollLeftBefore = viewport.scrollLeft;
          const scrollTopBefore = viewport.scrollTop;
          applyZoom(pinchState.zoom * (distance / pinchState.distance));
          const ratio = state.zoom / Math.max(previousZoom, 0.001);
          viewport.scrollLeft = (scrollLeftBefore + localX) * ratio - localX;
          viewport.scrollTop = (scrollTopBefore + localY) * ratio - localY;
          if (e.cancelable) e.preventDefault();
          return;
        }
      }
      if (!panning || e.pointerId !== panPointerId) return;
      viewport.scrollLeft -= e.clientX - panX;
      viewport.scrollTop -= e.clientY - panY;
      panX = e.clientX;
      panY = e.clientY;
      if (e.cancelable) e.preventDefault();
    },
    { ...listenerOptions, passive: false }
  );

  const endPointer = (e, cancelled = false) => {
    const tap =
      !cancelled &&
      e.pointerType === 'touch' &&
      tapCandidate &&
      tapCandidate.id === e.pointerId &&
      !pinchState &&
      Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) <= TAP_SLOP;
    if (e.pointerType === 'touch') {
      activePointers.delete(e.pointerId);
    }
    if (tapCandidate && tapCandidate.id === e.pointerId) {
      tapCandidate = null;
    }
    if (pinchState && activePointers.size < 2) {
      pinchState = null;
      host.classList.remove('is-pinching');
      viewport.classList.remove('is-pinching');
      if (
        !cancelled &&
        lightboxDialog &&
        activePointers.size === 1 &&
        viewportHasOverflow()
      ) {
        const [remainingId, point] = activePointers.entries().next().value;
        panning = true;
        panPointerId = remainingId;
        panX = point.x;
        panY = point.y;
        host.classList.add('is-dragging');
        viewport.classList.add('is-dragging');
      }
    }
    if (activePointers.size === 0) {
      host.classList.remove('is-pinching');
      viewport.classList.remove('is-pinching');
    }
    if (panning && e.pointerId === panPointerId) {
      panning = false;
      panPointerId = null;
      host.classList.remove('is-dragging');
      viewport.classList.remove('is-dragging');
    }
    try {
      viewport.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    // A tap (not a scroll/pinch/drag) opens the full-screen "lighthouse"
    // preview containing every diagram control. Defer to the next task so the
    // tap's synthesized click cannot land on a control in the new dialog.
    if (tap && !lightboxDialog) setTimeout(openLightbox, 0);
  };
  viewport.addEventListener('pointerup', (e) => endPointer(e, false), listenerOptions);
  viewport.addEventListener('pointercancel', (e) => endPointer(e, true), listenerOptions);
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
  header.appendChild(
    createIconSvg(
      [
        [
          'path',
          {
            d: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z'
          }
        ],
        ['line', { x1: '12', y1: '9', x2: '12', y2: '13' }],
        ['line', { x1: '12', y1: '17', x2: '12.01', y2: '17' }]
      ],
      { 'aria-hidden': 'true' }
    )
  );
  const titleEl = document.createElement('span');
  titleEl.className = 'diagram-error-title';
  titleEl.textContent = title;
  header.appendChild(titleEl);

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
  let svg;
  try {
    svg = parseAndSanitizeSvg(String(result.svg || ''), document, {
      maxDimension: kind === 'plantuml' ? result.maxSvgSize : undefined
    });
  } catch (err) {
    showDiagramError(host, kind, err?.message || 'Rendered diagram SVG could not be sanitized.');
    for (const [name, value] of Object.entries(extraAttrs)) host.setAttribute(name, value);
    return;
  }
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
  const pumlMaxSvgSize = normalizeMaxSvgSize(settingsService.plantumlMaxSvgSize$.value);
  const pumlThemeKey = getPumlThemeKey(isDarkMode, pumlMaxSvgSize);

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
    return !(
      host.getAttribute('data-diagram-rendered') === 'true' &&
      host.getAttribute('data-diagram-theme-key') === pumlThemeKey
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
          const sanitizedSvg = sanitizeSvgString(svg, document);
          const result = { svg: sanitizedSvg };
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
    const pending = [];
    for (const host of pumlHosts) {
      const source = decodeSourceAttr(host.getAttribute('data-source') || '');
      const cacheKey = getPumlCacheKey(isDarkMode, source, pumlMaxSvgSize);
      const cached = cacheGet(pumlSvgCache, cacheKey);
      if (cached) {
        applyDiagramResult(host, cached, source, 'plantuml', fitMode, enableZoom, {
          'data-diagram-theme-key': pumlThemeKey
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
            const svg = await renderPumlToString(lines, isDarkMode, pumlMaxSvgSize);
            const sanitizedSvg = sanitizeSvgString(svg, document, {
              maxDimension: pumlMaxSvgSize
            });
            const result = { svg: sanitizedSvg, maxSvgSize: pumlMaxSvgSize };
            cacheSet(pumlSvgCache, item.cacheKey, result, PUML_CACHE_LIMIT);
            applyDiagramResult(item.host, result, item.source, 'plantuml', fitMode, enableZoom, {
              'data-diagram-theme-key': pumlThemeKey
            });
          } catch (renderError) {
            const message = renderError?.message || String(renderError);
            const result = { error: message };
            cacheSet(pumlSvgCache, item.cacheKey, result, PUML_CACHE_LIMIT);
            applyDiagramResult(item.host, result, item.source, 'plantuml', fitMode, enableZoom, {
              'data-diagram-theme-key': pumlThemeKey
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
          { 'data-diagram-theme-key': pumlThemeKey }
        );
      }
    }
  };

  await Promise.all([renderMermaidHosts(), renderPumlHosts()]);
}
