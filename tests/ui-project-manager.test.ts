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

  it('keeps the toolbar to New / Open / Import and marks the selected row', async () => {
    const toolbarButtons = el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.project-toolbar button');
    expect(toolbarButtons).toHaveLength(3);
    expect(el.shadowRoot!.querySelector('.project-toolbar .project-danger')).toBeNull();

    const rows = el.shadowRoot!.querySelectorAll<HTMLElement>('.project-row');
    expect(rows[0].classList.contains('is-selected')).toBe(true);
    expect(rows[0].querySelector('.project-row-remove')).not.toBeNull();
    expect(rows[1].querySelector('.project-row-remove')).not.toBeNull();
  });

  it('closes a physical folder instead of deleting it in Tauri mode', async () => {
    projectManager.projectMode$.next('physical');
    await el.updateComplete;
    const closeSpy = vi.spyOn(projectManager, 'closeFolder').mockResolvedValue();

    const rows = el.shadowRoot!.querySelectorAll<HTMLElement>('.project-row');
    expect(rows[0].classList.contains('is-physical')).toBe(true);
    const removeBtn = rows[1].querySelector<HTMLButtonElement>('.project-row-remove')!;
    expect(removeBtn.getAttribute('aria-label')).toBe('Remove Beta API');

    removeBtn.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(closeSpy).toHaveBeenCalledWith('proj-2');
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

function fakeFileEntry(file: File): FileSystemFileEntry {
  return {
    isFile: true,
    isDirectory: false,
    name: file.name,
    fullPath: `/${file.name}`,
    file: (success: (file: File) => void) => success(file)
  } as unknown as FileSystemFileEntry;
}

function fakeDirEntry(name: string, children: FileSystemEntry[]): FileSystemDirectoryEntry {
  return {
    isFile: false,
    isDirectory: true,
    name,
    fullPath: `/${name}`,
    createReader: () => {
      let sent = false;
      return {
        readEntries: (success: (entries: FileSystemEntry[]) => void) => {
          if (sent) success([]);
          else {
            sent = true;
            success(children);
          }
        }
      };
    }
  } as unknown as FileSystemDirectoryEntry;
}

function makeDataTransfer(
  entries: Array<FileSystemEntry | File>,
  opts: { fallbackOnly?: boolean } = {}
): DataTransfer & { dropEffect: string } {
  const items = entries.map((entry) => {
    if (entry instanceof File) {
      return opts.fallbackOnly
        ? { kind: 'file', getAsFile: () => entry }
        : { kind: 'file', webkitGetAsEntry: () => fakeFileEntry(entry), getAsFile: () => null };
    }
    return {
      kind: 'file',
      webkitGetAsEntry: () => entry,
      getAsFile: () => null
    };
  });
  return {
    types: ['Files'],
    items,
    files: [],
    dropEffect: 'none'
  } as unknown as DataTransfer & { dropEffect: string };
}

function makeDragEvent(type: string, dataTransfer: unknown): DragEvent {
  const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent;
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  return event;
}

function lastToastText(): string {
  const toasts = document.querySelectorAll('.spectre-toast');
  return toasts[toasts.length - 1]?.textContent || '';
}

describe('ProjectManagerView drag-and-drop import', () => {
  let el: ProjectManagerView;
  let dialogHost: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    projectManager.projects$.next(sampleProjects);
    projectManager.currentProjectKey$.next('proj-1');
    projectManager.projectMode$.next('virtual');
    dialogHost = document.createElement('div');
    dialogHost.id = 'global-dialog';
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

  const panel = () => el.shadowRoot!.querySelector('.pm-panel')!;

  it('shows the drop overlay while dragging files and hides it on leave with nested-depth handling', async () => {
    const dt = makeDataTransfer([fakeFileEntry(new File(['x'], 'a.zip'))]);
    const enter = makeDragEvent('dragenter', dt);
    panel().dispatchEvent(enter);
    await el.updateComplete;
    expect(enter.defaultPrevented).toBe(true);
    const overlay = el.shadowRoot!.querySelector('.drop-overlay');
    expect(overlay?.textContent).toContain('Drop a folder or .zip to import');
    expect(overlay?.textContent).toContain('browser-sandbox project');

    const over = makeDragEvent('dragover', dt);
    panel().dispatchEvent(over);
    expect(over.defaultPrevented).toBe(true);
    expect((dt as unknown as { dropEffect: string }).dropEffect).toBe('copy');

    panel().dispatchEvent(makeDragEvent('dragenter', dt));
    panel().dispatchEvent(makeDragEvent('dragleave', dt));
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.drop-overlay')).not.toBeNull();
    panel().dispatchEvent(makeDragEvent('dragleave', dt));
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.drop-overlay')).toBeNull();

    // Non-file drags are ignored
    const textDt = { types: ['text/plain'], items: [], files: [] };
    const textEnter = makeDragEvent('dragenter', textDt);
    panel().dispatchEvent(textEnter);
    await el.updateComplete;
    expect(textEnter.defaultPrevented).toBe(false);
    expect(el.shadowRoot!.querySelector('.drop-overlay')).toBeNull();
  });

  it('imports a dropped folder recursively, preserves relative paths, skips ignored dirs, and marks .git', async () => {
    const folderSpy = vi.spyOn(projectManager, 'importProjectFolder').mockResolvedValue();
    const zipSpy = vi.spyOn(projectManager, 'importProjectZip').mockResolvedValue();
    const requested: Array<{ view: string }> = [];
    el.addEventListener('explorer-view-request', (e) => {
      requested.push((e as CustomEvent<{ view: string }>).detail);
    });
    let filePicked = 0;
    el.addEventListener('file-picked', () => { filePicked++; });
    const root = fakeDirEntry('ProjectAlpha', [
      fakeFileEntry(new File(['# readme'], 'README.md')),
      fakeDirEntry('src', [fakeFileEntry(new File(['export const x = 1;'], 'index.ts'))]),
      fakeDirEntry('node_modules', [fakeFileEntry(new File(['junk'], 'pkg.js'))]),
      fakeDirEntry('.git', [fakeFileEntry(new File(['ref: refs/heads/main'], 'HEAD'))])
    ]);
    panel().dispatchEvent(makeDragEvent('drop', makeDataTransfer([root])));
    await vi.waitFor(() => expect(folderSpy).toHaveBeenCalledTimes(1));

    const files = folderSpy.mock.calls[0][0] as File[];
    expect(files.map((f) => (f as File & { webkitRelativePath?: string }).webkitRelativePath)).toEqual([
      'ProjectAlpha/README.md',
      'ProjectAlpha/src/index.ts',
      'ProjectAlpha/.git/HEAD'
    ]);
    expect(zipSpy).not.toHaveBeenCalled();
    expect(requested).toEqual([{ view: 'files' }]);
    expect(filePicked).toBe(1);
    expect(lastToastText()).toContain('Imported folder');
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.drop-overlay')).toBeNull();
  });

  it('imports a dropped .zip file (entry API and fallback files)', async () => {
    const zipSpy = vi.spyOn(projectManager, 'importProjectZip').mockResolvedValue();
    const zipFile = new File(['zip-bytes'], 'archive.zip', { type: 'application/zip' });
    panel().dispatchEvent(makeDragEvent('drop', makeDataTransfer([fakeFileEntry(zipFile)])));
    await vi.waitFor(() => expect(zipSpy).toHaveBeenCalledTimes(1));
    expect(zipSpy).toHaveBeenLastCalledWith(zipFile);

    const fallbackZip = new File(['zip-bytes-2'], 'fallback.zip', { type: 'application/zip' });
    panel().dispatchEvent(
      makeDragEvent('drop', makeDataTransfer([fallbackZip], { fallbackOnly: true }))
    );
    await vi.waitFor(() => expect(zipSpy).toHaveBeenCalledTimes(2));
    expect(zipSpy).toHaveBeenLastCalledWith(fallbackZip);
  });

  it('rejects multi-item drops and non-zip single files with guidance toasts', async () => {
    const folderSpy = vi.spyOn(projectManager, 'importProjectFolder').mockResolvedValue();
    const zipSpy = vi.spyOn(projectManager, 'importProjectZip').mockResolvedValue();
    const zipA = new File(['a'], 'a.zip');
    const zipB = new File(['b'], 'b.zip');
    panel().dispatchEvent(makeDragEvent('drop', makeDataTransfer([fakeFileEntry(zipA), fakeFileEntry(zipB)])));
    await vi.waitFor(() =>
      expect(lastToastText()).toContain('Drop one folder or one .zip file at a time.')
    );
    expect(folderSpy).not.toHaveBeenCalled();
    expect(zipSpy).not.toHaveBeenCalled();

    const txt = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    panel().dispatchEvent(makeDragEvent('drop', makeDataTransfer([fakeFileEntry(txt)])));
    await vi.waitFor(() =>
      expect(lastToastText()).toContain('Drop a folder or a .zip file to import.')
    );
    expect(folderSpy).not.toHaveBeenCalled();
    expect(zipSpy).not.toHaveBeenCalled();
  });

  it('rejects folder drops in physical/Tauri mode with an Open folder hint', async () => {
    projectManager.projectMode$.next('physical');
    await el.updateComplete;
    const folderSpy = vi.spyOn(projectManager, 'importProjectFolder').mockResolvedValue();
    const root = fakeDirEntry('LocalDir', [fakeFileEntry(new File(['x'], 'a.md'))]);
    panel().dispatchEvent(makeDragEvent('drop', makeDataTransfer([root])));
    await vi.waitFor(() =>
      expect(lastToastText()).toContain('Drop a .zip archive, or use Open folder')
    );
    expect(folderSpy).not.toHaveBeenCalled();
  });

  it('surfaces import errors as error toasts and clears the drag state', async () => {
    vi.spyOn(projectManager, 'importProjectFolder').mockRejectedValueOnce(new Error('No files found in folder.'));
    const requested: string[] = [];
    el.addEventListener('explorer-view-request', (e) =>
      requested.push((e as CustomEvent<{ view: string }>).detail.view)
    );
    const root = fakeDirEntry('EmptyDir', [fakeFileEntry(new File(['x'], 'a.md'))]);
    panel().dispatchEvent(makeDragEvent('dragenter', makeDataTransfer([root])));
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.drop-overlay')).not.toBeNull();
    panel().dispatchEvent(makeDragEvent('drop', makeDataTransfer([root])));
    await vi.waitFor(() => expect(lastToastText()).toContain('No files found in folder.'));
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.drop-overlay')).toBeNull();
    expect(requested).toEqual([]);
  });
});
