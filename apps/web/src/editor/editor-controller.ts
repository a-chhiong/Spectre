import type { ReactiveController, ReactiveControllerHost } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { settingsService } from '../../../../packages/state/settings';
import { EditorView, keymap, drawSelection, highlightActiveLine, dropCursor, lineNumbers, highlightActiveLineGutter, rectangularSelection, crosshairCursor } from "@codemirror/view";
import { EditorState, Compartment, type Extension } from "@codemirror/state";
import { defaultKeymap, history, historyKeymap, indentWithTab, addCursorAbove, addCursorBelow } from "@codemirror/commands";
import { yaml } from "@codemirror/lang-yaml";
import { json } from "@codemirror/lang-json";
import { xml } from "@codemirror/lang-xml";
import { html as htmlLang } from "@codemirror/lang-html";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { syntaxHighlighting, bracketMatching, foldGutter, indentUnit } from "@codemirror/language";
import { autocompletion } from "@codemirror/autocomplete";
import { search, searchKeymap, highlightSelectionMatches } from "@codemirror/search";
import { linter, lintGutter } from "@codemirror/lint";

import {
  plantumlSupport,
  mermaidSupport,
  dbmlSupport,
  codeLanguages,
  editorTheme,
  highlightStyle,
  refLinkPlugin
} from './highlight-handler.js';
import { createSnippetCompletionSource, createDiagnosticsSource } from './editor-tools';
import { hybridMarkdown } from './live-preview';
import { htmlToMarkdown, readFileAsDataUrl } from '../../../../packages/ui/clipboard';
import { isMarkdownPath } from '../../../../packages/core/workspace/path-utils';
import type { WorkspaceFile } from '../../../../packages/core/types/workspace';

export interface EditorControllerHost extends ReactiveControllerHost, HTMLElement {
  activeFile: WorkspaceFile | null;
  theme: string;
  visibleLineNumbers: boolean;
  locked: boolean;
}

export class EditorController implements ReactiveController {
  host: EditorControllerHost;
  editorView: EditorView | null = null;
  private subs: Subscription[] = [];

  // CodeMirror configuration compartments
  themeCompartment = new Compartment();
  lineNumbersCompartment = new Compartment();
  langCompartment = new Compartment();
  readOnlyCompartment = new Compartment();
  spellcheckCompartment = new Compartment();
  hybridCompartment = new Compartment();
  private _suppressDocChange = false;
  private _scrollHandler: (() => void) | null = null;
  private _scrollFadeTimer: ReturnType<typeof setTimeout> | null = null;
  private _resizeHandler: () => void = () => {};

  constructor(host: EditorControllerHost) {
    this.host = host;
    host.addController(this);
    
    this.editorView = null;
    this.subs = [];
  }

  hostConnected(): void {
    this.subs.push(projectManager.activeFile$.subscribe(af => {
      const prevPath = this.host.activeFile ? this.host.activeFile.path : '';
      this.host.activeFile = af;
      this.host.requestUpdate();
      
      if (af && this.editorView) {
        if (prevPath !== af.path) {
          const state = this.createEditorState(af.content, af.path);
          this.editorView.setState(state);
          this._emitCursorLine();
        } else {
          const currentDoc = this.editorView.state.doc.toString();
          if (currentDoc !== af.content) {
            this._suppressDocChange = true;
            try {
              this.editorView.dispatch({
                changes: { from: 0, to: currentDoc.length, insert: af.content }
              });
            } finally {
              this._suppressDocChange = false;
            }
          }
        }
      }
    }));

    this.subs.push(projectManager.theme$.subscribe(t => {
      this.host.theme = t;
      this.host.requestUpdate();
      this.updateEditorTheme();
    }));

    this.subs.push(projectManager.lineNumbers$.subscribe(ln => {
      this.host.visibleLineNumbers = ln;
      this.host.requestUpdate();
      this.updateEditorLineNumbers();
    }));

    this.subs.push(projectManager.locked$.subscribe(l => {
      this.host.locked = l;
      this.host.requestUpdate();
      this.updateEditorReadOnly();
    }));

    this.subs.push(settingsService.spellcheck$.subscribe(() => this.updateSpellcheck()));
    this.subs.push(settingsService.hybridMarkdown$.subscribe(() => this.updateHybrid()));

    this._resizeHandler = () => {
      if (this.editorView) {
        this.editorView.requestMeasure();
      }
    };
    window.addEventListener('workspace-resize', this._resizeHandler);
    window.addEventListener('resize', this._resizeHandler);
  }

