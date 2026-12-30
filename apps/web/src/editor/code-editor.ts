import { LitElement, html, css } from 'lit';
import { quietScrollbarStyles } from '../../../../packages/ui/styles/scrollbars';
import type { EditorView } from '@codemirror/view';
import type { Subscription } from 'rxjs';
import { EditorController } from './editor-controller.js';
import type { WorkspaceFile } from '../../../../packages/core/types/workspace';
import { projectManager } from '../../../../packages/state/project-manager';
import { commandService } from '../../../../packages/state/commands';
import { settingsService } from '../../../../packages/state/settings';
import { getSnippetsForPath } from '../../../../packages/core/workspace/snippets';
import { executeEditorCommand } from './editor-tools';

export class CodeEditor extends LitElement {
  static properties = {
    activeFile: { type: Object },
    theme: { type: String },
    visibleLineNumbers: { type: Boolean },
    suspended: { type: Boolean }
  };

  activeFile: WorkspaceFile | null;
  theme: string;
  visibleLineNumbers: boolean;
  suspended: boolean = false;
  locked: boolean;
  private editorController: EditorController;
  private subs: Subscription[] = [];
  private disposers: Array<() => void> = [];
  private snippetDisposer: (() => void) | null = null;
  private _commandHandler?: (e: Event) => void;
  private _previewScrollHandler?: (e: Event) => void;
  private _lastEditorSyncAt = 0;

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      background-color: var(--bg-editor, var(--bg-primary));
      color: var(--text, var(--text-primary));
    }

    .editor-container {
      flex: 1;
      overflow: hidden;
      width: 100%;
      height: 100%;
      position: relative;
    }

    /* Style the CodeMirror scroll layout to fit panel */
    .cm-editor {
      height: 100%;
      font-family: var(--font-mono);
      font-size: var(--editor-font-size, 14px);
    }

    /* Ensure line number gutter element fits 4 digits naturally */
    .cm-lineNumbers .cm-gutterElement {
      min-width: 4ch !important;
      padding: 0 4px 0 8px !important;
      text-align: right !important;
      box-sizing: border-box !important;
    }

    .no-file {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-secondary);
      font-style: italic;
      gap: 12px;
    }

    svg {
      width: 48px;
      height: 48px;
      color: var(--border-color);
    }

    .hidden {
      display: none !important;
    }

    .cm-ref-link {
      color: var(--accent-color) !important;
      text-decoration: underline !important;
      cursor: pointer !important;
    }

    .cm-ref-link:hover {
      filter: brightness(1.2);
    }

    /* Hybrid Markdown live preview styles */
    .cm-md-heading {
      font-weight: 700;
      color: var(--text-primary);
      line-height: 1.35;
    }
    .cm-md-h1 {
      font-size: 1.55em;
    }
    .cm-md-h2 {
      font-size: 1.32em;
    }
    .cm-md-h3 {
      font-size: 1.16em;
    }
    .cm-md-h4,
    .cm-md-h5,
    .cm-md-h6 {
      font-size: 1.04em;
    }
    .cm-md-strong {
      font-weight: 700;
    }
    .cm-md-em {
      font-style: italic;
    }
    .cm-md-strike {
      text-decoration: line-through;
      opacity: 0.75;
    }
    .cm-md-inline-code {
      background: var(--bg-tertiary);
      border-radius: 3px;
      padding: 0 3px;
      font-size: 0.92em;
    }
    .cm-md-codeblock {
      background: var(--bg-secondary);
    }
    .cm-md-code-fence {
      color: var(--text-secondary);
      font-size: 0.85em;
    }
    .cm-md-blockquote {
      border-left: 3px solid var(--accent-color);
      padding-left: 10px !important;
      color: var(--text-secondary);
      font-style: italic;
    }
    .cm-md-list-mark {
      color: var(--accent-color);
      font-weight: 700;
    }

    /* Thin auto-hiding scrollbar (matches the markdown table scroller) */
    .editor-container .cm-scroller::-webkit-scrollbar {
      width: 10px;
      height: 10px;
      background: transparent;
    }

    .editor-container .cm-scroller::-webkit-scrollbar-track {
      background: transparent;
    }

    .editor-container .cm-scroller::-webkit-scrollbar-button {
      display: none;
      width: 0;
      height: 0;
    }

    .editor-container .cm-scroller::-webkit-scrollbar-corner {
      background: transparent;
    }

    .editor-container .cm-scroller::-webkit-scrollbar-thumb {
      background-color: color-mix(in srgb, var(--text-secondary, #5b6471) 30%, transparent);
      border: 2px solid transparent;
      border-radius: 999px;
      background-clip: padding-box;
    }

    .editor-container .cm-scroller:hover::-webkit-scrollbar-thumb,
    .editor-container .cm-scroller:focus-within::-webkit-scrollbar-thumb,
    .editor-container .cm-scroller.is-scrolling::-webkit-scrollbar-thumb {
      background-color: color-mix(in srgb, var(--text-secondary, #5b6471) 62%, transparent);
      background-clip: padding-box;
    }

    @supports (-moz-appearance: none) {
      .editor-container .cm-scroller {
        scrollbar-width: thin;
        scrollbar-color: color-mix(in srgb, var(--text-secondary, #5b6471) 30%, transparent) transparent;
      }

      .editor-container .cm-scroller:hover,
      .editor-container .cm-scroller:focus-within,
      .editor-container .cm-scroller.is-scrolling {
        scrollbar-color: color-mix(in srgb, var(--text-secondary, #5b6471) 62%, transparent) transparent;
      }
    }
  `;

  constructor() {
    super();
    this.activeFile = null;
    this.theme = 'light';
    this.visibleLineNumbers = true;
    this.locked = true;
    
    // Instantiates EditorController
    this.editorController = new EditorController(this);
  }

  private getView(): EditorView | null {
    return (this.editorController as unknown as { editorView: EditorView | null }).editorView;
  }

  private getPath(): string {
    return projectManager.activeFile$.value?.path || '';
  }

  private runEditorCommand(command: string, detail: Record<string, unknown> = {}): Promise<void> {
    return executeEditorCommand(this.getView(), command, detail, this.getPath());
  }

  private registerCommands(): void {
    const run = (command: string, detail: Record<string, unknown> = {}) => () => {
      void this.runEditorCommand(command, detail);
    };
    this.disposers.push(
      commandService.register({
        id: 'editor.formatDocument',
        title: 'Format Document',
        category: 'Editor',
        shortcut: 'Shift+Alt+F',
        keywords: 'prettier format beautify',
        run: run('format-document')
      }),
      commandService.register({
        id: 'editor.find',
        title: 'Find / Replace in File',
        category: 'Editor',
        shortcut: 'Ctrl+F',
        keywords: 'search replace',
        run: run('find')
      }),
      commandService.register({
        id: 'editor.toggleHybrid',
        title: 'Toggle Rich Markdown Editing (Hybrid)',
        category: 'Editor',
        keywords: 'wysiwyg markdown live preview',
        run: () => settingsService.toggleHybridMarkdown()
      }),
      commandService.register({
        id: 'navigation.goToDefinition',
        title: 'Go to Definition',
        category: 'Navigation',
        shortcut: 'F12',
        keywords: 'reference ref import',
        run: run('go-to-definition')
      }),
      commandService.register({
        id: 'navigation.findReferences',
        title: 'Find References',
        category: 'Navigation',
        shortcut: 'Shift+F12',
        keywords: 'usages symbol search',
        run: run('find-references')
      }),
      commandService.register({
        id: 'navigation.renameSymbol',
        title: 'Rename Symbol',
        category: 'Navigation',
        shortcut: 'F2',
        keywords: 'refactor symbol rename',
        run: run('rename-symbol')
      }),
      commandService.register({
        id: 'editor.insertImage',
        title: 'Insert Image...',
        category: 'Insert',
        keywords: 'picture photo diagram',
        run: () => {
          window.dispatchEvent(new CustomEvent('spectre-request-insert-image'));
        }
      })
    );
  }

  private registerSnippetCommands(path: string): void {
    if (this.snippetDisposer) {
      this.snippetDisposer();
      this.snippetDisposer = null;
    }
    if (!path) return;
    const snippets = getSnippetsForPath(path);
    if (snippets.length === 0) return;
    this.snippetDisposer = commandService.registerMany(
      snippets.map((snippet) => ({
        id: `insert.snippet.${snippet.language}.${snippet.label}`,
        title: `Insert ${snippet.label} (${snippet.detail})`,
        category: 'Insert Snippet',
        keywords: `${snippet.detail} ${snippet.label}`,
        run: () => this.runEditorCommand('insert-snippet', { label: snippet.label })
      }))
    );
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.registerCommands();
    this.subs.push(
      projectManager.activeFile$.subscribe((file) => {
        this.activeFile = file;
        this.registerSnippetCommands(file?.path || '');
      })
    );
    this._commandHandler = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail || {};
      const command = String(detail.command || '');
      if (!command) return;
      if (detail.path && detail.path !== this.getPath()) return;
      void this.runEditorCommand(command, detail);
    };
    window.addEventListener('spectre-editor-command', this._commandHandler);

    this._previewScrollHandler = (e: Event) => {
      if (!settingsService.scrollSync$.value) return;
      const detail = (e as CustomEvent<{ ratio?: number; path?: string }>).detail;
      if (!detail || typeof detail.ratio !== 'number') return;
      if (detail.path && detail.path !== this.getPath()) return;
      const view = this.getView();
      if (!view) return;
      const scroller = view.scrollDOM;
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (max <= 0) return;
      const targetTop = Math.max(0, Math.min(max, detail.ratio * max));
      if (Math.abs(scroller.scrollTop - targetTop) < 1) return;
      this._lastEditorSyncAt = Date.now();
      scroller.scrollTop = targetTop;
    };
    window.addEventListener('spectre-preview-scroll', this._previewScrollHandler);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    this.disposers.forEach((d) => d());
    this.disposers = [];
    if (this.snippetDisposer) {
      this.snippetDisposer();
      this.snippetDisposer = null;
    }
    if (this._commandHandler) window.removeEventListener('spectre-editor-command', this._commandHandler);
    if (this._previewScrollHandler) window.removeEventListener('spectre-preview-scroll', this._previewScrollHandler);
  }

  firstUpdated(): void {
    if (this.suspended) return;
    this.ensureEditorInitialized();
  }

  updated(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('suspended') && !this.suspended) {
      this.ensureEditorInitialized();
    }
  }

  private ensureEditorInitialized(): void {
    if (this.editorController.editorView) return;
    const container = this.shadowRoot?.getElementById('editor') || null;
    this.editorController.initializeEditor(container);
  }

  render() {
    return html`
      <div class="no-file ${this.activeFile ? 'hidden' : ''}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="9" y1="15" x2="15" y2="15"></line></svg>
        Select a file from the explorer to start editing
      </div>
      <div id="editor" class="editor-container ${this.activeFile ? '' : 'hidden'}"></div>
    `;
  }
}

customElements.define('code-editor', CodeEditor);
