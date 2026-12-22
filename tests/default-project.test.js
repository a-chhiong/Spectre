import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getInitialProjectFiles } from '../public/syntax_example.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

describe('examples/projects/sample', () => {
  it('is the real copy of the default project template', () => {
    const root = path.join(repoRoot, 'examples', 'projects', 'sample');
    const exampleFiles = listFiles(root).sort();
    const templateFiles = getInitialProjectFiles('test-key')
      .map((file) => ({ path: file.path, content: file.content }))
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

    expect(exampleFiles).toEqual(templateFiles.map((file) => file.path).sort());
    for (const file of templateFiles) {
      expect(fs.readFileSync(path.join(root, file.path), 'utf8')).toBe(file.content);
    }
  });
});
