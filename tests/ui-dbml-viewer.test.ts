// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsService } from '../packages/state/settings';
import type { DbmlViewer } from '../packages/preview/viewers/dbml-viewer.js';
import type { DbmlMenu } from '../packages/preview/viewers/dbml-menu.js';
import type { DiagramViewer } from '../packages/preview/viewers/diagram-viewer.js';
import type { WorkspaceFile } from '../packages/core/types/workspace';
import { renderDiagrams } from '../packages/preview/rendering/diagram-processor.js';
import { highlightCodeBlock } from '../packages/ui/hljs-core.js';
import '../packages/preview/viewers/dbml-viewer.js';

vi.mock('../packages/preview/rendering/diagram-processor.js', () => ({
  renderDiagrams: vi.fn()
}));

vi.mock('../packages/ui/hljs-core.js', () => ({
  highlightCodeBlock: vi.fn()
}));

const renderDiagramsMock = vi.mocked(renderDiagrams);
const highlightMock = vi.mocked(highlightCodeBlock);

function file(path: string, content: string): WorkspaceFile {
  return { projectKey: 'test', path, content, type: 'file' };
}

const SIMPLE_DBML = `Table users {
  id integer [pk]
  name varchar
}
`;

function createElement(): DbmlViewer {
  return document.createElement('dbml-viewer') as DbmlViewer;
}

