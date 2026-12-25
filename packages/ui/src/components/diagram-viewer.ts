import { LitElement, html, type PropertyValues, type TemplateResult } from 'lit';
import { zoom, type ZoomBehavior } from 'd3-zoom';
import { skip } from 'rxjs/operators';
import type { Subscription } from 'rxjs';
import { settingsService } from '../../../workspace/src/services/settings';
import type { WorkspaceFile } from '../../../core/src/types/workspace';
import './diagram-viewer.css';

type PointerPosition = { x: number; y: number };

interface PinchState {
  distance: number;
  scale: number;
  worldX: number;
  worldY: number;
}

export class DiagramViewer extends LitElement {
  static properties = {
    code: { type: String },
    type: { type: String }, // 'plantuml' or 'mermaid'
    theme: { type: String }, // 'light' or 'dark'
    files: { type: Array },
    activeFilePath: { type: String },
    hideFloatingControls: { type: Boolean },
    loading: { type: Boolean, state: true },
    errorMessage: { type: String, state: true },
    infoMessage: { type: String, state: true },
    scale: { type: Number, state: true },
    translateX: { type: Number, state: true },
    translateY: { type: Number, state: true }
  };

  code = '';
  type: 'plantuml' | 'mermaid' = 'plantuml';
  theme = 'light';
  files: WorkspaceFile[] = [];
  activeFilePath = '';
  hideFloatingControls = false;
  loading = true;
  errorMessage = '';
  infoMessage = '';
  scale = 1.0;
  translateX = 0;
  translateY = 0;

  // Pan / pinch state
  isDragging = false;
  startX = 0;
  startY = 0;
  panX = 0;
  panY = 0;
  private _pointers = new Map<number, PointerPosition>();
  private _pinch: PinchState | null = null;

  // d3-zoom behavior
  zoomBehavior: ZoomBehavior<Element, unknown> | null = null;
  private _zoomKnobScale = 1.0; // Separate knob scale for mouse wheel
  private _settingsSubs: Subscription[] = [];
  private _rendering = false;
  private _renderRequested = false;
  private _renderToken = 0;
  private _nativeWidth: number | null = null;
  private _nativeHeight: number | null = null;

  createRenderRoot(): this {
    return this; // Render in Light DOM so styles, fonts, and Mermaid libraries work flawlessly
  }

  constructor() {
    super();
    this.code = '';
    this.type = 'plantuml';
    this.theme = 'light';
    this.files = [];
    this.activeFilePath = '';
    this.hideFloatingControls = false;
    this.loading = true;
    this.errorMessage = '';
    this.infoMessage = '';
    this.scale = 1.0;
    this.translateX = 0;
    this.translateY = 0;

    // Pan / pinch state
    this.isDragging = false;
    this.startX = 0;
    this.startY = 0;
    this.panX = 0;
    this.panY = 0;
    this._pointers = new Map();
    this._pinch = null;
    
    // d3-zoom behavior
    this.zoomBehavior = null;
    this._zoomKnobScale = 1.0; // Separate knob scale for mouse wheel
    this._settingsSubs = [];
    this._rendering = false;
    this._renderRequested = false;
    this._renderToken = 0;
  }

