// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { projectManager } from '../packages/workspace/src/services/project-manager';
import type { FolderTree } from '../packages/ui/src/features/folder/folder-tree.js';
import type { FolderTreeDialogOptions } from '../packages/ui/src/features/folder/folder-tree.js';
import type { EntryType, WorkspaceFile } from '../packages/core/src/types/workspace';
import '../packages/ui/src/features/folder/folder-tree.js';

function makeFile(path: string, type: EntryType = 'file', content = ''): WorkspaceFile {
  return { projectKey: 'test', path, type, content };
}

async function createTree(): Promise<FolderTree> {
  const el = document.createElement('folder-tree') as FolderTree;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

interface DialogCall {
  options: FolderTreeDialogOptions;
  resolve: (value: unknown) => void;
}

async function withDialogs<T>(
  el: FolderTree,
  answers: unknown[],
  action: () => Promise<T> | T
): Promise<{ calls: DialogCall[]; result: T }> {
  const calls: DialogCall[] = [];
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<DialogCall>).detail;
    calls.push(detail);
    detail.resolve(answers[calls.length - 1]);
  };
  el.addEventListener('show-global-dialog', listener);
  try {
    const result = await action();
    return { calls, result };
  } finally {
    el.removeEventListener('show-global-dialog', listener);
  }
}

