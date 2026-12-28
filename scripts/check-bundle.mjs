/**
 * Post-build Strict-CSP, sanitization, and bundle-size verification gate.
 *
 * Adapted from MarkdownPreviewKit's `scripts/check-bundle.mjs` for Spectre's
 * Vite web app (`apps/web/dist/`) and VS Code extension (`apps/vscode/dist/`) layouts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIB = 1024 * 1024;
const KIB = 1024;

export const MAX_SIZES = {
  webIndexHtml: 64 * KIB,
  webMainJs: 4 * MIB,
  webAnyAssetJs: 24 * MIB,
  webCss: 1 * MIB,
  plantumlJs: 6 * MIB,
  vizGlobalNoWasmJs: 6 * MIB,
  emojiJs: 4 * MIB,
  themesJs: 1 * MIB,
  openiconicJs: 256 * KIB,
  vsixExtensionJs: 512 * KIB,
  vsixMainJs: 4 * MIB,
  vsixAnyChunkJs: 24 * MIB,
  vsixCss: 1 * MIB,
};

const FORBIDDEN_RUNTIME_PATTERNS = [
  {
    name: 'WebAssembly execution API',
    regex:
      /\bWebAssembly\s*\.\s*(instantiate|instantiateStreaming|compile|compileStreaming|Module|Instance|validate)\b/,
  },
  { name: 'eval() call', regex: /\beval\s*\(/ },
  { name: 'new Function() constructor', regex: /\bnew\s+Function\s*\(/ },
  {
    name: 'embedded .wasm payload',
    regex:
      /data:application\/wasm|data:application\/octet-stream;base64,[A-Za-z0-9+/=]{100,}|plantuml\.wasm\b/,
  },
];

const FORBIDDEN_EXTERNAL_CDN_RULE = {
  name: 'external CDN URL',
  regex: /https?:\/\/(unpkg\.com|cdn\.jsdelivr\.net|plantuml\.github\.io)/,
};

// The pure-JS PlantUML runtime must not even mention WebAssembly, ship an
// embedded Wasm/base64 payload, or reference an external diagram CDN.
const FORBIDDEN_PLANTUML_RUNTIME_PATTERNS = [
  { name: 'WebAssembly reference', regex: /\bWebAssembly\b/ },
  ...FORBIDDEN_RUNTIME_PATTERNS.filter((rule) => rule.name !== 'WebAssembly execution API'),
  FORBIDDEN_EXTERNAL_CDN_RULE,
];

const FORBIDDEN_AUTHORED_PREVIEW_PATTERNS = [
  { name: 'innerHTML sink', regex: /\.innerHTML\s*=/ },
  { name: 'outerHTML sink', regex: /\.outerHTML\s*=/ },
  { name: 'insertAdjacentHTML sink', regex: /\.insertAdjacentHTML\s*\(/ },
  { name: 'document.write sink', regex: /\bdocument\.write(?:ln)?\s*\(/ },
  { name: 'dynamic code execution', regex: /\b(eval\s*\(|new\s+Function\s*\()/ },
];

// Export deliberately supports a pinned jsDelivr CDN mode, but the preview
// runtime itself must stay offline.
const FORBIDDEN_DIAGRAM_CDN_RULE = {
  name: 'external CDN URL in preview runtime',
  regex: /https?:\/\/(unpkg\.com|plantuml\.github\.io)/,
};

const FORBIDDEN_AUTHORED_NO_NETWORK_PATTERNS = [
  { name: 'network call in preview source', regex: /\b(fetch\s*\(|new\s+XMLHttpRequest\b)/ },
];

// The only authored runtime network call is the opt-in release-notice check
// against GitHub Releases (public metadata, 12h throttle in update-service).
// Preview rendering/diagram sources remain fully offline.
const ALLOWED_NETWORK_SOURCE_FILES = [path.join('packages', 'state', 'update-service.ts')];

// Swagger UI's third-party webpack bundle contains a fallback `new Function`
// behind `typeof globalThis`, but it is not part of the diagram/Markdown
// preview runtime. It is explicitly exempted from the runtime scan.
const THIRD_PARTY_EXEMPT_FILES = [/^swagger-ui-bundle-.*\.js$/];

function isExempt(filePath) {
  const base = path.basename(filePath);
  return THIRD_PARTY_EXEMPT_FILES.some((pattern) => pattern.test(base));
}

function assertFileWithinLimit(filePath, maxBytes) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing built artifact: ${filePath}`);
  }
  const size = fs.statSync(filePath).size;
  if (size === 0) {
    throw new Error(`Built artifact is empty: ${filePath}`);
  }
  if (size > maxBytes) {
    throw new Error(
      `Bundle size ceiling exceeded for ${path.basename(filePath)}: ${size} bytes > ${maxBytes} bytes`
    );
  }
  return size;
}

function assertAbsent(filePath, reason) {
  if (fs.existsSync(filePath)) {
    throw new Error(`Forbidden build artifact present (${reason}): ${filePath}`);
  }
}

function findFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findFiles(full, predicate, out);
    } else if (predicate(full)) {
      out.push(full);
    }
  }
  return out;
}

function scanFile(filePath, rules) {
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rule of rules) {
    if (rule.regex.test(content)) {
      throw new Error(
        `Security gate failed: ${filePath} matched forbidden pattern (${rule.name})`
      );
    }
  }
}

function assertNoWasmArtifacts(rootDir) {
  const wasmFiles = findFiles(rootDir, (file) => /\.wasm$/i.test(file));
  if (wasmFiles.length > 0) {
    throw new Error(
      `Forbidden WebAssembly artifact(s) found in ${rootDir}: ${wasmFiles.join(', ')}`
    );
  }
}

function checkPlantUmlVendor(vendorDir) {
  assertAbsent(
    path.join(vendorDir, 'viz-global.js'),
    'raw Wasm Viz.js bundle should be replaced by viz-global-nowasm.js'
  );
  const expected = {
    'plantuml.js': MAX_SIZES.plantumlJs,
    'viz-global-nowasm.js': MAX_SIZES.vizGlobalNoWasmJs,
    'emoji.js': MAX_SIZES.emojiJs,
    'themes.js': MAX_SIZES.themesJs,
    'openiconic.js': MAX_SIZES.openiconicJs,
  };
  const sizes = {};
  for (const [name, limit] of Object.entries(expected)) {
    sizes[name] = assertFileWithinLimit(path.join(vendorDir, name), limit);
  }
  for (const entry of fs.readdirSync(vendorDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.js')) {
      scanFile(path.join(vendorDir, entry.name), FORBIDDEN_PLANTUML_RUNTIME_PATTERNS);
    }
  }
  return sizes;
}

function findFirstMatch(files, pattern) {
  return files.find((file) => pattern.test(path.basename(file)));
}

function checkAuthoredPreviewSources(repoRoot) {
  const requiredModules = [
    'packages/preview/rendering/diagram-processor.js',
    'packages/preview/rendering/svg-sanitizer.ts',
    'packages/core/shared/css-safety.ts',
    'packages/state/remote-image-fetcher.ts',
    'packages/ui/dom-safe.ts',
  ];
  for (const rel of requiredModules) {
    const filePath = path.join(repoRoot, rel);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing authored preview module: ${filePath}`);
    }
  }

  const publicDir = path.join(repoRoot, 'packages', 'ui', 'public') + path.sep;
  const isAuthoredSource = (file) =>
    !file.startsWith(publicDir) &&
    /\.(?:ts|tsx|js|jsx|mjs)$/.test(file) &&
    !file.endsWith('.d.ts');
  const packageSourceDirs = ['core', 'state', 'ui', 'preview']
    .map((name) => path.join(repoRoot, 'packages', name))
    .filter((dir) => fs.existsSync(dir));
  const authoredFiles = [
    ...packageSourceDirs.flatMap((dir) => findFiles(dir, isAuthoredSource)),
    ...findFiles(path.join(repoRoot, 'apps', 'web', 'src'), isAuthoredSource),
    ...findFiles(path.join(repoRoot, 'apps', 'vscode', 'src', 'webview'), isAuthoredSource),
  ];
  for (const filePath of authoredFiles) {
    scanFile(filePath, FORBIDDEN_AUTHORED_PREVIEW_PATTERNS);
    // Browser source stays free of direct fetch()/XMLHttpRequest calls; export
    // embedding goes through the guarded remote-image-fetcher's fetchImpl hook.
    // update-service.ts is the sole allowlisted release-notice caller.
    if (!ALLOWED_NETWORK_SOURCE_FILES.some((allowed) => filePath.endsWith(allowed))) {
      scanFile(filePath, FORBIDDEN_AUTHORED_NO_NETWORK_PATTERNS);
    }
    // Export file-exporter.js deliberately supports pinned jsDelivr/Google
    // Fonts CDN export mode; diagrams and other preview modules stay offline.
    if (!filePath.endsWith(path.join('rendering', 'file-exporter.js'))) {
      scanFile(filePath, [FORBIDDEN_DIAGRAM_CDN_RULE]);
    }
  }

  for (const [rel, label] of [
    ['apps/vscode/src/host/html.ts', 'VS Code webview HTML'],
    ['apps/desktop/tauri.conf.json', 'Tauri CSP configuration'],
  ]) {
    const filePath = path.join(repoRoot, rel);
    const content = fs.readFileSync(filePath, 'utf8');
    if (/unsafe-eval|wasm-unsafe-eval/.test(content)) {
      throw new Error(
        `CSP gate failed: ${label} (${rel}) must not allow 'unsafe-eval' or 'wasm-unsafe-eval'.`
      );
    }
  }
}

function scanBuiltJsFiles(files, rules) {
  for (const filePath of files) {
    if (isExempt(filePath)) continue;
    scanFile(filePath, rules);
  }
}

/**
 * Validates the Vite web app output in `dist/`.
 * @param {string} distDir
 * @param {string} repoRoot
 */
