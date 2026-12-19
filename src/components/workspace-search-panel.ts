import { LitElement, html, css } from 'lit';
import { projectManager } from '../services/project-manager';
import { searchWorkspace, replaceInContent, type SearchMatch, type SearchOptions } from '../utils/workspace-search';
import { confirmDialog } from '../utils/dialog';
import { showToast } from '../utils/toast';

export class WorkspaceSearchPanel extends LitElement {
  static properties = {
    open: { type: Boolean, reflect: true },
    query: { type: String },
    replacement: { type: String },
    caseSensitive: { type: Boolean },
    useRegex: { type: Boolean },
    wholeWord: { type: Boolean },
    _results: { state: true },
    _error: { state: true },
    _locked: { state: true }
  };

  open = false;
  query = '';
  replacement = '';
  caseSensitive = false;
  useRegex = false;
  wholeWord = false;
  private _results: SearchMatch[] = [];
  private _error = '';
  private _locked = true;
  private _keydownHandler?: (e: KeyboardEvent) => void;
  private _searchHandler?: (e: Event) => void;

  static styles = css`
    :host {
      display: none;
    }
    :host([open]) {
      display: flex;
      position: fixed;
      inset: 0;
      z-index: 9985;
      background: rgba(0, 0, 0, 0.28);
      justify-content: center;
      align-items: flex-start;
      padding-top: 6vh;
      box-sizing: border-box;
    }
    .panel {
      width: 760px;
      max-width: 94vw;
      max-height: 84vh;
      display: flex;
      flex-direction: column;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-lg, 12px);
      box-shadow: var(--glass-shadow, 0 18px 50px rgba(0, 0, 0, 0.28));
      color: var(--text-primary);
      font-family: var(--font-sans);
      overflow: hidden;
    }
    .header {
      padding: 10px 14px;
      border-bottom: 1px solid var(--border-color);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    input[type='text'] {
      flex: 1;
      padding: 7px 9px;
      border: 1px solid var(--border-color);
      border-radius: 6px;
      background: var(--bg-primary);
      color: var(--text-primary);
      font-size: 0.86rem;
      font-family: var(--font-sans);
      outline: none;
    }
    input[type='text']:focus {
      border-color: var(--accent-color);
    }
    .toggle {
      padding: 4px 7px;
      border: 1px solid var(--border-color);
      background: var(--bg-primary);
      color: var(--text-secondary);
      border-radius: 5px;
      font-size: 0.7rem;
      font-weight: 600;
      cursor: pointer;
      font-family: var(--font-mono);
    }
    .toggle.active {
      border-color: var(--accent-color);
      color: var(--accent-color);
      background: var(--bg-tertiary);
    }
    .btn {
      padding: 6px 10px;
      border: 1px solid var(--border-color);
      background: var(--bg-primary);
      color: var(--text-primary);
      border-radius: 6px;
      font-size: 0.76rem;
      cursor: pointer;
      white-space: nowrap;
      font-family: var(--font-sans);
    }
    .btn.primary {
      background: var(--accent-color);
      border-color: var(--accent-color);
      color: var(--bg-primary);
      font-weight: 600;
    }
    .btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .summary {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 14px;
      font-size: 0.72rem;
      color: var(--text-secondary);
      background: var(--bg-primary);
      border-bottom: 1px solid var(--border-color);
    }
    .results {
      overflow-y: auto;
      padding: 6px;
      flex: 1;
    }
    .file-group {
      margin-bottom: 4px;
    }
    .file-header {
      font-size: 0.73rem;
      font-weight: 600;
      color: var(--text-secondary);
      padding: 5px 8px 3px;
      font-family: var(--font-mono);
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }
    .file-header span:last-child {
      color: var(--accent-color);
      font-family: var(--font-sans);
    }
    .match {
      display: flex;
      gap: 8px;
      width: 100%;
      text-align: left;
      padding: 5px 9px;
      border: none;
      background: none;
      color: var(--text-primary);
      border-radius: 5px;
      cursor: pointer;
      font-size: 0.78rem;
      font-family: var(--font-mono);
      box-sizing: border-box;
      align-items: baseline;
    }
    .match:hover {
      background: var(--bg-tertiary);
    }
    .line-no {
      color: var(--text-secondary);
      min-width: 34px;
      text-align: right;
      flex-shrink: 0;
    }
    .match-text {
      white-space: pre;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
    }
    .match-text mark {
      background: rgba(250, 204, 21, 0.4);
      color: inherit;
      border-radius: 2px;
    }
    .empty {
      padding: 24px 14px;
      text-align: center;
      color: var(--text-secondary);
      font-size: 0.82rem;
    }
  `;

