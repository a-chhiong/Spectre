// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Parser, type Database } from '@dbml/core';
import type { DbmlMenu } from '../packages/preview/viewers/dbml-menu.js';
import '../packages/preview/viewers/dbml-menu.js';

const SAMPLE_DBML = `
Project Demo {
  database_type: 'PostgreSQL'
}

Enum role {
  admin
  member
}

Table users {
  id integer [pk]
  name varchar
  role role
}

Table posts {
  id integer [pk]
  title varchar
}

TableGroup Blog {
  users
}
`;

function parseSample(): Database {
  return Parser.parse(SAMPLE_DBML, 'dbml');
}

async function createMenu(): Promise<DbmlMenu> {
  const el = document.createElement('dbml-menu') as DbmlMenu;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

function stubMatchMedia(matches: boolean): void {
  const mql = {
    matches,
    media: '(max-width: 720px)',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => true)
  } as unknown as MediaQueryList;
  const matchMedia = vi.fn(() => mql);
  vi.stubGlobal('matchMedia', matchMedia);
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
}

function labels(el: DbmlMenu): string[] {
  return Array.from(el.shadowRoot!.querySelectorAll('.dbml-tree-node > span:not(.node-count)')).map(
    (node) => node.textContent || ''
  );
}

describe('dbml-menu', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    stubMatchMedia(false);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders closed by default with an empty outline and no floating trigger', async () => {
    const el = await createMenu();
    expect(el.isOpen).toBe(false);
    expect(el.database).toBeNull();
    expect(el.buildSidebarTree()).toEqual([]);
    // The outline trigger lives in the viewer toolbar now.
    expect(el.shadowRoot!.querySelector('.dbml-menu-btn')).toBeNull();
    const panel = el.shadowRoot!.querySelector<HTMLElement>('.dbml-menu-panel')!;
    expect(panel.classList.contains('open')).toBe(false);
    expect(panel.getAttribute('aria-hidden')).toBe('true');
    expect(panel.getAttribute('role')).toBe('dialog');
    expect(panel.getAttribute('aria-label')).toBe('Table outline');
    expect(el.shadowRoot!.querySelectorAll('.dbml-tree-node')).toHaveLength(0);
  });

  it('builds schema-grouped tree from a parsed database', async () => {
    const el = await createMenu();
    el.database = parseSample();
    const tree = el.buildSidebarTree();
    expect(tree).toHaveLength(1);
    expect(tree[0]).toMatchObject({
      name: 'public',
      type: 'schema',
      path: 'schema-public'
    });
    expect(tree[0].children?.map((child) => [child.type, child.name, child.path])).toEqual([
      ['table', 'users', 'table-public-users'],
      ['table', 'posts', 'table-public-posts'],
      ['enum', 'role', 'enum-public-role']
    ]);
    await el.updateComplete;
    expect(labels(el)).toEqual(['public', 'users', 'posts', 'role']);
    expect(el.shadowRoot!.querySelector('.node-count')?.textContent).toBe('3');
    expect(el.shadowRoot!.querySelector('.dbml-tree-icon.schema')).not.toBeNull();
    expect(el.shadowRoot!.querySelector('.dbml-tree-icon.table')).not.toBeNull();
    expect(el.shadowRoot!.querySelector('.dbml-tree-icon.enum')).not.toBeNull();
  });

  it('builds tableGroup-grouped tree with standalone tables and enums at root', async () => {
    const el = await createMenu();
    el.database = parseSample();
    el.groupingMode = 'tableGroup';
    const tree = el.buildSidebarTree();
    expect(tree.map((node) => [node.type, node.name, node.path])).toEqual([
      ['group', 'Blog', 'tablegroup-public-Blog'],
      ['table', 'posts', 'table-public-posts'],
      ['enum', 'role', 'enum-public-role']
    ]);
    expect(tree[0].children?.map((child) => [child.name, child.path])).toEqual([
      ['users', 'table-public-users']
    ]);
    await el.updateComplete;
    expect(labels(el)).toEqual(['Blog', 'users', 'posts', 'role']);
    expect(el.shadowRoot!.querySelector('.dbml-tree-icon.group')).not.toBeNull();
  });

  it('handles missing schema names and tableGroup table metadata fallbacks', async () => {
    const el = await createMenu();
    el.database = {
      schemas: [
        {
          name: '',
          tables: [{ name: 'alpha' }],
          enums: [{ name: 'kind' }],
          tableGroups: []
        },
        {
          tables: [],
          enums: [],
          tableGroups: [
            {
              name: 'EmptyGroup',
              tables: [{ name: 'beta', schemaName: 'analytics' }]
            }
          ]
        }
      ]
    } as unknown as Database;
    const schemaTree = el.buildSidebarTree();
    expect(schemaTree.map((n) => n.path)).toEqual(['schema-public']);
    expect(schemaTree[0].children?.map((n) => n.path)).toEqual([
      'table-public-alpha',
      'enum-public-kind'
    ]);

    el.groupingMode = 'tableGroup';
    const groupTree = el.buildSidebarTree();
    expect(groupTree.map((n) => n.path)).toEqual([
      'tablegroup-public-EmptyGroup',
      'table-public-alpha',
      'enum-public-kind'
    ]);
    expect(groupTree[0].children).toEqual([
      { name: 'beta', type: 'table', path: 'table-analytics-beta' }
    ]);
  });

  it('opens from toolbar-controlled state and closes via close button, scrim, and Escape key', async () => {
    const el = await createMenu();
    const panel = el.shadowRoot!.querySelector<HTMLElement>('.dbml-menu-panel')!;
    const scrim = el.shadowRoot!.querySelector<HTMLElement>('.dbml-menu-scrim')!;
    const close = el.shadowRoot!.querySelector<HTMLButtonElement>('.panel-close')!;
    const changes: boolean[] = [];
    el.addEventListener('outline-open-change', (e) => {
      changes.push((e as CustomEvent<{ open: boolean }>).detail.open);
    });

    el.isOpen = true;
    await el.updateComplete;
    expect(panel.classList.contains('open')).toBe(true);
    expect(scrim.classList.contains('open')).toBe(true);
    expect(panel.getAttribute('aria-hidden')).toBe('false');

    scrim.click();
    await el.updateComplete;
    expect(el.isOpen).toBe(false);
    expect(changes).toEqual([false]);

    el.isOpen = true;
    await el.updateComplete;
    close.click();
    await el.updateComplete;
    expect(el.isOpen).toBe(false);
    expect(changes).toEqual([false, false]);

    el.isOpen = true;
    await el.updateComplete;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(el.isOpen).toBe(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.isOpen).toBe(false);
    expect(changes).toEqual([false, false, false]);
  });

  it('removes the window keydown listener when disconnected', async () => {
    const el = await createMenu();
    el.remove();
    el.isOpen = true;
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.isOpen).toBe(true);
  });

  it('toggles nodes through the arrow without selecting the row', async () => {
    const el = await createMenu();
    el.database = parseSample();
    await el.updateComplete;
    const nodeClicks = vi.fn();
    el.addEventListener('node-click', nodeClicks);

    const schemaNode = el.shadowRoot!.querySelector<HTMLElement>('.dbml-tree-node')!;
    const arrow = schemaNode.querySelector<SVGElement>('.dbml-tree-arrow')!;
    expect(labels(el)).toHaveLength(4);
    arrow.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await el.updateComplete;
    expect(el.collapsedPaths.has('schema-public')).toBe(true);
    expect(labels(el)).toEqual(['public']);
    expect(nodeClicks).not.toHaveBeenCalled();
    expect(arrow.classList.contains('open')).toBe(false);

    arrow.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await el.updateComplete;
    expect(el.collapsedPaths.has('schema-public')).toBe(false);
    expect(labels(el)).toHaveLength(4);
  });

  it('selects nodes, marks them active, and emits node-click', async () => {
    const el = await createMenu();
    el.database = parseSample();
    el.isOpen = true;
    await el.updateComplete;
    const events: string[] = [];
    el.addEventListener('node-click', (e) => events.push((e as CustomEvent).detail.path));

    const rows = Array.from(el.shadowRoot!.querySelectorAll<HTMLElement>('.dbml-tree-node'));
    const postsRow = rows.find((row) => row.textContent?.includes('posts'))!;
    postsRow.click();
    await el.updateComplete;
    expect(el.activeNodePath).toBe('table-public-posts');
    expect(events).toEqual(['table-public-posts']);
    expect(postsRow.classList.contains('active')).toBe(true);
    expect(el.isOpen).toBe(true);
  });

  it('closes the modal outline on phones when selecting an entity', async () => {
    stubMatchMedia(true);
    const el = await createMenu();
    el.isOpen = true;
    const events: string[] = [];
    el.addEventListener('node-click', (e) => events.push((e as CustomEvent).detail.path));
    el.scrollToEntity('table-public-users');
    expect(el.activeNodePath).toBe('table-public-users');
    expect(el.isOpen).toBe(false);
    expect(events).toEqual(['table-public-users']);
  });

  it('switches grouping mode, clears collapsed paths, and handles same-mode no-op', async () => {
    const el = await createMenu();
    el.database = parseSample();
    el.collapsedPaths = new Set(['schema-public']);
    const modes: string[] = [];
    el.addEventListener('grouping-mode-change', (e) =>
      modes.push((e as CustomEvent).detail.mode)
    );

    el.setGroupingMode('schema');
    expect(modes).toEqual([]);
    expect(el.collapsedPaths.has('schema-public')).toBe(true);

    el.setGroupingMode('tableGroup');
    expect(modes).toEqual(['tableGroup']);
    expect(el.groupingMode).toBe('tableGroup');
    expect(el.collapsedPaths.size).toBe(0);
  });

  it('renders active grouping buttons and switches through footer buttons', async () => {
    const el = await createMenu();
    el.database = parseSample();
    await el.updateComplete;
    const buttons = Array.from(el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.group-btn'));
    expect(buttons.map((b) => b.textContent)).toEqual(['Schemas', 'Groups']);
    expect(buttons[0].classList.contains('active')).toBe(true);
    buttons[1].click();
    await el.updateComplete;
    expect(buttons[0].classList.contains('active')).toBe(false);
    expect(buttons[1].classList.contains('active')).toBe(true);
    expect(labels(el)).toEqual(['Blog', 'users', 'posts', 'role']);
  });

  it('filters the tree through search input and clear button', async () => {
    const el = await createMenu();
    el.database = parseSample();
    await el.updateComplete;
    const input = el.shadowRoot!.querySelector<HTMLInputElement>('.panel-search input')!;
    expect(input.placeholder).toBe('Search tables...');

    input.value = 'posts';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    expect(el.searchValue).toBe('posts');
    expect(labels(el)).toEqual(['public', 'posts']);
    const clear = el.shadowRoot!.querySelector<HTMLButtonElement>('.search-clear');
    expect(clear).not.toBeNull();

    input.value = 'role';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    expect(labels(el)).toEqual(['public', 'role']);

    input.value = 'missing';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    expect(labels(el)).toEqual([]);

    input.value = '   ';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    expect(labels(el)).toHaveLength(4);

    input.value = 'users';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await el.updateComplete;
    el.shadowRoot!.querySelector<HTMLButtonElement>('.search-clear')!.click();
    await el.updateComplete;
    expect(el.searchValue).toBe('');
    expect(input.value).toBe('');
    expect(labels(el)).toHaveLength(4);
  });
});
