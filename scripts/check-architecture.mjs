/**
 * Enforces runtime and 3-layer + capability dependency boundaries.
 *
 * Layer 1 — Domain:
 * - packages/core: pure domain logic, types, parsers, starter data; may only import core.
 *
 * Layer 2 — Application:
 * - packages/state: state, routing, commands, settings, storage/platform; may import core, state.
 *
 * Layer 3 — Presentation (shared across apps):
 * - packages/ui: shared UI kit, styles, icons, public assets; may import core, state, ui.
 * - packages/preview: preview viewers & rendering/export; may import core, state, ui, preview.
 *
 * Shells:
 * - apps/web: browser & desktop app shell (incl. editor/ and shell/); may import packages/*.
 * - apps/vscode/src/webview: VS Code preview webview; may import core, state, ui, preview.
 * - apps/vscode/src/host: Node + vscode only; must not import packages/*, app, or webview/.
 *
 * Runtime boundaries:
 * - Browser/shared code must not import vscode or Node builtins.
 * - core and state layers must not import lit or @lit/*.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const IMPORT_RE =
  /(?:^|[\r\n;])[ \t]*(?:import|export)\s+(?:type\s+)?(?:(?:[^{;'"\r\n]+|\{[^}]*\})\s+from\s+)?['"]([^'"]+)['"]/gm;
const DYNAMIC_IMPORT_RE = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
const NODE_BUILTIN_RE =
  /^(?:node:|fs$|path$|crypto$|url$|os$|util$|events$|stream$|buffer$|child_process$|worker_threads$|module$|http$|https$|zlib$)/;

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'target' || entry.name === 'public') continue;
      out.push(...walk(full));
    } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function toPosix(filePath) {
  return filePath.split(path.sep).join('/');
}

function boundaryFor(rel) {
  if (rel.startsWith('apps/vscode/src/host/')) return 'host';
  if (rel.startsWith('apps/vscode/src/webview/')) return 'webview';
  if (rel.startsWith('packages/core/')) return 'core';
  if (rel.startsWith('packages/state/')) return 'state';
  if (rel.startsWith('packages/ui/')) return 'ui';
  if (rel.startsWith('packages/preview/')) return 'preview';
  if (rel.startsWith('apps/web/src/')) return 'app';
  return undefined;
}

function classifyRelative(relTarget) {
  const found = boundaryFor(relTarget);
  if (found) return found;
  if (relTarget.startsWith('packages/')) return 'shared';
  return undefined;
}

const ALLOWED_DEPS = {
  core: new Set(['core']),
  state: new Set(['core', 'state']),
  ui: new Set(['core', 'state', 'ui']),
  preview: new Set(['core', 'state', 'ui', 'preview']),
  webview: new Set(['core', 'state', 'ui', 'preview', 'webview']),
  app: new Set(['core', 'state', 'ui', 'preview', 'app']),
};

function classifyTarget(filePath, specifier) {
  if (specifier.startsWith('vscode')) return 'vscode';
  if (NODE_BUILTIN_RE.test(specifier)) return 'node';
  if (!specifier.startsWith('.')) return undefined;
  const resolved = path.resolve(path.dirname(filePath), specifier);
  const rel = toPosix(path.relative(repoRoot, resolved));
  return classifyRelative(rel);
}

function lineNumberAt(content, index) {
  return content.slice(0, index).split(/\r?\n/).length;
}

const violations = [];

const sourceRoots = [
  path.join(repoRoot, 'packages'),
  path.join(repoRoot, 'apps', 'web', 'src'),
  path.join(repoRoot, 'apps', 'vscode', 'src')
];

for (const file of sourceRoots.flatMap((rootDir) => walk(rootDir))) {
  const relFile = toPosix(path.relative(repoRoot, file));
  const boundary = boundaryFor(relFile);
  if (!boundary) continue;
  const content = fs.readFileSync(file, 'utf8');
  const specifiers = [];

  for (const regex of [IMPORT_RE, DYNAMIC_IMPORT_RE]) {
    regex.lastIndex = 0;
    for (const match of content.matchAll(regex)) {
      if (match[1]) {
        specifiers.push({ specifier: match[1], index: match.index ?? 0 });
      }
    }
  }

  for (const { specifier, index } of specifiers) {
    const location = `${relFile}:${lineNumberAt(content, index)}`;
    const target = classifyTarget(file, specifier);

    if (target === 'node' || target === 'vscode') {
      if (boundary !== 'host') {
        violations.push(`${location}: ${boundary} layer must not import ${target} (${specifier})`);
      }
      continue;
    }

    if (boundary === 'host') {
      if (target === 'webview') {
        violations.push(`${location}: host/ must not import webview/ (${specifier})`);
      } else if (target && target !== 'host') {
        violations.push(`${location}: host/ must not import shared browser packages (${specifier})`);
      }
      continue;
    }

    if ((boundary === 'core' || boundary === 'state') && (specifier === 'lit' || specifier.startsWith('lit/') || specifier.startsWith('@lit/'))) {
      violations.push(`${location}: ${boundary} layer must not import UI library (${specifier})`);
      continue;
    }

    const allowed = ALLOWED_DEPS[boundary];
    if (allowed && target && !allowed.has(target)) {
      violations.push(`${location}: ${boundary} package must not depend on ${target} (${specifier})`);
    }
  }
}

if (violations.length > 0) {
  console.error('Architecture boundary violations:\n' + violations.join('\n'));
  process.exit(1);
}

console.log('Architecture boundary check passed (3-layer + runtime boundaries).');