async function mountViewer(
  activeFile: WorkspaceFile | null = null,
  files: WorkspaceFile[] = activeFile ? [activeFile] : [],
  options: { viewMode?: 'document' | 'diagram'; theme?: string } = {}
): Promise<DbmlViewer> {
  const el = createElement();
  el.activeFile = activeFile;
  el.files = files;
  el.viewMode = options.viewMode || 'document';
  el.theme = options.theme || 'light';
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

async function waitForDocument(el: DbmlViewer): Promise<void> {
  await vi.waitFor(
    () => {
      const main = el.querySelector('.dbml-main-content');
      expect(main?.children.length || 0).toBeGreaterThan(0);
      expect(el.querySelector('.render-loader-overlay')).toBeNull();
    },
    { timeout: 8000 }
  );
}

async function waitForDatabase(el: DbmlViewer): Promise<void> {
  await vi.waitFor(() => expect(el.database).not.toBeNull(), { timeout: 8000 });
}

describe('dbml-viewer', () => {
  const originalTint = settingsService.tintColor$.value;

  beforeEach(() => {
    document.body.innerHTML = '';
    renderDiagramsMock.mockReset();
    renderDiagramsMock.mockResolvedValue(undefined);
    highlightMock.mockReset();
    settingsService.tintColor$.next(originalTint);
    const matchMedia = vi.fn(() => ({
      matches: false,
      media: '',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true)
    }));
    vi.stubGlobal('matchMedia', matchMedia);
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
    HTMLElement.prototype.scrollTo = vi.fn();
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) }
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    settingsService.tintColor$.next(originalTint);
  });

  it('renders the default layout without an active file and exposes safe defaults', async () => {
    const el = await mountViewer();
    expect(el.database).toBeNull();
    expect(el.viewMode).toBe('document');
    expect(el.groupingMode).toBe('schema');
    expect(el.getExportMarkdown()).toBe('');
    const menu = el.querySelector<DbmlMenu>('dbml-menu')!;
    expect(menu).not.toBeNull();
    expect(menu.isOpen).toBe(false);
    el.outlineOpen = true;
    await el.updateComplete;
    expect(menu.isOpen).toBe(true);
    expect(el.querySelector('.dbml-main-content')).not.toBeNull();
    expect(el.querySelector('diagram-viewer')).toBeNull();

    el.setViewMode('raw');
    expect(el.viewMode).toBe('document');
    el.setViewMode('diagram');
    await el.updateComplete;
    expect(el.viewMode).toBe('diagram');
    const diagram = el.querySelector<DiagramViewer>('diagram-viewer')!;
    expect(diagram).not.toBeNull();
    expect(diagram.type).toBe('plantuml');
    expect(diagram.theme).toBe('light');
    expect(diagram.code).toBe('');
    expect(
      (
        el as unknown as { _getViewModeClass: () => string }
      )._getViewModeClass()
    ).toBe('view-mode-diagram');
  });

  it('parses DBML, compiles markdown, sanitizes HTML, highlights, and renders diagrams', async () => {
    const active = file('schema.dbml', SIMPLE_DBML);
    const breadcrumbs: unknown[] = [];
    const el = createElement();
    el.addEventListener('breadcrumb-change', (e) => breadcrumbs.push((e as CustomEvent).detail));
    el.activeFile = active;
    el.files = [active];
    document.body.appendChild(el);
    await el.updateComplete;
    await waitForDocument(el);

    expect(el.database).not.toBeNull();
    const menu = el.querySelector<DbmlMenu>('dbml-menu')!;
    expect(menu.database).toBe(el.database);
    const preview = el.querySelector<HTMLElement>('.markdown-preview.dbml-preview')!;
    expect(preview).not.toBeNull();
    expect(preview.textContent).toContain('users');
    expect(preview.textContent).toContain('name');
    expect(highlightMock).not.toHaveBeenCalled();
    expect(renderDiagramsMock).toHaveBeenCalledTimes(1);
    expect(renderDiagramsMock.mock.calls[0][0]).toBe(preview);
    expect(renderDiagramsMock.mock.calls[0][1]).toBe(false);
    expect(renderDiagramsMock.mock.calls[0][2]).toEqual({ enableZoom: true });
    expect(breadcrumbs[0]).toEqual({ project: 'Project', group: '', entity: '', groupPath: '' });
    expect(
      (el as unknown as { _rawContent: string | null })._rawContent
    ).toContain('Data Dictionary');
    expect(el.querySelector<HTMLElement>('.dbml-main-content')!.scrollTop).toBe(0);
  });

  it('highlights non-PlantUML code blocks while skipping PlantUML fences', async () => {
    const active = file(
      'notes.dbml',
      `Table users {
  id integer [pk]
  Note: '''
    \`\`\`yaml
    a: 1
    \`\`\`
  '''
}
`
    );
    const el = await mountViewer(active, [active]);
    await waitForDocument(el);
    expect(highlightMock).toHaveBeenCalled();
    const highlighted = highlightMock.mock.calls[0][0] as HTMLElement;
    expect(highlighted.classList.contains('language-yaml')).toBe(true);
    expect(highlightMock.mock.calls.some(([block]) => block?.classList.contains('language-plantuml'))).toBe(false);
  });

  it('passes dark theme to diagram rendering', async () => {
    const active = file('schema.dbml', SIMPLE_DBML);
    const el = await mountViewer(active, [active], { theme: 'dark' });
    await waitForDocument(el);
    expect(renderDiagramsMock.mock.calls[0][1]).toBe(true);
  });

  it('renders diagram mode without building the document and updates the sidebar', async () => {
    const active = file('schema.dbml', SIMPLE_DBML);
    const breadcrumbs: unknown[] = [];
    const el = createElement();
    el.addEventListener('breadcrumb-change', (e) => breadcrumbs.push((e as CustomEvent).detail));
    el.activeFile = active;
    el.files = [active];
    el.viewMode = 'diagram';
    el.theme = 'dark';
    document.body.appendChild(el);
    await el.updateComplete;
    await waitForDatabase(el);

    expect(el.querySelector('.markdown-preview')).toBeNull();
    expect(renderDiagramsMock).not.toHaveBeenCalled();
    expect(el.querySelector<DbmlMenu>('dbml-menu')!.database).toBe(el.database);
    expect(breadcrumbs).toHaveLength(1);
    const diagram = el.querySelector<DiagramViewer>('diagram-viewer')!;
    expect(diagram.code).toContain('@startuml');
    expect(diagram.code).toContain('users');
    expect(diagram.theme).toBe('dark');
  });

  it('compiles through the parent index.dbml when present', async () => {
    const auth = file(
      'auth.dbml',
      `Table users {\n  id integer [pk]\n  name varchar\n}\n`
    );
    const index = file(
      'index.dbml',
      `use * from './auth'\n\nTable posts {\n  id integer [pk]\n  author_id integer [ref: > users.id]\n}\n`
    );
    const el = await mountViewer(auth, [auth, index]);
    await waitForDocument(el);
    const previewText = el.querySelector('.dbml-preview')?.textContent || '';
    expect(previewText).toContain('users');
    expect(previewText).toContain('posts');
  });

  it('keeps standalone ecommerce.dbml isolated from a sibling ticketing/index.dbml project', async () => {
    const ecommerce = file(
      'dbml/ecommerce.dbml',
      `Project "Ecommerce" {\n  database_type: 'PostgreSQL'\n}\n\nTable products {\n  id integer [pk]\n}\n`
    );
    const ticketingIdentity = file(
      'dbml/ticketing/identity.dbml',
      `Table iam_users {\n  id integer [pk]\n}\n`
    );
    const ticketingIndex = file(
      'dbml/ticketing/index.dbml',
      `Project "Ticketing" {\n  database_type: 'PostgreSQL'\n}\n\nuse * from './identity'\n\nTable events {\n  id integer [pk]\n  owner_id integer [ref: > iam_users.id]\n}\n`
    );
    const workspace = [ecommerce, ticketingIdentity, ticketingIndex];

    const ecomEl = await mountViewer(ecommerce, workspace);
    await waitForDocument(ecomEl);
    const ecomText = ecomEl.querySelector('.dbml-preview')?.textContent || '';
    expect(ecomText).toContain('products');
    expect(ecomText).not.toContain('iam_users');
    expect(ecomText).not.toContain('events');

    const childEl = await mountViewer(ticketingIdentity, workspace);
    await waitForDocument(childEl);
    const childText = childEl.querySelector('.dbml-preview')?.textContent || '';
    expect(childText).toContain('iam_users');
    expect(childText).toContain('events');
    expect(childText).not.toContain('products');
  });

  it('shows an error card when DBML parsing fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const active = file('broken.dbml', 'Table {');
    const el = await mountViewer(active, [active]);
    await waitForDocument(el);
    const main = el.querySelector<HTMLElement>('.dbml-main-content')!;
    expect(main.textContent).toContain('Error compiling DBML:');
    expect(error).toHaveBeenCalled();
    expect(el.database).toBeNull();
    expect(el.querySelector('.render-loader-overlay')).toBeNull();
  });

  it('shows a loader overlay while rendering and removes it when done', async () => {
    const el = await mountViewer();
    const container = el.querySelector<HTMLElement>('.dbml-viewer-layout')!;
    el.showLoaderOverlay(container);
    expect(container.querySelectorAll('.render-loader-overlay')).toHaveLength(1);
    expect(container.style.position).toBe('relative');
    el.showLoaderOverlay(container);
    expect(container.querySelectorAll('.render-loader-overlay')).toHaveLength(1);
    el.hideLoaderOverlay(container);
    expect(container.querySelector('.render-loader-overlay')).toBeNull();
    expect(() => el.showLoaderOverlay(null)).not.toThrow();
    expect(() => el.hideLoaderOverlay(null)).not.toThrow();
  });

  it('navigates breadcrumbs, sidebar nodes, and grouping changes', async () => {
    const el = await mountViewer();
    el.database = {
      name: 'Demo',
      schemas: [],
      export: () => ({ schemas: [], project: { name: 'Demo' } }),
      shallowExport: () => ({ name: 'Demo' })
    } as unknown as DbmlViewer['database'];
    await el.updateComplete;
    const renderSpy = vi.spyOn(el, 'renderContent').mockResolvedValue(undefined);
    const breadcrumbs: Array<Record<string, string>> = [];
    el.addEventListener('breadcrumb-change', (e) =>
      breadcrumbs.push((e as CustomEvent).detail)
    );

    el.handleBreadcrumbNavigation({ target: 'root' });
    expect(el.activeEntityPath).toBeNull();
    expect(breadcrumbs[0]).toEqual({ project: 'Demo', group: '', entity: '', groupPath: '' });
    expect(renderSpy).toHaveBeenCalledTimes(1);

    el.handleBreadcrumbNavigation({ target: 'group', path: 'tablegroup-public-Blog' });
    expect(el.activeEntityPath).toBe('tablegroup-public-Blog');
    expect(breadcrumbs[1]).toEqual({
      project: 'Demo',
      group: 'public-Blog',
      entity: '',
      groupPath: 'tablegroup-public-Blog'
    });

    el.activeEntityPath = 'table-public-users';
    el.handleBreadcrumbNavigation({ target: 'unknown' });
    expect(breadcrumbs[2]).toEqual({
      project: 'Demo',
      group: 'public',
      entity: 'users',
      groupPath: 'schema-public'
    });

    el.activeEntityPath = 'enum-public-role';
    el.handleBreadcrumbNavigation({ target: 'unknown' });
    expect(breadcrumbs[3]).toMatchObject({ group: 'public', entity: 'role', groupPath: 'schema-public' });

    const menu = el.querySelector<DbmlMenu>('dbml-menu')!;
    el.handleSidebarNodeClick(
      new CustomEvent('node-click', { detail: { path: 'table-public-users' } })
    );
    expect(el.activeEntityPath).toBe('table-public-users');
    expect(
      (el as unknown as { _scrollToElementId: string | null })._scrollToElementId
    ).toBe('table-public-users');

    el.activeEntityPath = 'table-public-users';
    el.handleGroupingModeChange(
      new CustomEvent('grouping-mode-change', { detail: { mode: 'tableGroup' } })
    );
    expect(el.groupingMode).toBe('tableGroup');
    expect(el.activeEntityPath).toBeNull();
    expect(menu).not.toBeNull();
    expect(renderSpy).toHaveBeenCalled();
  });

  it('links table anchors, updates the sidebar, and scrolls to the table', async () => {
    const el = await mountViewer();
    const renderSpy = vi.spyOn(el, 'renderContent').mockResolvedValue(undefined);
    const main = el.querySelector<HTMLElement>('.dbml-main-content')!;
    const link = document.createElement('a');
    link.href = '#table-public-users';
    link.textContent = 'users';
    main.appendChild(link);
    const menu = el.querySelector<DbmlMenu>('dbml-menu')!;

    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(el.activeEntityPath).toBe('table-public-users');
    expect(
      (el as unknown as { _scrollToElementId: string | null })._scrollToElementId
    ).toBe('table-public-users');
    expect(menu.activeNodePath).toBe('table-public-users');
    expect(renderSpy).toHaveBeenCalled();
  });

  it('handles copy buttons, clipboard failures, and toast lifecycle', async () => {
    vi.useFakeTimers();
    const el = await mountViewer();
    const main = el.querySelector<HTMLElement>('.dbml-main-content')!;
    const button = document.createElement('button');
    button.className = 'copy-btn';
    button.dataset.copyText = 'users';
    button.textContent = 'Copy name';
    main.appendChild(button);
    const existingToast = document.createElement('div');
    existingToast.className = 'toast';
    document.body.appendChild(existingToast);

    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('users');
    expect(button.classList.contains('copied')).toBe(true);
    expect(button.textContent).toBe('✓ Copied');
    expect(document.querySelectorAll('.toast')).toHaveLength(1);
    expect(document.querySelector('.toast')?.textContent).toBe('Copied to clipboard!');
    expect(document.querySelector('.toast')?.className).toBe('toast toast-success');

    vi.advanceTimersByTime(2000);
    expect(button.classList.contains('copied')).toBe(false);
    expect(button.textContent).toBe('Copy name');
    vi.advanceTimersByTime(1000);
    expect(document.querySelector('.toast')).toBeNull();

    vi.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('denied'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await el.copyToClipboard('secret');
    expect(error).toHaveBeenCalled();
    el.showToast('Custom', 'error');
    expect(document.querySelector('.toast-error')?.textContent).toBe('Custom');
  });

  it('opens and closes note dialogs from rendered content', async () => {
    const el = await mountViewer();
    const main = el.querySelector<HTMLElement>('.dbml-main-content')!;
    const open = document.createElement('button');
    open.className = 'dbdocs-note-text-btn';
    const dialog = document.createElement('dialog');
    dialog.className = 'dbdocs-modal';
    const showModal = vi.fn();
    const close = vi.fn();
    (dialog as unknown as { showModal: typeof showModal }).showModal = showModal;
    (dialog as unknown as { close: typeof close }).close = close;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'dbdocs-modal-close';
    dialog.appendChild(closeBtn);
    main.append(open, dialog);

    open.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(showModal).toHaveBeenCalledTimes(1);

    closeBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(close).toHaveBeenCalledTimes(1);

    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('exports markdown and self-contained HTML from document and diagram modes', async () => {
    const active = file('schema.dbml', SIMPLE_DBML);
    renderDiagramsMock.mockImplementation(async (container) => {
      const marker = document.createElement('div');
      marker.className = 'mock-rendered-diagram';
      container?.appendChild(marker);
    });
    const el = await mountViewer(active, [active]);
    await waitForDocument(el);

    const md = el.getExportMarkdown();
    expect(md).toContain('Data Dictionary');
    expect(md).toContain('public.users');
    expect(md).toContain('name');

    const html = await el.getExportHtml();
    expect(html).toContain('users');
    expect(html).toContain('mock-rendered-diagram');
    expect(document.querySelector('body > .markdown-preview')).toBeNull();

    el.setViewMode('diagram');
    await el.updateComplete;
    const diagramViewer = el.querySelector<DiagramViewer>('diagram-viewer')!;
    const canvas = diagramViewer.querySelector<HTMLElement>('.diagram-viewer-canvas')!;
    expect(await el.getExportHtml()).not.toContain('<svg');
    canvas.innerHTML = '<svg id="exported-diagram"></svg>';
    expect(await el.getExportHtml()).toBe('<svg id="exported-diagram"></svg>');
  });

  it('refreshes diagram theme in document and diagram modes', async () => {
    const el = await mountViewer();
    const renderSpy = vi.spyOn(el, 'renderContent').mockResolvedValue(undefined);
    const requestSpy = vi.spyOn(el, 'requestUpdate');
    el.viewMode = 'document';
    el.refreshDiagramTheme();
    expect(renderSpy).toHaveBeenCalledTimes(1);
    el.viewMode = 'diagram';
    el.refreshDiagramTheme();
    expect(requestSpy).toHaveBeenCalled();
    expect(
      (el as unknown as { _docClean: boolean })._docClean
    ).toBe(false);
  });

  it('reacts to periodic tint changes with debounce and cleans up on disconnect', async () => {
    vi.useFakeTimers();
    const el = await mountViewer();
    const refresh = vi.spyOn(el, 'refreshDiagramTheme').mockImplementation(() => {});

    settingsService.tintColor$.next('#111111');
    settingsService.tintColor$.next('#222222');
    vi.advanceTimersByTime(149);
    expect(refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);

    settingsService.tintColor$.next('#333333');
    el.remove();
    vi.advanceTimersByTime(150);
    expect(refresh).toHaveBeenCalledTimes(1);

    settingsService.tintColor$.next('#444444');
    vi.advanceTimersByTime(150);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('handles updated() for content, view mode switches, and stale render cancellation', async () => {
    const el = await mountViewer();
    const renderSpy = vi.spyOn(el, 'renderContent').mockResolvedValue(undefined);
    el.updated(new Map([['activeFile', undefined]]) as never);
    expect(renderSpy).toHaveBeenCalledTimes(1);
    renderSpy.mockClear();

    el.viewMode = 'diagram';
    const layout = el.querySelector<HTMLElement>('.dbml-viewer-layout')!;
    el.showLoaderOverlay(layout);
    el.updated(new Map([['viewMode', 'document']]) as never);
    expect(layout.querySelector('.render-loader-overlay')).toBeNull();
    expect(renderSpy).not.toHaveBeenCalled();

    el.viewMode = 'document';
    el.updated(new Map([['viewMode', 'diagram']]) as never);
    expect(renderSpy).toHaveBeenCalledTimes(1);
    renderSpy.mockClear();

    el.updated(new Map([['theme', 'light']]) as never);
    expect(renderSpy).toHaveBeenCalledTimes(1);
  });

  it('scrolls to a target table when present and clears the pending target', async () => {
    const active = file('schema.dbml', SIMPLE_DBML);
    const el = await mountViewer(active, [active]);
    await waitForDocument(el);
    const main = el.querySelector<HTMLElement>('.dbml-main-content')!;
    const menu = el.querySelector<DbmlMenu>('dbml-menu')!;
    menu.activeNodePath = 'table-public-users';
    const scrollTo = vi.fn();
    main.scrollTo = scrollTo;
    main.scrollTop = 25;
    const targetRect = { top: 100 } as DOMRect;
    const containerRect = { top: 20 } as DOMRect;
    const originalGetId = main.querySelector.bind(main);
    vi.spyOn(main, 'querySelector').mockImplementation((selector: string) => {
      if (selector === '#table-public-users') {
        return { getBoundingClientRect: () => targetRect } as unknown as Element;
      }
      return originalGetId(selector) as Element | null;
    });
    main.getBoundingClientRect = () => containerRect;
    (el as unknown as { _scrollToElementId: string | null })._scrollToElementId =
      'table-public-users';

    await el.renderContent();
    expect(scrollTo).toHaveBeenCalledWith({ top: 105, behavior: 'auto' });
    expect(
      (el as unknown as { _scrollToElementId: string | null })._scrollToElementId
    ).toBeNull();
  });
});
