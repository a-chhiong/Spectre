import { describe, expect, it } from 'vitest';
import { PROJECT_TEMPLATES, buildTemplateFiles } from '../packages/core/workspace/project-templates';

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
    expect(apiFiles.find((file) => file.path === 'docs/api-overview.md')?.content).toContain(
      '# Lounge API'
    );
    expect(apiFiles.find((file) => file.path === 'docs/partner-api.md')?.content).toContain(
      '# Lounge API Partner API'
    );
    expect(apiFiles.every((file) => !file.content.includes('{{projectName}}'))).toBe(true);

    const blank = buildTemplateFiles('key', 'blank', 'Fresh API');
    expect(blank).toHaveLength(1);
    expect(blank[0].path).toBe('openapi.yaml');
    expect(blank[0].content).toContain('title: Fresh API');

    const adr = buildTemplateFiles('key', 'adr', 'Decision');
    expect(adr.find((file) => file.path === 'docs/adr-0001-docs-as-code.md')?.content).toContain(
      '# ADR-0001: Decision'
    );
    expect(adr.find((file) => file.path === 'diagrams/decision-flow.mmd')?.content).toContain(
      'flowchart LR'
    );
  });

  it('builds distributed multi-file DBML and guide files for database-docs', () => {
    const files = buildTemplateFiles('key', 'database-docs', 'Shop');
    const schema = files.find((file) => file.path === 'dbml/ticketing/index.dbml');
    expect(schema?.content).toContain('Project "Smart Ticketing Platform"');
    expect(files.some((file) => file.path === 'dbml/ticketing/identity.dbml')).toBe(true);
    expect(files.some((file) => file.path === 'dbml/ticketing/events.dbml')).toBe(true);
    expect(files.some((file) => file.path === 'dbml/ticketing/bookings.dbml')).toBe(true);
    const guide = files.find((file) => file.path === 'docs/database-guide.md');
    expect(guide?.content).toContain('# Shop');
    expect(guide?.content).toContain('erDiagram');
  });

  it('builds coexisting YAML and JSON OpenAPI specs for api-spec', () => {
    const files = buildTemplateFiles('key', 'api-spec', 'Lounge API');
    expect(files.find((f) => f.path === 'openapi/openapi.yaml')?.content).toContain(
      'title: Lounge API'
    );
    expect(files.find((f) => f.path === 'openapi/openapi.json')?.content).toContain(
      '"title": "Lounge API Partner API"'
    );
    expect(files.some((f) => f.path === 'openapi/components/schemas/error.json')).toBe(true);
    expect(files.find((f) => f.path === 'docs/api-overview.md')?.content).toContain(
      '# Lounge API'
    );
    expect(files.find((f) => f.path === 'docs/api-guide.md')?.content).toContain(
      'Authoring Guide'
    );
    expect(files.find((f) => f.path === 'diagrams/architecture.mmd')?.content).toContain(
      'flowchart LR'
    );
    expect(files.some((f) => f.path === 'diagrams/shared/style.puml')).toBe(true);
  });
});
