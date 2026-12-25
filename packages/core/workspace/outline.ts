import { isDbmlPath, isJsonPath, isMarkdownPath, isYamlPath } from './path-utils';

export type OutlineKind = 'heading' | 'path' | 'operation' | 'schema' | 'component' | 'table' | 'enum' | 'group' | 'key';

export interface OutlineItem {
  id: string;
  label: string;
  kind: OutlineKind;
  level: number;
  line: number; // 1-based
  column?: number;
}

let uid = 0;
function makeId(kind: string, line: number): string {
  uid += 1;
  return `${kind}-${line}-${uid}`;
}

function buildMarkdownOutline(content: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  const lines = content.split('\n');
  let fenceChar: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*(`{3,}|~{3,})/);
    if (fence) {
      const ch = fence[1][0];
      if (!fenceChar) fenceChar = ch;
      else if (fenceChar === ch) fenceChar = null;
      continue;
    }
    if (fenceChar) continue;
    const m = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (m) {
      const raw = m[2].replace(/[*_`~]/g, '').trim();
      items.push({
        id: makeId('heading', i + 1),
        label: raw || '(empty heading)',
        kind: 'heading',
        level: m[1].length,
        line: i + 1
      });
    }
  }
  return items;
}

const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace']);
const COMPONENT_SECTIONS = new Set([
  'schemas',
  'responses',
  'parameters',
  'examples',
  'requestBodies',
  'headers',
  'securitySchemes',
  'links',
  'callbacks',
  'pathItems'
]);

function buildYamlOutline(content: string): OutlineItem[] {
  const lines = content.split('\n');
  const items: OutlineItem[] = [];
  const isSpec = /\b(openapi|swagger|paths)\s*:/.test(content);
  if (!isSpec) {
    // Generic YAML: top-level and second-level keys.
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim() || line.trim().startsWith('#')) continue;
      const m = line.match(/^(\s*)["']?([^"'#:\n]+?)["']?\s*:/);
      if (!m) continue;
      const indent = m[1].length;
      if (indent === 0 || indent === 2) {
        items.push({
          id: makeId('key', i + 1),
          label: m[2].trim(),
          kind: 'key',
          level: indent === 0 ? 1 : 2,
          line: i + 1
        });
      }
    }
    return items;
  }

  let section = '';
  let componentSection = '';
  let inPaths = false;
  let currentPathIndent = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indentMatch = line.match(/^(\s*)/);
    const indent = indentMatch ? indentMatch[1].length : 0;
    const keyMatch = line.match(/^\s*(?:-\s+)?["']?([^"'#:\n]+?)["']?\s*:(.*)$/);
    if (!keyMatch) continue;
    const key = keyMatch[1].trim();
    const rest = keyMatch[2] ?? '';

    if (indent === 0) {
      if (key === 'paths') {
        inPaths = true;
        section = 'paths';
        currentPathIndent = -1;
      } else if (key === 'components') {
        inPaths = false;
        section = 'components';
        componentSection = '';
      } else if (key === 'info') {
        inPaths = false;
        section = 'info';
      } else {
        inPaths = false;
        section = key;
      }
      continue;
    }

    if (section === 'paths' && inPaths) {
      if (key.startsWith('/')) {
        items.push({
          id: makeId('path', i + 1),
          label: key,
          kind: 'path',
          level: 1,
          line: i + 1,
          column: indent
        });
        currentPathIndent = indent;
      } else if (currentPathIndent >= 0 && indent > currentPathIndent && HTTP_METHODS.has(key.toLowerCase())) {
        items.push({
          id: makeId('op', i + 1),
          label: key.toUpperCase(),
          kind: 'operation',
          level: 2,
          line: i + 1,
          column: indent
        });
      }
    } else if (section === 'components') {
      if (indent === 2 && COMPONENT_SECTIONS.has(key)) {
        componentSection = key;
      } else if (componentSection && indent > 2) {
        const expectedIndent = componentSection === 'securitySchemes' ? indent : 4;
        // Capture direct children of the component section (usually indent 4).
        if (indent <= expectedIndent + 0 && indent > 2) {
          items.push({
            id: makeId('schema', i + 1),
            label: key,
            kind: 'schema',
            level: 1,
            line: i + 1,
            column: indent
          });
        }
      }
    }
    void rest;
  }
  return items;
}

