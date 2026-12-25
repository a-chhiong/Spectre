#!/usr/bin/env node
/**
 * Copies the installed @plantuml/core browser runtime files into packages/assets/public/vendor/plantuml/
 * and generates the Wasm-free Graphviz runtime (viz-global-nowasm.js) with Binaryen wasm2js.
 * Run with: npm run sync:plantuml
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { ensureVizGlobalNoWasm } from '../scripts/build-viz-nowasm.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(repoRoot, 'package.json'));

const pkgJsonPath = require.resolve('@plantuml/core/package.json');
const pkgDir = path.dirname(pkgJsonPath);
const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

const files = ['plantuml.js', 'themes.js', 'openiconic.js', 'emoji.js', 'LICENSE'];
const destination = path.join(repoRoot, 'packages', 'assets', 'public', 'vendor', 'plantuml');
fs.mkdirSync(destination, { recursive: true });

for (const file of files) {
  const sourcePath = path.join(pkgDir, file);
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Missing @plantuml/core file: ${file}`);
  }
  fs.copyFileSync(sourcePath, path.join(destination, file));
  console.log(`copied ${file} (${(fs.statSync(sourcePath).size / 1024).toFixed(1)} KB)`);
}

// Replace the raw Wasm Viz.js bundle with the deterministic pure-JS wasm2js build.
const nowasmPath = ensureVizGlobalNoWasm(repoRoot);
const nowasmDest = path.join(destination, 'viz-global-nowasm.js');
fs.copyFileSync(nowasmPath, nowasmDest);
fs.rmSync(path.join(destination, 'viz-global.js'), { force: true });
console.log(
  `generated viz-global-nowasm.js (${(fs.statSync(nowasmDest).size / 1024).toFixed(1)} KB)`
);

console.log(`Synced @plantuml/core ${pkg.version} to packages/assets/public/vendor/plantuml/`);
