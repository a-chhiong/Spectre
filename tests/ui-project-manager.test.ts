// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectManager } from '../packages/state/project-manager';
import '../apps/web/src/explorer/project-manager-view';
import type { ProjectManagerView } from '../apps/web/src/explorer/project-manager-view';
import type { ProjectRecord } from '../packages/core/types/workspace';

const sampleProjects: ProjectRecord[] = [
  {
    key: 'proj-1',
    name: 'Alpha Docs',
    mode: 'virtual',
    rootPath: null,
    locked: true,
    activeFile: '',
    openTabs: [],
    createdAt: 1,
    updatedAt: 1
  },
  {
    key: 'proj-2',
    name: 'Beta API',
    mode: 'virtual',
    rootPath: null,
    locked: true,
    activeFile: '',
    openTabs: [],
    createdAt: 2,
    updatedAt: 2
  }
];

describe('ProjectManagerView row remove & context menu', () => {
  let el: ProjectManagerView;
  let dialogHost: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    projectManager.projects$.next(sampleProjects);
    projectManager.currentProjectKey$.next('proj-1');
    projectManager.projectMode$.next('virtual');

    dialogHost = document.createElement('div');
    dialogHost.id = 'global-dialog';
    (dialogHost as unknown as { open: () => Promise<boolean> }).open = () => Promise.resolve(true);
    document.body.appendChild(dialogHost);

    el = document.createElement('project-manager-view') as ProjectManagerView;
    document.body.appendChild(el);
    await el.updateComplete;
  });

  afterEach(() => {
    dialogHost.remove();
    el.remove();
    vi.restoreAllMocks();
  });

  it('renders a per-row remove button and deletes the project after confirmation', async () => {
    const deleteSpy = vi.spyOn(projectManager, 'deleteProject').mockResolvedValue();
    const removeBtns = el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.project-row-remove');
    expect(removeBtns).toHaveLength(2);

    removeBtns[1].click();
    await new Promise((r) => setTimeout(r, 0));
    expect(deleteSpy).toHaveBeenCalledWith('proj-2');
  });

  it('opens a right-click context menu on a project row with Open and Delete actions', async () => {
    const deleteSpy = vi.spyOn(projectManager, 'deleteProject').mockResolvedValue();
    const rows = el.shadowRoot!.querySelectorAll<HTMLElement>('.project-row');
    expect(rows).toHaveLength(2);

    rows[0].dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 80, clientY: 120 })
    );
    await el.updateComplete;

    const menu = el.shadowRoot!.querySelector('.pm-context-menu');
    expect(menu).not.toBeNull();
    const items = menu!.querySelectorAll<HTMLButtonElement>('.pm-ctx-item');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('Open project');
    expect(items[1].textContent).toContain('Delete project');

    items[1].click();
    await new Promise((r) => setTimeout(r, 0));
    expect(deleteSpy).toHaveBeenCalledWith('proj-1');
  });
});
