#!/usr/bin/env node
/**
 * Builds release artifacts locally (no GitHub Actions required):
 *   - portable web bundle ZIP + SHA-256
 *   - VS Code extension VSIX
 *   - Tauri desktop bundles for the current platform
 *   - Windows portable ZIP containing Spectre.exe (Windows only)
 *
 * Output directory: release/v<version>/
 *
 * Usage:
 *   npm run release:local                 # build all artifacts
 *   npm run release:local -- --verify     # run typecheck + tests first
 *   npm run release:local -- --web-only   # only web bundle
 *   npm run release:local -- --vsix-only  # only VSIX
 *   npm run release:local -- --tauri-only # only Tauri bundles
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import JSZip from 'jszip';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const verify = args.has('--verify');
const onlyFlags = ['--web-only', '--vsix-only', '--tauri-only'].filter((f) => args.has(f));
const buildAll = onlyFlags.length === 0;
const buildWeb = buildAll || args.has('--web-only');
const buildVsix = buildAll || args.has('--vsix-only');
const buildTauri = buildAll || args.has('--tauri-only');
const isWindows = process.platform === 'win32';

function fail(message) {
  console.error(`\n[release-local] ERROR: ${message}`);
  process.exit(1);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function run(command, commandArgs, options = {}) {
  const cwd = options.cwd ?? repoRoot;
  const env = { ...process.env, ...(options.env ?? {}) };
  console.log(`\n[release-local] $ ${command} ${commandArgs.join(' ')}`);
  const needsShell = isWindows && /\.(cmd|bat)$/i.test(command);
  const result = spawnSync(command, commandArgs, {
    cwd,
    env,
    stdio: 'inherit',
    shell: needsShell
  });
  if (result.error) fail(`${command} failed to start: ${result.error.message}`);
  if (result.status !== 0) {
    fail(`${command} ${commandArgs.join(' ')} exited with code ${result.status ?? 'unknown'}`);
  }
}

function validateVersions() {
  const pkg = readJson(path.join(repoRoot, 'package.json'));
  const tauri = readJson(path.join(repoRoot, 'apps', 'desktop', 'tauri.conf.json'));
  const vsix = readJson(path.join(repoRoot, 'apps', 'vscode', 'package.json'));
  const cargoToml = fs.readFileSync(path.join(repoRoot, 'apps', 'desktop', 'Cargo.toml'), 'utf8');
  const cargoVersion = /^version\s*=\s*"([^"]+)"/m.exec(cargoToml)?.[1] ?? '';
  const version = String(pkg.version ?? '');
  if (!version) fail('package.json has no version.');
  const mismatches = [];
  if (tauri.version !== version) mismatches.push(`tauri.conf.json=${tauri.version}`);
  if (vsix.version !== version) mismatches.push(`apps/vscode/package.json=${vsix.version}`);
  if (cargoVersion !== version) mismatches.push(`Cargo.toml=${cargoVersion}`);
  if (mismatches.length > 0) {
    fail(`Version mismatch: package.json=${version}, ${mismatches.join(', ')}`);
  }
  return version;
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

async function zipDirectory(sourceDir, outFile) {
  const zip = new JSZip();
  const walk = (dir, prefix = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(full, rel);
      else if (entry.isFile()) zip.file(rel, fs.readFileSync(full));
    }
  };
  walk(sourceDir);
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 }
  });
  fs.writeFileSync(outFile, buffer);
}

function copyArtifact(source, outputDir) {
  if (!fs.existsSync(source)) fail(`Expected artifact not found: ${source}`);
  const dest = path.join(outputDir, path.basename(source));
  fs.copyFileSync(source, dest);
  return dest;
}

async function zipFiles(files, outFile) {
  const zip = new JSZip();
  for (const file of files) {
    if (!fs.existsSync(file.source)) fail(`Expected file not found: ${file.source}`);
    zip.file(file.name, fs.readFileSync(file.source));
  }
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 }
  });
  fs.writeFileSync(outFile, buffer);
}

function findFiles(dir, extensions) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && extensions.some((ext) => entry.name.toLowerCase().endsWith(ext))) {
        out.push(full);
      }
    }
  };
  walk(dir);
  return out.sort();
}

async function main() {
  const version = validateVersions();
  const npmCmd = isWindows ? 'npm.cmd' : 'npm';
  const npxCmd = isWindows ? 'npx.cmd' : 'npx';
  const outputDir = path.join(repoRoot, 'release', `v${version}`);
  fs.mkdirSync(outputDir, { recursive: true });

  console.log(`[release-local] Building Spectre v${version} locally`);
  console.log(`[release-local] Output: ${outputDir}`);

  if (verify) {
    run(npmCmd, ['run', 'typecheck']);
    run(npmCmd, ['test']);
    run(npmCmd, ['--prefix', 'apps/vscode', 'run', 'typecheck']);
    run(npmCmd, ['--prefix', 'apps/vscode', 'test']);
  }

  const produced = [];

  if (buildWeb) {
    console.log('\n[release-local] Building web app…');
    run(npmCmd, ['--prefix', 'apps/web', 'run', 'build'], {
      env: { BASE_URL: './' }
    });
    run(process.execPath, ['scripts/check-bundle.mjs']);
    run(process.execPath, ['scripts/check-architecture.mjs']);
    const webZip = path.join(outputDir, `spectre-web-${version}.zip`);
    await zipDirectory(path.join(repoRoot, 'apps', 'web', 'dist'), webZip);
    const hash = sha256(webZip);
    fs.writeFileSync(`${webZip}.sha256`, `${hash}  ${path.basename(webZip)}\n`);
    produced.push(webZip, `${webZip}.sha256`);
  }

  if (buildVsix) {
    console.log('\n[release-local] Building VS Code extension…');
    run(npmCmd, ['--prefix', 'apps/vscode', 'run', 'package']);
    const vsixPath = path.join(repoRoot, 'apps', 'vscode', `spectre-${version}.vsix`);
    produced.push(copyArtifact(vsixPath, outputDir));
  }

  if (buildTauri) {
    console.log('\n[release-local] Building Tauri desktop bundles…');
    run(npxCmd, ['tauri', 'build'], {
      cwd: path.join(repoRoot, 'apps', 'desktop')
    });
    const bundleRoot = path.join(repoRoot, 'apps', 'desktop', 'target', 'release', 'bundle');
    const tauriFiles = findFiles(bundleRoot, isWindows ? ['.exe', '.msi'] : ['.dmg', '.app.tar.gz', '.AppImage', '.deb', '.rpm']);
    if (tauriFiles.length === 0) {
      fail(`No Tauri bundles found under ${bundleRoot}.`);
    }
    for (const file of tauriFiles) {
      produced.push(copyArtifact(file, outputDir));
    }
    if (isWindows) {
      const portableExe = path.join(
        repoRoot,
        'apps',
        'desktop',
        'target',
        'release',
        'app.exe'
      );
      const portableZip = path.join(
        outputDir,
        `Spectre_${version}_windows-x64-portable.zip`
      );
      await zipFiles([{ name: 'Spectre.exe', source: portableExe }], portableZip);
      produced.push(portableZip);
    }
  }

  // Checksums for every produced artifact (except the web .sha256 sidecar itself).
  const checksumFiles = fs
    .readdirSync(outputDir)
    .filter((name) => !name.endsWith('.sha256') && name !== 'SHA256SUMS.txt')
    .sort();
  const lines = checksumFiles.map((name) => `${sha256(path.join(outputDir, name))}  ${name}`);
  if (lines.length > 0) {
    fs.writeFileSync(path.join(outputDir, 'SHA256SUMS.txt'), `${lines.join('\n')}\n`);
  }

  console.log('\n[release-local] Done. Artifacts:');
  for (const name of fs.readdirSync(outputDir).sort()) {
    const full = path.join(outputDir, name);
    const size = fs.statSync(full).size;
    console.log(`  - ${name} (${(size / (1024 * 1024)).toFixed(2)} MB)`);
  }
  console.log(`\n[release-local] Output directory: ${outputDir}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
