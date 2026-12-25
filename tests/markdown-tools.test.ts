import { describe, expect, it } from 'vitest';
import {
  addTableColumn,
  addTableRow,
  insertTable,
  toggleBullet,
  toggleHeading,
  wrapSelection
} from '../packages/core/src/domain/markdown/markdown-format.js';
import { buildOutline } from '../packages/core/src/domain/workspace/outline.js';
import { replaceTocMarker, slugifyHeading } from '../packages/core/src/domain/markdown/markdown-toc.js';
import { formatDocument } from '../packages/core/src/domain/markdown/format-document.js';
import { computeDiagnostics } from '../packages/core/src/domain/markdown/diagnostics.js';
import { renderMarkdownToHtml } from '../packages/core/src/domain/markdown/markdown-render.js';
import { findPointerLine, getWordAt, replaceSymbol } from '../packages/core/src/domain/workspace/symbol-refs.js';
import { decodeLocalReferencePath, resolvePath } from '../packages/core/src/domain/workspace/path-utils.js';
import { replaceInContent, searchWorkspace } from '../packages/core/src/domain/workspace/workspace-search.js';

describe('markdown formatting helpers', () => {
  it('wraps and unwraps bold selections', () => {
    const wrapped = wrapSelection('hello world', 6, 11, '**');
    expect(wrapped.text).toBe('hello **world**');
    expect(wrapped.text.slice(wrapped.selectionStart, wrapped.selectionEnd)).toBe('world');

    const unwrapped = wrapSelection(wrapped.text, wrapped.selectionStart, wrapped.selectionEnd, '**');
    expect(unwrapped.text).toBe('hello world');
  });

  it('toggles headings and bullet prefixes on selected lines', () => {
    const doc = 'Title\nSecond line';
    const heading = toggleHeading(doc, 0, doc.length, 2);
    expect(heading.text).toBe('## Title\n## Second line');
    expect(toggleHeading(heading.text, 0, heading.text.length, 2).text).toBe(doc);
    expect(toggleBullet('a\nb', 0, 3).text).toBe('- a\n- b');
  });

  it('inserts and edits Markdown tables', () => {
    const table = insertTable('', 0, 0, 2, 2);
    expect(table.text).toContain('| Column 1 | Column 2 |');
    expect(table.text).toContain('| --- | --- |');
    const withRow = addTableRow(table.text, 0);
    expect(withRow?.text.split('\n').length).toBe(table.text.split('\n').length + 1);
    const withCol = addTableColumn(table.text, 0);
    expect(withCol?.text.split('\n')[0]).toContain('| Column 3 |');
  });
});

describe('outline builder', () => {
  it('extracts Markdown headings outside code fences', () => {
    const md = '# One\n\n```md\n# Not a heading\n```\n\n## Two\n';
    const items = buildOutline('doc.md', md);
    expect(items.map((i) => i.label)).toEqual(['One', 'Two']);
    expect(items[1].level).toBe(2);
  });

  it('extracts OpenAPI paths and schemas from YAML', () => {
    const yaml = `openapi: 3.0.3
paths:
  /users:
    get:
      summary: List users
components:
  schemas:
    User:
      type: object
`;
    const labels = buildOutline('openapi.yaml', yaml).map((i) => i.label);
    expect(labels).toContain('/users');
    expect(labels).toContain('GET');
    expect(labels).toContain('User');
  });

  it('extracts DBML tables, enums and groups', () => {
    const dbml = 'Table users {\n id int\n}\nEnum role {\n admin\n}\nTableGroup Core {\n users\n}\n';
    const items = buildOutline('schema.dbml', dbml);
    expect(items.map((i) => i.kind)).toEqual(['table', 'enum', 'group']);
  });
});

describe('markdown TOC / renderer extras', () => {
  it('slugifies headings and replaces [TOC]', () => {
    expect(slugifyHeading('Hello World!')).toBe('hello-world!');
    const md = '[TOC]\n\n# Intro\n\n## Details\n';
    const replaced = replaceTocMarker(md);
    expect(replaced).toContain('Table of Contents');
    expect(replaced).toContain('href="#intro"');
    expect(replaced).toContain('href="#details"');
  });

  it('renders headings with ids, footnotes, emoji, task lists and wrapped tables', () => {
    const md = `# Heading\n\nHello :rocket:[^1]\n\n- [x] done\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n[^1]: Note\n`;
    const html = renderMarkdownToHtml(md);
    expect(html).toContain('<h1 id="heading">Heading</h1>');
    expect(html).toContain('🚀');
    expect(html).toContain('footnote-ref-1');
    expect(html).toContain('task-list-item-checkbox');
    expect(html).toContain('md-table-frame');
  });

  it('normalizes Windows and percent-encoded local links for workspace navigation', () => {
    const html = renderMarkdownToHtml(
      '[readme](infra\\readme.md)\n\n[doc](docs\\My%20File(1).md)'
    );
    expect(html).toContain('data-href="infra/readme.md"');
    expect(html).toContain('data-href="docs/My File(1).md"');
    expect(html).not.toContain('%5C');
  });

  it('renders MPK-compatible alerts, task lists and encoded diagram placeholders', () => {
    const md = `> [!NOTE]\n> Alert body\n\n- [x] Done\n\n\`\`\`mermaid\ngraph TD\n  A --> B\n\`\`\`\n\n\`\`\`plantuml\n@startuml\nAlice -> Bob : Hi\n@enduml\n\`\`\`\n`;
    const html = renderMarkdownToHtml(md);
    expect(html).toContain('class="markdown-alert markdown-alert-note"');
    expect(html).toContain('class="markdown-alert-title"');
    expect(html).toContain('markdown-alert-icon');
    expect(html).toContain('class="task-list-container"');
    expect(html).toContain('data-diagram-kind="mermaid"');
    expect(html).toContain('data-source="graph%20TD');
    expect(html).toContain('data-diagram-kind="plantuml"');
    expect(html).not.toContain('language-mermaid');
  });
});