export function checkWebDist(distDir, repoRoot = path.dirname(distDir)) {
  if (!fs.existsSync(distDir)) {
    throw new Error(`Missing web build directory: ${distDir}`);
  }
  assertNoWasmArtifacts(distDir);

  const sizes = {};
  sizes.indexHtml = assertFileWithinLimit(
    path.join(distDir, 'index.html'),
    MAX_SIZES.webIndexHtml
  );

  const assetsDir = path.join(distDir, 'assets');
  const jsAssets = findFiles(assetsDir, (file) => file.endsWith('.js'));
  if (jsAssets.length === 0) {
    throw new Error(`No JS assets found in ${assetsDir}`);
  }
  const mainJs = findFirstMatch(jsAssets, /^index-.*\.js$/);
  if (!mainJs) {
    throw new Error(`Missing main Vite bundle (index-*.js) in ${assetsDir}`);
  }
  sizes.mainJs = assertFileWithinLimit(mainJs, MAX_SIZES.webMainJs);
  for (const file of jsAssets) {
    assertFileWithinLimit(file, MAX_SIZES.webAnyAssetJs);
  }
  const cssFiles = findFiles(assetsDir, (file) => file.endsWith('.css'));
  for (const file of cssFiles) {
    assertFileWithinLimit(file, MAX_SIZES.webCss);
  }

  sizes.vendor = checkPlantUmlVendor(path.join(distDir, 'vendor', 'plantuml'));
  scanBuiltJsFiles(jsAssets, FORBIDDEN_RUNTIME_PATTERNS);
  checkAuthoredPreviewSources(repoRoot);
  return sizes;
}

