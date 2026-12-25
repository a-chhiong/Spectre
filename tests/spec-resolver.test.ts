import { describe, expect, it } from 'vitest';
import { resolverService, sanitizeSpec } from '../packages/core/src/domain/openapi/spec-resolver.js';

type FileEntry = {
  projectKey: string;
  path: string;
  content: string;
  type: 'file' | 'dir';
};

function file(path: string, content: string): FileEntry {
  return { projectKey: 'test', path, content, type: 'file' };
}

describe('resolverService.resolve', () => {
  it('resolves multi-file $ref links including JSON pointers and raw Markdown', () => {
    const files: FileEntry[] = [
      file(
        'api/openapi.yaml',
        `openapi: 3.0.3
info:
  title: Demo
  description:
    $ref: "./description.md"
paths:
  /users:
    $ref: "./paths/users.yaml"
`
      ),
      file('api/description.md', 'Demo API documentation.'),
      file(
        'api/paths/users.yaml',
        `get:
  responses:
    '200':
      description: OK
      content:
        application/json:
          schema:
            $ref: "../schemas.yaml#/User"
`
      ),
      file(
        'api/schemas.yaml',
        `User:
  type: object
  properties:
    id:
      type: string
`
      ),
    ];

    const result = resolverService.resolve(files, 'api/openapi.yaml');

    expect(result.errors).toEqual([]);
    expect(result.spec?.info?.description).toBe('Demo API documentation.');
    expect(result.spec?.paths?.['/users']?.get?.responses?.['200']?.content?.['application/json']?.schema).toEqual({
      type: 'object',
      properties: { id: { type: 'string' } },
    });
    expect([...result.resolvedFiles]).toEqual(
      expect.arrayContaining(['api/openapi.yaml', 'api/description.md', 'api/paths/users.yaml', 'api/schemas.yaml'])
    );
  });

  it('reports missing referenced files and leaves a placeholder $ref', () => {
    const files: FileEntry[] = [
      file(
        'openapi.yaml',
        `openapi: 3.0.3
paths:
  /items:
    $ref: "./missing.yaml"
`
      ),
    ];

    const result = resolverService.resolve(files, 'openapi.yaml');

    expect(result.errors.some((e) => e.includes('Could not find referenced file'))).toBe(true);
    const ref = result.spec?.paths?.['/items']?.$ref as string;
    expect(ref).toContain('#/errors/NotFound_');
  });

  it('detects circular file references without recursing forever', () => {
    const files: FileEntry[] = [
      file('openapi.yaml', `openapi: 3.0.3\ncomponents:\n  schemas:\n    A:\n      $ref: "./a.yaml"\n`),
      file('a.yaml', `type: object\nproperties:\n  b:\n    $ref: "./b.yaml"\n`),
      file('b.yaml', `type: object\nproperties:\n  a:\n    $ref: "./a.yaml"\n`),
    ];

    const result = resolverService.resolve(files, 'openapi.yaml');

    expect(result.spec).toBeTruthy();
    expect(result.errors.some((e) => e.includes('Circular reference cycle detected'))).toBe(true);
  });

  it('falls back to a common entrypoint name when the exact path is not found', () => {
    const files: FileEntry[] = [
      file('service/api/openapi.yaml', 'openapi: 3.0.3\npaths: {}\n'),
    ];

    const result = resolverService.resolve(files, 'openapi.yaml');

    expect(result.errors).toEqual([]);
    expect(result.resolvedFiles.has('service/api/openapi.yaml')).toBe(true);
    expect(result.spec?.openapi).toBe('3.0.3');
  });

  it('returns an error when no root file exists', () => {
    const result = resolverService.resolve([], 'openapi.yaml');
    expect(result.spec).toBeNull();
    expect(result.errors[0]).toContain('not found');
  });
});

describe('sanitizeSpec', () => {
  it('wraps parameter types in schema, fills array items, and strips null values', () => {
    const spec = {
      parameters: [
        { name: 'limit', in: 'query', type: 'integer', format: 'int32', default: null },
        { name: 'filter', in: 'query' },
      ],
      schema: { type: 'array' },
      nullable: null,
    };

    const sanitized = sanitizeSpec(spec) as typeof spec & {
      parameters: Array<Record<string, unknown>>;
      schema: { type: string; items?: { type: string } };
    };

    expect(sanitized.parameters[0].schema).toEqual({
      type: 'integer',
      format: 'int32',
      enum: undefined,
      default: undefined,
      pattern: undefined,
      items: undefined,
    });
    expect(sanitized.parameters[0].default).toBeUndefined();
    expect(sanitized.parameters[1].schema).toEqual({ type: 'string' });
    expect(sanitized.schema.items).toEqual({ type: 'string' });
    expect('nullable' in sanitized).toBe(false);
  });
});
