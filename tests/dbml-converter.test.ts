import { describe, expect, it } from 'vitest';
import { Parser } from '@dbml/core';
import {
  compileDbmlToMarkdown,
  compileDbmlToPlantUml
} from '../packages/core/src/domain/dbml/dbml-converter.js';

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
    expect(md).toContain('data-label="Name"');
    expect(md).toContain('data-label="References"');
    expect(md).toContain('users.id');
    expect(md).toContain('Application users');
    expect(md).toContain('```plantuml');
    expect(md).not.toContain('```mermaid');
  });

  it('filters documentation to a single table when an active node path is supplied', () => {
    const database = parseSingleFile(SINGLE_FILE_DBML);
    const md = compileDbmlToMarkdown(database, 'index.dbml', 'table-public-users');

    expect(md).toContain('### Table: users');
    expect(md).toContain('data-table="users"');
    expect(md).not.toContain('data-table="posts"');
  });

  it('generates a PlantUML IE diagram with fields, stereotypes, and relationships', () => {
    const database = parseSingleFile(SINGLE_FILE_DBML);
    const puml = compileDbmlToPlantUml(database);

    expect(puml).toContain('@startuml');
    expect(puml).toContain('@enduml');
    expect(puml).toContain('entity "public.users" as t0');
    expect(puml).toContain('id : integer <<PK>>');
    expect(puml).toContain('author_id : integer <<FK>>');
    expect(puml).toContain('t0 ||--o{ t1 : "author_id"');
  });

  it('renders PlantUML diagrams in generated documentation', () => {
    const database = parseSingleFile(SINGLE_FILE_DBML);
    const md = compileDbmlToMarkdown(database, 'index.dbml', null);

    expect(md).toContain('```plantuml');
    expect(md).toContain('@startuml');
    expect(md).not.toContain('```mermaid');
  });

  it('applies PlantUML theme colors to ERD and enum diagrams', () => {
    const database = parseSingleFile(SINGLE_FILE_DBML);
    const plantUmlTheme = {
      entityBackground: '#e6f7f9',
      entityBorder: '#0faebd',
      textColor: '#1c2430',
      lineColor: '#667085'
    };

    const puml = compileDbmlToPlantUml(database, null, 'schema', { plantUmlTheme });
    expect(puml).toContain('skinparam backgroundColor transparent');
    expect(puml).toContain('BackgroundColor #e6f7f9');
    expect(puml).toContain('BorderColor #0faebd');
    expect(puml).toContain('FontColor #1c2430');
    expect(puml).toContain('AttributeFontColor #1c2430');
    expect(puml).toContain('ArrowColor #667085');

    const md = compileDbmlToMarkdown(database, 'index.dbml', null, { plantUmlTheme });
    expect(md).toContain('BackgroundColor #e6f7f9');

    const enumPuml = compileDbmlToPlantUml(database, 'enum-public-role', 'schema', { plantUmlTheme });
    expect(enumPuml).toContain('BackgroundColor #e6f7f9');
    expect(enumPuml).toContain('BorderColor #0faebd');
  });

  it('renders PlantUML enum diagrams when the enum view is active', () => {
    const database = parseSingleFile(SINGLE_FILE_DBML);
    const md = compileDbmlToMarkdown(database, 'index.dbml', 'enum-public-role');
    const enumDiagram = compileDbmlToPlantUml(database, 'enum-public-role');

    expect(md).toContain('```plantuml');
    expect(md).toContain('enum "role"');
    expect(md).toContain('admin');
    expect(md).not.toContain('classDiagram');
    expect(enumDiagram).toContain('enum "role"');
    expect(enumDiagram).toContain('member');
  });

  it('supports multi-file DBML projects via use statements', () => {
    const parser = new Parser();
    parser.setDbmlSource('/index.dbml', "use * from './auth'\n\nTable posts {\n  id integer [pk]\n  author_id integer [ref: > users.id]\n}\n");
    parser.setDbmlSource('/auth.dbml', 'Table users {\n  id integer [pk]\n  email varchar\n}\n');

    const database = parser.parseDbmlProject('/index.dbml');
    const md = compileDbmlToMarkdown(database, 'index.dbml');
    const puml = compileDbmlToPlantUml(database);

    expect(md).toContain('data-table="users"');
    expect(md).toContain('data-table="posts"');
    expect(md).toContain('```plantuml');
    expect(puml).toContain('entity "public.users"');
    expect(puml).toContain('entity "public.posts"');
    expect(puml).toMatch(/t\d+ \|\|--o\{ t\d+ : "author_id"/);
  });
});
