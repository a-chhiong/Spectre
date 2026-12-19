import { settingsService } from '../services/settings';
import { showToast } from '../utils/toast';

// Cache dynamically loaded Mermaid engine
let cachedMermaid = null;

function cssVar(name, fallback) {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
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
    fontFamily: 'Inter, Outfit, system-ui, -apple-system, sans-serif'
  };
}

function getMermaidThemeConfig(isDarkMode) {
  const choice = isDarkMode
    ? settingsService.mermaidDarkTheme$.value
    : settingsService.mermaidLightTheme$.value;
  if (choice === 'spectre') {
    return {
      theme: 'base',
      themeVariables: getSpectreMermaidThemeVariables(isDarkMode)
    };
  }
  return { theme: choice || (isDarkMode ? 'dark' : 'neutral') };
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
function loadPlantUMLFiles() {
  if (pumlModule) return Promise.resolve(pumlModule);
  if (pumlLoadingPromise) return pumlLoadingPromise;

  pumlLoadingPromise = new Promise((resolve, reject) => {
    // 1. Check if Viz is already loaded globally
    if (window.Viz) {
      loadPlantUMLCore(resolve, reject);
    } else {
      // Load viz-global.js
      const script = document.createElement('script');
      if (window.__ASSETS__ && window.__ASSETS__.vendorBase) {
        const base = window.__ASSETS__.vendorBase.endsWith('/')
          ? window.__ASSETS__.vendorBase
          : window.__ASSETS__.vendorBase + '/';
        script.src = `${base}viz-global.js`;
      } else {
        const baseUrl = import.meta.env.BASE_URL || '/';
        const cleanBase = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
        script.src = `${cleanBase}vendor/plantuml/viz-global.js`;
      }
      script.async = true;
      script.onload = () => {
        loadPlantUMLCore(resolve, reject);
      };
      script.onerror = () => {
        pumlLoadingPromise = null;
        reject(new Error('Failed to load viz-global.js'));
      };
      document.body.appendChild(script);
    }
  });

  return pumlLoadingPromise;
}

/**
 * Load the plantuml.js core module after viz-global.js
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

function loadPlantUMLCore(resolve, reject) {
  // Bypass Vite's static import analyzer by constructing import dynamically
  const dynamicImport = new Function('m', 'return import(m)');
  const base = window.__ASSETS__ && window.__ASSETS__.vendorBase
    ? (window.__ASSETS__.vendorBase.endsWith('/') ? window.__ASSETS__.vendorBase : window.__ASSETS__.vendorBase + '/')
    : (() => {
        const baseUrl = import.meta.env.BASE_URL || '/';
        return baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
      })();
  const vendorBase = window.__ASSETS__ && window.__ASSETS__.vendorBase
    ? base
    : `${base}vendor/plantuml/`;

  Promise.all([
    loadClassicScript(`${vendorBase}themes.js`),
    loadClassicScript(`${vendorBase}openiconic.js`),
    loadClassicScript(`${vendorBase}emoji.js`)
  ])
    .then(() => dynamicImport(`${vendorBase}plantuml.js`))
    .then((module) => {
      pumlModule = module;
      resolve(pumlModule);
    })
    .catch((err) => {
      pumlLoadingPromise = null;
      reject(new Error('Failed to load plantuml.js module: ' + err.message));
    });
}

/**
 * Render PlantUML lines to an SVG string using renderToString
 * @param {string[]} lines Diagram lines
 * @param {boolean} isDarkMode Current theme state
 * @returns {Promise<string>} Resolves to SVG string
 */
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

/**
 * Markdown Preview Kit-style inline diagram chrome: hover toolbar with zoom out / % /
 * zoom in / Fit / 1:1 / Copy source / Export SVG, plus drag-to-pan, Ctrl+wheel
 * cursor-anchored zoom, and double-click fit. Works for Mermaid and PlantUML SVGs.
 * @param {HTMLElement} container The diagram block element containing the SVG
 * @param {string} source Original diagram source text
 * @param {string} kind 'mermaid' | 'plantuml'
 */
function attachInlineDiagramControls(container, source, kind = 'diagram') {
  const svg = container.querySelector('svg');
  if (!svg || container.getAttribute('data-zoom-enabled')) return;
  container.setAttribute('data-zoom-enabled', 'true');
  container.classList.add('inline-diagram-interactive');

  const PADDING = 12;
  const MIN_SCALE = 0.1;
  const MAX_SCALE = 8;
  const ZOOM_STEP = 1.2;

  let naturalWidth = 800;
  let naturalHeight = 600;
  try {
    const vbAttr = svg.getAttribute('viewBox');
    if (vbAttr) {
      const parts = vbAttr.split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        naturalWidth = parts[2];
        naturalHeight = parts[3];
      }
    }
    if (!vbAttr || !naturalWidth || !naturalHeight) {
      const box = svg.getBBox?.();
      if (box && box.width > 0 && box.height > 0) {
        naturalWidth = box.width;
        naturalHeight = box.height;
      }
    }
  } catch {
    // fall back to defaults
  }
  if (!naturalWidth || !naturalHeight) {
    const rect = svg.getBoundingClientRect();
    naturalWidth = rect.width || 800;
    naturalHeight = rect.height || 600;
  }

  svg.style.maxWidth = 'none';
  svg.style.width = `${naturalWidth}px`;
  svg.style.height = `${naturalHeight}px`;
  svg.style.display = 'block';
  svg.style.transformOrigin = '0 0';
  svg.style.flexShrink = '0';

  let scale = 1;
  let tx = PADDING;
  let ty = PADDING;
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let startTx = 0;
  let startTy = 0;

  const maxHeight = () => Math.max(260, Math.round(window.innerHeight * 0.78));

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
  container.appendChild(toolbar);
  const zoomLabel = toolbar.querySelector('.inline-zoom-label');

  const applyTransform = () => {
    svg.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    if (zoomLabel) zoomLabel.textContent = `${Math.round(scale * 100)}%`;
  };

  const clampScale = (value) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, value));
  const availableWidth = () => Math.max(120, container.clientWidth - PADDING * 2);

  const resizeViewportForScale = (nextScale) => {
    const naturalBoxHeight = naturalHeight * nextScale + PADDING * 2;
    container.style.height = `${Math.min(Math.round(naturalBoxHeight), maxHeight())}px`;
  };

  const fitToWidth = () => {
    const avail = availableWidth();
    const stretch = container.getAttribute('data-fit') === 'stretch';
    const nextScale = clampScale(stretch ? avail / naturalWidth : Math.min(avail / naturalWidth, 1.5));
    scale = nextScale;
    resizeViewportForScale(scale);
    tx = PADDING + (avail - naturalWidth * scale) / 2;
    ty = PADDING;
    applyTransform();
  };

  const actualSize = () => {
    scale = 1;
    resizeViewportForScale(scale);
    const boxHeight = container.clientHeight;
    tx = PADDING + Math.max(0, (availableWidth() - naturalWidth) / 2);
    ty = boxHeight > naturalHeight + PADDING * 2 ? (boxHeight - naturalHeight) / 2 : PADDING;
    applyTransform();
  };

  const zoomAtPoint = (nextScale, px, py) => {
    const clamped = clampScale(nextScale);
    if (clamped === scale) return;
    tx = px - (px - tx) * (clamped / scale);
    ty = py - (py - ty) * (clamped / scale);
    scale = clamped;
    applyTransform();
  };

  const zoomBy = (factor) => {
    zoomAtPoint(scale * factor, container.clientWidth / 2, container.clientHeight / 2);
  };

  const initialFit = container.getAttribute('data-fit');
  if (initialFit === 'actual') actualSize();
  else fitToWidth();

  toolbar.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    e.stopPropagation();
    e.preventDefault();
    const action = btn.getAttribute('data-action');
    if (action === 'zoom-in') zoomBy(ZOOM_STEP);
    else if (action === 'zoom-out') zoomBy(1 / ZOOM_STEP);
    else if (action === 'reset' || action === 'actual') actualSize();
    else if (action === 'fit') fitToWidth();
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
        if (!clone.getAttribute('viewBox')) {
          clone.setAttribute('viewBox', `0 0 ${naturalWidth} ${naturalHeight}`);
        }
        clone.setAttribute('width', String(Math.round(naturalWidth)));
        clone.setAttribute('height', String(Math.round(naturalHeight)));
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const svgString = new XMLSerializer().serializeToString(clone);
        const [{ saveFilePlatform }, { projectManager }] = await Promise.all([
          import('../services/platform'),
          import('../services/project-manager')
        ]);
        const activePath = projectManager.activeFile$.value?.path || '';
        const base = (activePath.split('/').pop() || kind).replace(/\.[^/.]+$/, '').replace(/[^a-z0-9_-]+/gi, '_') || kind;
        await saveFilePlatform(`${base}-${kind}.svg`, svgString, 'image/svg+xml');
        showToast('Exported SVG', 'success');
      } catch (err) {
        console.error('Failed to export inline diagram SVG:', err);
        showToast('Failed to export SVG', 'error');
      }
    }
  });

  container.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const rect = container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    let factor = 1.1;
    if (Math.abs(e.deltaY) < 10) factor = 1 + Math.abs(e.deltaY) * 0.04;
    const direction = e.deltaY < 0 ? 1 : -1;
    zoomAtPoint(scale * (direction > 0 ? factor : 1 / factor), mouseX, mouseY);
  }, { passive: false });

  container.addEventListener('dblclick', (e) => {
    if (e.target.closest('.inline-diagram-toolbar')) return;
    fitToWidth();
  });

  container.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('.inline-diagram-toolbar')) return;
    dragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    startTx = tx;
    startTy = ty;
    container.classList.add('is-dragging');
    try {
      container.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failures
    }
    e.preventDefault();
  }, { passive: false });

  container.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    tx = startTx + (e.clientX - dragStartX);
    ty = startTy + (e.clientY - dragStartY);
    applyTransform();
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    container.classList.remove('is-dragging');
    try {
      container.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };
  container.addEventListener('pointerup', endDrag);
  container.addEventListener('pointercancel', endDrag);
}

