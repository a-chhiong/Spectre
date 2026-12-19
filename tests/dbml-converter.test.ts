import { describe, expect, it } from 'vitest';
import { Parser } from '@dbml/core';
import { compileDbmlToMarkdown, compileDbmlToMermaid } from '../src/utils/dbml-converter.js';

const SINGLE_FILE_DBML = `
Project Demo {
  database_type: 'PostgreSQL'
  Note: 'Demo schema'
}

Enum role {
  admin
  member
}

Table users {
  id integer [pk, increment]
  name varchar [not null]
  role role
  Note: 'Application users'
}

Table posts {
  id integer [pk]
  author_id integer [ref: > users.id]
  title varchar
}

TableGroup Blog {
  users
  posts
}
`;

function parseSingleFile(dbml: string) {
  return Parser.parse(dbml, 'dbml');
}

describe('dbml-converter', () => {
  it('compiles a parsed DBML document into documentation markdown', () => {
    const database = parseSingleFile(SINGLE_FILE_DBML);
    const md = compileDbmlToMarkdown(database, 'index.dbml');

    expect(md).toContain('Demo');
    expect(md).toContain('PostgreSQL');
    expect(md).toContain('Data Dictionary');
    expect(md).toContain('data-table="users"');
    expect(md).toContain('data-table="posts"');
    expect(md).toContain('data-enum="role"');
    expect(md).toContain('author_id');
    expect(md).toContain('users.id');
    expect(md).toContain('Application users');
  });

  it('filters documentation to a single table when an active node path is supplied', () => {
    const database = parseSingleFile(SINGLE_FILE_DBML);
    const md = compileDbmlToMarkdown(database, 'index.dbml', 'table-public-users');

    expect(md).toContain('### Table: users');
    expect(md).toContain('data-table="users"');
    expect(md).not.toContain('data-table="posts"');
  });

  it('generates a Mermaid ER diagram with keys and relationships', () => {
    const database = parseSingleFile(SINGLE_FILE_DBML);
    const mermaid = compileDbmlToMermaid(database);

    expect(mermaid).toContain('erDiagram');
    expect(mermaid).toContain('integer id PK');
    expect(mermaid).toContain('integer author_id FK');
    expect(mermaid).toContain('"public.users" ||--o{ "public.posts" : ""');
  });

  it('supports multi-file DBML projects via use statements', () => {
    const parser = new Parser();
    parser.setDbmlSource('/index.dbml', "use * from './auth'\n\nTable posts {\n  id integer [pk]\n  author_id integer [ref: > users.id]\n}\n");
    parser.setDbmlSource('/auth.dbml', 'Table users {\n  id integer [pk]\n  email varchar\n}\n');

    const database = parser.parseDbmlProject('/index.dbml');
    const md = compileDbmlToMarkdown(database, 'index.dbml');
    const mermaid = compileDbmlToMermaid(database);

    expect(md).toContain('data-table="users"');
    expect(md).toContain('data-table="posts"');
    expect(mermaid).toContain('"public.users" ||--o{ "public.posts"');
  });
});
