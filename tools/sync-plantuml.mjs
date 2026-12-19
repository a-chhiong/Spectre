#!/usr/bin/env node
/**
 * Copies the installed @plantuml/core browser runtime files into public/vendor/plantuml/.
 * Run with: npm run sync:plantuml
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(repoRoot, 'package.json'));

const pkgJsonPath = require.resolve('@plantuml/core/package.json');
const pkgDir = path.dirname(pkgJsonPath);
const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

const files = ['plantuml.js', 'viz-global.js', 'themes.js', 'openiconic.js', 'emoji.js', 'LICENSE'];
const destination = path.join(repoRoot, 'public', 'vendor', 'plantuml');
fs.mkdirSync(destination, { recursive: true });

for (const file of files) {
  const sourcePath = path.join(pkgDir, file);
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Missing @plantuml/core file: ${file}`);
  }
  fs.copyFileSync(sourcePath, path.join(destination, file));
  console.log(`copied ${file} (${(fs.statSync(sourcePath).size / 1024).toFixed(1)} KB)`);
}

console.log(`Synced @plantuml/core ${pkg.version} to public/vendor/plantuml/`);
