import { describe, expect, it } from 'vitest';
import { PROJECT_TEMPLATES, buildTemplateFiles } from '../packages/core/src/domain/workspace/project-templates';

describe('project templates', () => {
  it('builds every advertised template without leaving placeholders behind', () => {
    for (const meta of PROJECT_TEMPLATES) {
      const files = buildTemplateFiles('test-key', meta.id, 'Demo Project');
      if (meta.id === 'fresh') {
        expect(files).toEqual([]);
        continue;
      }
      expect(files.length).toBeGreaterThan(0);
      for (const file of files) {
        expect(file.path).toBeTruthy();
        expect(file.content).not.toMatch(/\{\{(?:projectName|date)\}\}/);
      }
    }
  });

  it('renders the active project name into template-only files', () => {
    const apiFiles = buildTemplateFiles('key', 'api-spec', 'Lounge API');
    expect(apiFiles.find((file) => file.path === 'markdown/guide.md')?.content).toContain(
      '# Lounge API'
    );
    expect(apiFiles.every((file) => !file.content.includes('{{projectName}}'))).toBe(true);

    const blank = buildTemplateFiles('key', 'blank', 'Fresh API');
    expect(blank).toHaveLength(1);
    expect(blank[0].path).toBe('openapi.yaml');
    expect(blank[0].content).toContain('title: Fresh API');

    const adr = buildTemplateFiles('key', 'adr', 'Decision');
    expect(adr.find((file) => file.path === 'docs/adr-0001-template.md')?.content).toContain(
      '# ADR-0001: Decision'
    );
  });

  it('builds complete DBML and guide files for database-docs', () => {
    const files = buildTemplateFiles('key', 'database-docs', 'Shop');
    const schema = files.find((file) => file.path === 'dbml/index.dbml');
    expect(schema?.content).toContain('Project "Database Docs"');
    const guide = files.find((file) => file.path === 'markdown/database-guide.md');
    expect(guide?.content).toContain('# Shop');
    expect(guide?.content).toContain('erDiagram');
  });

  it('builds every api-spec file from that template directory', () => {
    const files = buildTemplateFiles('key', 'api-spec', 'Lounge API');
    expect(files.find((f) => f.path === 'openapi/openapi.yaml')?.content).toContain(
      'title: Lounge API'
    );
    expect(files.find((f) => f.path === 'markdown/description.md')?.content).toContain(
      '# Lounge API'
    );
    expect(files.find((f) => f.path === 'markdown/guide.md')?.content).toContain(
      '# Lounge API'
    );
    expect(files.find((f) => f.path === 'mermaid/architecture.mmd')?.content).toContain(
      'flowchart LR'
    );
  });
});
