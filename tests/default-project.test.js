import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Parser } from '@dbml/core';
import { getInitialProjectFiles } from '../packages/core/data/syntax_example.js';
import { resolverService } from '../packages/core/openapi/spec-resolver.js';
import { resolvePlantUmlIncludes } from '../packages/core/diagrams/plantuml-includes.js';
import { findWorkspaceImageFile } from '../packages/core/workspace/workspace-images';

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
  const root = path.join(repoRoot, 'examples');
  const templateFiles = getInitialProjectFiles('test-key');

  it('is the real copy of the default project template', () => {
    const exampleFiles = listFiles(root).sort();
    const sortedTemplate = templateFiles
      .map((file) => ({ path: file.path, content: file.content }))
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

    expect(exampleFiles).toEqual(sortedTemplate.map((file) => file.path).sort());
    for (const file of sortedTemplate) {
      expect(expectedFileContent(root, file.path)).toBe(file.content);
    }
  });

  it('resolves both coexisting YAML and JSON OpenAPI specs with zero errors', () => {
    const yamlResult = resolverService.resolve(templateFiles, 'openapi/openapi.yaml');
    expect(yamlResult.errors).toEqual([]);
    expect(yamlResult.spec.info.title).toBe('Spectre Commerce API');
    expect(yamlResult.spec.info.description).toContain('# Spectre Commerce API');
    expect(yamlResult.resolvedFiles.has('docs/api-overview.md')).toBe(true);
    expect(yamlResult.resolvedFiles.has('openapi/components/schemas/error.json')).toBe(true);
    expect(yamlResult.spec.paths['/products'].get).toBeDefined();
    expect(yamlResult.spec.paths['/orders'].post).toBeDefined();
    expect(yamlResult.spec.paths['/users'].get).toBeDefined();

    const jsonResult = resolverService.resolve(templateFiles, 'openapi/openapi.json');
    expect(jsonResult.errors).toEqual([]);
    expect(jsonResult.spec.info.title).toBe('Spectre Commerce Partner API');
    expect(jsonResult.spec.info.description).toContain('# Spectre Commerce Partner API');
    expect(jsonResult.resolvedFiles.has('docs/partner-api.md')).toBe(true);
    expect(jsonResult.resolvedFiles.has('openapi/components/schemas/order.yaml')).toBe(true);
    expect(jsonResult.resolvedFiles.has('openapi/components/schemas/error.json')).toBe(true);
  });

  it('parses both monolithic ecommerce.dbml and distributed ticketing/index.dbml cleanly', () => {
    const parser = new Parser();
    for (const f of templateFiles) {
      if (!f.path.endsWith('.dbml')) continue;
      const absPath = '/' + f.path;
      parser.setDbmlSource(absPath, f.content);
      parser.setDbmlSource(absPath.slice(0, -5), f.content);
    }

    const ecomDb = parser.parseDbmlProject('/dbml/ecommerce.dbml');
    const ecomTables = ecomDb.schemas.flatMap((s) => s.tables);
    const ecomGroups = ecomDb.schemas.flatMap((s) => s.tableGroups);
    expect(ecomTables).toHaveLength(18);
    expect(ecomGroups).toHaveLength(8);

    const ticketingDb = parser.parseDbmlProject('/dbml/ticketing/index.dbml');
    const ticketingTables = ticketingDb.schemas.flatMap((s) => s.tables);
    const ticketingGroups = ticketingDb.schemas.flatMap((s) => s.tableGroups);
    expect(ticketingTables).toHaveLength(9);
    expect(ticketingGroups).toHaveLength(3);
  });

  it('resolves PlantUML !include and !includesub directives including CJK folders', () => {
    const booking = templateFiles.find((f) => f.path === 'diagrams/booking-sequence.puml');
    expect(booking).toBeDefined();
    const bookingResult = resolvePlantUmlIncludes(booking.content, booking.path, templateFiles);
    expect(bookingResult.errors).toEqual([]);
    expect(bookingResult.includedPaths).toEqual(
      expect.arrayContaining(['diagrams/shared/style.puml', 'diagrams/shared/actors.puml'])
    );

    const showcase = templateFiles.find((f) => f.path === 'docs/spectre-showcase.md');
    expect(showcase).toBeDefined();
    expect(showcase.content).not.toMatch(/markdownPreviewKit|Markdown Preview Kit|MPK:/i);

    const fenceRe = /```(?:plantuml|puml)\r?\n([\s\S]*?)```/g;
    let match;
    let includeCount = 0;
    while ((match = fenceRe.exec(showcase.content)) !== null) {
      if (!match[1].includes('!include')) continue;
      includeCount++;
      const res = resolvePlantUmlIncludes(match[1], showcase.path, templateFiles);
      expect(res.errors).toEqual([]);
    }
    expect(includeCount).toBe(3);
  });

  it('resolves all Windows-backslash CJK topology image references in docs/infra-topology.md', () => {
    const runbook = templateFiles.find((f) => f.path === 'docs/infra-topology.md');
    expect(runbook).toBeDefined();
    const imageRe = /!\[[^\]]*\]\((.+?\.webp)\)/g;
    const matches = [];
    let m;
    while ((m = imageRe.exec(runbook.content)) !== null) {
      matches.push(m[1]);
    }
    expect(matches).toHaveLength(3);
    for (const ref of matches) {
      expect(findWorkspaceImageFile(templateFiles, runbook.path, ref)).toBeDefined();
    }
  });

  it('keeps html/order-confirmation.html strictly zero-JS and offline', () => {
    const htmlFile = templateFiles.find((f) => f.path === 'html/order-confirmation.html');
    expect(htmlFile).toBeDefined();
    expect(htmlFile.content).not.toMatch(/<script\b/i);
    expect(htmlFile.content).not.toMatch(/https?:\/\//i);
  });
});
