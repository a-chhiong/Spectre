import { LitElement, html, css, type TemplateResult } from 'lit';
import { quietScrollbarStyles } from '../../../../packages/ui/styles/scrollbars';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { settingsService } from '../../../../packages/state/settings';
import { getSnippetsForPath, type SnippetDefinition } from '../../../../packages/core/workspace/snippets';
import { isMarkdownPath } from '../../../../packages/core/workspace/path-utils';
import { readFileAsDataUrl } from '../../../../packages/ui/clipboard';
import { showToast } from '../../../../packages/ui/toast';
import { shellIcon } from '../../../../packages/ui/shell-icons';
import type { WorkspaceFile } from '../../../../packages/core/types/workspace';

export class FormatToolbar extends LitElement {
  static properties = {
    activeFile: { type: Object },
    locked: { type: Boolean },
    hybrid: { type: Boolean },
    mode: { type: String }
  };

  declare activeFile: WorkspaceFile | null;
  declare locked: boolean;
  declare hybrid: boolean;
  declare mode: 'palette' | 'pinned';
  private subs: Subscription[] = [];
  private _insertImageHandler?: () => void;

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: block;
      flex-shrink: 0;
      font-family: var(--font-sans);
      color: var(--text, #1c2026);
    }
    .palette-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .fp-row {
      display: flex;
      align-items: center;
      gap: 1px;
      min-width: 0;
      flex-wrap: wrap;
      row-gap: 2px;
    }
    .bar {
      display: flex;
      align-items: flex-start;
      gap: 1px;
      min-height: 33px;
      padding: 4px 6px;
      background: var(--bg-chrome, #f7f8fa);
      border-bottom: 1px solid var(--border, #e3e6ea);
      box-sizing: border-box;
    }
    .bar > .fp-row {
      flex: 1 1 auto;
      flex-wrap: wrap;
      overflow: visible;
      row-gap: 2px;
    }
    .bar > .fp-sep {
      height: 24px;
      margin: 0 3px;
    }
    .fp-btn {
      height: 26px;
      min-width: 26px;
      flex: 0 0 auto;
      padding: 0 6px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-2, #5b6471);
      font-family: var(--font-sans);
      font-size: 11.5px;
      font-weight: 550;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.1s ease, color 0.1s ease;
      box-sizing: border-box;
    }
    .bar .fp-btn {
      height: 23px;
      min-width: 23px;
      padding: 0 5px;
      border-radius: 5px;
      font-size: 11px;
    }
    .fp-btn:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .fp-btn:focus-visible,
    .fp-select:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: 1px;
    }
    .fp-btn.is-on,
    .fp-btn[aria-pressed='true'] {
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      color: var(--accent-fg, #087f8c);
    }
    .fp-btn .ic {
      width: 14px;
      height: 14px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .bar .fp-btn .ic {
      width: 13px;
      height: 13px;
    }
    .fp-btn b {
      font-weight: 750;
      font-size: 12.5px;
    }
    .fp-btn i {
      font-family: Georgia, 'Times New Roman', serif;
      font-size: 13px;
    }
    .fp-btn s {
      font-size: 12px;
    }
    .code-glyph {
      font-family: var(--font-mono);
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: -0.04em;
    }
    .fp-select {
      height: 26px;
      max-width: 92px;
      padding: 0 5px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-2, #5b6471);
      font-family: var(--font-sans);
      font-size: 11.5px;
      font-weight: 550;
      cursor: pointer;
      outline: none;
      box-sizing: border-box;
    }
    .bar .fp-select {
      height: 23px;
      font-size: 11px;
    }
    .fp-select:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .fp-sep {
      width: 1px;
      height: 15px;
      background: var(--border, #e3e6ea);
      margin: 0 4px;
      flex: 0 0 auto;
    }
    .fp-spacer {
      flex: 1 1 auto;
      min-width: 4px;
    }
    .fp-hint {
      padding: 0 5px;
      font-size: 9.5px;
      color: var(--text-3, #8a93a0);
      white-space: nowrap;
    }
    @media (max-width: 720px) {
      .fp-btn {
        min-width: 32px;
        height: 32px;
        padding: 0 8px;
        font-size: 12px;
        border-radius: 7px;
      }
      .fp-btn .ic {
        width: 15px;
        height: 15px;
      }
      .fp-select {
        height: 32px;
        font-size: 12px;
      }
      .bar {
        min-height: 42px;
        padding: 5px 6px;
        align-items: center;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .bar::-webkit-scrollbar {
        display: none;
      }
      .bar > .fp-row {
        flex: 0 0 auto;
        flex-wrap: nowrap;
        overflow: visible;
      }
      .bar .fp-btn {
        min-width: 30px;
        height: 30px;
        padding: 0 7px;
        font-size: 12px;
        border-radius: 7px;
      }
      .bar .fp-select {
        height: 30px;
        font-size: 12px;
      }
    }
  `;

  constructor() {
    super();
    this.activeFile = null;
    this.locked = true;
    this.hybrid = false;
    this.mode = 'palette';
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.activeFile$.subscribe((file) => (this.activeFile = file)),
      projectManager.locked$.subscribe((locked) => (this.locked = locked)),
      settingsService.hybridMarkdown$.subscribe((hybrid) => (this.hybrid = hybrid))
    );
    this._insertImageHandler = () => this.openImagePicker();
    window.addEventListener('spectre-request-insert-image', this._insertImageHandler);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._insertImageHandler) {
      window.removeEventListener('spectre-request-insert-image', this._insertImageHandler);
    }
  }

  private run(command: string, detail: Record<string, unknown> = {}): void {
    window.dispatchEvent(
      new CustomEvent('spectre-editor-command', {
        detail: { command, ...detail }
      })
    );
  }

  private openImagePicker(): void {
    const input = this.shadowRoot?.querySelector<HTMLInputElement>('#image-input');
    input?.click();
  }

  private async handleImageInput(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file', 'error');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showToast('Image is larger than 8 MB; use a smaller image or external URL', 'error');
      input.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const alt = file.name.replace(/\.[^/.]+$/, '');
      this.run('insert-image-data', { url: dataUrl, alt });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to read image', 'error');
    }
    input.value = '';
  }

  private handleSnippetSelect(e: Event): void {
    const select = e.target as HTMLSelectElement;
    const label = select.value;
    if (label) this.run('insert-snippet', { label });
    select.value = '';
  }

  private handleTableAction(e: Event): void {
    const select = e.target as HTMLSelectElement;
    const command = select.value;
    if (command) this.run(command);
    select.value = '';
  }

  private handleHeadingSelect(e: Event): void {
    const select = e.target as HTMLSelectElement;
    if (select.value) this.run(select.value);
    select.value = '';
  }

  private emitFormatEvent(name: string): void {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true }));
  }

  private renderMarkdownGroup1(): TemplateResult {
    return html`
      <select class="fp-select" title="Heading level" aria-label="Heading level" @change=${this.handleHeadingSelect}>
        <option value="">Heading</option>
        <option value="heading1">Heading 1</option>
        <option value="heading2">Heading 2</option>
        <option value="heading3">Heading 3</option>
        <option value="paragraph">Paragraph</option>
      </select>
      <span class="fp-sep"></span>
      <button class="fp-btn" title="Bold (Ctrl/Cmd+B)" aria-label="Bold" @click=${() => this.run('bold')}><b>B</b></button>
      <button class="fp-btn" title="Italic (Ctrl/Cmd+I)" aria-label="Italic" @click=${() => this.run('italic')}><i>I</i></button>
      <button class="fp-btn" title="Strikethrough" aria-label="Strikethrough" @click=${() => this.run('strike')}><s>S</s></button>
      <button class="fp-btn" title="Inline code" aria-label="Inline code" @click=${() => this.run('inline-code')}>${shellIcon('inline-code')}</button>
      <button class="fp-btn" title="Link (Ctrl/Cmd+K)" aria-label="Link" @click=${() => this.run('link')}>${shellIcon('link')}</button>
      <span class="fp-sep"></span>
      <button class="fp-btn" title="Bullet list" aria-label="Bullet list" @click=${() => this.run('bullet-list')}>${shellIcon('bullet')}</button>
      <button class="fp-btn" title="Numbered list" aria-label="Numbered list" @click=${() => this.run('numbered-list')}>${shellIcon('numbered')}</button>
      <button class="fp-btn" title="Task list" aria-label="Task list" @click=${() => this.run('task-list')}>${shellIcon('task')}</button>
      <button class="fp-btn" title="Blockquote" aria-label="Blockquote" @click=${() => this.run('quote')}>&ldquo;</button>
      <button class="fp-btn" title="Code block" aria-label="Code block" @click=${() => this.run('code-block')}><span class="code-glyph">${'```'}</span></button>
      <button class="fp-btn" title="Callout" aria-label="Callout" @click=${() => this.run('callout')}>${shellIcon('callout')}</button>
    `;
  }

  private renderMarkdownGroup2(snippets: SnippetDefinition[]): TemplateResult {
    return html`
      <select class="fp-select" title="Table actions" aria-label="Table actions" @change=${this.handleTableAction}>
        <option value="">Table</option>
        <option value="insert-table">Insert table</option>
        <option value="table-add-row">Add row</option>
        <option value="table-delete-row">Delete row</option>
        <option value="table-add-column">Add column</option>
        <option value="table-delete-column">Delete column</option>
      </select>
      <button class="fp-btn" title="Insert image" aria-label="Insert image" @click=${this.openImagePicker}>${shellIcon('image')}</button>
      <select class="fp-select" title="Insert snippet" aria-label="Insert snippet" @change=${this.handleSnippetSelect}>
        <option value="">Insert</option>
        ${snippets.map((s) => html`<option value=${s.label} title=${s.detail}>${s.label}</option>`)}
      </select>
      <button class="fp-btn" title="Insert table of contents" aria-label="Insert table of contents" @click=${() => this.run('toc')}>${shellIcon('toc')}<span>TOC</span></button>
      <button class="fp-btn" title="Horizontal rule" aria-label="Horizontal rule" @click=${() => this.run('horizontal-rule')}>${shellIcon('hr')}</button>
      <span class="fp-sep"></span>
      <button
        class="fp-btn ${this.hybrid ? 'is-on' : ''}"
        title="Toggle hybrid rich Markdown editing"
        aria-pressed=${this.hybrid}
        @click=${() => settingsService.toggleHybridMarkdown()}
      >Rich</button>
      <button class="fp-btn" title="Format document (Shift+Alt+F)" @click=${() => this.run('format-document')}>${shellIcon('outline')}<span>Format</span></button>
    `;
  }

  private renderNonMarkdownControls(snippets: SnippetDefinition[]): TemplateResult {
    return html`
      <button class="fp-btn" title="Format document (Shift+Alt+F)" @click=${() => this.run('format-document')}>
        ${shellIcon('outline')}<span>Format document</span>
      </button>
      ${snippets.length > 0
        ? html`
            <span class="fp-sep"></span>
            <select class="fp-select" title="Insert snippet" aria-label="Insert snippet" @change=${this.handleSnippetSelect}>
              <option value="">Insert snippet</option>
              ${snippets.map((s) => html`<option value=${s.label} title=${s.detail}>${s.label}</option>`)}
            </select>
          `
        : ''}
    `;
  }

  private renderPinButton(): TemplateResult {
    if (this.mode === 'pinned') {
      return html`
        <button
          class="fp-btn"
          title="Unpin formatting bar"
          aria-label="Unpin formatting bar"
          @click=${() => this.emitFormatEvent('format-unpin')}
        >${shellIcon('pin')}<span>Unpin</span></button>
      `;
    }
    return html`
      <span class="fp-spacer"></span>
      <span class="fp-hint">:: snippets</span>
      <button
        class="fp-btn"
        title="Pin bar above editor"
        aria-label="Pin formatting bar"
        @click=${() => this.emitFormatEvent('format-pin')}
      >${shellIcon('pin')}<span>Pin</span></button>
    `;
  }

  render(): TemplateResult {
    if (!this.activeFile || this.locked) return html``;
    const path = this.activeFile.path;
    const markdown = isMarkdownPath(path);
    const snippets = getSnippetsForPath(path);

    if (this.mode === 'pinned') {
      return html`
        <input id="image-input" type="file" accept="image/*" style="display:none" @change=${this.handleImageInput} />
        <div class="bar" role="toolbar" aria-label="Pinned formatting bar">
          <div class="fp-row">
            ${markdown
              ? html`
                  ${this.renderMarkdownGroup1()}
                  <span class="fp-sep"></span>
                  ${this.renderMarkdownGroup2(snippets)}
                `
              : this.renderNonMarkdownControls(snippets)}
          </div>
          <span class="fp-sep"></span>
          ${this.renderPinButton()}
        </div>
      `;
    }

    return html`
      <input id="image-input" type="file" accept="image/*" style="display:none" @change=${this.handleImageInput} />
      <div class="palette-body">
        ${markdown
          ? html`
              <div class="fp-row">${this.renderMarkdownGroup1()}</div>
              <div class="fp-row">
                ${this.renderMarkdownGroup2(snippets)}
                ${this.renderPinButton()}
              </div>
            `
          : html`
              <div class="fp-row">
                ${this.renderNonMarkdownControls(snippets)}
                ${this.renderPinButton()}
              </div>
            `}
      </div>
    `;
  }
}

customElements.define('format-toolbar', FormatToolbar);