  connectedCallback(): void {
    super.connectedCallback();
    this._keydownHandler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        e.stopPropagation();
        this.openPanel();
      } else if (e.key === 'Escape' && this.open) {
        e.preventDefault();
        this.close();
      }
    };
    window.addEventListener('keydown', this._keydownHandler, true);
    this.addEventListener('click', this._backdropHandler);
    this._searchHandler = (e: Event) => {
      const detail = (e as CustomEvent<{ query?: string; replace?: boolean }>).detail || {};
      this.openPanel(detail.query || '', Boolean(detail.replace));
    };
    window.addEventListener('spectre-open-search', this._searchHandler);
  }

  private _backdropHandler = (e: MouseEvent) => {
    if (e.target === this) this.close();
  };

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._keydownHandler) window.removeEventListener('keydown', this._keydownHandler, true);
    if (this._searchHandler) window.removeEventListener('spectre-open-search', this._searchHandler);
    this.removeEventListener('click', this._backdropHandler);
  }

  openPanel(initialQuery = '', _focusReplace = false): void {
    this.open = true;
    if (initialQuery) this.query = initialQuery;
    this.runSearch();
    requestAnimationFrame(() => {
      const input = this.shadowRoot?.querySelector<HTMLInputElement>('input[type="text"]');
      input?.focus();
      input?.select();
    });
  }

  close(): void {
    this.open = false;
  }

  private options(): SearchOptions {
    return {
      caseSensitive: this.caseSensitive,
      useRegex: this.useRegex,
      wholeWord: this.wholeWord
    };
  }

  private runSearch(): void {
    this._locked = projectManager.locked$.value;
    const result = searchWorkspace(projectManager.files$.value, this.query.trim(), this.options());
    this._results = result.matches;
    this._error = result.error || '';
  }

  private handleQueryInput(e: Event): void {
    this.query = (e.target as HTMLInputElement).value;
    this.runSearch();
  }

  private handleReplaceInput(e: Event): void {
    this.replacement = (e.target as HTMLInputElement).value;
  }

  private toggleOption(option: 'caseSensitive' | 'useRegex' | 'wholeWord'): void {
    this[option] = !this[option];
    this.runSearch();
  }

  private async openMatch(match: SearchMatch): Promise<void> {
    this.close();
    projectManager.openTab(match.path);
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('spectre-editor-command', {
          detail: { command: 'goto-line', line: match.line, column: match.column }
        })
      );
    }, 40);
  }

  private async replaceAll(): Promise<void> {
    const query = this.query.trim();
    if (!query || this._locked) return;
    const ok = await confirmDialog(
      'Replace All',
      `Replace ${this._results.length} match(es) across the workspace with "${this.replacement}"?`
    );
    if (!ok) return;
    const files = projectManager.files$.value.filter((f) => f.type === 'file');
    const updates: Array<{ path: string; content: string }> = [];
    let total = 0;
    for (const file of files) {
      const res = replaceInContent(file.content, query, this.replacement, this.options());
      if (res.error) {
        showToast(res.error, 'error');
        return;
      }
      if (res.count > 0) {
        updates.push({ path: file.path, content: res.content });
        total += res.count;
      }
    }
    if (updates.length === 0) return;
    try {
      await projectManager.applyWorkspaceEdits(updates);
      showToast(`Replaced ${total} match(es) across ${updates.length} file(s)`, 'success');
      this.runSearch();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private groupedResults() {
    const map = new Map<string, SearchMatch[]>();
    for (const match of this._results) {
      const list = map.get(match.path) || [];
      list.push(match);
      map.set(match.path, list);
    }
    return Array.from(map.entries());
  }

  private highlight(lineText: string, start: number, end: number) {
    const before = lineText.slice(0, start);
    const middle = lineText.slice(start, end);
    const after = lineText.slice(end);
    return html`${before}<mark>${middle}</mark>${after}`;
  }

  render() {
    const groups = this.groupedResults();
    return html`
      <div class="panel" @click=${(e: Event) => e.stopPropagation()}>
        <div class="header">
          <div class="row">
            <input
              type="text"
              placeholder="Search workspace..."
              .value=${this.query}
              @input=${this.handleQueryInput}
              aria-label="Search workspace"
            />
            <button class="toggle ${this.caseSensitive ? 'active' : ''}" title="Match case" @click=${() => this.toggleOption('caseSensitive')}>Aa</button>
            <button class="toggle ${this.wholeWord ? 'active' : ''}" title="Match whole word" @click=${() => this.toggleOption('wholeWord')}>ab</button>
            <button class="toggle ${this.useRegex ? 'active' : ''}" title="Use regular expression" @click=${() => this.toggleOption('useRegex')}>.*</button>
            <button class="btn" @click=${this.close}>Close</button>
          </div>
          <div class="row">
            <input
              type="text"
              placeholder="Replace with..."
              .value=${this.replacement}
              ?disabled=${this._locked}
              @input=${this.handleReplaceInput}
              aria-label="Replace with"
            />
            <button class="btn primary" ?disabled=${this._locked || this._results.length === 0} @click=${() => void this.replaceAll()}>
              Replace All
            </button>
          </div>
        </div>
        <div class="summary">
          <span>${this._error ? this._error : `${this._results.length} match(es) in ${groups.length} file(s)`}</span>
          <span>${this._locked ? 'Unlock project to replace' : 'Ctrl+Shift+F'}</span>
        </div>
        <div class="results">
          ${groups.length === 0
            ? html`<div class="empty">${this.query ? 'No matches found' : 'Type to search across all project files'}</div>`
            : groups.map(
                ([path, matches]) => html`
                  <div class="file-group">
                    <div class="file-header"><span>${path}</span><span>${matches.length}</span></div>
                    ${matches.slice(0, 100).map(
                      (m) => html`
                        <button class="match" @click=${() => void this.openMatch(m)}>
                          <span class="line-no">${m.line}:${m.column}</span>
                          <span class="match-text">${this.highlight(m.lineText, m.matchStart, m.matchEnd)}</span>
                        </button>
                      `
                    )}
                  </div>
                `
              )}
        </div>
      </div>
    `;
  }

}

customElements.define('workspace-search-panel', WorkspaceSearchPanel);