  connectedCallback(): void {
    super.connectedCallback();
    const onStyleChange = () => {
      if (this.type === 'mermaid') this.renderDiagram();
    };
    const onPumlGuardChange = () => {
      if (this.type === 'plantuml') this.renderDiagram();
    };
    this._settingsSubs.push(
      settingsService.mermaidLightTheme$.pipe(skip(1)).subscribe(onStyleChange),
      settingsService.mermaidDarkTheme$.pipe(skip(1)).subscribe(onStyleChange),
      settingsService.mermaidFit$.pipe(skip(1)).subscribe(onStyleChange),
      settingsService.plantumlMaxSvgSize$.pipe(skip(1)).subscribe(onPumlGuardChange)
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this._settingsSubs.forEach((s) => s.unsubscribe());
    this._settingsSubs = [];
    // Invalidate any in-flight render so a detached viewer cannot mutate DOM
    // or keep rendering after the user switched away.
    this._renderToken += 1;
    this._renderRequested = false;
  }

  updated(changedProperties: PropertyValues): void {
    const codeChanged =
      changedProperties.has('code') ||
      changedProperties.has('type') ||
      changedProperties.has('theme');
    const filesChanged =
      (changedProperties.has('files') || changedProperties.has('activeFilePath')) &&
      this.type === 'plantuml' &&
      typeof this.code === 'string' &&
      /!(?:include|theme)/i.test(this.code);
    if (changedProperties.has('scale')) {
      this.dispatchEvent(new CustomEvent('zoom-change', {
        detail: { percent: Math.round(this.scale * 100) },
        bubbles: true,
        composed: true
      }));
    }
    if (codeChanged || filesChanged) {
      this.renderDiagram();
    }
  }

  private _isIncludeOnlyFragment(): boolean {
    if (this.type !== 'plantuml') return false;
    const code = String(this.code || '');
    const withoutCompatComments = code
      .replace(/\/'[\s\S]*?'\//g, '')
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*(?:'|\/\/).*$/, ''))
      .filter((line) => line.trim().length > 0);
    if (withoutCompatComments.length === 0) return true;
    const joined = withoutCompatComments.join('\n');
    if (/@start\w+/i.test(joined)) return false;
    return withoutCompatComments.every((line) =>
      /^(skinparam|skin|!include|!theme|!define|!procedure|!function|!startsub|!endsub|hide|show|scale|title|header|footer)\b/i.test(line.trim())
    );
  }

  async resolvePumlCode(): Promise<string> {
    if (this.type !== 'plantuml' || !this.activeFilePath || !Array.isArray(this.files)) {
      return this.code;
    }
    try {
      const { resolvePlantUmlIncludes } = await import('../../../core/src/domain/diagrams/plantuml-includes');
      const result = resolvePlantUmlIncludes(this.code, this.activeFilePath, this.files);
      if (result.errors.length > 0) {
        console.warn('PlantUML include warnings:', result.errors);
      }
      return result.source;
    } catch (err) {
      console.error('Failed to resolve PlantUML includes:', err);
      return this.code;
    }
  }

  renderDiagram(): void {
    // Invalidate any in-flight render immediately so stale output (including a
    // previous file's diagram or error) can never be painted when inputs change.
    this._renderToken += 1;
    this._renderRequested = true;
    if (this._rendering) return;
    void this._drainRenderQueue();
  }

  private async _drainRenderQueue(): Promise<void> {
    this._rendering = true;
    try {
      while (this._renderRequested) {
        this._renderRequested = false;
        await this._renderOnce();
      }
    } finally {
      this._rendering = false;
    }
  }

  private async _renderOnce(): Promise<void> {
    if (!this.code) {
      this.errorMessage = 'No diagram source code provided.';
      this.loading = false;
      return;
    }

    if (this._isIncludeOnlyFragment()) {
      this.infoMessage = 'This PlantUML file has no @startuml diagram and is meant to be shared via !include / !theme directives from another diagram.';
      this.errorMessage = '';
      this.loading = false;
      const canvas = this.renderRoot.querySelector('.diagram-viewer-canvas');
      if (canvas) canvas.replaceChildren();
      return;
    }
    this.infoMessage = '';

    const token = this._renderToken;
    this.loading = true;
    this.errorMessage = '';
    
    // Reset transform states
    this.scale = 1.0;
    this.translateX = 0;
    this.translateY = 0;
    this._nativeWidth = null;
    this._nativeHeight = null;

    const resolvedCode = await this.resolvePumlCode();
    if (token !== this._renderToken) return;

    const canvas = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-canvas');
    if (canvas) {
      // Wrap diagram code inside a dedicated paper background element
      const paperNode = document.createElement('div');
      paperNode.className = 'diagram-viewer-paper';
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.className = `language-${this.type}`;
      code.textContent = String(resolvedCode);
      pre.appendChild(code);
      paperNode.appendChild(pre);
      canvas.replaceChildren(paperNode);
      canvas.style.transform = '';
      canvas.style.width = '';
      canvas.style.height = '';
    }

    try {
      // Import the dynamic diagram processor
      const { renderDiagrams } = await import('../rendering/diagram-processor.js');
      if (token !== this._renderToken) return;
      const paper = canvas ? canvas.querySelector<HTMLElement>('.diagram-viewer-paper') : null;
      if (paper) {
        await renderDiagrams(paper, this.theme === 'dark');
      }
      if (token !== this._renderToken) return;

      const svg = paper ? paper.querySelector('svg') : null;
      if (svg) {
        // Wait a frame for the SVG rendering to settle and layout dimensions to be valid
        requestAnimationFrame(() => {
          if (token !== this._renderToken) return;
          this.fitToScreen();
          this.loading = false;
        });
      } else {
        const errorEl = paper
          ? paper.querySelector('.diagram-error-card, .puml-error, .mermaid-error')
          : null;
        if (errorEl) {
          this.errorMessage = errorEl.textContent || 'Failed to render diagram.';
        } else {
          this.errorMessage = 'Failed to generate SVG diagram.';
        }
        this.loading = false;
      }
    } catch (err) {
      if (token !== this._renderToken) return;
      this.errorMessage = (err instanceof Error ? err.message : '') || 'Error rendering diagram.';
      this.loading = false;
    }
  }

  private _getSVGDimensions(): { width: number; height: number } {
    if (this._nativeWidth && this._nativeHeight) {
      return { width: this._nativeWidth, height: this._nativeHeight };
    }

    const canvas = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-canvas');
    const svg = canvas?.querySelector<SVGSVGElement>('svg');
    if (!svg) {
      return { width: 800, height: 600 }; // Ultimate fallback if SVG doesn't exist
    }

    let svgWidth = 0;
    let svgHeight = 0;

    const viewBoxAttr = svg.getAttribute('viewBox');
    if (viewBoxAttr) {
      const parts = viewBoxAttr.split(/[\s,]+/).map(Number);
      svgWidth = parts[2];
      svgHeight = parts[3];
    }

    // Fallback: use intrinsic/computed dimensions
    if (!svgWidth || !svgHeight) {
      const bbox = svg.getBBox ? svg.getBBox() : null;
      if (bbox && bbox.width > 0 && bbox.height > 0) {
        svgWidth = bbox.width + bbox.x;
        svgHeight = bbox.height + bbox.y;
      } else {
        svgWidth = svg.clientWidth || 800;
        svgHeight = svg.clientHeight || 600;
      }
    }

    this._nativeWidth = svgWidth;
    this._nativeHeight = svgHeight;
    return { width: svgWidth, height: svgHeight };
  }

  applyTransform(smooth = false): void {
    const canvas = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-canvas');
    if (!canvas) return;

    if (smooth) {
      canvas.style.transition = 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), width 0.2s cubic-bezier(0.4, 0, 0.2, 1), height 0.2s cubic-bezier(0.4, 0, 0.2, 1)';
      // Clear transition after animation to prevent lag during dragging
      setTimeout(() => {
        if (canvas.style.transition.includes('transform')) {
          canvas.style.transition = 'none';
        }
      }, 200);
    } else {
      canvas.style.transition = 'none';
    }

    const { width, height } = this._getSVGDimensions();
    canvas.style.width = `${width * this.scale}px`;
    canvas.style.height = `${height * this.scale}px`;
    canvas.style.transform = `translate(${this.translateX}px, ${this.translateY}px)`;
  }

  fitToScreen(): void {
    const viewport = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-viewport');
    const canvas = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-canvas');
    if (!viewport || !canvas) return;

    const svg = canvas.querySelector<SVGSVGElement>('svg');
    if (!svg) return;

    // Reset styles temporarily to read native size
    canvas.style.transform = 'none';
    canvas.style.width = '';
    canvas.style.height = '';

    // Reset the paper and wrapper containers
    const paper = canvas.querySelector<HTMLElement>('.diagram-viewer-paper');
    if (paper) {
      paper.style.width = '';
      paper.style.height = '';
    }
    const wrapper = svg.parentElement as HTMLElement | null;
    if (wrapper && wrapper !== paper) {
      wrapper.style.width = '';
      wrapper.style.height = '';
    }

    svg.style.width = '';
    svg.style.height = '';
    svg.style.maxWidth = '';
    svg.style.maxHeight = '';
    svg.removeAttribute('width');
    svg.removeAttribute('height');

    const { width: svgWidth, height: svgHeight } = this._getSVGDimensions();

    const viewportWidth = viewport.clientWidth;
    const viewportHeight = viewport.clientHeight;

    if (viewportWidth === 0 || viewportHeight === 0) return;

    svg.style.width = '100%';
    svg.style.height = '100%';
    svg.style.maxWidth = 'none';
    svg.style.maxHeight = 'none';
    svg.style.display = 'block';

    // Scale to fit with 10% padding
    const scaleX = (viewportWidth * 0.9) / svgWidth;
    const scaleY = (viewportHeight * 0.9) / svgHeight;
    const fitScale = Math.min(scaleX, scaleY, 1.5); // Cap upscaling to 1.5 for aesthetics

    this.scale = fitScale;
    this.translateX = (viewportWidth - svgWidth * fitScale) / 2;
    this.translateY = (viewportHeight - svgHeight * fitScale) / 2;

    this.applyTransform(true);
  }

  resetZoom(): void {
    const viewport = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-viewport');
    const canvas = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-canvas');
    if (!viewport || !canvas) return;

    const svg = canvas.querySelector('svg');
    if (!svg) return;

    const { width: svgWidth, height: svgHeight } = this._getSVGDimensions();

    const viewportWidth = viewport.clientWidth;
    const viewportHeight = viewport.clientHeight;

    this.scale = 1.0;
    this.translateX = (viewportWidth - svgWidth) / 2;
    this.translateY = (viewportHeight - svgHeight) / 2;

    this.applyTransform(true);
  }

  zoomIn(): void {
    this.zoomBy(1.15);
  }

  zoomOut(): void {
    this.zoomBy(1 / 1.15);
  }

  zoomBy(factor: number): void {
    const viewport = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-viewport');
    if (!viewport) return;

    const oldScale = this.scale;
    let newScale = this.scale * factor;
    newScale = Math.max(0.1, Math.min(10, newScale));

    const mouseX = viewport.clientWidth / 2;
    const mouseY = viewport.clientHeight / 2;

    this.translateX = mouseX - (mouseX - this.translateX) * (newScale / oldScale);
    this.translateY = mouseY - (mouseY - this.translateY) * (newScale / oldScale);
    this.scale = newScale;

    this.applyTransform(true);
  }

  // Pointer interaction events (Pan + two-finger pinch zoom)
  onPointerDown(e: PointerEvent): void {
    if ((e.target as Element | null)?.closest('.diagram-viewer-controls')) return;
    const viewport = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-viewport');

    if (e.pointerType === 'touch') {
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pointers.size === 2 && viewport) {
        const [a, b] = Array.from(this._pointers.values()).slice(0, 2);
        const rect = viewport.getBoundingClientRect();
        const midX = (a.x + b.x) / 2 - rect.left;
        const midY = (a.y + b.y) / 2 - rect.top;
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        this._pinch = {
          distance: Math.max(distance, 1),
          scale: this.scale,
          worldX: (midX - this.translateX) / this.scale,
          worldY: (midY - this.translateY) / this.scale
        };
        this.isDragging = false;
        for (const pointerId of this._pointers.keys()) {
          try {
            viewport.setPointerCapture(pointerId);
          } catch {
            // ignore pointer capture failures
          }
        }
        viewport.classList.remove('is-dragging');
        viewport.classList.add('is-pinching');
        e.preventDefault();
        return;
      }
    }

    if (e.button !== 0) return; // Only drag with left mouse button
    if (e.pointerType === 'touch' && this._pointers.size > 1) return;

    this.isDragging = true;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.panX = this.translateX;
    this.panY = this.translateY;

    if (viewport) {
      try {
        viewport.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture failures
      }
      viewport.classList.add('is-dragging');
    }
  }

  onPointerMove(e: PointerEvent): void {
    const viewport = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-viewport');

    if (e.pointerType === 'touch' && this._pointers.has(e.pointerId)) {
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pinch && this._pointers.size >= 2 && viewport) {
        const [a, b] = Array.from(this._pointers.values()).slice(0, 2);
        const rect = viewport.getBoundingClientRect();
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        const nextScale = Math.max(
          0.1,
          Math.min(10, this._pinch.scale * (distance / this._pinch.distance))
        );
        const midX = (a.x + b.x) / 2 - rect.left;
        const midY = (a.y + b.y) / 2 - rect.top;
        this.scale = nextScale;
        this.translateX = midX - this._pinch.worldX * nextScale;
        this.translateY = midY - this._pinch.worldY * nextScale;
        this.applyTransform(false);
        this.requestUpdate();
        e.preventDefault();
        return;
      }
    }

    if (!this.isDragging) return;

    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;

    this.translateX = this.panX + dx;
    this.translateY = this.panY + dy;
    this.applyTransform(false);
  }

