import { isDbmlPath, isJsonPath, isMarkdownPath, isYamlPath } from './path-utils';

export interface SnippetDefinition {
  language: string;
  label: string;
  detail: string;
  insertText: string; // `$0` marks the final cursor/selection position
}

const MARKDOWN_SNIPPETS: SnippetDefinition[] = [
  {
    language: 'markdown',
    label: 'toc',
    detail: 'Insert table of contents marker',
    insertText: '[TOC]\n$0'
  },
  {
    language: 'markdown',
    label: 'callout',
    detail: 'GitHub alert callout',
    insertText: '> [!NOTE]\n> $0Write note here\n'
  },
  {
    language: 'markdown',
    label: 'table',
    detail: 'Insert a 3x3 Markdown table',
    insertText: '| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n| $0 |  |  |\n|  |  |  |\n'
  },
  {
    language: 'markdown',
    label: 'mermaid',
    detail: 'Insert a polished Mermaid diagram block',
    insertText: '```mermaid\n---\nconfig:\n  theme: base\n  themeVariables:\n    primaryColor: "#ccfbf1"\n    primaryTextColor: "#134e4a"\n    primaryBorderColor: "#0d9488"\n    lineColor: "#64748b"\n    fontFamily: "Inter, system-ui, sans-serif"\n  flowchart:\n    curve: basis\n---\nflowchart LR\n  A["$0Start"] --> B["Process"]\n  B --> C["Outcome"]\n\n  classDef accent fill:#ccfbf1,stroke:#0d9488,stroke-width:1.5px,color:#134e4a\n  classDef surface fill:#f8fafc,stroke:#94a3b8,stroke-width:1px,color:#334155\n  class A,B accent\n  class C surface\n```\n'
  },
  {
    language: 'markdown',
    label: 'plantuml',
    detail: 'Insert a PlantUML diagram block',
    insertText: '```plantuml\n@startuml\nactor User\n$0\n@enduml\n```\n'
  },
  {
    language: 'markdown',
    label: 'image',
    detail: 'Insert an image reference',
    insertText: '![$0alt](url)\n'
  },
  {
    language: 'markdown',
    label: 'link',
    detail: 'Insert a link',
    insertText: '[$0text](https://)\n'
  },
  {
    language: 'markdown',
    label: 'footnote',
    detail: 'Insert a footnote reference + definition',
    insertText: 'Text[^1]\n\n[^1]: $0Footnote text\n'
  },
  {
    language: 'markdown',
    label: 'details',
    detail: 'Collapsible details block',
    insertText: '<details>\n<summary>$0Summary</summary>\n\nContent\n\n</details>\n'
  },
  {
    language: 'markdown',
    label: 'task',
    detail: 'Task list item',
    insertText: '- [ ] $0Task\n'
  }
];

const YAML_SNIPPETS: SnippetDefinition[] = [
  {
    language: 'yaml',
    label: 'path-get',
    detail: 'OpenAPI GET operation',
    insertText: '  /resource:\n    get:\n      summary: $0Describe operation\n      responses:\n        \'200\':\n          description: OK\n'
  },
  {
    language: 'yaml',
    label: 'path-post',
    detail: 'OpenAPI POST operation',
    insertText: '  /resource:\n    post:\n      summary: $0Create resource\n      requestBody:\n        content:\n          application/json:\n            schema:\n              $ref: \'#/components/schemas/Item\'\n      responses:\n        \'201\':\n          description: Created\n'
  },
  {
    language: 'yaml',
    label: 'schema',
    detail: 'OpenAPI component schema',
    insertText: '    Item:\n      type: object\n      properties:\n        id:\n          type: string\n        $0name:\n          type: string\n'
  },
  {
    language: 'yaml',
    label: 'response',
    detail: 'OpenAPI response with JSON content',
    insertText: '      responses:\n        \'200\':\n          description: $0OK\n          content:\n            application/json:\n              schema:\n                type: object\n'
  },
  {
    language: 'yaml',
    label: 'ref',
    detail: 'Local $ref link',
    insertText: '$ref: \'./$0file.yaml\''
  }
];

const DBML_SNIPPETS: SnippetDefinition[] = [
  {
    language: 'dbml',
    label: 'table',
    detail: 'DBML Table block',
    insertText: 'Table users {\n  id integer [pk, increment]\n  $0name varchar [not null]\n  created_at timestamp [default: `now()`]\n\n  Note: \'Table description\'\n}\n'
  },
  {
    language: 'dbml',
    label: 'table-group',
    detail: 'DBML TableGroup block',
    insertText: 'TableGroup group_name {\n  $0users\n}\n'
  },
  {
    language: 'dbml',
    label: 'enum',
    detail: 'DBML Enum block',
    insertText: 'Enum status {\n  $0active\n  inactive\n}\n'
  },
  {
    language: 'dbml',
    label: 'ref',
    detail: 'DBML Ref relationship',
    insertText: 'Ref: posts.user_id > users.id$0\n'
  },
  {
    language: 'dbml',
    label: 'index',
    detail: 'Indexes block',
    insertText: '  indexes {\n    (id, $0name) [unique]\n  }\n'
  },
  {
    language: 'dbml',
    label: 'note',
    detail: 'Table or column note',
    insertText: '  Note: \'$0Note text\'\n'
  }
];

const JSON_SNIPPETS: SnippetDefinition[] = [
  {
    language: 'json',
    label: 'ref',
    detail: 'OpenAPI $ref object',
    insertText: '"$ref": "$0#/components/schemas/User"'
  },
  {
    language: 'json',
    label: 'schema',
    detail: 'JSON Schema object',
    insertText: '{\n  "type": "object",\n  "properties": {\n    "$0name": { "type": "string" }\n  }\n}'
  }
];

export function getSnippetsForPath(path: string): SnippetDefinition[] {
  if (isMarkdownPath(path)) return MARKDOWN_SNIPPETS;
  if (isYamlPath(path)) return YAML_SNIPPETS;
  if (isDbmlPath(path)) return DBML_SNIPPETS;
  if (isJsonPath(path)) return JSON_SNIPPETS;
  return [];
}

export function getSnippetByLabel(path: string, label: string): SnippetDefinition | undefined {
  return getSnippetsForPath(path).find((s) => s.label.toLowerCase() === label.toLowerCase());
}

export interface ExpandedSnippet {
  text: string;
  insertedText: string;
  selectionStart: number;
  selectionEnd: number;
}

/** Replace [from, to) in `doc` with snippet text; `$0` becomes the selection anchor. */
export function expandSnippet(doc: string, from: number, to: number, template: string): ExpandedSnippet {
  const start = Math.max(0, Math.min(from, to, doc.length));
  const end = Math.min(doc.length, Math.max(from, to));
  const markerIndex = template.indexOf('$0');
  const clean = template.replace(/\$0/g, '');
  const cursorOffset = markerIndex === -1 ? clean.length : markerIndex;
  const text = doc.slice(0, start) + clean + doc.slice(end);
  const selectionStart = start + cursorOffset;
  const selectionEnd = selectionStart;
  return { text, insertedText: clean, selectionStart, selectionEnd };
}

/** Return matching snippets for a completion prefix (typing `::table` etc.). */
export function matchSnippets(path: string, prefix: string): SnippetDefinition[] {
  const normalized = prefix.toLowerCase();
  const snippets = getSnippetsForPath(path);
  if (!normalized) return snippets;
  return snippets.filter(
    (s) =>
      s.label.toLowerCase().includes(normalized) ||
      s.label.toLowerCase().replace(/[-_]/g, '').includes(normalized.replace(/[-_]/g, ''))
  );
}
