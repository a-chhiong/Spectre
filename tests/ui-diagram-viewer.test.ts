// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsService } from '../packages/workspace/src/services/settings';
import type { DiagramViewer } from '../packages/ui/src/components/diagram-viewer.js';
import type { WorkspaceFile } from '../packages/core/src/types/workspace';
import { renderDiagrams } from '../packages/ui/src/rendering/diagram-processor.js';
import { resolvePlantUmlIncludes } from '../packages/core/src/domain/diagrams/plantuml-includes.js';
import '../packages/ui/src/components/diagram-viewer.js';

vi.mock('../packages/ui/src/rendering/diagram-processor.js', () => ({
  renderDiagrams: vi.fn()
}));

vi.mock('../packages/core/src/domain/diagrams/plantuml-includes.js', () => ({
  resolvePlantUmlIncludes: vi.fn()
}));

const renderDiagramsMock = vi.mocked(renderDiagrams);
const resolveIncludesMock = vi.mocked(resolvePlantUmlIncludes);

function makeSvg(width = 400, height = 200): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg') as SVGSVGElement;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  Object.defineProperty(svg, 'getBBox', {
    configurable: true,
    value: () => ({ x: 0, y: 0, width, height })
  });
  return svg;
}

function appendSvg(container: HTMLElement | null, width = 400, height = 200, marker = ''): void {
  if (!container) return;
  const svg = makeSvg(width, height);
  if (marker) svg.setAttribute('data-marker', marker);
  container.appendChild(svg);
}

function setClientSize(el: Element, width: number, height: number): void {
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: height });
}

function setRect(el: Element, left: number, top: number, width: number, height: number): void {
  el.getBoundingClientRect = () =>
    ({
      x: left,
      y: top,
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      toJSON: () => ({})
    }) as DOMRect;
}

function pointerEvent(
  type: string,
  props: { pointerId?: number; pointerType?: string; clientX?: number; clientY?: number; button?: number } = {}
): PointerEvent {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: props.clientX ?? 0,
    clientY: props.clientY ?? 0,
    button: props.button ?? 0
  });
  Object.defineProperty(event, 'pointerId', { value: props.pointerId ?? 1 });
  Object.defineProperty(event, 'pointerType', { value: props.pointerType ?? 'mouse' });
  return event as unknown as PointerEvent;
}

function createElement(): DiagramViewer {
  return document.createElement('diagram-viewer') as DiagramViewer;
}

async function settle(el: DiagramViewer): Promise<void> {
  await el.updateComplete;
  await vi.waitFor(() => expect(el.loading).toBe(false));
}

