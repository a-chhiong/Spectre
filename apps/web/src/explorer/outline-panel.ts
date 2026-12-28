import { LitElement, html, css } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { buildOutline, findActiveOutlineItem, type OutlineItem, type OutlineKind } from '../../../../packages/core/workspace/outline';
import type { WorkspaceFile } from '../../../../packages/core/types/workspace';

const KIND_LABEL: Record<OutlineKind, string> = {
  heading: 'H',
  path: '/',
  operation: 'M',
  schema: 'S',
  component: 'C',
  table: 'T',
  enum: 'E',
  group: 'G',
  key: 'K'
};

export class OutlinePanel extends LitElement {
  static properties = {
    activeFile: { type: Object },
    files: { type: Array },
    filter: { type: String },
    _items: { state: true },
    _activeId: { state: true }
  };

  activeFile: WorkspaceFile | null = null;
  files: WorkspaceFile[] = [];
  filter = '';
  private _items: OutlineItem[] = [];
  private _activeId = '';
  private _cursorLine = 1;
  private subs: Subscription[] = [];
  private _cursorHandler?: (e: Event) => void;

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      min-width: 0;
      background: var(--bg-chrome, #f7f8fa);
      color: var(--text, #1c2026);
      font-family: var(--font-sans);
      overflow: hidden;
    }
    .outline-head {
      height: var(--strip-h, 32px);
      flex: 0 0 var(--strip-h, 32px);
      padding: 0 5px;
      display: flex;
      align-items: center;
      border-bottom: 1px solid var(--border, #e3e6ea);
      box-sizing: border-box;
    }
    .outline-head input {
      width: 100%;
      height: 24px;
      box-sizing: border-box;
      padding: 0 8px;
      font-size: 11.5px;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 6px;
      background: var(--bg-input, #ffffff);
      color: var(--text, #1c2026);
      outline: none;
      font-family: var(--font-sans);
    }
    .outline-head input::placeholder {
      color: var(--text-3, #8a93a0);
    }
    .outline-head input:focus {
      border-color: var(--accent, #0ea5b4);
      box-shadow: 0 0 0 2px var(--accent-ring, rgba(14, 165, 180, 0.26));
    }
    .outline-list {
      flex: 1;
      overflow-y: auto;
      padding: 6px 6px 12px;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .outline-list::-webkit-scrollbar {
      width: 10px;
      height: 10px;
      background: transparent;
    }
    .outline-list::-webkit-scrollbar-track {
      background: transparent;
    }
    .outline-list::-webkit-scrollbar-button {
      display: none;
      width: 0;
      height: 0;
    }
    .outline-list::-webkit-scrollbar-corner {
      background: transparent;
    }
    .outline-list::-webkit-scrollbar-thumb {
      background: transparent;
      border: 2px solid transparent;
      border-radius: 999px;
      background-clip: padding-box;
    }
    .outline-list:hover::-webkit-scrollbar-thumb,
    .outline-list:focus-within::-webkit-scrollbar-thumb,
    .outline-list.is-scrolling::-webkit-scrollbar-thumb {
      background-color: color-mix(in srgb, var(--text-secondary, #5b6471) 60%, transparent);
      background-clip: padding-box;
    }
    @supports not selector(::-webkit-scrollbar) {
      .outline-list {
        scrollbar-width: thin;
        scrollbar-color: transparent transparent;
      }
      .outline-list:hover,
      .outline-list:focus-within,
      .outline-list.is-scrolling {
        scrollbar-color: color-mix(in srgb, var(--text-secondary, #5b6471) 60%, transparent) transparent;
      }
    }
    .item {
      display: flex;
      align-items: center;
      gap: 7px;
      width: 100%;
      min-height: 27px;
      border: none;
      border-left: 2px solid transparent;
      border-radius: 0 6px 6px 0;
      background: transparent;
      color: var(--text-2, #5b6471);
      padding: 3px 8px;
      font-size: 12px;
      font-family: var(--font-sans);
      text-align: left;
      cursor: pointer;
      box-sizing: border-box;
    }
    .item:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .item.active {
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      color: var(--text, #1c2026);
      border-left-color: var(--accent, #0ea5b4);
      font-weight: 600;
    }
    .kind-badge {
      width: 14px;
      flex-shrink: 0;
      font-size: 10px;
      font-weight: 700;
      color: var(--text-3, #8a93a0);
      text-align: center;
      font-family: var(--font-mono);
      opacity: 0.85;
    }
    .item.active .kind-badge {
      color: var(--accent-fg, #087f8c);
    }
    .label {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .empty {
      padding: 16px 12px;
      font-size: 11.5px;
      color: var(--text-3, #8a93a0);
      text-align: center;
      line-height: 1.5;
    }
    .file-label {
      margin: 4px 8px 4px;
      padding: 4px 0 5px;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.085em;
      font-weight: 700;
      color: var(--text-3, #8a93a0);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      border-bottom: 1px solid var(--border, #e3e6ea);
    }
    @media (max-width: 720px) {
      .item {
        min-height: 38px;
        font-size: 13px;
        padding: 0 10px;
      }
      .outline-head input {
        height: 40px;
        font-size: 16px;
        border-radius: 10px;
      }
    }
  `;

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.activeFile$.subscribe((file) => {
        this.activeFile = file;
        this.rebuild();
      }),
      projectManager.files$.subscribe((files) => {
        this.files = files;
        if (this.activeFile) {
          const updated = files.find((f) => f.path === this.activeFile?.path);
          if (updated && updated.content !== this.activeFile.content) {
            this.activeFile = updated;
            this.rebuild();
          }
        }
      })
    );
    this._cursorHandler = (e: Event) => {
      const detail = (e as CustomEvent<{ line?: number; path?: string }>).detail;
      if (!detail || typeof detail.line !== 'number') return;
      if (detail.path && this.activeFile && detail.path !== this.activeFile.path) return;
      this._cursorLine = detail.line;
      this.updateActiveItem();
    };
    window.addEventListener('spectre-editor-cursor-line', this._cursorHandler);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._cursorHandler) window.removeEventListener('spectre-editor-cursor-line', this._cursorHandler);
  }

  private rebuild(): void {
    if (!this.activeFile) {
      this._items = [];
      this._activeId = '';
      return;
    }
    this._items = buildOutline(this.activeFile.path, this.activeFile.content);
    this.updateActiveItem();
  }

  private updateActiveItem(): void {
    const active = findActiveOutlineItem(this._items, this._cursorLine);
    this._activeId = active ? active.id : '';
  }

  private jumpTo(item: OutlineItem): void {
    window.dispatchEvent(
      new CustomEvent('spectre-editor-command', {
        detail: { command: 'goto-line', line: item.line, column: (item.column ?? 0) + 1 }
      })
    );
  }

  private filteredItems(): OutlineItem[] {
    if (!this.filter.trim()) return this._items;
    const q = this.filter.trim().toLowerCase();
    return this._items.filter((item) => item.label.toLowerCase().includes(q));
  }

  render() {
    const items = this.filteredItems();
    const fileName = this.activeFile?.path.split('/').pop() || '';
    return html`
      <div class="outline-head">
        <input
          type="text"
          placeholder="Filter outline..."
          .value=${this.filter}
          @input=${(e: Event) => (this.filter = (e.target as HTMLInputElement).value)}
          aria-label="Filter outline"
        />
      </div>
      ${this.activeFile ? html`<div class="file-label" title=${this.activeFile.path}>${fileName}</div>` : ''}
      <div class="outline-list">
        ${!this.activeFile
          ? html`<div class="empty">Select a file to see its outline.</div>`
          : items.length === 0
            ? html`<div class="empty">${this.filter ? 'No matching outline items.' : 'No outline available for this file type.'}</div>`
            : items.map(
                (item) => html`
                  <button
                    class="item ${item.id === this._activeId ? 'active' : ''}"
                    style="padding-left: ${8 + (item.level - 1) * 12}px"
                    title=${item.label}
                    @click=${() => this.jumpTo(item)}
                  >
                    <span class="kind-badge">${KIND_LABEL[item.kind]}</span>
                    <span class="label">${item.label}</span>
                  </button>
                `
              )}
      </div>
    `;
  }
}

customElements.define('outline-panel', OutlinePanel);