describe('formatDocument', () => {
  it('formats JSON and preserves YAML comments', () => {
    expect(formatDocument('a.json', '{"a":1}').content).toBe('{\n  "a": 1\n}\n');
    const yaml = '# comment\na:   1\n';
    const result = formatDocument('a.yaml', yaml);
    expect(result.content).toContain('# comment');
    expect(result.content).toContain('a: 1');
  });

  it('returns an error for invalid JSON', () => {
    const result = formatDocument('a.json', '{bad');
    expect(result.error).toBeTruthy();
    expect(result.content).toBe('{bad');
  });
});

describe('diagnostics', () => {
  const files = [
    { projectKey: 'p', path: 'openapi.yaml', type: 'file' as const, content: 'openapi: 3.0.3\n' },
    { projectKey: 'p', path: 'auth.dbml', type: 'file' as const, content: 'Table users {\n id int\n}\n' }
  ];

  it('flags invalid YAML and missing $ref files', () => {
    const yamlDiag = computeDiagnostics('openapi.yaml', 'openapi: [1, 2\n', files);
    expect(yamlDiag.some((d) => d.severity === 'error')).toBe(true);
    const refDiag = computeDiagnostics('openapi.yaml', 'openapi: 3.0.3\npaths:\n  /x:\n    $ref: "./missing.yaml"\n', files);
    expect(refDiag.some((d) => d.message.includes('Referenced file not found'))).toBe(true);
  });

  it('flags unclosed markdown fences, missing PlantUML includes and unknown DBML tables', () => {
    const md = computeDiagnostics('doc.md', '```js\nconst a = 1;\n', files);
    expect(md.some((d) => d.message.includes('Unclosed fenced code block'))).toBe(true);
    const pumlInMd = computeDiagnostics('doc.md', '```plantuml\n@startuml\n!include ./missing.puml\n@enduml\n```\n', files);
    expect(pumlInMd.some((d) => d.message.includes('PlantUML include not found'))).toBe(true);
    const dbml = computeDiagnostics('auth.dbml', 'Table users {\n id int\n}\nRef: posts.user_id > users.id\n', files);
    expect(dbml.some((d) => d.message.includes('Unknown table in Ref: posts'))).toBe(true);
  });
});

describe('local path references', () => {
  it('decodes marked-encoded Windows paths while keeping query/fragment suffixes', () => {
    expect(decodeLocalReferencePath('infra%5Creadme.md#intro')).toBe('infra/readme.md#intro');
    expect(decodeLocalReferencePath('docs/My%20File(1).md')).toBe('docs/My File(1).md');
    expect(decodeLocalReferencePath('diagrams/100%25.png')).toBe('diagrams/100%.png');
    expect(resolvePath('infra/guide.md', 'infra\\readme.md')).toBe('infra/infra/readme.md');
  });
});

describe('symbol refs and workspace search', () => {
  it('extracts and renames a symbol with word boundaries', () => {
    const content = 'User and UserProfile and "User"';
    const at = getWordAt(content, 1);
    expect(at?.word).toBe('User');
    const renamed = replaceSymbol(content, 'User', 'Account');
    expect(renamed.count).toBe(2);
    expect(renamed.content).toBe('Account and UserProfile and "Account"');
  });

  it('finds a pointer definition line and handles pointer escapes', () => {
    const yaml = 'openapi: 3.0.3\npaths:\n  /users:\n    get: {}\ncomponents:\n  schemas:\n    User:\n      type: object\n';
    expect(findPointerLine('openapi.yaml', yaml, '#/components/schemas/User')).toBe(7);
    expect(findPointerLine('openapi.yaml', yaml, '#/paths/~1users')).toBe(3);
  });

  it('searches and replaces across workspace files', () => {
    const files = [
      { projectKey: 'p', path: 'a.md', type: 'file' as const, content: 'hello world\nhello again' },
      { projectKey: 'p', path: 'b.md', type: 'file' as const, content: 'no match' }
    ];
    const result = searchWorkspace(files, 'HELLO');
    expect(result.matches).toHaveLength(2);
    expect(result.matches[0].line).toBe(1);
    expect(result.matches[0].column).toBe(1);
    const replaced = replaceInContent(files[0].content, 'hello', 'hi');
    expect(replaced.count).toBe(2);
    expect(replaced.content).toBe('hi world\nhi again');
  });
});
