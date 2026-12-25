import {
  getInitialProjectFiles,
  DEFAULT_YAML,
  USER_PATH_YAML,
  USER_SCHEMA_YAML,
  DEFAULT_MD,
  DEFAULT_MD_GUIDE,
  DEFAULT_MERMAID_ARCHITECTURE,
  DEFAULT_PLANTUML_SHARED,
  DEFAULT_DBML_INDEX,
  DEFAULT_MD_DATABASE_GUIDE,
  DEFAULT_ADR_TEMPLATE,
  DEFAULT_ADR_FLOW
} from '../../data/syntax_example.js';
import type { WorkspaceFile } from '../../types/workspace';

export type ProjectTemplateId = 'sample' | 'fresh' | 'blank' | 'api-spec' | 'database-docs' | 'adr';

export interface ProjectTemplateMeta {
  id: ProjectTemplateId;
  label: string;
  description: string;
  icon: string;
}

export const PROJECT_TEMPLATES: ProjectTemplateMeta[] = [
  { id: 'fresh', label: 'Start Fresh', description: 'Empty project with no starter files — add your own files and folders', icon: 'file-plus' },
  { id: 'sample', label: 'Default Project', description: 'Start from the bundled default project with OpenAPI, Markdown, Mermaid, PlantUML, DBML, ADR & path fixtures', icon: 'projects' },
  { id: 'api-spec', label: 'API Specification', description: 'Focused OpenAPI project with docs and diagram template', icon: 'fmt-openapi' },
  { id: 'database-docs', label: 'Database Documentation', description: 'DBML schema + Markdown database guide', icon: 'fmt-dbml' },
  { id: 'adr', label: 'ADR / RFC Document', description: 'Decision record template in Markdown', icon: 'fmt-markdown' },
  { id: 'blank', label: 'Blank OpenAPI', description: 'Minimal single openapi.yaml file', icon: 'fmt-yaml' }
];

function file(key: string, path: string, content: string): WorkspaceFile {
  return { projectKey: key, path, content, type: 'file' };
}

function dir(key: string, path: string): WorkspaceFile {
  return { projectKey: key, path, content: '', type: 'dir' };
}

function personalizeSample(content: string, projectName: string): string {
  return content.replace(/Spectre API/g, projectName);
}

export function buildTemplateFiles(key: string, template: ProjectTemplateId, projectName: string): WorkspaceFile[] {
  if (template === 'sample') {
    return getInitialProjectFiles(key) as WorkspaceFile[];
  }
  if (template === 'fresh') {
    return [];
  }
  const date = new Date().toISOString().slice(0, 10);
  if (template === 'blank') {
    return [
      file(
        key,
        'openapi.yaml',
        `openapi: 3.0.3
info:
  title: ${projectName}
  version: 1.0.0
paths: {}
`
      )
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
      file(key, 'openapi/openapi.yaml', personalizeSample(DEFAULT_YAML, projectName)),
      file(key, 'openapi/paths/users.yaml', USER_PATH_YAML),
      file(key, 'openapi/components/schemas/user.yaml', USER_SCHEMA_YAML),
      file(key, 'markdown/description.md', personalizeSample(DEFAULT_MD, projectName)),
      file(key, 'markdown/guide.md', personalizeSample(DEFAULT_MD_GUIDE, projectName)),
      file(key, 'mermaid/architecture.mmd', DEFAULT_MERMAID_ARCHITECTURE),
      file(key, 'plantuml/shared.puml', DEFAULT_PLANTUML_SHARED)
    ];
  }
  if (template === 'database-docs') {
    return [
      dir(key, 'dbml'),
      dir(key, 'markdown'),
      file(key, 'dbml/index.dbml', DEFAULT_DBML_INDEX),
      file(key, 'markdown/database-guide.md', personalizeSample(DEFAULT_MD_DATABASE_GUIDE, projectName))
    ];
  }
  // adr
  const adrDocument = DEFAULT_ADR_TEMPLATE.replace(/^# ADR-0001:.*$/m, `# ADR-0001: ${projectName}`).replace(
    /^- \*\*Date:\*\*.*$/m,
    `- **Date:** ${date}`
  );
  return [
    dir(key, 'docs'),
    dir(key, 'diagrams'),
    file(key, 'docs/adr-0001-template.md', adrDocument),
    file(key, 'diagrams/flow.mmd', DEFAULT_ADR_FLOW)
  ];
}
