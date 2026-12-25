/**
 * Enforces runtime and 3-layer dependency boundaries.
 *
 * Browser/shared layers:
 * - packages/core: pure domain layer; may only import packages/core.
 * - packages/workspace: application layer; may import core/workspace only.
 * - packages/ui + packages/shell: presentation layer; may import core/workspace/ui.
 * - apps/web, apps/desktop: browser shells; may import packages/*.
 * - apps/vscode/src/webview: VS Code webview shell; may import packages/*.
 *
 * Runtime boundaries:
 * - Browser/shared code must not import vscode or Node builtins.
 * - apps/vscode/src/host may use Node + vscode, but must not import shared
 *   browser packages or apps/vscode/src/webview.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const IMPORT_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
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
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'target') continue;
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
  if (rel.startsWith('packages/workspace/')) return 'workspace';
  if (rel.startsWith('packages/ui/') || rel.startsWith('packages/shell/')) return 'ui';
  if (rel.startsWith('apps/web/src/') || rel.startsWith('apps/desktop/src/')) return 'app';
  return undefined;
}

function classifyRelative(relTarget) {
  if (relTarget.startsWith('apps/vscode/src/host/')) return 'host';
  if (relTarget.startsWith('apps/vscode/src/webview/')) return 'webview';
  if (relTarget.startsWith('packages/core/')) return 'core';
  if (relTarget.startsWith('packages/workspace/')) return 'workspace';
  if (relTarget.startsWith('packages/ui/') || relTarget.startsWith('packages/shell/')) return 'ui';
  if (relTarget.startsWith('apps/web/src/') || relTarget.startsWith('apps/desktop/src/')) return 'app';
  if (relTarget.startsWith('packages/')) return 'shared';
  return undefined;
}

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
  path.join(repoRoot, 'apps', 'desktop', 'src'),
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
      }
      if (target === 'core' || target === 'workspace' || target === 'ui' || target === 'app' || target === 'shared') {
        violations.push(`${location}: host/ must not import shared browser packages (${specifier})`);
      }
      continue;
    }

    if (boundary === 'core') {
      if (target && target !== 'core') {
        violations.push(`${location}: core layer must not depend on ${target} (${specifier})`);
      }
    } else if (boundary === 'workspace') {
      if (target && target !== 'core' && target !== 'workspace') {
        violations.push(`${location}: workspace layer must not depend on ${target} (${specifier})`);
      }
    } else if (boundary === 'ui') {
      if (target && target !== 'core' && target !== 'workspace' && target !== 'ui') {
        violations.push(`${location}: presentation layer must not depend on ${target} (${specifier})`);
      }
    } else if (boundary === 'webview') {
      if (target === 'host') {
        violations.push(`${location}: webview/ must not import host/ (${specifier})`);
      }
    } else if (boundary === 'app') {
      if (target === 'host' || target === 'webview') {
        violations.push(`${location}: app shell must not import runtime-specific host/webview modules (${specifier})`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error('Architecture boundary violations:\n' + violations.join('\n'));
  process.exit(1);
}

console.log('Architecture boundary check passed (3-layer + runtime boundaries).');
