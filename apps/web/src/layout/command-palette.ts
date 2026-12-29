import { LitElement, html, css, type PropertyValues } from 'lit';
import { quietScrollbarStyles } from '../../../../packages/ui/styles/scrollbars';
import { projectManager } from '../../../../packages/state/project-manager';
import { commandService, type CommandDefinition } from '../../../../packages/state/commands';
import type { WorkspaceFile } from '../../../../packages/core/types/workspace';

type PaletteMode = 'files' | 'commands';

interface PaletteItem {
  id: string;
  title: string;
  subtitle?: string;
  shortcut?: string;
  category?: string;
  run: () => void | Promise<void>;
}

function fuzzyScore(query: string, text: string): number {
  if (!query) return 1;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  const direct = t.indexOf(q);
  if (direct !== -1) return 1000 - direct;
  let qi = 0;
  let streak = 0;
  let score = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) {
      qi++;
      streak++;
      score += 10 + streak * 3;
    } else {
      streak = 0;
    }
  }
  return qi === q.length ? score : 0;
}

export class CommandPalette extends LitElement {
  static properties = {
    open: { type: Boolean, reflect: true },
    mode: { type: String },
    query: { type: String },
    selectedIndex: { type: Number },
    _items: { state: true }
  };

  open = false;
  mode: PaletteMode = 'files';
  query = '';
  selectedIndex = 0;
  private _items: PaletteItem[] = [];
  private _keydownHandler?: (e: KeyboardEvent) => void;

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: none;
    }
    :host([open]) {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 9990;
      background: rgba(0, 0, 0, 0.35);
      backdrop-filter: blur(3px);
      display: flex;
      justify-content: center;
      align-items: flex-start;
      padding-top: 12vh;
      box-sizing: border-box;
    }
    .palette {
      width: 600px;
      max-width: 92vw;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-lg, 12px);
      box-shadow: var(--glass-shadow, 0 18px 50px rgba(0, 0, 0, 0.28));
      overflow: hidden;
      color: var(--text-primary);
      font-family: var(--font-sans);
    }
    .search-row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border-bottom: 1px solid var(--border-color);
    }
    .mode-badge {
      font-size: 0.65rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      font-weight: 700;
      color: var(--accent-color);
      border: 1px solid var(--accent-color);
      border-radius: 4px;
      padding: 2px 6px;
      flex-shrink: 0;
    }
    input {
      flex: 1;
      border: none;
      outline: none;
      background: transparent;
      color: var(--text-primary);
      font-size: 0.98rem;
      font-family: var(--font-sans);
    }
    .results {
      max-height: 52vh;
      overflow-y: auto;
      padding: 6px;
    }
    .item {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      border: none;
      background: none;
      color: var(--text-primary);
      text-align: left;
      padding: 8px 10px;
      border-radius: 7px;
      cursor: pointer;
      font-family: var(--font-sans);
      font-size: 0.85rem;
      box-sizing: border-box;
    }
    .item.selected,
    .item:hover {
      background: var(--bg-tertiary);
    }
    .item-main {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
      gap: 2px;
    }
    .item-title {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-weight: 500;
    }
    .item-sub {
      font-size: 0.72rem;
      color: var(--text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .item-cat {
      font-size: 0.65rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-secondary);
      flex-shrink: 0;
    }
    .shortcut {
      font-size: 0.68rem;
      color: var(--text-secondary);
      border: 1px solid var(--border-color);
      border-radius: 4px;
      padding: 1px 5px;
      flex-shrink: 0;
      font-family: var(--font-mono);
    }
    .empty {
      padding: 18px 14px;
      color: var(--text-secondary);
      font-size: 0.82rem;
      text-align: center;
    }
    .hint {
      display: flex;
      gap: 12px;
      padding: 7px 14px;
      border-top: 1px solid var(--border-color);
      font-size: 0.68rem;
      color: var(--text-secondary);
      background: var(--bg-primary);
    }
  `;

  connectedCallback(): void {
    super.connectedCallback();
    this._keydownHandler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'p') {
        if (this.open && e.shiftKey === (this.mode === 'commands')) return;
        e.preventDefault();
        e.stopPropagation();
        this.openPalette(e.shiftKey ? 'commands' : 'files');
      }
    };
    window.addEventListener('keydown', this._keydownHandler, true);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._keydownHandler) window.removeEventListener('keydown', this._keydownHandler, true);
  }

  openPalette(mode: PaletteMode = 'files', initialQuery = ''): void {
    this.mode = mode;
    this.query = initialQuery;
    this.selectedIndex = 0;
    this.open = true;
    this.rebuildItems();
    requestAnimationFrame(() => {
      const input = this.shadowRoot?.querySelector('input');
      input?.focus();
      input?.select();
    });
  }

  close(): void {
    this.open = false;
    this.query = '';
    this._items = [];
  }

  updated(changed: PropertyValues): void {
    if (changed.has('open') && !this.open && changed.get('open') === true) {
      // ensure focus returns to the document when palette closes
      const active = document.activeElement as HTMLElement | null;
      if (active && this.shadowRoot?.contains(active)) active.blur();
    }
  }

  private rebuildItems(): void {
    const q = this.query.trim();
    if (this.mode === 'files') {
      const files = projectManager.files$.value.filter((f) => f.type === 'file');
      const scored = files
        .map((file: WorkspaceFile) => ({
          file,
          score: Math.max(fuzzyScore(q, file.path), fuzzyScore(q, file.path.split('/').pop() || '') + 50)
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 100);
      this._items = scored.map(({ file }) => ({
        id: file.path,
        title: file.path.split('/').pop() || file.path,
        subtitle: file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '',
        run: () => projectManager.openTab(file.path)
      }));
    } else {
      const commands: CommandDefinition[] = commandService.getAll();
      const scored = commands
        .map((cmd) => ({
          cmd,
          score: Math.max(
            fuzzyScore(q, cmd.title),
            fuzzyScore(q, `${cmd.category || ''} ${cmd.title}`),
            cmd.keywords ? fuzzyScore(q, cmd.keywords) : 0
          )
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);
      this._items = scored.map(({ cmd }) => ({
        id: cmd.id,
        title: cmd.title,
        subtitle: cmd.id,
        category: cmd.category,
        shortcut: cmd.shortcut,
        run: () => {
          void commandService.execute(cmd.id);
        }
      }));
    }
    if (this.selectedIndex >= this._items.length) this.selectedIndex = Math.max(0, this._items.length - 1);
  }

  private handleInput(e: Event): void {
    this.query = (e.target as HTMLInputElement).value;
    this.selectedIndex = 0;
    this.rebuildItems();
  }

  private handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.close();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (this._items.length > 0) {
        this.selectedIndex = (this.selectedIndex + 1) % this._items.length;
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (this._items.length > 0) {
        this.selectedIndex = (this.selectedIndex - 1 + this._items.length) % this._items.length;
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      void this.choose(this.selectedIndex);
    }
  }

  private async choose(index: number): Promise<void> {
    const item = this._items[index];
    if (!item) return;
    this.close();
    await item.run();
  }

  private handleBackdropClick(e: MouseEvent): void {
    if (e.target === this) this.close();
  }

  render() {
    return html`
      <div class="palette" @click=${(e: Event) => e.stopPropagation()}>
        <div class="search-row">
          <span class="mode-badge">${this.mode === 'files' ? 'Quick Open' : 'Commands'}</span>
          <input
            type="text"
            placeholder=${this.mode === 'files' ? 'Search files by name or path...' : 'Type a command...'}
            .value=${this.query}
            @input=${this.handleInput}
            @keydown=${this.handleKeydown}
            aria-label=${this.mode === 'files' ? 'Quick open files' : 'Command palette'}
          />
        </div>
        <div class="results" role="listbox">
          ${this._items.length === 0
            ? html`<div class="empty">${this.mode === 'files' ? 'No matching files' : 'No matching commands'}</div>`
            : this._items.map(
                (item, index) => html`
                  <button
                    class="item ${index === this.selectedIndex ? 'selected' : ''}"
                    role="option"
                    aria-selected=${index === this.selectedIndex}
                    @mouseenter=${() => (this.selectedIndex = index)}
                    @click=${() => void this.choose(index)}
                  >
                    <span class="item-main">
                      <span class="item-title">${item.title}</span>
                      ${item.subtitle ? html`<span class="item-sub">${item.subtitle}</span>` : ''}
                    </span>
                    ${item.category ? html`<span class="item-cat">${item.category}</span>` : ''}
                    ${item.shortcut ? html`<span class="shortcut">${item.shortcut}</span>` : ''}
                  </button>
                `
              )}
        </div>
        <div class="hint">
          <span>↑↓ navigate</span><span>↵ open</span><span>Esc close</span>
          <span style="margin-left:auto">Ctrl/Cmd+P files · +Shift commands</span>
        </div>
      </div>
    `;
  }
}

customElements.define('command-palette', CommandPalette);
