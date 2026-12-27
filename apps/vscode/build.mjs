#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import esbuild from 'esbuild';
import { checkVsixDist } from '../../scripts/check-bundle.mjs';

const extensionRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(extensionRoot, '..', '..');
const distDir = path.join(extensionRoot, 'dist');
const webviewOutDir = path.join(distDir, 'webview');
const isWatch = process.argv.includes('--watch');
const shouldPackage = process.argv.includes('--package');
const require = createRequire(import.meta.url);
const rootRequire = createRequire(path.join(repoRoot, 'package.json'));

function copyDir(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

function copyAssets() {
  const plantumlSrc = path.join(repoRoot, 'packages', 'ui', 'public', 'vendor', 'plantuml');
  const plantumlDest = path.join(webviewOutDir, 'vendor', 'plantuml');
  if (fs.existsSync(plantumlSrc)) {
    copyDir(plantumlSrc, plantumlDest);
  } else {
    console.warn(`[vsix] Warning: PlantUML vendor directory not found at ${plantumlSrc}`);
  }

  const swaggerCssSrc = rootRequire.resolve('swagger-ui-dist/swagger-ui.css');
  const swaggerDestDir = path.join(webviewOutDir, 'vendor', 'swagger');
  fs.mkdirSync(swaggerDestDir, { recursive: true });
  fs.copyFileSync(swaggerCssSrc, path.join(swaggerDestDir, 'swagger-ui.css'));
}

/** Turns `import x from './file.css?raw'` into a default string export. */
const rawImportPlugin = {
  name: 'spectre-raw-imports',
  setup(build) {
    build.onResolve({ filter: /\?raw$/ }, (args) => {
      return {
        path: args.path.replace(/\?raw$/, ''),
        namespace: 'spectre-raw',
        pluginData: { resolveDir: args.resolveDir }
      };
    });
    build.onLoad({ filter: /.*/, namespace: 'spectre-raw' }, async (args) => {
      const resolveDir = args.pluginData?.resolveDir || repoRoot;
      const resolved = await build.resolve(args.path, {
        resolveDir,
        kind: 'import-statement'
      });
      if (resolved.errors.length > 0) {
        return { errors: resolved.errors };
      }
      const text = await fs.promises.readFile(resolved.path, 'utf8');
      return {
        contents: `export default ${JSON.stringify(text)};`,
        loader: 'js',
        resolveDir: path.dirname(resolved.path)
      };
    });
  }
};

/**
 * Redirects the shared app's platform/projectManager imports to VS Code
 * webview shims so `packages/` stays untouched.
 */
const hostShimsPlugin = {
  name: 'spectre-vscode-shims',
  setup(build) {
    build.onResolve({ filter: /(?:^|\/)state\/platform(?:\.[cm]?[jt]s)?$/ }, () => ({
      path: path.join(extensionRoot, 'src', 'webview', 'shims', 'platform-shim.ts')
    }));
    build.onResolve({ filter: /(?:^|\/)(?:state\/|\.\.\/)project-manager(?:\.[cm]?[jt]s)?$/ }, () => ({
      path: path.join(extensionRoot, 'src', 'webview', 'shims', 'project-manager-shim.ts')
    }));
  }
};

const hostOptions = {
  entryPoints: [path.join(extensionRoot, 'src', 'host', 'extension.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node18',
  external: ['vscode'],
  outfile: path.join(distDir, 'extension.js'),
  sourcemap: isWatch ? 'inline' : false,
  minify: false,
  logLevel: 'info'
};

const webviewOptions = {
  entryPoints: [path.join(extensionRoot, 'src', 'webview', 'main.ts')],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  splitting: true,
  target: ['es2022'],
  outdir: webviewOutDir,
  entryNames: '[name]',
  chunkNames: 'chunks/[name]-[hash]',
  assetNames: 'assets/[name]-[hash]',
  sourcemap: isWatch ? 'inline' : false,
  minify: !isWatch,
  define: {
    'import.meta.env.BASE_URL': JSON.stringify('/__spectre_assets__/')
  },
  loader: {
    '.woff': 'file',
    '.woff2': 'file',
    '.ttf': 'file',
    '.eot': 'file',
    '.png': 'file',
    '.jpg': 'file',
    '.jpeg': 'file',
    '.gif': 'file',
    '.svg': 'file',
    '.webp': 'file'
  },
  plugins: [rawImportPlugin, hostShimsPlugin],
  logLevel: 'info'
};

function runPackage() {
  const vscePkgPath = require.resolve('@vscode/vsce/package.json');
  const vscePkg = JSON.parse(fs.readFileSync(vscePkgPath, 'utf8'));
  const binField = vscePkg.bin;
  const binRelative = typeof binField === 'string' ? binField : binField?.vsce;
  if (!binRelative) throw new Error('Could not locate @vscode/vsce CLI binary.');
  const vsceBin = path.join(path.dirname(vscePkgPath), binRelative);
  const result = spawnSync(
    process.execPath,
    [vsceBin, 'package', '--no-dependencies', '--allow-missing-repository'],
    { cwd: extensionRoot, stdio: 'inherit' }
  );
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

async function run() {
  const clean = !isWatch;
  if (clean) {
    fs.rmSync(distDir, { recursive: true, force: true });
  }
  fs.mkdirSync(webviewOutDir, { recursive: true });

  if (isWatch) {
    copyAssets();
    const [hostCtx, webviewCtx] = await Promise.all([
      esbuild.context(hostOptions),
      esbuild.context(webviewOptions)
    ]);
    await Promise.all([hostCtx.watch(), webviewCtx.watch()]);
    console.log('[vsix] Watching host + webview bundles...');
    return;
  }

  await Promise.all([esbuild.build(hostOptions), esbuild.build(webviewOptions)]);
  copyAssets();

  const cssPath = path.join(webviewOutDir, 'main.css');
  const jsPath = path.join(webviewOutDir, 'main.js');
  if (!fs.existsSync(jsPath) || !fs.existsSync(cssPath)) {
    throw new Error(
      `Expected webview artifacts missing: main.js=${fs.existsSync(jsPath)}, main.css=${fs.existsSync(cssPath)}`
    );
  }
  console.log(
    `[vsix] Built host and webview (main.js ${(fs.statSync(jsPath).size / 1024).toFixed(1)} KB, main.css ${(fs.statSync(cssPath).size / 1024).toFixed(1)} KB).`
  );

  const sizes = checkVsixDist(distDir, repoRoot);
  console.log(
    `[vsix] CSP & size gate passed (extension.js ${(sizes.extensionJs / 1024).toFixed(1)} KB, main.js ${(sizes.mainJs / 1024).toFixed(1)} KB, main.css ${(sizes.mainCss / 1024).toFixed(1)} KB).`
  );

  if (shouldPackage) {
    runPackage();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