  hostDisconnected(): void {
    this.subs.forEach(s => s.unsubscribe());
    this.subs = [];
    window.removeEventListener('workspace-resize', this._resizeHandler);
    window.removeEventListener('resize', this._resizeHandler);
    this._destroyView();
  }

  private _destroyView(): void {
    if (this._scrollFadeTimer) {
      clearTimeout(this._scrollFadeTimer);
      this._scrollFadeTimer = null;
    }
    if (this.editorView) {
      this.editorView.scrollDOM?.classList?.remove('is-scrolling');
      if (this._scrollHandler) {
        this.editorView.scrollDOM?.removeEventListener('scroll', this._scrollHandler);
        this._scrollHandler = null;
      }
      this.editorView.destroy();
      this.editorView = null;
    }
  }

  initializeEditor(container: HTMLElement | null): void {
    if (!container) return;

    const content = this.host.activeFile ? this.host.activeFile.content : '';
    const path = this.host.activeFile ? this.host.activeFile.path : 'dummy.yaml';

    const state = this.createEditorState(content, path);

    this._destroyView();

    this.editorView = new EditorView({
      state,
      parent: container
    });

    // Proportional editor -> preview scroll synchronization signal.
    this._scrollHandler = () => {
      if (!this.editorView) return;
      const scroller = this.editorView.scrollDOM;
      if (!scroller) return;
      const max = Math.max(1, scroller.scrollHeight - scroller.clientHeight);
      const ratio = Math.max(0, Math.min(1, scroller.scrollTop / max));
      window.dispatchEvent(new CustomEvent('spectre-editor-scroll', {
        detail: { ratio, path: this.host.activeFile ? this.host.activeFile.path : '' }
      }));
      scroller.classList.add('is-scrolling');
      if (this._scrollFadeTimer) clearTimeout(this._scrollFadeTimer);
      this._scrollFadeTimer = setTimeout(() => {
        scroller.classList.remove('is-scrolling');
        this._scrollFadeTimer = null;
      }, 900);
    };
    this.editorView.scrollDOM.addEventListener('scroll', this._scrollHandler, { passive: true });
    this._emitCursorLine();
  }

  private _emitCursorLine(): void {
    if (!this.editorView) return;
    const sel = this.editorView.state.selection.main;
    const lineInfo = this.editorView.state.doc.lineAt(sel.head);
    window.dispatchEvent(new CustomEvent('spectre-editor-cursor-line', {
      detail: {
        line: lineInfo.number,
        column: sel.head - lineInfo.from + 1,
        path: this.host.activeFile ? this.host.activeFile.path : ''
      }
    }));
  }