  onPointerUp(e: PointerEvent): void {
    const viewport = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-viewport');
    if (e.pointerType === 'touch') {
      this._pointers.delete(e.pointerId);
    }
    if (this._pinch && this._pointers.size < 2) {
      this._pinch = null;
      viewport?.classList.remove('is-pinching');
    }
    if (this._pointers.size === 0) {
      viewport?.classList.remove('is-pinching');
    }
    if (this.isDragging) {
      this.isDragging = false;
      viewport?.classList.remove('is-dragging');
    }
    try {
      viewport?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failures
    }
  }

  onWheel(e: WheelEvent): void {
    e.preventDefault();

    if (e.ctrlKey) {
      // Zoom behaviour: Handle trackpad pinch gestures smoothly or standard ctrl + wheel zoom
      let zoomFactor = 1.08;
      if (Math.abs(e.deltaY) < 10) {
        zoomFactor = 1 + (Math.abs(e.deltaY) * 0.03); // Smoother trackpad pinch
      }

      const direction = e.deltaY < 0 ? 1 : -1;
      const oldScale = this.scale;
      let newScale = direction > 0 ? this.scale * zoomFactor : this.scale / zoomFactor;

      newScale = Math.max(0.1, Math.min(10, newScale));

      const viewport = this.renderRoot.querySelector<HTMLElement>('.diagram-viewer-viewport');
      if (!viewport) return;

      const rect = viewport.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      this.translateX = mouseX - (mouseX - this.translateX) * (newScale / oldScale);
      this.translateY = mouseY - (mouseY - this.translateY) * (newScale / oldScale);
      this.scale = newScale;

      this.applyTransform(false);
      this.requestUpdate();
    } else {
      // Pan behaviour: standard wheel scroll moves the canvas vertically and horizontally
      this.translateX -= e.deltaX;
      this.translateY -= e.deltaY;
      this.applyTransform(false);
    }
  }

