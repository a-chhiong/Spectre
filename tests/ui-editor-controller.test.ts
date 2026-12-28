// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorView } from '@codemirror/view';
import { language } from '@codemirror/language';
import { projectManager } from '../packages/state/project-manager';
import { settingsService } from '../packages/state/settings';
import {
  EditorController,
  type EditorControllerHost
} from '../apps/web/src/editor/editor-controller.js';
import type { WorkspaceFile } from '../packages/core/types/workspace';

function makeFile(path: string, content: string): WorkspaceFile {
  return { projectKey: 'test', path, content, type: 'file' };
}

class TestHost extends HTMLElement {
  activeFile: WorkspaceFile | null = null;
  theme = 'light';
  visibleLineNumbers = true;
  locked = true;
  controllers: EditorController[] = [];
  requestUpdate = vi.fn();

  addController(controller: EditorController): void {
    this.controllers.push(controller);
  }
}

interface EditorControllerInternals {
  _destroyView: () => void;
  _emitCursorLine: () => void;
  _insertImageFiles: (files: File[], pos: number) => Promise<void>;
  _suppressDocChange: boolean;
  _scrollHandler: (() => void) | null;
}

function internals(controller: EditorController): EditorControllerInternals {
  return controller as unknown as EditorControllerInternals;
}

customElements.define('test-editor-host', TestHost);

function createController(): { host: TestHost; controller: EditorController } {
  const host = document.createElement('test-editor-host') as TestHost;
  const controller = new EditorController(host as unknown as EditorControllerHost);
  return { host, controller };
}

