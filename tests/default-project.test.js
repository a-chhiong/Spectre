import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getInitialProjectFiles } from '../packages/core/src/data/syntax_example.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const IMAGE_MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon'
};

function expectedFileContent(root, relativePath) {
  const fullPath = path.join(root, relativePath);
  const mime = IMAGE_MIME_BY_EXT[path.extname(relativePath).toLowerCase()];
  if (mime) {
    return `data:${mime};base64,${fs.readFileSync(fullPath).toString('base64')}`;
  }
  return fs.readFileSync(fullPath, 'utf8');
}

function listFiles(dir, root = dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    // DBML editor extensions create companion layout sidecars next to .dbml files.
    if (entry.isFile() && entry.name.endsWith('.dbdiagram')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listFiles(full, root));
    } else {
      files.push(path.relative(root, full).split(path.sep).join('/'));
    }
  }
  return files;
}

describe('examples', () => {
  it('is the real copy of the default project template', () => {
    const root = path.join(repoRoot, 'examples');
    const exampleFiles = listFiles(root).sort();
    const templateFiles = getInitialProjectFiles('test-key')
      .map((file) => ({ path: file.path, content: file.content }))
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

    expect(exampleFiles).toEqual(templateFiles.map((file) => file.path).sort());
    for (const file of templateFiles) {
      expect(expectedFileContent(root, file.path)).toBe(file.content);
    }
  });
});
