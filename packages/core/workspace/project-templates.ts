import {
  getInitialProjectFiles,
  DEFAULT_YAML,
  DEFAULT_OPENAPI_JSON,
  PRODUCTS_PATH_YAML,
  ORDERS_PATH_YAML,
  USER_PATH_YAML,
  PRODUCT_SCHEMA_YAML,
  ORDER_SCHEMA_YAML,
  USER_SCHEMA_YAML,
  ERROR_SCHEMA_JSON,
  DEFAULT_MD,
  DEFAULT_MD_PARTNER_API,
  DEFAULT_MD_GUIDE,
  DEFAULT_MERMAID_ARCHITECTURE,
  DEFAULT_PLANTUML_SHARED,
  DEFAULT_DBML_TICKETING_INDEX,
  DEFAULT_DBML_TICKETING_IDENTITY,
  DEFAULT_DBML_TICKETING_EVENTS,
  DEFAULT_DBML_TICKETING_BOOKINGS,
  DEFAULT_MD_DATABASE_GUIDE,
  DEFAULT_ADR_TEMPLATE,
  DEFAULT_MERMAID_DECISION
} from '../data/syntax_example.js';
import type { WorkspaceFile } from '../types/workspace';

export type ProjectTemplateId = 'sample' | 'fresh' | 'blank' | 'api-spec' | 'database-docs' | 'adr';

export interface ProjectTemplateMeta {
  id: ProjectTemplateId;
  label: string;
  description: string;
  icon: string;
}

export const PROJECT_TEMPLATES: ProjectTemplateMeta[] = [
  { id: 'fresh', label: 'Start Fresh', description: 'Empty project with no starter files — add your own files and folders', icon: 'file-plus' },
  { id: 'sample', label: 'Default Project', description: 'Full Spectre Commerce & Smart Ticketing workspace (OpenAPI YAML+JSON, monolithic & distributed DBML, Mermaid, PlantUML, ADR, HTML & path fixtures)', icon: 'projects' },
  { id: 'api-spec', label: 'API Specification', description: 'Hybrid YAML + JSON OpenAPI specs with embedded Markdown descriptions and diagrams', icon: 'fmt-openapi' },
  { id: 'database-docs', label: 'Database Documentation', description: 'Distributed multi-file DBML schema + Markdown database guide', icon: 'fmt-dbml' },
  { id: 'adr', label: 'ADR / RFC Document', description: 'Decision record template in Markdown with lifecycle diagram', icon: 'fmt-markdown' },
  { id: 'blank', label: 'Blank OpenAPI', description: 'Minimal single openapi.yaml file', icon: 'fmt-yaml' }
];

function file(key: string, path: string, content: string): WorkspaceFile {
  return { projectKey: key, path, content, type: 'file' };
}

function dir(key: string, path: string): WorkspaceFile {
  return { projectKey: key, path, content: '', type: 'dir' };
}

function personalizeSample(content: string, projectName: string): string {
  return content
    .replace(/Spectre Commerce Partner API/g, `${projectName} Partner API`)
    .replace(/Spectre Commerce API/g, projectName)
    .replace(/Spectre Commerce & Smart Ticketing/g, projectName);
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
      dir(key, 'docs'),
      dir(key, 'diagrams'),
      dir(key, 'diagrams/shared'),
      file(key, 'openapi/openapi.yaml', personalizeSample(DEFAULT_YAML, projectName)),
      file(key, 'openapi/openapi.json', personalizeSample(DEFAULT_OPENAPI_JSON, projectName)),
      file(key, 'openapi/paths/products.yaml', PRODUCTS_PATH_YAML),
      file(key, 'openapi/paths/orders.yaml', ORDERS_PATH_YAML),
      file(key, 'openapi/paths/users.yaml', USER_PATH_YAML),
      file(key, 'openapi/components/schemas/product.yaml', PRODUCT_SCHEMA_YAML),
      file(key, 'openapi/components/schemas/order.yaml', ORDER_SCHEMA_YAML),
      file(key, 'openapi/components/schemas/user.yaml', USER_SCHEMA_YAML),
      file(key, 'openapi/components/schemas/error.json', ERROR_SCHEMA_JSON),
      file(key, 'docs/api-overview.md', personalizeSample(DEFAULT_MD, projectName)),
      file(key, 'docs/partner-api.md', personalizeSample(DEFAULT_MD_PARTNER_API, projectName)),
      file(key, 'docs/api-guide.md', personalizeSample(DEFAULT_MD_GUIDE, projectName)),
      file(key, 'diagrams/architecture.mmd', DEFAULT_MERMAID_ARCHITECTURE),
      file(key, 'diagrams/shared/style.puml', DEFAULT_PLANTUML_SHARED)
    ];
  }
  if (template === 'database-docs') {
    return [
      dir(key, 'dbml'),
      dir(key, 'dbml/ticketing'),
      dir(key, 'docs'),
      file(key, 'dbml/ticketing/index.dbml', DEFAULT_DBML_TICKETING_INDEX),
      file(key, 'dbml/ticketing/identity.dbml', DEFAULT_DBML_TICKETING_IDENTITY),
      file(key, 'dbml/ticketing/events.dbml', DEFAULT_DBML_TICKETING_EVENTS),
      file(key, 'dbml/ticketing/bookings.dbml', DEFAULT_DBML_TICKETING_BOOKINGS),
      file(key, 'docs/database-guide.md', personalizeSample(DEFAULT_MD_DATABASE_GUIDE, projectName))
    ];
  }
  // adr
  const adrDocument = DEFAULT_ADR_TEMPLATE
    .replace(/^# ADR-0001:.*$/m, `# ADR-0001: ${projectName}`)
    .replace(/^- \*\*Date:\*\*.*$/m, `- **Date:** ${date}`);
  return [
    dir(key, 'docs'),
    dir(key, 'diagrams'),
    file(key, 'docs/adr-0001-docs-as-code.md', adrDocument),
    file(key, 'diagrams/decision-flow.mmd', DEFAULT_MERMAID_DECISION)
  ];
}
