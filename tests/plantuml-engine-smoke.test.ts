import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { parseAndSanitizeSvg, sanitizeSvgString } from '../packages/ui/src/rendering/svg-sanitizer';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

interface PlantUmlModule {
  renderToString: (
    lines: string[],
    onSuccess: (svg: string) => void,
    onError: (message: string) => void,
    options?: { dark?: boolean; maxSvgSize?: number }
  ) => void;
}

describe('PlantUML engine smoke (pure-JS Graphviz + sanitizer)', () => {
  it('renders offline with no WebAssembly, enforces maxSvgSize, and produces sanitized SVG', async () => {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', {
      url: 'https://example.test/',
      runScripts: 'outside-only',
    });
    const { window } = dom;
    const document = window.document;

    const origCreateElement = document.createElement.bind(document);
    (document as unknown as { createElement: typeof document.createElement }).createElement = ((
      tag: string,
      options?: ElementCreationOptions
    ) => {
      const el = origCreateElement(tag, options);
      if (tag.toLowerCase() === 'canvas') {
        (el as unknown as { getContext: () => unknown }).getContext = () => ({
          font: '',
          measureText: (txt: string) => ({ width: String(txt).length * 7 }),
        });
      }
      return el;
    }) as typeof document.createElement;

    const origCreateElementNS = document.createElementNS.bind(document);
    (document as unknown as { createElementNS: typeof document.createElementNS }).createElementNS = ((
      ns: string | null,
      tag: string
    ) => {
      const el = origCreateElementNS(ns, tag);
      const svgEl = el as unknown as {
        getBBox?: () => { x: number; y: number; width: number; height: number };
      };
      if (!svgEl.getBBox) {
        svgEl.getBBox = () => ({
          x: 0,
          y: 0,
          width: (el.textContent ?? '').length * 7,
          height: 14,
        });
      }
      return el;
    }) as typeof document.createElementNS;

    // jsdom's XMLSerializer duplicates `xmlns` on SVG roots that also have the
    // attribute explicitly set; real browsers do not. Normalize it so PlantUML's
    // own serializer output remains valid XML for DOMParser.
    const origSerialize = window.XMLSerializer.prototype.serializeToString;
    window.XMLSerializer.prototype.serializeToString = function serialize(node: Node): string {
      return origSerialize
        .call(this, node)
        .replace(
          /(<svg\b[^>]*?)\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"\s+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g,
          '$1 xmlns="http://www.w3.org/2000/svg"'
        );
    };

    // Execute only the vendor classic scripts (Graphviz wasm2js + theme/icon packs).
    for (const file of ['viz-global-nowasm.js', 'themes.js', 'openiconic.js', 'emoji.js']) {
      window.eval(
        fs.readFileSync(path.join(repoRoot, 'packages', 'assets', 'public', 'vendor', 'plantuml', file), 'utf8')
      );
    }

    const targetGlobal = globalThis as unknown as Record<string, unknown>;
    const previous = new Map<string, unknown>();
    const setGlobal = (name: string, value: unknown): void => {
      if (!previous.has(name)) previous.set(name, targetGlobal[name]);
      targetGlobal[name] = value;
    };
    setGlobal('window', window);
    setGlobal('document', document);
    setGlobal('XMLSerializer', window.XMLSerializer);
    setGlobal('DOMParser', window.DOMParser);
    setGlobal('Viz', window.Viz);
    setGlobal('PLANTUML_VIZ', window.Viz);
    setGlobal('PLANTUML_THEMES', window.PLANTUML_THEMES);
    setGlobal('PLANTUML_OPENICONIC', window.PLANTUML_OPENICONIC);
    setGlobal('PLANTUML_EMOJI', window.PLANTUML_EMOJI);
    setGlobal('PLANTUML_STDLIB_LOADER', (url: string, _ok: () => void, err: (m: string) => void) => {
      err(`Offline stdlib pack is not bundled: ${url}`);
      return true;
    });
    setGlobal('fetch', () => {
      throw new Error('Unexpected fetch() during offline PlantUML smoke test');
    });

    try {
      const moduleUrl = `${pathToFileURL(
        path.join(repoRoot, 'packages', 'assets', 'public', 'vendor', 'plantuml', 'plantuml.js')
      ).href}?smoke=${Date.now()}`;
      const puml = (await import(/* @vite-ignore */ moduleUrl)) as PlantUmlModule;
      const source = [
        '@startuml',
        'actor User',
        'participant Spectre',
        'User -> Spectre : Render offline',
        '@enduml',
      ];
      const svg = await new Promise<string>((resolve, reject) => {
        puml.renderToString(source, resolve, (message) => reject(new Error(message)), {
          dark: false,
          maxSvgSize: 8192,
        });
      });

      expect(svg).toContain('<svg');
      expect(svg).toContain('Spectre');
      expect(svg).not.toContain('Syntax Error');

      const sanitized = parseAndSanitizeSvg(svg, document, { maxDimension: 8192 });
      expect(sanitized.tagName.toLowerCase()).toBe('svg');
      expect(sanitized.textContent).toContain('Spectre');
      expect(sanitized.querySelector('script')).toBeNull();
      expect(sanitized.querySelector('foreignObject')).toBeNull();
      expect(sanitizeSvgString(svg, document, { maxDimension: 8192 })).toContain('<svg');

      await expect(
        new Promise<string>((resolve, reject) => {
          puml.renderToString(source, resolve, (message) => reject(new Error(message)), {
            dark: false,
            maxSvgSize: 10,
          });
        })
      ).rejects.toThrow(/max 10|maximum allowed size|too large/i);
    } finally {
      for (const [name, value] of previous) {
        if (value === undefined) {
          delete targetGlobal[name];
        } else {
          targetGlobal[name] = value;
        }
      }
      dom.window.close();
    }
  }, 30_000);
});
