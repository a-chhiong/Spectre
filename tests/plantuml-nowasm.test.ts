import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nowasmPath = path.join(repoRoot, 'packages', 'assets', 'public', 'vendor', 'plantuml', 'viz-global-nowasm.js');
const rawWasmPath = path.join(repoRoot, 'packages', 'assets', 'public', 'vendor', 'plantuml', 'viz-global.js');

describe('pure-JS Graphviz runtime', () => {
  it('replaces the raw Wasm Viz.js bundle without WebAssembly or dynamic code', () => {
    expect(fs.existsSync(nowasmPath)).toBe(true);
    expect(fs.existsSync(rawWasmPath)).toBe(false);
    const source = fs.readFileSync(nowasmPath, 'utf8');
    expect(source).not.toMatch(/\bWebAssembly\b/);
    expect(source).not.toMatch(/\beval\s*\(|\bnew\s+Function\s*\(/);
    expect(source).not.toMatch(
      /data:application\/(?:wasm|octet-stream);base64,[A-Za-z0-9+/=]{100,}/
    );
  });

  it('is in sync with the installed @plantuml/core viz-global.js', () => {
    const require = createRequire(path.join(repoRoot, 'package.json'));
    const rawPath = require.resolve('@plantuml/core/viz-global.js');
    const raw = fs.readFileSync(rawPath, 'utf8').replace(/\r\n/g, '\n');
    const inputSha = crypto.createHash('sha256').update(raw).digest('hex');
    const source = fs.readFileSync(nowasmPath, 'utf8');
    expect(source).toContain(`from viz-global.js sha256 ${inputSha}`);
  });

  it('renders a Graphviz graph in a context without WebAssembly', async () => {
    const source = fs.readFileSync(nowasmPath, 'utf8');
    const sandbox: Record<string, unknown> = {
      console,
      setTimeout,
      clearTimeout,
      TextDecoder,
      TextEncoder,
      URL,
      atob,
      btoa,
      Promise,
      Date,
      Math,
      JSON,
      Uint8Array,
      Uint16Array,
      Uint32Array,
      Int8Array,
      Int16Array,
      Int32Array,
      Float32Array,
      Float64Array,
      BigInt64Array,
      BigUint64Array,
      DataView,
      ArrayBuffer,
      navigator: { languages: ['en-US'] },
      location: { href: 'https://example.test/' },
      document: { currentScript: null, baseURI: 'https://example.test/' },
    };
    sandbox.globalThis = sandbox;
    sandbox.self = sandbox;
    vm.runInNewContext(source, sandbox, { filename: 'viz-global-nowasm.js' });

    const Viz = sandbox.Viz as {
      instance: () => Promise<{ renderString: (input: string, options?: { format?: string }) => string }>;
    };
    expect(Viz).toBeDefined();
    const viz = await Viz.instance();
    const svg = viz.renderString('digraph G { a -> b }', { format: 'svg' });
    expect(svg).toContain('<svg');
    expect(svg).toContain('a');
    expect(svg).toContain('b');
  }, 20_000);
});