  onDoubleClick(e: MouseEvent): void {
    if ((e.target as Element | null)?.closest('.diagram-viewer-controls')) return;
    this.fitToScreen();
  }

  // Helper method to retrieve the inner SVG node for exports
  getSVGElement(): SVGSVGElement | null {
    return this.renderRoot.querySelector<SVGSVGElement>('.diagram-viewer-paper svg') ||
           this.renderRoot.querySelector<SVGSVGElement>('.diagram-viewer-canvas svg');
  }

  render(): TemplateResult {
    const zoomPct = Math.round(this.scale * 100);

    return html`
      <div class="diagram-viewer-container">
        <div 
          class="diagram-viewer-viewport"
          @pointerdown=${this.onPointerDown}
          @pointermove=${this.onPointerMove}
          @pointerup=${this.onPointerUp}
          @pointercancel=${this.onPointerUp}
          @wheel=${this.onWheel}
          @dblclick=${this.onDoubleClick}
        >
          <div class="diagram-viewer-canvas">
            <!-- Render target -->
          </div>
        </div>

        ${this.loading ? html`
          <div class="diagram-viewer-loading-overlay">
            <svg class="diagram-viewer-spinner" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
              <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor"></path>
            </svg>
            <div class="diagram-viewer-loading-text">Rendering Diagram...</div>
          </div>
        ` : ''}

        ${this.errorMessage ? html`
          <div class="diagram-viewer-error">
            <h3 class="diagram-viewer-error-title">Error Rendering Diagram</h3>
            <pre class="diagram-viewer-error-pre">${this.errorMessage}</pre>
          </div>
        ` : ''}

        ${this.infoMessage ? html`
          <div class="diagram-viewer-info">
            <div class="diagram-viewer-info-title">PlantUML Include Fragment</div>
            <p>${this.infoMessage}</p>
          </div>
        ` : ''}

        ${!this.loading && !this.errorMessage && !this.infoMessage && !this.hideFloatingControls ? html`
          <div class="diagram-viewer-controls" role="group" aria-label="Diagram zoom controls">
            <button type="button" @click=${this.zoomOut} title="Zoom Out" aria-label="Zoom out">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
            </button>
            <span class="zoom-level" aria-live="polite">${zoomPct}%</span>
            <button type="button" @click=${this.zoomIn} title="Zoom In" aria-label="Zoom in">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
            </button>
            <span class="divider" aria-hidden="true"></span>
            <button type="button" @click=${this.resetZoom} title="Actual Size (1:1)" aria-label="Actual size (1:1)">
              <span class="diagram-viewer-actual-size-label" aria-hidden="true">1:1</span>
            </button>
            <button type="button" @click=${this.fitToScreen} title="Fit to Screen" aria-label="Fit to screen">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <polyline points="15 3 21 3 21 9"></polyline>
                <polyline points="9 21 3 21 3 15"></polyline>
                <line x1="21" y1="3" x2="14" y2="10"></line>
                <line x1="3" y1="21" x2="10" y2="14"></line>
              </svg>
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }
}

customElements.define('diagram-viewer', DiagramViewer);