/**
 * Validates the VS Code extension output in `apps/vscode/dist/`.
 * @param {string} distDir
 * @param {string} repoRoot
 */
export function checkVsixDist(distDir, repoRoot = path.resolve(distDir, '..', '..', '..')) {
  if (!fs.existsSync(distDir)) {
    throw new Error(`Missing VSIX build directory: ${distDir}`);
  }
  assertNoWasmArtifacts(distDir);

  const sizes = {};
  sizes.extensionJs = assertFileWithinLimit(
    path.join(distDir, 'extension.js'),
    MAX_SIZES.vsixExtensionJs
  );
  const webviewDir = path.join(distDir, 'webview');
  sizes.mainJs = assertFileWithinLimit(
    path.join(webviewDir, 'main.js'),
    MAX_SIZES.vsixMainJs
  );
  sizes.mainCss = assertFileWithinLimit(
    path.join(webviewDir, 'main.css'),
    MAX_SIZES.vsixCss
  );

  const webviewJs = findFiles(webviewDir, (file) => file.endsWith('.js'));
  for (const file of webviewJs) {
    assertFileWithinLimit(file, MAX_SIZES.vsixAnyChunkJs);
  }
  sizes.vendor = checkPlantUmlVendor(path.join(webviewDir, 'vendor', 'plantuml'));
  scanBuiltJsFiles(webviewJs, FORBIDDEN_RUNTIME_PATTERNS);
  checkAuthoredPreviewSources(repoRoot);
  return sizes;
}

function formatSizes(sizes) {
  return Object.entries(sizes)
    .map(([key, value]) => {
      if (typeof value === 'object') return `${key}=[${formatSizes(value)}]`;
      return `${key}=${(value / KIB).toFixed(1)} KB`;
    })
    .join(', ');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const targetIndex = process.argv.indexOf('--target');
  const target = targetIndex >= 0 ? process.argv[targetIndex + 1] : 'web';

  if (target === 'vsix') {
    const sizes = checkVsixDist(path.join(repoRoot, 'apps', 'vscode', 'dist'), repoRoot);
    console.log(`VSIX CSP & size check passed: ${formatSizes(sizes)}`);
  } else {
    const sizes = checkWebDist(path.join(repoRoot, 'apps', 'web', 'dist'), repoRoot);
    console.log(`Web CSP & size check passed: ${formatSizes(sizes)}`);
  }
}