describe('folder-tree', () => {
  let openTab: ReturnType<typeof vi.spyOn>;
  let createFile: ReturnType<typeof vi.spyOn>;
  let deleteFile: ReturnType<typeof vi.spyOn>;
  let renameFile: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    projectManager.files$.next([]);
    projectManager.activeFile$.next(null);
    projectManager.locked$.next(true);
    projectManager.dirtyPaths$.next([]);
    projectManager.collapseTreeNextSwitch = false;
    (projectManager as unknown as { isTauri: boolean }).isTauri = false;
    openTab = vi.spyOn(projectManager, 'openTab').mockImplementation(() => {});
    createFile = vi.spyOn(projectManager, 'createFile').mockResolvedValue(undefined);
    deleteFile = vi.spyOn(projectManager, 'deleteFile').mockResolvedValue(undefined);
    renameFile = vi.spyOn(projectManager, 'renameFile').mockResolvedValue(undefined);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    projectManager.collapseTreeNextSwitch = false;
  });

  it('renders an empty state when there are no files', async () => {
    const el = await createTree();
    expect(el.shadowRoot!.querySelector('.empty-tree')?.textContent).toBe('No files yet.');
    expect(el.shadowRoot!.querySelector('[role="tree"]')?.getAttribute('aria-label')).toBe(
      'Workspace files'
    );
  });

  it('subscribes to project state and sorts folders before files', async () => {
    const el = await createTree();
    projectManager.files$.next([
      makeFile('zeta.md'),
      makeFile('src', 'dir'),
      makeFile('alpha.md'),
      makeFile('docs', 'dir')
    ]);
    projectManager.activeFile$.next(makeFile('alpha.md'));
    projectManager.dirtyPaths$.next(['alpha.md']);
    projectManager.locked$.next(true);
    await el.updateComplete;

    expect(el.files).toHaveLength(4);
    expect(el.activeFile?.path).toBe('alpha.md');
    expect(el.dirtyPaths).toEqual(['alpha.md']);

    const rows = Array.from(el.shadowRoot!.querySelectorAll<HTMLElement>('.row'));
    expect(rows.map((r) => r.querySelector('.label')?.textContent)).toEqual([
      'docs',
      'src',
      'alpha.md',
      'zeta.md'
    ]);
    expect(rows[0].classList.contains('folder-row')).toBe(true);
    expect(rows[0].getAttribute('aria-expanded')).toBe('true');
    const activeRow = rows.find((r) => r.classList.contains('active'))!;
    expect(activeRow.querySelector('.label')?.textContent).toBe('alpha.md');
    expect(activeRow.querySelector('.dirty-dot')).not.toBeNull();
    expect(rows[3].querySelector('.dirty-dot')).toBeNull();
  });

  it('collapses all directories on project switch when requested', async () => {
    const el = await createTree();
    projectManager.collapseTreeNextSwitch = true;
    projectManager.files$.next([
      makeFile('src', 'dir'),
      makeFile('src/main.ts'),
      makeFile('docs', 'dir'),
      makeFile('docs/guide.md')
    ]);
    await el.updateComplete;
    expect(el.collapsedPaths).toEqual(new Set(['src', 'docs']));
    expect(projectManager.collapseTreeNextSwitch).toBe(false);
    const rows = Array.from(el.shadowRoot!.querySelectorAll('.row .label')).map(
      (node) => node.textContent
    );
    expect(rows).toEqual(['docs', 'src']);
  });

  it('toggles folders on click and updates aria-expanded', async () => {
    const el = await createTree();
    projectManager.files$.next([makeFile('src', 'dir'), makeFile('src/main.ts')]);
    await el.updateComplete;
    const folderRow = el.shadowRoot!.querySelector<HTMLElement>('.folder-row')!;
    folderRow.click();
    await el.updateComplete;
    expect(el.collapsedPaths.has('src')).toBe(true);
    expect(folderRow.getAttribute('aria-expanded')).toBe('false');
    expect(el.shadowRoot!.querySelectorAll('.row')).toHaveLength(1);

    folderRow.click();
    await el.updateComplete;
    expect(el.collapsedPaths.has('src')).toBe(false);
    expect(el.shadowRoot!.querySelectorAll('.row')).toHaveLength(2);
  });

  it('opens files and emits file-picked on click', async () => {
    const el = await createTree();
    projectManager.files$.next([makeFile('src/main.ts')]);
    await el.updateComplete;
    const picked = vi.fn();
    el.addEventListener('file-picked', picked);
    el.shadowRoot!.querySelector<HTMLElement>('.file-row')!.click();
    expect(openTab).toHaveBeenCalledWith('src/main.ts');
    expect(picked).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes from project state when disconnected', async () => {
    const el = await createTree();
    el.remove();
    projectManager.files$.next([makeFile('after.md')]);
    projectManager.activeFile$.next(makeFile('after.md'));
    expect(el.files).toEqual([]);
    expect(el.activeFile).toBeNull();
  });

  it('builds a nested tree and applies indentation and depth attributes', async () => {
    const el = await createTree();
    projectManager.files$.next([makeFile('src/components/button.ts')]);
    await el.updateComplete;
    const rows = Array.from(el.shadowRoot!.querySelectorAll<HTMLElement>('.row'));
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.querySelector('.label')?.textContent)).toEqual([
      'src',
      'components',
      'button.ts'
    ]);
    expect(rows[0].getAttribute('aria-level')).toBe('1');
    expect(rows[0].style.paddingLeft).toBe('3px');
    expect(rows[1].style.paddingLeft).toBe('15px');
    expect(rows[1].getAttribute('aria-level')).toBe('2');
    expect(rows[2].style.paddingLeft).toBe('44px');
    expect(rows[2].getAttribute('aria-level')).toBe('3');
  });

  it('shows create/rename/delete actions only when unlocked', async () => {
    const el = await createTree();
    projectManager.files$.next([makeFile('src', 'dir'), makeFile('src/a.ts')]);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelectorAll('.row-btn')).toHaveLength(0);

    projectManager.locked$.next(false);
    await el.updateComplete;
    const folderRow = el.shadowRoot!.querySelector<HTMLElement>('.folder-row')!;
    const fileRow = el.shadowRoot!.querySelector<HTMLElement>('.file-row')!;
    expect(
      Array.from(folderRow.querySelectorAll('.row-btn')).map((b) => b.getAttribute('title'))
    ).toEqual(['Add File', 'Add Folder', 'Rename', 'Delete']);
    expect(
      Array.from(fileRow.querySelectorAll('.row-btn')).map((b) => b.getAttribute('title'))
    ).toEqual(['Rename', 'Delete']);
  });

  it('creates files with starter content for each supported extension', async () => {
    const el = await createTree();
    projectManager.files$.next([makeFile('src', 'dir')]);
    await el.updateComplete;

    const cases: Array<[string, string]> = [
      ['README.md', '# README\n\nAdd documentation here.\n'],
      ['notes.markdown', '# notes\n\nAdd documentation here.\n'],
      ['schema.yaml', '# Schema definition\ntype: object\nproperties:\n  name:\n    type: string\n'],
      ['config.yml', '# Schema definition\ntype: object\nproperties:\n  name:\n    type: string\n'],
      ['data.json', '{\n  "name": "data"\n}\n'],
      ['page.html', '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>page</title>\n</head>\n<body>\n  <h1>page</h1>\n</body>\n</html>\n'],
      ['model.dbml', 'Table users {\n  id integer [primary key]\n  username varchar\n  created_at timestamp\n}\n'],
      ['diagram.puml', '@startuml\n\n@enduml\n'],
      ['flow.mmd', 'graph TD\n  A[Start] --> B[End]\n'],
      ['empty.bin', ''],
      ['noext', '']
    ];

    for (const [filename, expected] of cases) {
      const { calls } = await withDialogs(el, [filename], () => el.promptCreateFile('src'));
      expect(calls[0].options.type).toBe('prompt');
      expect(createFile).toHaveBeenLastCalledWith(`src/${filename}`, 'file', expected);
    }
  });

  it('cancels file creation and reports duplicates', async () => {
    const el = await createTree();
    projectManager.files$.next([makeFile('existing.md')]);
    await el.updateComplete;

    const cancel = await withDialogs(el, [null], () => el.promptCreateFile());
    expect(cancel.calls[0].options.title).toBe('Create New File');
    expect(createFile).not.toHaveBeenCalled();

    const duplicate = await withDialogs(el, ['existing.md', undefined], () => el.promptCreateFile());
    expect(duplicate.calls).toHaveLength(2);
    expect(duplicate.calls[1].options.title).toBe('Duplicate Target');
    expect(duplicate.calls[1].options.type).toBe('alert');
    expect(createFile).not.toHaveBeenCalled();
  });

  it('creates folders, cancels, and reports duplicate folders', async () => {
    const el = await createTree();
    projectManager.files$.next([makeFile('src', 'dir')]);
    await el.updateComplete;

    const created = await withDialogs(el, ['docs'], () => el.promptCreateFolder());
    expect(created.calls[0].options.title).toBe('Create New Folder');
    expect(createFile).toHaveBeenLastCalledWith('docs', 'dir', '');

    const duplicate = await withDialogs(el, ['src', undefined], () => el.promptCreateFolder());
    expect(duplicate.calls[1].options.message).toBe('A folder with this name already exists.');
    expect(createFile).toHaveBeenCalledTimes(1);

    await withDialogs(el, [''], () => el.promptCreateFolder('parent'));
    expect(createFile).toHaveBeenCalledTimes(1);
  });

  it('prompts for delete confirmation with browser and Tauri wording', async () => {
    const el = await createTree();
    const event = new Event('click', { cancelable: true });
    const stop = vi.spyOn(event, 'stopPropagation');

    const declined = await withDialogs(el, [false], () =>
      el.handleDeleteNode(event, 'src/a.ts', 'file')
    );
    expect(stop).toHaveBeenCalled();
    expect(declined.calls[0].options).toMatchObject({
      title: 'Delete File Confirmation',
      message: 'Delete file "src/a.ts"?',
      type: 'confirm'
    });
    expect(deleteFile).not.toHaveBeenCalled();

    const folder = await withDialogs(el, [true], () =>
      el.handleDeleteNode(event, 'src', 'dir')
    );
    expect(folder.calls[0].options).toMatchObject({
      title: 'Delete Folder Warning',
      message: 'Delete folder "src" and all its contents?'
    });
    expect(deleteFile).toHaveBeenCalledWith('src', 'dir');

    (projectManager as unknown as { isTauri: boolean }).isTauri = true;
    const tauriFile = await withDialogs(el, [true], () =>
      el.handleDeleteNode(event, 'src/a.ts', 'file')
    );
    expect(tauriFile.calls[0].options).toMatchObject({
      title: 'Move File to Trash',
      message: 'Move file "src/a.ts" to Trash? You can restore it from your system Trash later.'
    });

    const tauriFolder = await withDialogs(el, [true], () =>
      el.handleDeleteNode(event, 'src', 'dir')
    );
    expect(tauriFolder.calls[0].options).toMatchObject({
      title: 'Move Folder to Trash',
      message:
        'Move folder "src" and all its contents to Trash? You can restore it from your system Trash later.'
    });
  });

  it('renames files and folders, ignores no-ops, and reports collisions', async () => {
    const el = await createTree();
    projectManager.files$.next([makeFile('src', 'dir'), makeFile('src/a.ts'), makeFile('src/b.ts')]);
    await el.updateComplete;
    const event = new Event('click');
    vi.spyOn(event, 'stopPropagation');

    const noop = await withDialogs(el, ['a.ts'], () =>
      el.handleRenameNode(event, 'src/a.ts', 'file')
    );
    expect(noop.calls[0].options).toMatchObject({
      title: 'Rename Resource',
      message: 'Rename "a.ts" to:',
      defaultValue: 'a.ts',
      type: 'prompt'
    });
    expect(renameFile).not.toHaveBeenCalled();

    const collision = await withDialogs(el, ['b.ts', undefined], () =>
      el.handleRenameNode(event, 'src/a.ts', 'file')
    );
    expect(collision.calls[1].options.title).toBe('Resource Collision');
    expect(renameFile).not.toHaveBeenCalled();

    await withDialogs(el, ['c.ts'], () => el.handleRenameNode(event, 'src/a.ts', 'file'));
    expect(renameFile).toHaveBeenCalledWith('src/a.ts', 'src/c.ts', 'file');

    await withDialogs(el, ['lib'], () => el.handleRenameNode(event, 'src', 'dir'));
    expect(renameFile).toHaveBeenCalledWith('src', 'lib', 'dir');

    await withDialogs(el, [null], () => el.handleRenameNode(event, 'src/a.ts', 'file'));
    expect(renameFile).toHaveBeenCalledTimes(2);
  });
});