/** Track the last mermaid theme to avoid unnecessary re-initialization */
let _lastMermaidTheme = null;

/**
 * Process HTML container to render Mermaid and PlantUML diagrams
 * @param {HTMLElement} container The DOM element containing code blocks
 * @param {boolean} isDarkMode Current theme state
 * @param {Object} [options] Optional rendering options
 * @param {boolean} [options.enableZoom] If true, enables interactive zoom/pan on rendered mermaid diagrams
 */
export async function renderDiagrams(container, isDarkMode, options = {}) {
  if (!container) return;

  // ─── PART 1: RENDER MERMAID DIAGRAMS ───
  const mermaidBlocks = container.querySelectorAll('pre > code.language-mermaid');
  if (mermaidBlocks.length > 0) {
    const blocksToRender = [];

    mermaidBlocks.forEach((codeNode) => {
      const preNode = codeNode.parentElement;
      if (preNode.getAttribute('data-processed') === 'true') return;

      const codeText = codeNode.textContent.trim();

      // Create a mermaid div to replace the pre block
      const mermaidDiv = document.createElement('div');
      mermaidDiv.className = 'mermaid';

      // Replace pre with the new div
      preNode.replaceWith(mermaidDiv);
      blocksToRender.push({ element: mermaidDiv, code: codeText });
    });

    if (blocksToRender.length > 0) {
      try {
        const mermaid = await getMermaid();
        const themeConfig = getMermaidThemeConfig(isDarkMode);
        const themeKey = JSON.stringify({ themeConfig, isDarkMode });
        const fitMode = settingsService.mermaidFit$.value;

        // Re-initialize mermaid if the theme/config has changed since the last render
        if (_lastMermaidTheme !== themeKey) {
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'loose',
            fontFamily: 'Outfit, Inter, system-ui, -apple-system, sans-serif',
            ...themeConfig,
            sequence: {
              fontFamily: 'Outfit, Inter, system-ui, -apple-system, sans-serif',
              actorFontFamily: 'Outfit, Inter, system-ui, -apple-system, sans-serif',
              noteFontFamily: 'Outfit, Inter, system-ui, -apple-system, sans-serif',
              messageFontFamily: 'Outfit, Inter, system-ui, -apple-system, sans-serif',
            },
          });
          _lastMermaidTheme = themeKey;
        }

        for (const block of blocksToRender) {
          const id = 'mermaid-svg-' + Math.random().toString(36).substring(2, 9);
          try {
            const { svg } = await mermaid.render(id, block.code);
            block.element.innerHTML = svg;
            block.element.setAttribute('data-processed', 'true');
            block.element.setAttribute('data-fit', fitMode);
            if (options.enableZoom) {
              attachInlineDiagramControls(block.element, block.code, 'mermaid');
            }
          } catch (renderErr) {
            // Remove the temp div created by mermaid on failure
            const tempDiv = document.getElementById('d' + id);
            if (tempDiv) tempDiv.remove();

            console.error('Error rendering Mermaid block:', renderErr);
            const message = renderErr?.str || renderErr?.message || String(renderErr);
            block.element.innerHTML = `
              <div class="mermaid-error" style="color: var(--color-error, #f87171); padding: 1rem; border: 1px solid var(--border-color); border-radius: 4px;">
                Error rendering Mermaid: ${message}
              </div>
            `;
            block.element.setAttribute('data-processed', 'true');
          }
        }
      } catch (err) {
        console.error('Error initializing Mermaid:', err);
      }
    }
  }

  // ─── PART 2: RENDER PLANTUML DIAGRAMS ───
  const pumlBlocks = container.querySelectorAll('pre > code.language-plantuml, pre > code.language-puml');
  if (pumlBlocks.length > 0) {
    const blocksToRender = [];

    pumlBlocks.forEach((codeNode) => {
      const preNode = codeNode.parentElement;
      if (preNode.getAttribute('data-processed') === 'true') return;

      const codeText = codeNode.textContent.trim();
      const lines = codeText.split(/\r\n|\r|\n/);

      // Generate a unique ID for the container
      const uniqueId = 'puml-' + Math.random().toString(36).substring(2, 9);

      const pumlDiv = document.createElement('div');
      pumlDiv.id = uniqueId;
      pumlDiv.className = 'plantuml-svg-container';
      pumlDiv.innerHTML = `
        <div class="puml-loading" style="padding: 1rem; font-family: monospace; color: var(--text-secondary); display: flex; align-items: center; gap: 8px;">
          <svg class="spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="animation: spin 1s linear infinite;">
            <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
            <path d="M12 2a10 10 0 0 1 10 10"></path>
          </svg>
          Loading PlantUML Engine...
        </div>
      `;

      preNode.replaceWith(pumlDiv);
      pumlDiv.setAttribute('data-processed', 'true');

      blocksToRender.push({
        containerId: uniqueId,
        lines,
        element: pumlDiv
      });
    });

    if (blocksToRender.length > 0) {
      try {
        // Load compiler files dynamically
        await loadPlantUMLFiles();
        
        for (const block of blocksToRender) {
          // Enqueue each block rendering sequentially on the global queue
          await enqueuePuml(async () => {
            block.element.innerHTML = ''; // Clear loading screen
            try {
              const svg = await renderPumlToString(block.lines, isDarkMode);
              block.element.innerHTML = svg;
              block.element.setAttribute('data-processed', 'true');
              if (options.enableZoom) {
                attachInlineDiagramControls(block.element, block.lines.join('\n'), 'plantuml');
              }
            } catch (renderError) {
              block.element.innerHTML = `
                <div class="puml-error" style="color: var(--color-error, #f87171); padding: 1rem; border: 1px solid var(--border-color); border-radius: 4px;">
                  Error rendering PlantUML: ${renderError.message}
                </div>
              `;
            }
          });
        }
      } catch (err) {
        console.error('Error loading or running PlantUML:', err);
        blocksToRender.forEach(block => {
          block.element.innerHTML = `
            <div class="puml-error" style="color: var(--color-error, #f87171); padding: 1rem; border: 1px solid var(--border-color); border-radius: 4px; font-family: monospace;">
              Failed to load offline PlantUML engine. Make sure static assets exist in public/vendor/plantuml/.
            </div>
          `;
        });
      }
    }
  }
}