function findJsonLine(lines: string[], value: string, startLine: number, indent: number): number {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^(\\s*)"${escaped}"\\s*:`);
  for (let i = startLine; i < lines.length; i++) {
    const m = lines[i].match(re);
    if (m && (indent < 0 || m[1].length === indent)) return i + 1;
  }
  return startLine + 1;
}

function buildJsonOutline(content: string): OutlineItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
  const root = parsed as Record<string, unknown>;
  if (!root.openapi && !root.swagger && !root.paths) return [];
  const lines = content.split('\n');
  const items: OutlineItem[] = [];
  let searchLine = 0;

  if (root.paths && typeof root.paths === 'object' && !Array.isArray(root.paths)) {
    for (const [path, pathItem] of Object.entries(root.paths as Record<string, unknown>)) {
      const line = findJsonLine(lines, path, searchLine, -1);
      searchLine = line - 1;
      items.push({ id: makeId('path', line), label: path, kind: 'path', level: 1, line });
      if (pathItem && typeof pathItem === 'object' && !Array.isArray(pathItem)) {
        for (const method of Object.keys(pathItem as Record<string, unknown>)) {
          if (HTTP_METHODS.has(method.toLowerCase())) {
            items.push({
              id: makeId('op', line),
              label: method.toUpperCase(),
              kind: 'operation',
              level: 2,
              line
            });
          }
        }
      }
    }
  }
  const components = root.components as Record<string, unknown> | undefined;
  if (components && typeof components === 'object') {
    for (const section of COMPONENT_SECTIONS) {
      const entries = components[section];
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) continue;
      for (const name of Object.keys(entries as Record<string, unknown>)) {
        const line = findJsonLine(lines, name, 0, -1);
        items.push({ id: makeId('schema', line), label: name, kind: 'schema', level: 1, line });
      }
    }
  }
  return items;
}

function buildDbmlOutline(content: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  const lines = content.split('\n');
  let inBlockComment = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (inBlockComment) {
      if (line.includes('*/')) inBlockComment = false;
      continue;
    }
    if (line.includes('/*')) {
      inBlockComment = true;
      continue;
    }
    if (line.trim().startsWith('//')) continue;
    const tableMatch = line.match(/^\s*Table\s+(?:[A-Za-z0-9_]+\.)?([A-Za-z0-9_."]+)/);
    if (tableMatch) {
      items.push({
        id: makeId('table', i + 1),
        label: tableMatch[1].replace(/["']/g, ''),
        kind: 'table',
        level: 1,
        line: i + 1
      });
      continue;
    }
    const groupMatch = line.match(/^\s*TableGroup\s+([A-Za-z0-9_]+)/);
    if (groupMatch) {
      items.push({ id: makeId('group', i + 1), label: groupMatch[1], kind: 'group', level: 1, line: i + 1 });
      continue;
    }
    const enumMatch = line.match(/^\s*Enum\s+([A-Za-z0-9_]+)/);
    if (enumMatch) {
      items.push({ id: makeId('enum', i + 1), label: enumMatch[1], kind: 'enum', level: 1, line: i + 1 });
    }
  }
  return items;
}

export function buildOutline(path: string, content: string): OutlineItem[] {
  if (!path || !content) return [];
  if (isMarkdownPath(path)) return buildMarkdownOutline(content);
  if (isDbmlPath(path)) return buildDbmlOutline(content);
  if (isJsonPath(path)) return buildJsonOutline(content);
  if (isYamlPath(path)) return buildYamlOutline(content);
  return buildMarkdownOutline(content);
}

export function findActiveOutlineItem(items: OutlineItem[], line: number): OutlineItem | null {
  let active: OutlineItem | null = null;
  for (const item of items) {
    if (item.line <= line) active = item;
    else break;
  }
  return active;
}
