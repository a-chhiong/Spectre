import { describe, expect, it } from 'vitest';
import {
  classifyStructuredDocument,
  countStructuredNodes,
  isOpenApiRootContent,
  parseStructuredContent
} from '../packages/core/openapi/structured-document.js';

function file(path: string, content: string) {
  return { projectKey: 'p', path, type: 'file' as const, content };
}

describe('structured-document classification', () => {
  const root = file(
    'openapi/openapi.yaml',
    'openapi: 3.0.3\npaths:\n  /users:\n    $ref: "./paths/users.yaml"\n'
  );
  const pathFragment = file(
    'openapi/paths/users.yaml',
    'get:\n  responses:\n    "200":\n      content:\n        application/json:\n          schema:\n            $ref: "../components/schemas/user.yaml"\n'
  );
  const schemaFragment = file('openapi/components/schemas/user.yaml', 'type: object\nproperties:\n  id:\n    type: string\n');
  const customRoot = file('docs/custom-api.yaml', 'openapi: 3.0.3\npaths: {}\n');
  const plainYaml = file('config/settings.yaml', 'debug: true\nport: 8080\n');
  const plainJson = file('package.json', '{"name":"demo","version":"1.0.0"}');
  const unreferencedSchema = file('schemas/order.yaml', 'type: object\n');

  const files = [root, pathFragment, schemaFragment, customRoot, plainYaml, plainJson, unreferencedSchema];

  it('routes OpenAPI roots and referenced fragments to Swagger', () => {
    expect(classifyStructuredDocument(files, root)).toBe('swagger');
    expect(classifyStructuredDocument(files, customRoot)).toBe('swagger');
    expect(classifyStructuredDocument(files, pathFragment)).toBe('swagger');
    expect(classifyStructuredDocument(files, schemaFragment)).toBe('swagger');
  });

  it('classifies coexisting YAML and JSON OpenAPI specs and shared JSON schema fragments as Swagger', () => {
    const yamlRoot = file(
      'openapi/openapi.yaml',
      'openapi: 3.0.3\ninfo:\n  title: Main\n  version: 1.0.0\npaths:\n  /products:\n    $ref: "./paths/products.yaml"\ncomponents:\n  schemas:\n    ApiError:\n      $ref: "./components/schemas/error.json"\n'
    );
    const jsonRoot = file(
      'openapi/openapi.json',
      JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'Partner', version: '1.0.0' },
        paths: {},
        components: { schemas: { ApiError: { $ref: './components/schemas/error.json' } } }
      })
    );
    const yamlOnlyPath = file(
      'openapi/paths/products.yaml',
      'get:\n  responses:\n    "200":\n      description: OK\n'
    );
    const sharedJsonError = file(
      'openapi/components/schemas/error.json',
      JSON.stringify({ type: 'object', properties: { detail: { type: 'string' } } })
    );
    const coexisting = [jsonRoot, yamlRoot, yamlOnlyPath, sharedJsonError];
    expect(classifyStructuredDocument(coexisting, yamlRoot)).toBe('swagger');
    expect(classifyStructuredDocument(coexisting, jsonRoot)).toBe('swagger');
    expect(classifyStructuredDocument(coexisting, yamlOnlyPath)).toBe('swagger');
    expect(classifyStructuredDocument(coexisting, sharedJsonError)).toBe('swagger');
  });

  it('routes conventional YAML/JSON to the generic tree viewer', () => {
    expect(classifyStructuredDocument(files, plainYaml)).toBe('yaml');
    expect(classifyStructuredDocument(files, plainJson)).toBe('json');
    expect(classifyStructuredDocument(files, unreferencedSchema)).toBe('yaml');
  });

  it('parses valid and invalid content', () => {
    expect(parseStructuredContent('a.yaml', 'a: 1\nb:\n  - x\n')).toMatchObject({ ok: true, data: { a: 1, b: ['x'] } });
    expect(parseStructuredContent('a.json', '{"a":1}')).toMatchObject({ ok: true, data: { a: 1 } });
    expect(parseStructuredContent('a.json', '{bad').ok).toBe(false);
    expect(parseStructuredContent('a.yaml', 'a: [1, 2\n').ok).toBe(false);
    expect(isOpenApiRootContent('swagger: "2.0"\npaths: {}\n')).toBe(true);
    expect(isOpenApiRootContent('debug: true\n')).toBe(false);
  });

  it('counts nodes including primitives inside arrays and objects', () => {
    expect(countStructuredNodes({ a: 1, b: [true, null], c: { d: 'x' } })).toBe(7);
    expect(countStructuredNodes(null)).toBe(1);
    expect(countStructuredNodes({ a: { b: 1 } }, 2)).toBe(3);
  });
});
