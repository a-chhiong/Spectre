import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../services/project-manager';
import { settingsService } from '../services/settings';
import { getSnippetsForPath } from '../utils/snippets';
import { isMarkdownPath } from '../utils/path-utils';
import { readFileAsDataUrl } from '../utils/clipboard';
import { showToast } from '../utils/toast';
import type { WorkspaceFile } from '../types/workspace';

export class FormatToolbar extends LitElement {
  static properties = {
    activeFile: { type: Object },
    locked: { type: Boolean },
    hybrid: { type: Boolean }
  };

  activeFile: WorkspaceFile | null = null;
  locked = true;
  hybrid = false;
  private subs: Subscription[] = [];
  private _insertImageHandler?: () => void;

  static styles = css`
    :host {
      display: block;
      flex-shrink: 0;
    }
    .bar {
      display: flex;
      align-items: center;
      gap: 3px;
      height: 30px;
      padding: 0 8px;
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border-color);
      overflow-x: auto;
      overflow-y: hidden;
      scrollbar-width: none;
      box-sizing: border-box;
      font-family: var(--font-sans);
    }
    .bar::-webkit-scrollbar {
      display: none;
    }
    .group {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }
    .sep {
      width: 1px;
      height: 16px;
      background: var(--border-color);
      margin: 0 4px;
      flex-shrink: 0;
    }
    button {
      background: transparent;
      border: 1px solid transparent;
      color: var(--text-secondary);
      height: 22px;
      min-width: 22px;
      padding: 0 5px;
      border-radius: 4px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.72rem;
      font-weight: 600;
      font-family: var(--font-sans);
      line-height: 1;
      white-space: nowrap;
      transition: background 0.12s, color 0.12s, border-color 0.12s;
    }
    button:hover {
      background: var(--bg-tertiary);
      color: var(--text-primary);
      border-color: var(--border-color);
    }
    button.active {
      color: var(--accent-color);
      border-color: var(--accent-color);
      background: var(--bg-tertiary);
    }
    button svg {
      width: 13px;
      height: 13px;
    }
    select {
      height: 22px;
      border: 1px solid var(--border-color);
      background: var(--bg-primary);
      color: var(--text-primary);
      border-radius: 4px;
      font-size: 0.68rem;
      font-family: var(--font-sans);
      padding: 0 4px;
      cursor: pointer;
      max-width: 110px;
      outline: none;
    }
    select:focus {
      border-color: var(--accent-color);
    }
    .spacer {
      flex: 1;
    }
    .hint {
      font-size: 0.64rem;
      color: var(--text-secondary);
      white-space: nowrap;
      opacity: 0.75;
      padding-right: 2px;
    }
  `;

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

  private icon(path: string): TemplateResult {
    return html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"></path></svg>`;
  }

  render() {
    if (!this.activeFile || this.locked) return html``;
    const path = this.activeFile.path;
    const markdown = isMarkdownPath(path);
    const snippets = getSnippetsForPath(path);

    if (!markdown && snippets.length === 0) {
      return html``;
    }

    return html`
      <div class="bar" role="toolbar" aria-label="Editor formatting toolbar">
        <input id="image-input" type="file" accept="image/*" style="display:none" @change=${this.handleImageInput} />
        ${markdown
          ? html`
              <div class="group">
                <select title="Heading" @change=${this.handleHeadingSelect} aria-label="Heading level">
                  <option value="">H</option>
                  <option value="heading1">Heading 1</option>
                  <option value="heading2">Heading 2</option>
                  <option value="heading3">Heading 3</option>
                  <option value="paragraph">Paragraph</option>
                </select>
                <button title="Bold (Ctrl/Cmd+B)" @click=${() => this.run('bold')}><b>B</b></button>
                <button title="Italic (Ctrl/Cmd+I)" @click=${() => this.run('italic')}><i>I</i></button>
                <button title="Strikethrough" @click=${() => this.run('strike')}><s>S</s></button>
                <button title="Inline code" @click=${() => this.run('inline-code')}>${this.icon('M16 18l6-6-6-6M8 6l-6 6 6 6')}</button>
                <button title="Link (Ctrl/Cmd+K)" @click=${() => this.run('link')}>${this.icon('M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71')}</button>
              </div>
              <div class="sep"></div>
              <div class="group">
                <button title="Bullet list" @click=${() => this.run('bullet-list')}>${this.icon('M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01')}</button>
                <button title="Numbered list" @click=${() => this.run('numbered-list')}>${this.icon('M10 6h11M10 12h11M10 18h11M4 6h1v4M4 10h2M6 18H4c0-1 2-2 2-3s-1-1.5-2-1')}</button>
                <button title="Task list" @click=${() => this.run('task-list')}>${this.icon('M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11')}</button>
                <button title="Quote" @click=${() => this.run('quote')}>&ldquo;</button>
                <button title="Code block" @click=${() => this.run('code-block')}>\`\`\`</button>
                <button title="Callout" @click=${() => this.run('callout')}>!</button>
              </div>
              <div class="sep"></div>
              <div class="group">
                <select title="Table actions" @change=${this.handleTableAction} aria-label="Table actions">
                  <option value="">Table</option>
                  <option value="insert-table">Insert table</option>
                  <option value="table-add-row">Add row</option>
                  <option value="table-delete-row">Delete row</option>
                  <option value="table-add-column">Add column</option>
                  <option value="table-delete-column">Delete column</option>
                </select>
                <button title="Insert image" @click=${this.openImagePicker}>${this.icon('M21 15V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM3 16l5-5 4 4 3-3 6 6')}</button>
                <select title="Insert snippet" @change=${this.handleSnippetSelect} aria-label="Insert snippet">
                  <option value="">Insert</option>
                  ${snippets.map((s) => html`<option value=${s.label}>${s.label}</option>`)}
                </select>
                <button title="Insert table of contents" @click=${() => this.run('toc')}>TOC</button>
                <button title="Horizontal rule" @click=${() => this.run('horizontal-rule')}>—</button>
              </div>
              <div class="sep"></div>
              <div class="group">
                <button
                  class="${this.hybrid ? 'active' : ''}"
                  title="Toggle hybrid rich Markdown editing"
                  @click=${() => settingsService.toggleHybridMarkdown()}
                >Rich</button>
                <button title="Format document (Shift+Alt+F)" @click=${() => this.run('format-document')}>Format</button>
              </div>
            `
          : html`
              <div class="group">
                <button title="Format document (Shift+Alt+F)" @click=${() => this.run('format-document')}>Format</button>
              </div>
              <div class="sep"></div>
              <div class="group">
                <select title="Insert snippet" @change=${this.handleSnippetSelect} aria-label="Insert snippet">
                  <option value="">Insert snippet</option>
                  ${snippets.map((s) => html`<option value=${s.label}>${s.label}</option>`)}
                </select>
              </div>
            `}
        <span class="spacer"></span>
        <span class="hint">Type :: for snippets</span>
      </div>
    `;
  }
}

customElements.define('format-toolbar', FormatToolbar);