  private async _insertImageFiles(files: File[], pos: number): Promise<void> {
    if (!this.editorView || !files || files.length === 0) return;
    const markdownParts: string[] = [];
    for (const file of files) {
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const alt = (file.name || 'image').replace(/\.[^/.]+$/, '') || 'image';
        markdownParts.push(`![${alt}](${dataUrl})`);
      } catch (err) {
        console.error('Failed to read pasted image:', err);
      }
    }
    if (markdownParts.length === 0 || !this.editorView) return;
    const insert = markdownParts.join('\n');
    const view = this.editorView;
    const from = Math.max(0, Math.min(pos, view.state.doc.length));
    view.dispatch({
      changes: { from, insert },
      selection: { anchor: from + insert.length },
      effects: EditorView.scrollIntoView(from + insert.length, { y: 'center' })
    });
    view.focus();
  }

  createEditorState(content: string, path: string): EditorState {
    const lowerPath = (path || '').toLowerCase();
    const isYaml = lowerPath.endsWith('.yaml') || lowerPath.endsWith('.yml');
    const isJson = lowerPath.endsWith('.json');
    const isXml =
      lowerPath.endsWith('.xml') ||
      lowerPath.endsWith('.svg') ||
      lowerPath.endsWith('.xsd') ||
      lowerPath.endsWith('.wsdl');
    const isHtml = lowerPath.endsWith('.html') || lowerPath.endsWith('.htm');
    const isMd = lowerPath.endsWith('.md') || lowerPath.endsWith('.markdown');
    const isPuml =
      lowerPath.endsWith('.puml') ||
      lowerPath.endsWith('.plantuml') ||
      lowerPath.endsWith('.wsd') ||
      lowerPath.endsWith('.pu') ||
      lowerPath.endsWith('.iuml');
    const isMermaid = lowerPath.endsWith('.mermaid') || lowerPath.endsWith('.mmd');
    const isDbml = lowerPath.endsWith('.dbml');

    let languageExtension: Extension = [];
    if (isYaml) languageExtension = yaml();
    else if (isJson) languageExtension = json();
    else if (isXml) languageExtension = xml();
    else if (isHtml) languageExtension = htmlLang();
    else if (isMd) languageExtension = markdown({ base: markdownLanguage, codeLanguages });
    else if (isPuml) languageExtension = plantumlSupport;
    else if (isMermaid) languageExtension = mermaidSupport;
    else if (isDbml) languageExtension = dbmlSupport;

    const extensions = [
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      bracketMatching(),
      search({ top: true }),
      highlightSelectionMatches(),
      linter(
        createDiagnosticsSource(
          () => (this.host.activeFile ? this.host.activeFile.path : ''),
          () => projectManager.files$.value
        ),
        { delay: 500 }
      ),
      lintGutter(),
      autocompletion({
        override: [
          createSnippetCompletionSource(() => (this.host.activeFile ? this.host.activeFile.path : ''))
        ]
      }),
      indentUnit.of("    "),

      editorTheme,
      syntaxHighlighting(highlightStyle),

      refLinkPlugin,

      this.spellcheckCompartment.of(
        EditorView.contentAttributes.of({
          spellcheck: settingsService.spellcheck$.value ? 'true' : 'false'
        })
      ),

      this.hybridCompartment.of(
        isMd && settingsService.hybridMarkdown$.value ? hybridMarkdown() : []
      ),
      
      keymap.of([
        ...searchKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        {
          key: "Mod-b",
          run: () => {
            if (!isMd) return false;
            window.dispatchEvent(new CustomEvent('spectre-editor-command', { detail: { command: 'bold' } }));
            return true;
          }
        },
        {
          key: "Mod-i",
          run: () => {
            if (!isMd) return false;
            window.dispatchEvent(new CustomEvent('spectre-editor-command', { detail: { command: 'italic' } }));
            return true;
          }
        },
        {
          key: "Mod-k",
          run: () => {
            if (!isMd) return false;
            window.dispatchEvent(new CustomEvent('spectre-editor-command', { detail: { command: 'link' } }));
            return true;
          }
        },
        {
          key: "Shift-Alt-f",
          run: () => {
            window.dispatchEvent(new CustomEvent('spectre-editor-command', { detail: { command: 'format-document' } }));
            return true;
          }
        },
        {
          key: "F12",
          run: () => {
            window.dispatchEvent(new CustomEvent('spectre-editor-command', { detail: { command: 'go-to-definition' } }));
            return true;
          }
        },
        {
          key: "Shift-F12",
          run: () => {
            window.dispatchEvent(new CustomEvent('spectre-editor-command', { detail: { command: 'find-references' } }));
            return true;
          }
        },
        {
          key: "F2",
          run: () => {
            window.dispatchEvent(new CustomEvent('spectre-editor-command', { detail: { command: 'rename-symbol' } }));
            return true;
          }
        },
        { key: "Alt-Cmd-ArrowUp", run: addCursorAbove },
        { key: "Alt-Cmd-ArrowDown", run: addCursorBelow },
        { key: "Ctrl-Alt-ArrowUp", run: addCursorAbove },
        { key: "Ctrl-Alt-ArrowDown", run: addCursorBelow },
        { key: "Shift-Alt-ArrowUp", run: addCursorAbove },
        { key: "Shift-Alt-ArrowDown", run: addCursorBelow },
        indentWithTab
      ]),

      this.themeCompartment.of(EditorView.theme({}, { dark: this.host.theme === 'dark' })),

      this.lineNumbersCompartment.of(this.host.visibleLineNumbers ? [lineNumbers(), highlightActiveLineGutter(), foldGutter()] : []),

      this.readOnlyCompartment.of(EditorView.editable.of(!this.host.locked)),

      this.langCompartment.of(languageExtension),

      EditorView.updateListener.of((update) => {
        if (update.docChanged && !this._suppressDocChange) {
          const nextContent = update.state.doc.toString();
          projectManager.updateActiveFileContent(nextContent);
        }
        if (update.selectionSet || update.docChanged) {
          this._emitCursorLine();
        }
      }),

      EditorView.domEventHandlers({
        click: (event, view) => {
          // Links are only clickable when holding Ctrl (or Cmd on macOS)
          if (!event.ctrlKey && !event.metaKey) return;

          const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
          if (pos == null) return;
          const line = view.state.doc.lineAt(pos);
          const text = line.text;

          let refValue = null;
          const refPatterns = [
            /\$ref["']?\s*:\s*["']([^"']+)["']/,
            /use\s+[^'"\n]*from\s+['"]([^'"]+)['"]/,
            /(?<!!)\[[^\]]*\]\(([^)\s]+)\)/
          ];
          for (const pattern of refPatterns) {
            const match = text.match(pattern);
            if (match) {
              refValue = match[1].trim();
              break;
            }
          }

          if (refValue && !/^(https?:|mailto:|#)/i.test(refValue)) {
            const [cleanRefPath, pointerPart] = refValue.split('#');
            if (!cleanRefPath && pointerPart) {
              window.dispatchEvent(new CustomEvent('spectre-editor-command', {
                detail: { command: 'goto-symbol', pointer: '#' + pointerPart }
              }));
              return;
            }
            this.host.dispatchEvent(new CustomEvent('open-ref-file', {
              detail: {
                refPath: cleanRefPath,
                pointer: pointerPart ? '#' + pointerPart : ''
              },
              bubbles: true,
              composed: true
            }));
          }
        },
        paste: (event, view) => {
          const path = this.host.activeFile ? this.host.activeFile.path : '';
          if (!isMarkdownPath(path)) return false;
          const files = event.clipboardData ? Array.from(event.clipboardData.files || []) : [];
          const images = files.filter(f => f && f.type && f.type.startsWith('image/'));
          if (images.length > 0) {
            event.preventDefault();
            void this._insertImageFiles(images, view.state.selection.main.from);
            return true;
          }
          const html = event.clipboardData ? event.clipboardData.getData('text/html') : '';
          if (html) {
            const md = htmlToMarkdown(html);
            if (md) {
              event.preventDefault();
              const sel = view.state.selection.main;
              view.dispatch({
                changes: { from: sel.from, to: sel.to, insert: md },
                selection: { anchor: sel.from + md.length }
              });
              return true;
            }
          }
          return false;
        },
        drop: (event, view) => {
          const path = this.host.activeFile ? this.host.activeFile.path : '';
          if (!isMarkdownPath(path)) return false;
          const files = event.dataTransfer ? Array.from(event.dataTransfer.files || []) : [];
          const images = files.filter(f => f && f.type && f.type.startsWith('image/'));
          if (images.length === 0) return false;
          event.preventDefault();
          const pos = view.posAtCoords({ x: event.clientX, y: event.clientY })
            ?? view.state.selection.main.from;
          void this._insertImageFiles(images, pos);
          return true;
        }
      })
    ];

    return EditorState.create({
      doc: content,
      extensions
    });
  }

  updateEditorTheme(): void {
    if (!this.editorView) return;
    this.editorView.dispatch({
      effects: this.themeCompartment.reconfigure(EditorView.theme({}, { dark: this.host.theme === 'dark' }))
    });
  }

  updateEditorLineNumbers(): void {
    if (!this.editorView) return;
    this.editorView.dispatch({
      effects: this.lineNumbersCompartment.reconfigure(this.host.visibleLineNumbers ? [lineNumbers(), highlightActiveLineGutter(), foldGutter()] : [])
    });
  }

  updateEditorReadOnly(): void {
    if (!this.editorView) return;
    this.editorView.dispatch({
      effects: this.readOnlyCompartment.reconfigure(EditorView.editable.of(!this.host.locked))
    });
  }

  updateSpellcheck(): void {
    if (!this.editorView) return;
    this.editorView.dispatch({
      effects: this.spellcheckCompartment.reconfigure(
        EditorView.contentAttributes.of({
          spellcheck: settingsService.spellcheck$.value ? 'true' : 'false'
        })
      )
    });
  }

  updateHybrid(): void {
    if (!this.editorView) return;
    const isMd = isMarkdownPath(this.host.activeFile ? this.host.activeFile.path : '');
    this.editorView.dispatch({
      effects: this.hybridCompartment.reconfigure(
        isMd && settingsService.hybridMarkdown$.value ? hybridMarkdown() : []
      )
    });
  }
}
