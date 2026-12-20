/**
 * Enforces runtime-boundary rules for the shared web app and VS Code extension:
 * - src/ is browser-shared code: no vscode, Node builtins, or src-vsix imports.
 * - src-vsix/src/host/ may use Node + vscode APIs, but must not import browser
 *   webview/ or shared src/ modules.
 * - src-vsix/src/webview/ must not import vscode, Node builtins, or host/ modules.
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

function classifyTarget(filePath, specifier) {
  if (specifier.startsWith('vscode')) return 'vscode';
  if (NODE_BUILTIN_RE.test(specifier)) return 'node';
  if (!specifier.startsWith('.')) return undefined;
  const resolved = path.resolve(path.dirname(filePath), specifier);
  const rel = toPosix(path.relative(repoRoot, resolved));
  if (rel.startsWith('src-vsix/src/host/')) return 'host';
  if (rel.startsWith('src-vsix/src/webview/')) return 'webview';
  if (rel.startsWith('src/')) return 'app';
  return undefined;
}

function boundaryFor(filePath) {
  const rel = toPosix(path.relative(repoRoot, filePath));
  if (rel.startsWith('src-vsix/src/host/')) return 'host';
  if (rel.startsWith('src-vsix/src/webview/')) return 'webview';
  if (rel.startsWith('src/')) return 'app';
  return undefined;
}

function lineNumberAt(content, index) {
  return content.slice(0, index).split(/\r?\n/).length;
}

const violations = [];

for (const file of [...walk(path.join(repoRoot, 'src')), ...walk(path.join(repoRoot, 'src-vsix', 'src'))]) {
  const boundary = boundaryFor(file);
  if (!boundary) continue;
  const content = fs.readFileSync(file, 'utf8');
  const relFile = toPosix(path.relative(repoRoot, file));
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

    if (boundary === 'app') {
      if (target === 'vscode') {
        violations.push(`${location}: src/ must not import vscode (${specifier})`);
      }
      if (target === 'node') {
        violations.push(`${location}: src/ must not import Node builtins (${specifier})`);
      }
      if (target === 'host' || target === 'webview') {
        violations.push(`${location}: src/ must not import src-vsix/${target}/ (${specifier})`);
      }
    }

    if (boundary === 'host') {
      if (target === 'webview') {
        violations.push(`${location}: host/ must not import webview/ (${specifier})`);
      }
      if (target === 'app') {
        violations.push(`${location}: host/ must not import browser app src/ modules (${specifier})`);
      }
    }

    if (boundary === 'webview') {
      if (target === 'vscode') {
        violations.push(`${location}: webview/ must not import vscode (${specifier})`);
      }
      if (target === 'node') {
        violations.push(`${location}: webview/ must not import Node builtins (${specifier})`);
      }
      if (target === 'host') {
        violations.push(`${location}: webview/ must not import host/ (${specifier})`);
      }
    }
  }
}

if (violations.length > 0) {
  console.error('Architecture boundary violations:\n' + violations.join('\n'));
  process.exit(1);
}

console.log('Architecture boundary check passed.');
