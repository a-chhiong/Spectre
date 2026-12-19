import { LitElement, html, css } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../services/project-manager';
import { buildOutline, findActiveOutlineItem, type OutlineItem, type OutlineKind } from '../utils/outline';
import type { WorkspaceFile } from '../types/workspace';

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
      background: var(--bg-secondary);
      font-family: var(--font-sans);
      overflow: hidden;
    }
    .outline-head {
      padding: 6px 8px;
      border-bottom: 1px solid var(--border-color);
      flex-shrink: 0;
    }
    .outline-head input {
      width: 100%;
      box-sizing: border-box;
      padding: 4px 7px;
      font-size: 0.72rem;
      border: 1px solid var(--border-color);
      border-radius: 5px;
      background: var(--bg-primary);
      color: var(--text-primary);
      outline: none;
      font-family: var(--font-sans);
    }
    .outline-head input:focus {
      border-color: var(--accent-color);
    }
    .outline-list {
      flex: 1;
      overflow-y: auto;
      padding: 4px 0 10px;
    }
    .outline-list::-webkit-scrollbar {
      width: 6px;
    }
    .outline-list::-webkit-scrollbar-thumb {
      background: var(--border-color);
      border-radius: 3px;
    }
    .item {
      display: flex;
      align-items: center;
      gap: 6px;
      width: 100%;
      border: none;
      background: none;
      color: var(--text-primary);
      padding: 4px 8px;
      font-size: 0.75rem;
      font-family: var(--font-sans);
      text-align: left;
      cursor: pointer;
      border-left: 2px solid transparent;
      box-sizing: border-box;
    }
    .item:hover {
      background: var(--bg-tertiary);
    }
    .item.active {
      background: var(--bg-primary);
      color: var(--accent-color);
      border-left-color: var(--accent-color);
      font-weight: 600;
    }
    .kind-badge {
      width: 14px;
      flex-shrink: 0;
      font-size: 0.62rem;
      font-weight: 700;
      color: var(--text-secondary);
      text-align: center;
      font-family: var(--font-mono);
      opacity: 0.85;
    }
    .item.active .kind-badge {
      color: var(--accent-color);
    }
    .label {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .empty {
      padding: 16px 12px;
      font-size: 0.75rem;
      color: var(--text-secondary);
      text-align: center;
      line-height: 1.5;
    }
    .file-label {
      padding: 5px 10px 3px;
      font-size: 0.63rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      font-weight: 700;
      color: var(--text-secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      border-bottom: 1px solid var(--border-color);
      margin-bottom: 3px;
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