describe('editor-controller', () => {
  const defaults = {
    spellcheck: settingsService.spellcheck$.value,
    hybrid: settingsService.hybridMarkdown$.value
  };
  let updateContent: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    document.body.innerHTML = '';
    projectManager.activeFile$.next(null);
    projectManager.theme$.next('light');
    projectManager.lineNumbers$.next(true);
    projectManager.locked$.next(true);
    projectManager.files$.next([]);
    settingsService.spellcheck$.next(defaults.spellcheck);
    settingsService.hybridMarkdown$.next(defaults.hybrid);
    updateContent = vi
      .spyOn(projectManager, 'updateActiveFileContent')
      .mockImplementation(() => {});
    const emptyRectList = {
      length: 0,
      item: () => null,
      [Symbol.iterator]: function* () {}
    } as unknown as DOMRectList;
    Range.prototype.getClientRects = () => emptyRectList;
    Range.prototype.getBoundingClientRect = () =>
      ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) as DOMRect;
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    settingsService.spellcheck$.next(defaults.spellcheck);
    settingsService.hybridMarkdown$.next(defaults.hybrid);
  });

  it('registers itself as a reactive controller and initializes compartments', () => {
    const { host, controller } = createController();
    expect(host.controllers).toEqual([controller]);
    expect(controller.editorView).toBeNull();
    expect(controller.themeCompartment).toBeInstanceOf(Object);
    expect(controller.langCompartment).toBeInstanceOf(Object);
  });

  it('subscribes to project and settings state while connected', () => {
    const { host, controller } = createController();
    const theme = vi.spyOn(controller, 'updateEditorTheme').mockImplementation(() => {});
    const lines = vi.spyOn(controller, 'updateEditorLineNumbers').mockImplementation(() => {});
    const readOnly = vi.spyOn(controller, 'updateEditorReadOnly').mockImplementation(() => {});
    const spell = vi.spyOn(controller, 'updateSpellcheck').mockImplementation(() => {});
    const hybrid = vi.spyOn(controller, 'updateHybrid').mockImplementation(() => {});
    controller.hostConnected();

    const file = makeFile('a.ts', 'const a = 1;');
    projectManager.activeFile$.next(file);
    expect(host.activeFile).toBe(file);
    expect(host.requestUpdate).toHaveBeenCalled();

    projectManager.theme$.next('dark');
    expect(host.theme).toBe('dark');
    expect(theme).toHaveBeenCalled();

    projectManager.lineNumbers$.next(false);
    expect(host.visibleLineNumbers).toBe(false);
    expect(lines).toHaveBeenCalled();

    projectManager.locked$.next(false);
    expect(host.locked).toBe(false);
    expect(readOnly).toHaveBeenCalled();

    settingsService.spellcheck$.next(!defaults.spellcheck);
    expect(spell).toHaveBeenCalled();
    settingsService.hybridMarkdown$.next(!defaults.hybrid);
    expect(hybrid).toHaveBeenCalled();
  });

  it('removes subscriptions, window listeners, and destroys the view on disconnect', () => {
    const { host, controller } = createController();
    controller.hostConnected();
    const measure = vi.fn();
    const destroy = vi.fn();
    const removeScroll = vi.fn();
    controller.editorView = {
      requestMeasure: measure,
      destroy,
      scrollDOM: { removeEventListener: removeScroll }
    } as unknown as EditorView;
    internals(controller)._scrollHandler = () => {};

    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new CustomEvent('workspace-resize'));
    expect(measure).toHaveBeenCalledTimes(2);

    host.requestUpdate.mockClear();
    controller.hostDisconnected();
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(removeScroll).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(controller.editorView).toBeNull();

    window.dispatchEvent(new Event('resize'));
    expect(measure).toHaveBeenCalledTimes(2);
    projectManager.theme$.next('light');
    expect(host.requestUpdate).not.toHaveBeenCalled();
  });

  it('creates editor states for every supported document language', () => {
    const { controller } = createController();
    const cases: Array<[string, string | null]> = [
      ['a.yaml', 'yaml'],
      ['a.yml', 'yaml'],
      ['a.json', 'json'],
      ['a.xml', 'xml'],
      ['a.svg', 'xml'],
      ['a.html', 'html'],
      ['a.md', 'markdown'],
      ['a.puml', 'plantuml'],
      ['a.mmd', 'mermaid'],
      ['a.dbml', 'dbml'],
      ['a.txt', null]
    ];
    for (const [path, expectedName] of cases) {
      const state = controller.createEditorState('hello', path);
      expect(state.doc.toString()).toBe('hello');
      const lang = state.facet(language);
      if (expectedName === null) {
        expect(lang).toBeNull();
      } else {
        expect(lang).not.toBeNull();
      }
    }
    expect(controller.createEditorState('y: 1', 'a.yaml').facet(language)?.name).toBe('yaml');
    expect(controller.createEditorState('{"a":1}', 'a.json').facet(language)?.name).toBe('json');
  });

  it('initializes an editor view, emits cursor and scroll synchronization events', () => {
    const { host, controller } = createController();
    host.activeFile = makeFile('docs/a.md', 'line one\nline two');
    const cursorEvents: Array<{ line: number; column: number; path: string }> = [];
    const scrollEvents: Array<{ ratio: number; path: string }> = [];
    window.addEventListener('spectre-editor-cursor-line', (e) =>
      cursorEvents.push((e as CustomEvent).detail)
    );
    window.addEventListener('spectre-editor-scroll', (e) =>
      scrollEvents.push((e as CustomEvent).detail)
    );
    const container = document.createElement('div');
    document.body.appendChild(container);

    controller.initializeEditor(null);
    expect(controller.editorView).toBeNull();
    controller.initializeEditor(container);
    const view = controller.editorView!;
    expect(view).not.toBeNull();
    expect(view.state.doc.toString()).toBe('line one\nline two');
    expect(cursorEvents).toEqual([{ line: 1, column: 1, path: 'docs/a.md' }]);

    Object.defineProperty(view.scrollDOM, 'scrollHeight', { configurable: true, value: 1100 });
    Object.defineProperty(view.scrollDOM, 'clientHeight', { configurable: true, value: 100 });
    view.scrollDOM.scrollTop = 250;
    view.scrollDOM.dispatchEvent(new Event('scroll'));
    expect(scrollEvents[0].ratio).toBeCloseTo(0.25);
    expect(scrollEvents[0].path).toBe('docs/a.md');
    controller.hostDisconnected();
  });

  it('uses a default dummy path when no active file exists', () => {
    const { controller } = createController();
    const container = document.createElement('div');
    document.body.appendChild(container);
    controller.initializeEditor(container);
    expect(controller.editorView).not.toBeNull();
    expect(controller.editorView!.state.doc.toString()).toBe('');
    controller.hostDisconnected();
  });

  it('synchronizes file switches, same-file updates, and edits back to project state', () => {
    const { host, controller } = createController();
    host.activeFile = makeFile('a.md', 'initial');
    const container = document.createElement('div');
    document.body.appendChild(container);
    controller.hostConnected();
    controller.initializeEditor(container);
    const view = controller.editorView!;

    const cursorEvents: Array<{ line: number; column: number; path: string }> = [];
    window.addEventListener('spectre-editor-cursor-line', (e) =>
      cursorEvents.push((e as CustomEvent).detail)
    );

    // Same path external content update replaces document without echoing back.
    projectManager.activeFile$.next(makeFile('a.md', 'external update'));
    expect(view.state.doc.toString()).toBe('external update');
    expect(updateContent).not.toHaveBeenCalled();

    // Different path swaps state and emits cursor line for the new path.
    projectManager.activeFile$.next(makeFile('b.yaml', 'x: 1\ny: 2'));
    expect(view.state.doc.toString()).toBe('x: 1\ny: 2');
    expect(host.activeFile?.path).toBe('b.yaml');
    expect(cursorEvents.at(-1)).toEqual({ line: 1, column: 1, path: 'b.yaml' });

    // Editing dispatches content back to project manager.
    view.dispatch({ changes: { from: view.state.doc.length, insert: '\nz: 3' } });
    expect(updateContent).toHaveBeenCalledWith('x: 1\ny: 2\nz: 3');

    // Moving selection emits a new cursor line event.
    cursorEvents.length = 0;
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    expect(cursorEvents.at(-1)).toEqual({ line: 3, column: 5, path: 'b.yaml' });
    controller.hostDisconnected();
  });

  it('destroys the previous editor view when initializing again', () => {
    const { controller } = createController();
    const container = document.createElement('div');
    document.body.appendChild(container);
    controller.initializeEditor(container);
    const first = controller.editorView!;
    const destroy = vi.spyOn(first, 'destroy');
    const container2 = document.createElement('div');
    document.body.appendChild(container2);
    controller.initializeEditor(container2);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(controller.editorView).not.toBe(first);
    controller.hostDisconnected();
  });

  it('reconfigures theme, line numbers, read-only, spellcheck, and hybrid extensions', () => {
    const { host, controller } = createController();
    host.activeFile = makeFile('a.md', 'hello');
    const dispatch = vi.fn();
    controller.editorView = { dispatch } as unknown as EditorView;

    controller.updateEditorTheme();
    controller.updateEditorLineNumbers();
    controller.updateEditorReadOnly();
    controller.updateSpellcheck();
    controller.updateHybrid();
    expect(dispatch).toHaveBeenCalledTimes(5);
    for (const call of dispatch.mock.calls) {
      expect(call[0]).toHaveProperty('effects');
    }

    host.visibleLineNumbers = false;
    controller.updateEditorLineNumbers();
    host.locked = false;
    controller.updateEditorReadOnly();
    host.activeFile = makeFile('a.yaml', 'x: 1');
    controller.updateHybrid();
    expect(dispatch).toHaveBeenCalledTimes(8);

    controller.editorView = null;
    expect(() => {
      controller.updateEditorTheme();
      controller.updateEditorLineNumbers();
      controller.updateEditorReadOnly();
      controller.updateSpellcheck();
      controller.updateHybrid();
    }).not.toThrow();
  });

  it('inserts pasted image files as markdown data URLs', async () => {
    const { host, controller } = createController();
    host.activeFile = makeFile('a.md', 'Intro\n');
    const container = document.createElement('div');
    document.body.appendChild(container);
    controller.initializeEditor(container);
    const view = controller.editorView!;

    const file = new File([new Uint8Array([1, 2, 3])], 'my-pic.png', { type: 'image/png' });
    await internals(controller)._insertImageFiles([file], 0);
    await vi.waitFor(() => expect(view.state.doc.toString()).toContain('![my-pic]('));
    const text = view.state.doc.toString();
    expect(text).toContain('![my-pic](data:image/png;base64,');
    expect(text).toContain('Intro');

    await internals(controller)._insertImageFiles([], 0);
    controller.editorView = null;
    await expect(internals(controller)._insertImageFiles([file], 0)).resolves.toBeUndefined();
  });

  it('handles ctrl-click links and ignores plain or external links', () => {
    const { host, controller } = createController();
    projectManager.activeFile$.next(makeFile('a.md', '[docs](./other.md#section)'));
    const container = document.createElement('div');
    document.body.appendChild(container);
    controller.hostConnected();
    controller.initializeEditor(container);
    const view = controller.editorView!;
    const openEvents: Array<{ refPath: string; pointer: string }> = [];
    host.addEventListener('open-ref-file', (e) =>
      openEvents.push((e as CustomEvent).detail)
    );
    const commandEvents: Array<Record<string, unknown>> = [];
    window.addEventListener('spectre-editor-command', (e) =>
      commandEvents.push((e as CustomEvent).detail)
    );

    view.posAtCoords = vi.fn(() => 1);
    view.contentDOM.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: false })
    );
    expect(openEvents).toHaveLength(0);

    view.contentDOM.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })
    );
    expect(openEvents).toEqual([{ refPath: './other.md', pointer: '#section' }]);

    // Anchor-only markdown links do not open files or dispatch commands.
    openEvents.length = 0;
    projectManager.activeFile$.next(makeFile('a.md', 'see [jump](#table-users)'));
    view.posAtCoords = vi.fn(() => 1);
    view.contentDOM.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })
    );
    expect(openEvents).toHaveLength(0);
    expect(commandEvents).toHaveLength(0);

    // External URLs and plain positions are ignored.
    projectManager.activeFile$.next(makeFile('a.md', '[site](https://example.com)'));
    openEvents.length = 0;
    view.posAtCoords = vi.fn(() => 1);
    view.contentDOM.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })
    );
    expect(openEvents).toHaveLength(0);

    view.posAtCoords = vi.fn(() => null) as unknown as EditorView['posAtCoords'];
    view.contentDOM.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })
    );
    expect(openEvents).toHaveLength(0);
    controller.hostDisconnected();
  });

  it('handles $ref and DBML use refs via click events', () => {
    const { host, controller } = createController();
    projectManager.activeFile$.next(
      makeFile('a.yaml', 'value: { $ref: "./defs.yaml#/Thing" }')
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    controller.hostConnected();
    controller.initializeEditor(container);
    const view = controller.editorView!;
    const openEvents: Array<{ refPath: string; pointer: string }> = [];
    host.addEventListener('open-ref-file', (e) => openEvents.push((e as CustomEvent).detail));
    view.posAtCoords = vi.fn(() => 1);

    view.contentDOM.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })
    );
    expect(openEvents).toEqual([{ refPath: './defs.yaml', pointer: '#/Thing' }]);

    projectManager.activeFile$.next(makeFile('a.dbml', "use * from './auth'"));
    view.posAtCoords = vi.fn(() => 1);
    view.contentDOM.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true })
    );
    expect(openEvents).toContainEqual({ refPath: './auth', pointer: '' });
    controller.hostDisconnected();
  });
});
