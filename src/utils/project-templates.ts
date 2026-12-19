import {
  getInitialProjectFiles,
  DEFAULT_YAML,
  USER_PATH_YAML,
  USER_SCHEMA_YAML,
  DEFAULT_MD,
  DEFAULT_DBML_ECOMMERCE,
  DEFAULT_PLANTUML_SHARED
} from '../../public/syntax_example.js';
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

export function buildTemplateFiles(key: string, template: ProjectTemplateId, projectName: string): WorkspaceFile[] {
  if (template === 'sample') {
    return getInitialProjectFiles(key) as WorkspaceFile[];
  }
  if (template === 'blank') {
    return [
      file(
        key,
        'openapi.yaml',
        `openapi: 3.0.3\ninfo:\n  title: ${projectName}\n  version: 1.0.0\npaths: {}\n`
      )
    ];
  }
  if (template === 'api-spec') {
    const openapi = DEFAULT_YAML.replace('Spectre API', projectName);
    return [
      dir(key, 'openapi'),
      dir(key, 'openapi/paths'),
      dir(key, 'openapi/components'),
      dir(key, 'openapi/components/schemas'),
      dir(key, 'markdown'),
      dir(key, 'mermaid'),
      dir(key, 'plantuml'),
      file(key, 'plantuml/shared.puml', DEFAULT_PLANTUML_SHARED as string),
      file(key, 'openapi/openapi.yaml', openapi),
      file(key, 'openapi/paths/users.yaml', USER_PATH_YAML),
      file(key, 'openapi/components/schemas/user.yaml', USER_SCHEMA_YAML),
      file(
        key,
        'markdown/description.md',
        (DEFAULT_MD as string).replace('# Spectre API', `# ${projectName}`)
      ),
      file(
        key,
        'markdown/guide.md',
        `# ${projectName} — Writing Guide\n\nThis project keeps API documentation close to the specification it describes.\n\n## Files\n\n- \`openapi/openapi.yaml\` is the root OpenAPI document.\n- \`openapi/paths/users.yaml\` contains the \`/users\` operation.\n- \`openapi/components/schemas/user.yaml\` defines the reusable \`User\` schema.\n- \`markdown/description.md\` is embedded into \`info.description\` via \`$ref\`.\n\n## Tips\n\n- Edit the YAML files to see the Swagger preview refresh automatically.\n- Use Ctrl/Cmd+Click on a \`$ref\` path to jump to its source file.\n- Export the preview as Offline or CDN-hosted HTML from the toolbar.\n`
      ),
      file(
        key,
        'mermaid/architecture.mmd',
        `---\nconfig:\n  theme: base\n  themeVariables:\n    primaryColor: "#dcfce7"\n    primaryTextColor: "#14532d"\n    primaryBorderColor: "#16a34a"\n    lineColor: "#64748b"\n  flowchart:\n    curve: basis\n---\nflowchart LR\n  Client["Client"] --> API["API Gateway"]\n  API --> Auth["Auth Service"]\n  API --> Core["Core Service"]\n  Core --> DB[("Database")]\n\n  classDef client fill:#e0f2fe,stroke:#0284c7,stroke-width:1.5px,color:#0c4a6e\n  classDef service fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d\n  classDef data fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f\n  class Client client\n  class API,Auth,Core service\n  class DB data\n`
      )
    ];
  }
  if (template === 'database-docs') {
    return [
      dir(key, 'dbml'),
      dir(key, 'markdown'),
      file(key, 'dbml/index.dbml', DEFAULT_DBML_ECOMMERCE),
      file(key, 'markdown/database-guide.md', `# ${projectName} — Database Guide\n\n[TOC]\n\n## Overview\n\nDescribe the schema, ownership, and key relationships.\n\n## ER Diagram\n\n\`\`\`mermaid\n---\nconfig:\n  theme: base\n  themeVariables:\n    primaryColor: "#fef3c7"\n    primaryTextColor: "#78350f"\n    primaryBorderColor: "#d97706"\n    lineColor: "#64748b"\n---\nerDiagram\n  CUSTOMERS ||--o{ ORDERS : places\n  CUSTOMERS {\n    int id PK\n    string email\n  }\n  ORDERS {\n    int id PK\n    int customer_id FK\n    decimal total\n  }\n\n  classDef core fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f\n  class CUSTOMERS,ORDERS core\n\`\`\`\n`)
    ];
  }
  // adr
  return [
    dir(key, 'docs'),
    dir(key, 'diagrams'),
    file(
      key,
      'docs/adr-0001-template.md',
      `# ADR-0001: ${projectName}\n\n- **Status:** Proposed\n- **Date:** ${new Date().toISOString().slice(0, 10)}\n- **Deciders:** \n\n[TOC]\n\n## Context\n\nWhat problem are we solving and what constraints apply?\n\n## Decision\n\nDescribe the chosen approach.\n\n## Consequences\n\n### Positive\n\n- \n\n### Negative / Risks\n\n- \n\n## Alternatives Considered\n\n| Option | Pros | Cons |\n| --- | --- | --- |\n| Option A |  |  |\n| Option B |  |  |\n\n\`\`\`mermaid\n---\nconfig:\n  theme: base\n  themeVariables:\n    primaryColor: "#ede9fe"\n    primaryTextColor: "#4c1d95"\n    primaryBorderColor: "#7c3aed"\n    lineColor: "#64748b"\n  flowchart:\n    curve: basis\n---\nflowchart LR\n  Context["Context"] --> Decision["Decision"]\n  Decision --> Outcomes["Consequences"]\n\n  classDef phase fill:#ede9fe,stroke:#7c3aed,stroke-width:1.5px,color:#4c1d95\n  class Context,Decision,Outcomes phase\n\`\`\`\n`
    ),
    file(
      key,
      'diagrams/flow.mmd',
      `---\nconfig:\n  theme: base\n  themeVariables:\n    primaryColor: "#ede9fe"\n    primaryTextColor: "#4c1d95"\n    primaryBorderColor: "#7c3aed"\n    lineColor: "#64748b"\n  flowchart:\n    curve: basis\n---\nflowchart LR\n  Idea["Idea"] --> Decision["Decision"]\n  Decision --> Outcome["Outcome"]\n\n  classDef phase fill:#ede9fe,stroke:#7c3aed,stroke-width:1.5px,color:#4c1d95\n  class Idea,Decision,Outcome phase\n`
    )
  ];
}
