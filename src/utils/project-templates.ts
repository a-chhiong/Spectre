import { getInitialProjectFiles } from '../../public/syntax_example.js';
import blankOpenapiTemplate from '../../examples/projects/blank/openapi.yaml?raw';
import apiSpecOpenapiTemplate from '../../examples/projects/api-spec/openapi/openapi.yaml?raw';
import apiSpecUsersPathTemplate from '../../examples/projects/api-spec/openapi/paths/users.yaml?raw';
import apiSpecUserSchemaTemplate from '../../examples/projects/api-spec/openapi/components/schemas/user.yaml?raw';
import apiSpecDescriptionTemplate from '../../examples/projects/api-spec/markdown/description.md?raw';
import apiSpecGuideTemplate from '../../examples/projects/api-spec/markdown/guide.md?raw';
import apiSpecArchitectureTemplate from '../../examples/projects/api-spec/mermaid/architecture.mmd?raw';
import apiSpecSharedPumlTemplate from '../../examples/projects/api-spec/plantuml/shared.puml?raw';
import databaseSchemaTemplate from '../../examples/projects/database-docs/dbml/index.dbml?raw';
import databaseGuideTemplate from '../../examples/projects/database-docs/markdown/database-guide.md?raw';
import adrDocumentTemplate from '../../examples/projects/adr/docs/adr-0001-template.md?raw';
import adrFlowTemplate from '../../examples/projects/adr/diagrams/flow.mmd?raw';
import type { WorkspaceFile } from '../types/workspace';

export type ProjectTemplateId = 'sample' | 'blank' | 'api-spec' | 'database-docs' | 'adr';

export interface ProjectTemplateMeta {
  id: ProjectTemplateId;
  label: string;
  description: string;
}

export const PROJECT_TEMPLATES: ProjectTemplateMeta[] = [
  { id: 'sample', label: 'Sample Workspace', description: 'OpenAPI, Markdown, Mermaid, PlantUML & DBML starter project' },
  { id: 'api-spec', label: 'API Specification', description: 'Focused OpenAPI project with docs and diagram template' },
  { id: 'database-docs', label: 'Database Documentation', description: 'DBML schema + Markdown database guide' },
  { id: 'adr', label: 'ADR / RFC Document', description: 'Decision record template in Markdown' },
  { id: 'blank', label: 'Blank OpenAPI', description: 'Minimal single openapi.yaml file' }
];

function file(key: string, path: string, content: string): WorkspaceFile {
  return { projectKey: key, path, content, type: 'file' };
}

function dir(key: string, path: string): WorkspaceFile {
  return { projectKey: key, path, content: '', type: 'dir' };
}

function renderTemplate(
  template: string,
  values: { projectName: string; date?: string }
): string {
  return template
    .replace(/\{\{projectName\}\}/g, values.projectName)
    .replace(/\{\{date\}\}/g, values.date || new Date().toISOString().slice(0, 10));
}

export function buildTemplateFiles(key: string, template: ProjectTemplateId, projectName: string): WorkspaceFile[] {
  if (template === 'sample') {
    return getInitialProjectFiles(key) as WorkspaceFile[];
  }
  const date = new Date().toISOString().slice(0, 10);
  if (template === 'blank') {
    return [
      file(key, 'openapi.yaml', renderTemplate(blankOpenapiTemplate, { projectName }))
    ];
  }
  if (template === 'api-spec') {
    return [
      dir(key, 'openapi'),
      dir(key, 'openapi/paths'),
      dir(key, 'openapi/components'),
      dir(key, 'openapi/components/schemas'),
      dir(key, 'markdown'),
      dir(key, 'mermaid'),
      dir(key, 'plantuml'),
      file(key, 'openapi/openapi.yaml', renderTemplate(apiSpecOpenapiTemplate, { projectName })),
      file(key, 'openapi/paths/users.yaml', apiSpecUsersPathTemplate),
      file(key, 'openapi/components/schemas/user.yaml', apiSpecUserSchemaTemplate),
      file(key, 'markdown/description.md', renderTemplate(apiSpecDescriptionTemplate, { projectName })),
      file(key, 'markdown/guide.md', renderTemplate(apiSpecGuideTemplate, { projectName })),
      file(key, 'mermaid/architecture.mmd', apiSpecArchitectureTemplate),
      file(key, 'plantuml/shared.puml', apiSpecSharedPumlTemplate)
    ];
  }
  if (template === 'database-docs') {
    return [
      dir(key, 'dbml'),
      dir(key, 'markdown'),
      file(key, 'dbml/index.dbml', databaseSchemaTemplate),
      file(key, 'markdown/database-guide.md', renderTemplate(databaseGuideTemplate, { projectName }))
    ];
  }
  // adr
  return [
    dir(key, 'docs'),
    dir(key, 'diagrams'),
    file(key, 'docs/adr-0001-template.md', renderTemplate(adrDocumentTemplate, { projectName, date })),
    file(key, 'diagrams/flow.mmd', adrFlowTemplate)
  ];
}