describe('diagram-viewer', () => {
  const defaults = {
    mermaidLightTheme: settingsService.mermaidLightTheme$.value,
    mermaidDarkTheme: settingsService.mermaidDarkTheme$.value,
    mermaidFit: settingsService.mermaidFit$.value,
    plantumlMaxSvgSize: settingsService.plantumlMaxSvgSize$.value
  };

  beforeEach(() => {
    document.body.innerHTML = '';
    renderDiagramsMock.mockReset();
    resolveIncludesMock.mockReset();
    settingsService.mermaidLightTheme$.next(defaults.mermaidLightTheme);
    settingsService.mermaidDarkTheme$.next(defaults.mermaidDarkTheme);
    settingsService.mermaidFit$.next(defaults.mermaidFit);
    settingsService.plantumlMaxSvgSize$.next(defaults.plantumlMaxSvgSize);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    settingsService.mermaidLightTheme$.next(defaults.mermaidLightTheme);
    settingsService.mermaidDarkTheme$.next(defaults.mermaidDarkTheme);
    settingsService.mermaidFit$.next(defaults.mermaidFit);
    settingsService.plantumlMaxSvgSize$.next(defaults.plantumlMaxSvgSize);
  });

  it('initializes with safe defaults and reports missing source code', async () => {
    const el = createElement();
    expect(el.type).toBe('plantuml');
    expect(el.theme).toBe('light');
    expect(el.scale).toBe(1);
    expect(el.files).toEqual([]);
    document.body.appendChild(el);
    await settle(el);
    expect(el.errorMessage).toBe('No diagram source code provided.');
    expect(el.shadowRoot).toBeNull();
    expect(el.querySelector('.diagram-viewer-error-pre')?.textContent).toBe(
      'No diagram source code provided.'
    );
    expect(el.querySelector('.diagram-viewer-loading-overlay')).toBeNull();
    expect(el.querySelector('.diagram-viewer-controls')).toBeNull();
    expect(renderDiagramsMock).not.toHaveBeenCalled();
  });

  it('detects PlantUML include-only fragments and shows an info message', async () => {
    const el = createElement();
    el.code = "' comment\nskinparam monochrome true\n!include ./common.puml";
    document.body.appendChild(el);
    await settle(el);
    expect(el.infoMessage).toBe(
      'This PlantUML file has no @startuml diagram and is meant to be shared via !include / !theme directives from another diagram.'
    );
    expect(el.errorMessage).toBe('');
    expect(el.querySelector('.diagram-viewer-info-title')?.textContent).toBe(
      'PlantUML Include Fragment'
    );
    expect(renderDiagramsMock).not.toHaveBeenCalled();
  });

  it('classifies include fragments correctly', () => {
    const el = createElement();
    const isFragment = (
      el as unknown as { _isIncludeOnlyFragment: () => boolean }
    )._isIncludeOnlyFragment.bind(el);
    expect(isFragment()).toBe(true);

    el.type = 'mermaid';
    el.code = 'graph TD\nA-->B';
    expect(isFragment()).toBe(false);

    el.type = 'plantuml';
    el.code = "@startuml\nA -> B\n@enduml";
    expect(isFragment()).toBe(false);

    el.code = "skinparam a b\n!theme thing\ntitle Demo\n";
    expect(isFragment()).toBe(true);

    el.code = "' only comment\n/' block comment '/";
    expect(isFragment()).toBe(true);

    el.code = 'Alice -> Bob: hello';
    expect(isFragment()).toBe(false);
  });

  it('renders a diagram, fits it to the viewport, and shows controls', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await settle(el);

    const viewport = el.querySelector<HTMLElement>('.diagram-viewer-viewport')!;
    setClientSize(viewport, 1000, 500);
    el.code = '@startuml\nAlice -> Bob: hi\n@enduml';
    renderDiagramsMock.mockImplementation(async (container) => {
      appendSvg(container, 400, 200);
    });

    el.renderDiagram();
    await settle(el);

    expect(renderDiagramsMock).toHaveBeenCalledTimes(1);
    const paperArg = renderDiagramsMock.mock.calls[0][0];
    expect(paperArg).toBeInstanceOf(HTMLElement);
    expect(paperArg.querySelector('code')?.textContent).toContain('Alice -> Bob: hi');
    expect(renderDiagramsMock.mock.calls[0][1]).toBe(false);
    expect(el.errorMessage).toBe('');
    expect(el.infoMessage).toBe('');
    expect(el.scale).toBeCloseTo(1.5);
    expect(el.translateX).toBeCloseTo(200);
    expect(el.translateY).toBeCloseTo(100);
    expect(el.querySelector('.diagram-viewer-spinner')).toBeNull();
    expect(el.querySelector('.diagram-viewer-controls')).not.toBeNull();
    expect(el.querySelector('.zoom-level')?.textContent).toBe('150%');
    expect(el.getSVGElement()).not.toBeNull();
  });

  it('uses dark theme when rendering', async () => {
    const el = createElement();
    el.theme = 'dark';
    el.code = '@startuml\nA->B\n@enduml';
    renderDiagramsMock.mockImplementation(async (container) => appendSvg(container));
    document.body.appendChild(el);
    await settle(el);
    expect(renderDiagramsMock.mock.calls[0][1]).toBe(true);
  });

  it('shows error text from a diagram error card', async () => {
    const el = createElement();
    el.code = '@startuml\nbroken\n@enduml';
    renderDiagramsMock.mockImplementation(async (container) => {
      const card = document.createElement('div');
      card.className = 'diagram-error-card';
      card.textContent = 'Syntax failure';
      container?.appendChild(card);
    });
    document.body.appendChild(el);
    await settle(el);
    expect(el.errorMessage).toBe('Syntax failure');
    expect(el.querySelector('.diagram-viewer-error-title')?.textContent).toBe(
      'Error Rendering Diagram'
    );
    expect(el.querySelector('.diagram-viewer-controls')).toBeNull();
  });

  it('reports missing SVG output and thrown render errors', async () => {
    const el = createElement();
    el.code = '@startuml\nA->B\n@enduml';
    renderDiagramsMock.mockResolvedValue(undefined);
    document.body.appendChild(el);
    await settle(el);
    expect(el.errorMessage).toBe('Failed to generate SVG diagram.');

    setClientSize(el.querySelector<HTMLElement>('.diagram-viewer-viewport')!, 800, 600);
    renderDiagramsMock.mockRejectedValueOnce(new Error('boom'));
    el.renderDiagram();
    await settle(el);
    expect(el.errorMessage).toBe('boom');

    renderDiagramsMock.mockRejectedValueOnce('string failure');
    el.renderDiagram();
    await settle(el);
    expect(el.errorMessage).toBe('Error rendering diagram.');
  });

  it('invalidates stale in-flight renders and drains queued requests', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await settle(el);

    let resolveFirst: (() => void) | null = null;
    renderDiagramsMock
      .mockImplementationOnce(async (container) => {
        await new Promise<void>((resolve) => {
          resolveFirst = resolve;
        });
        appendSvg(container, 400, 200, 'first');
      })
      .mockImplementationOnce(async (container) => {
        appendSvg(container, 300, 150, 'second');
      });

    el.code = 'first';
    el.renderDiagram();
    await vi.waitFor(() => expect(renderDiagramsMock).toHaveBeenCalledTimes(1));
    expect(resolveFirst).not.toBeNull();
    el.code = 'second';
    el.renderDiagram();
    resolveFirst!();
    await settle(el);
    expect(renderDiagramsMock).toHaveBeenCalledTimes(2);
    expect(el.getSVGElement()?.getAttribute('data-marker')).toBe('second');
  });

  it('stops applying results after the viewer disconnects', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await settle(el);

    let resolveRender: (() => void) | null = null;
    renderDiagramsMock.mockImplementation(async (container) => {
      await new Promise<void>((resolve) => {
        resolveRender = resolve;
      });
      appendSvg(container);
    });
    el.code = '@startuml\nA->B\n@enduml';
    el.renderDiagram();
    await vi.waitFor(() => expect(renderDiagramsMock).toHaveBeenCalledTimes(1));
    el.remove();
    resolveRender!();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(el.loading).toBe(true);
    expect(el.scale).toBe(1);
    expect(el.errorMessage).toBe('');
  });

  it('resolves PlantUML includes and falls back on errors', async () => {
    const el = createElement();
    el.type = 'mermaid';
    el.code = 'graph TD\nA-->B';
    expect(await el.resolvePumlCode()).toBe(el.code);

    el.type = 'plantuml';
    el.activeFilePath = 'diagram.puml';
    el.files = [{ projectKey: 'p', path: 'common.puml', content: 'A->B', type: 'file' }];
    el.code = '!include ./common.puml';
    resolveIncludesMock.mockReturnValueOnce({
      source: '@startuml\nA->B\n@enduml',
      errors: ['warn'],
      resolvedFiles: new Set(['common.puml'])
    } as unknown as ReturnType<typeof resolvePlantUmlIncludes>);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await el.resolvePumlCode()).toBe('@startuml\nA->B\n@enduml');
    expect(resolveIncludesMock).toHaveBeenCalledWith(
      '!include ./common.puml',
      'diagram.puml',
      el.files
    );
    expect(warn).toHaveBeenCalled();

    resolveIncludesMock.mockImplementationOnce(() => {
      throw new Error('bad include');
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await el.resolvePumlCode()).toBe('!include ./common.puml');
    expect(error).toHaveBeenCalled();
  });

  it('computes SVG dimensions with viewBox, getBBox, client size, and cache fallbacks', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    const getDims = (
      el as unknown as { _getSVGDimensions: () => { width: number; height: number } }
    )._getSVGDimensions.bind(el);

    expect(getDims()).toEqual({ width: 800, height: 600 });

    const canvas = el.querySelector<HTMLElement>('.diagram-viewer-canvas')!;
    const svg = makeSvg(320, 180);
    canvas.appendChild(svg);
    expect(getDims()).toEqual({ width: 320, height: 180 });
    // A later SVG mutation is ignored because dimensions are cached.
    canvas.replaceChildren(makeSvg(999, 111));
    expect(getDims()).toEqual({ width: 320, height: 180 });

    const el2 = createElement();
    document.body.appendChild(el2);
    await el2.updateComplete;
    const canvas2 = el2.querySelector<HTMLElement>('.diagram-viewer-canvas')!;
    const svg2 = document.createElementNS('http://www.w3.org/2000/svg', 'svg') as SVGSVGElement;
    Object.defineProperty(svg2, 'getBBox', {
      configurable: true,
      value: () => ({ x: 10, y: 20, width: 100, height: 50 })
    });
    canvas2.appendChild(svg2);
    expect(
      (
        el2 as unknown as { _getSVGDimensions: () => { width: number; height: number } }
      )._getSVGDimensions.bind(el2)()
    ).toEqual({ width: 110, height: 70 });

    const el3 = createElement();
    document.body.appendChild(el3);
    await el3.updateComplete;
    const canvas3 = el3.querySelector<HTMLElement>('.diagram-viewer-canvas')!;
    const svg3 = document.createElementNS('http://www.w3.org/2000/svg', 'svg') as SVGSVGElement;
    Object.defineProperty(svg3, 'getBBox', { configurable: true, value: undefined });
    setClientSize(svg3, 222, 111);
    canvas3.appendChild(svg3);
    expect(
      (
        el3 as unknown as { _getSVGDimensions: () => { width: number; height: number } }
      )._getSVGDimensions.bind(el3)()
    ).toEqual({ width: 222, height: 111 });
  });

  it('applies transforms and clears smooth transition after 200ms', async () => {
    vi.useFakeTimers();
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    const canvas = el.querySelector<HTMLElement>('.diagram-viewer-canvas')!;
    canvas.appendChild(makeSvg(400, 200));
    el.scale = 2;
    el.translateX = 10;
    el.translateY = -5;
    el.applyTransform(false);
    expect(canvas.style.transition).toBe('none');
    expect(canvas.style.width).toBe('800px');
    expect(canvas.style.height).toBe('400px');
    expect(canvas.style.transform).toBe('translate(10px, -5px)');

    el.applyTransform(true);
    expect(canvas.style.transition).toContain('transform');
    vi.advanceTimersByTime(200);
    expect(canvas.style.transition).toBe('none');
  });

  it('fits, resets, and zooms around the viewport center with clamping', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    const viewport = el.querySelector<HTMLElement>('.diagram-viewer-viewport')!;
    const canvas = el.querySelector<HTMLElement>('.diagram-viewer-canvas')!;
    setClientSize(viewport, 1000, 500);
    canvas.appendChild(makeSvg(400, 200));

    el.fitToScreen();
    expect(el.scale).toBeCloseTo(1.5);
    expect(el.translateX).toBeCloseTo(200);
    expect(el.translateY).toBeCloseTo(100);

    el.resetZoom();
    expect(el.scale).toBe(1);
    expect(el.translateX).toBeCloseTo(300);
    expect(el.translateY).toBeCloseTo(150);

    el.zoomIn();
    expect(el.scale).toBeCloseTo(1.15);
    expect(el.translateX).toBeCloseTo(500 - 200 * 1.15);
    expect(el.translateY).toBeCloseTo(250 - 100 * 1.15);

    el.zoomOut();
    expect(el.scale).toBeCloseTo(1);

    el.zoomBy(100);
    expect(el.scale).toBe(10);
    el.zoomBy(0.0001);
    expect(el.scale).toBe(0.1);
  });

  it('caps fit scale, skips missing viewport dimensions and missing SVG', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    el.fitToScreen();
    expect(el.scale).toBe(1);
    const viewport = el.querySelector<HTMLElement>('.diagram-viewer-viewport')!;
    const canvas = el.querySelector<HTMLElement>('.diagram-viewer-canvas')!;
    setClientSize(viewport, 1000, 500);
    el.fitToScreen();
    expect(el.scale).toBe(1);

    canvas.appendChild(makeSvg(100, 100));
    setClientSize(viewport, 0, 0);
    el.fitToScreen();
    expect(el.scale).toBe(1);

    setClientSize(viewport, 1000, 500);
    el.fitToScreen();
    expect(el.scale).toBe(1.5);
  });

  it('pans with mouse pointers and ignores non-left/control targets', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    const viewport = el.querySelector<HTMLElement>('.diagram-viewer-viewport')!;
    viewport.setPointerCapture = vi.fn();
    viewport.releasePointerCapture = vi.fn();

    el.onPointerDown(pointerEvent('pointerdown', { clientX: 100, clientY: 100, button: 2 }));
    expect(el.isDragging).toBe(false);

    el.translateX = 5;
    el.translateY = 7;
    el.onPointerDown(pointerEvent('pointerdown', { clientX: 100, clientY: 100 }));
    expect(el.isDragging).toBe(true);
    expect(viewport.classList.contains('is-dragging')).toBe(true);

    el.onPointerMove(pointerEvent('pointermove', { clientX: 150, clientY: 80 }));
    expect(el.translateX).toBe(55);
    expect(el.translateY).toBe(-13);

    el.onPointerUp(pointerEvent('pointerup', { clientX: 150, clientY: 80 }));
    expect(el.isDragging).toBe(false);
    expect(viewport.classList.contains('is-dragging')).toBe(false);
    expect(viewport.releasePointerCapture).toHaveBeenCalled();

    const controls = document.createElement('div');
    controls.className = 'diagram-viewer-controls';
    const target = document.createElement('button');
    controls.appendChild(target);
    const event = pointerEvent('pointerdown', { clientX: 10, clientY: 10 });
    Object.defineProperty(event, 'target', { value: target, configurable: true });
    el.onPointerDown(event);
    expect(el.isDragging).toBe(false);
  });

  it('handles two-finger pinch zoom and clears pinch state on pointer up', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    const viewport = el.querySelector<HTMLElement>('.diagram-viewer-viewport')!;
    viewport.setPointerCapture = vi.fn();
    viewport.releasePointerCapture = vi.fn();
    setRect(viewport, 10, 20, 500, 400);

    el.onPointerDown(pointerEvent('pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 110, clientY: 120 }));
    const second = pointerEvent('pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 310, clientY: 120 });
    el.onPointerDown(second);
    expect(el.isDragging).toBe(false);
    expect(viewport.classList.contains('is-pinching')).toBe(true);
    expect(second.defaultPrevented).toBe(true);

    el.onPointerMove(pointerEvent('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 410, clientY: 120 }));
    expect(el.scale).toBeCloseTo(1.5);
    expect(el.translateX).toBeCloseTo(-50);
    expect(el.translateY).toBeCloseTo(-50);

    el.onPointerUp(pointerEvent('pointerup', { pointerId: 1, pointerType: 'touch' }));
    expect(viewport.classList.contains('is-pinching')).toBe(false);
    el.onPointerUp(pointerEvent('pointerup', { pointerId: 2, pointerType: 'touch' }));
    expect(viewport.classList.contains('is-pinching')).toBe(false);
  });

  it('zooms with ctrl+wheel around cursor and pans with normal wheel', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    const viewport = el.querySelector<HTMLElement>('.diagram-viewer-viewport')!;
    setRect(viewport, 10, 20, 500, 400);

    const zoomEvent = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      deltaY: -100,
      clientX: 110,
      clientY: 70
    });
    el.onWheel(zoomEvent);
    expect(zoomEvent.defaultPrevented).toBe(true);
    expect(el.scale).toBeCloseTo(1.08);
    expect(el.translateX).toBeCloseTo(-8);
    expect(el.translateY).toBeCloseTo(-4);

    const smoothEvent = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
      deltaY: -2,
      clientX: 60,
      clientY: 70
    });
    const before = el.scale;
    el.onWheel(smoothEvent);
    expect(el.scale).toBeCloseTo(before * 1.06);

    const panEvent = new WheelEvent('wheel', {
      bubbles: true,
      cancelable: true,
      deltaX: 10,
      deltaY: 25
    });
    const tx = el.translateX;
    const ty = el.translateY;
    el.onWheel(panEvent);
    expect(el.translateX).toBeCloseTo(tx - 10);
    expect(el.translateY).toBeCloseTo(ty - 25);
    expect(panEvent.defaultPrevented).toBe(true);
  });

  it('fits on double click outside controls and ignores double clicks in controls', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    const fit = vi.spyOn(el, 'fitToScreen').mockImplementation(() => {});

    const viewport = el.querySelector<HTMLElement>('.diagram-viewer-viewport')!;
    viewport.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(fit).toHaveBeenCalledTimes(1);

    const controls = document.createElement('div');
    controls.className = 'diagram-viewer-controls';
    el.appendChild(controls);
    controls.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(fit).toHaveBeenCalledTimes(1);
  });

  it('renders zoom controls and wires their buttons', async () => {
    const el = createElement();
    el.code = '@startuml\nA->B\n@enduml';
    renderDiagramsMock.mockImplementation(async (container) => appendSvg(container, 400, 200));
    document.body.appendChild(el);
    await settle(el);
    const viewport = el.querySelector<HTMLElement>('.diagram-viewer-viewport')!;
    setClientSize(viewport, 1000, 500);

    el.querySelector<HTMLButtonElement>('button[aria-label="Zoom in"]')!.click();
    expect(el.scale).toBeCloseTo(1.15);
    el.querySelector<HTMLButtonElement>('button[aria-label="Zoom out"]')!.click();
    expect(el.scale).toBeCloseTo(1);
    el.scale = 2;
    el.querySelector<HTMLButtonElement>('button[aria-label="Actual size (1:1)"]')!.click();
    expect(el.scale).toBe(1);
    el.scale = 2;
    el.querySelector<HTMLButtonElement>('button[aria-label="Fit to screen"]')!.click();
    expect(el.scale).toBeCloseTo(1.5);
  });

  it('hides floating controls when requested and emits zoom changes', async () => {
    const el = createElement();
    el.code = '@startuml\nA->B\n@enduml';
    el.hideFloatingControls = true;
    renderDiagramsMock.mockImplementation(async (container) => appendSvg(container));
    const zoomEvents: number[] = [];
    el.addEventListener('zoom-change', (e) => zoomEvents.push((e as CustomEvent).detail.percent));
    document.body.appendChild(el);
    await settle(el);
    expect(el.querySelector('.diagram-viewer-controls')).toBeNull();

    el.scale = 1.25;
    await el.updateComplete;
    expect(zoomEvents).toContain(125);
  });

  it('reacts to code/theme changes and PlantUML include file updates only', async () => {
    const el = createElement();
    el.code = '@startuml\nA->B\n@enduml';
    renderDiagramsMock.mockImplementation(async (container) => appendSvg(container));
    document.body.appendChild(el);
    await settle(el);
    const renderSpy = vi.spyOn(el, 'renderDiagram');

    el.theme = 'dark';
    await el.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(1);

    el.files = [] as WorkspaceFile[];
    await el.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(1);

    el.code = '!include ./shared.puml\nA->B';
    await el.updateComplete;
    renderSpy.mockClear();
    el.files = [{ projectKey: 'p', path: 'shared.puml', content: 'A->B', type: 'file' }];
    await el.updateComplete;
    expect(renderSpy).toHaveBeenCalledTimes(1);

    el.type = 'mermaid';
    await el.updateComplete;
    renderSpy.mockClear();
    el.files = [];
    await el.updateComplete;
    expect(renderSpy).not.toHaveBeenCalled();
  });

  it('re-renders when relevant settings change and cleans up subscriptions', async () => {
    const el = createElement();
    el.type = 'mermaid';
    el.code = 'graph TD\nA-->B';
    renderDiagramsMock.mockImplementation(async (container) => appendSvg(container));
    document.body.appendChild(el);
    await settle(el);
    const renderSpy = vi.spyOn(el, 'renderDiagram');

    settingsService.mermaidLightTheme$.next('forest');
    expect(renderSpy).toHaveBeenCalledTimes(1);
    settingsService.plantumlMaxSvgSize$.next(1024);
    expect(renderSpy).toHaveBeenCalledTimes(1);
    settingsService.mermaidFit$.next('stretch');
    expect(renderSpy).toHaveBeenCalledTimes(2);

    el.type = 'plantuml';
    el.code = '@startuml\nA->B\n@enduml';
    await el.updateComplete;
    await settle(el);
    renderSpy.mockClear();
    settingsService.mermaidLightTheme$.next('neutral');
    expect(renderSpy).not.toHaveBeenCalled();
    settingsService.plantumlMaxSvgSize$.next(2048);
    expect(renderSpy).toHaveBeenCalledTimes(1);

    el.remove();
    renderSpy.mockClear();
    settingsService.plantumlMaxSvgSize$.next(4096);
    expect(renderSpy).not.toHaveBeenCalled();
  });

  it('returns the SVG from paper or canvas fallback', async () => {
    const el = createElement();
    document.body.appendChild(el);
    await el.updateComplete;
    const canvas = el.querySelector<HTMLElement>('.diagram-viewer-canvas')!;
    expect(el.getSVGElement()).toBeNull();
    const svg = makeSvg();
    canvas.appendChild(svg);
    expect(el.getSVGElement()).toBe(svg);
    const paper = document.createElement('div');
    paper.className = 'diagram-viewer-paper';
    const paperSvg = makeSvg();
    paper.appendChild(paperSvg);
    canvas.appendChild(paper);
    expect(el.getSVGElement()).toBe(paperSvg);
  });
});
