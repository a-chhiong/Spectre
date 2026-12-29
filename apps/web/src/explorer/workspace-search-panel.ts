import { LitElement, html, css, type TemplateResult } from 'lit';
import { quietScrollbarStyles } from '../../../../packages/ui/styles/scrollbars';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { searchWorkspace, type SearchMatch, type SearchOptions } from '../../../../packages/core/workspace/workspace-search';
import { shellIcon } from '../../../../packages/ui/shell-icons';

export class WorkspaceSearchPanel extends LitElement {
  static properties = {
    query: { type: String },
    caseSensitive: { type: Boolean },
    useRegex: { type: Boolean },
    wholeWord: { type: Boolean },
    _results: { state: true },
    _error: { state: true }
  };

  declare query: string;
  declare caseSensitive: boolean;
  declare useRegex: boolean;
  declare wholeWord: boolean;
  private _results: SearchMatch[] = [];
  private _error = '';
  private subs: Subscription[] = [];
  private _searchHandler?: (e: Event) => void;

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      min-width: 0;
      min-height: 0;
      background: var(--bg-chrome, #f7f8fa);
      color: var(--text, #1c2026);
      font-family: var(--font-sans);
      box-sizing: border-box;
    }
    .search-panel {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
    }
    .search-strip {
      height: var(--strip-h, 32px);
      flex: 0 0 var(--strip-h, 32px);
      padding: 0 5px;
      display: flex;
      align-items: center;
      border-bottom: 1px solid var(--border, #e3e6ea);
      box-sizing: border-box;
    }
    .search-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      padding: 6px 6px 0;
      box-sizing: border-box;
    }
    .search-box {
      flex: 1;
      display: flex;
      align-items: center;
      gap: 6px;
      height: 24px;
      margin: 0;
      padding: 0 7px;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 6px;
      background: var(--bg-input, #ffffff);
      color: var(--text-3, #8a93a0);
      transition: border-color 0.12s ease, box-shadow 0.12s ease;
    }
    .search-box:focus-within {
      border-color: var(--accent, #0ea5b4);
      box-shadow: 0 0 0 2px var(--accent-ring, rgba(14, 165, 180, 0.26));
    }
    .search-box .ic {
      width: 14px;
      height: 14px;
      flex: 0 0 14px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .search-box input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: 0;
      background: transparent;
      font-family: var(--font-sans);
      font-size: 12px;
      color: var(--text, #1c2026);
    }
    .search-box input::placeholder {
      color: var(--text-3, #8a93a0);
    }
    .search-kbd {
      font-size: 9.5px;
      color: var(--text-3, #8a93a0);
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 4px;
      padding: 0 3px;
      background: var(--bg-canvas-muted, #f5f6f8);
      white-space: nowrap;
    }
    .search-options {
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 0 3px 5px;
    }
    .opt-btn {
      min-width: 24px;
      height: 22px;
      padding: 0 5px;
      border: 1px solid transparent;
      border-radius: 5px;
      background: transparent;
      color: var(--text-3, #8a93a0);
      font-family: var(--font-mono);
      font-size: 10px;
      font-weight: 600;
      cursor: pointer;
    }
    .opt-btn:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .opt-btn.active {
      border-color: color-mix(in srgb, var(--accent, #0ea5b4) 35%, var(--border, #e3e6ea));
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      color: var(--accent-fg, #087f8c);
    }
    .opt-btn:focus-visible,
    .match:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: 1px;
    }
    .search-meta {
      padding: 0 8px 6px;
      font-size: 10.5px;
      color: var(--text-3, #8a93a0);
      display: flex;
      justify-content: space-between;
      gap: 6px;
    }
    .search-meta .meta-error {
      color: var(--danger, #d14343);
    }
    .search-results {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding-bottom: 12px;
    }
    .file-group {
      margin-bottom: 4px;
    }
    .file-header {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 8px 3px;
      font-size: 10.5px;
      font-weight: 600;
      color: var(--text-2, #5b6471);
      font-family: var(--font-mono);
    }
    .file-header span:last-child {
      color: var(--accent-fg, #087f8c);
      font-family: var(--font-sans);
      flex-shrink: 0;
    }
    .match {
      display: flex;
      align-items: baseline;
      gap: 8px;
      width: 100%;
      padding: 6px 8px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--text, #1c2026);
      text-align: left;
      font-family: var(--font-mono);
      font-size: 10.5px;
      line-height: 1.5;
      cursor: pointer;
      box-sizing: border-box;
    }
    .match:hover {
      background: var(--bg-hover, #ebeef2);
    }
    .line-no {
      color: var(--text-3, #8a93a0);
      min-width: 34px;
      text-align: right;
      flex-shrink: 0;
      font-variant-numeric: tabular-nums;
    }
    .match-text {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
      min-width: 0;
    }
    .match-text mark {
      background: color-mix(in srgb, var(--amber, #f59e0b) 28%, transparent);
      color: var(--text, #1c2026);
      border-radius: 2px;
      padding: 0 1px;
    }
    .empty {
      padding: 24px 10px;
      text-align: center;
      font-size: 11.5px;
      color: var(--text-3, #8a93a0);
    }
    @media (max-width: 720px) {
      .search-panel {
        padding: 8px 8px 0;
      }
      .search-box {
        height: 40px;
        margin: 4px 2px 8px;
        padding: 0 10px;
        border-radius: 10px;
      }
      .search-box input {
        font-size: 16px;
      }
      .search-kbd {
        display: none;
      }
      .match {
        padding: 9px 10px;
        border-radius: 9px;
      }
    }
  `;

  constructor() {
    super();
    this.query = '';
    this.caseSensitive = false;
    this.useRegex = false;
    this.wholeWord = false;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(projectManager.files$.subscribe(() => this.runSearch()));
    this._searchHandler = (e: Event) => {
      const detail = (e as CustomEvent<{ query?: string }>).detail || {};
      if (typeof detail.query === 'string' && detail.query.length > 0) {
        this.query = detail.query;
      }
      this.runSearch();
      this.dispatchEvent(
        new CustomEvent('explorer-view-request', {
          detail: { view: 'search' },
          bubbles: true,
          composed: true
        })
      );
      requestAnimationFrame(() => this.focusSearch());
    };
    window.addEventListener('spectre-open-search', this._searchHandler);
    this.runSearch();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._searchHandler) window.removeEventListener('spectre-open-search', this._searchHandler);
  }

  focusSearch(): void {
    const input = this.shadowRoot?.querySelector<HTMLInputElement>('.search-box input');
    input?.focus();
    input?.select();
  }

  setQuery(value: string): void {
    this.query = value;
    this.runSearch();
  }

  private options(): SearchOptions {
    return {
      caseSensitive: this.caseSensitive,
      useRegex: this.useRegex,
      wholeWord: this.wholeWord
    };
  }

  private runSearch(): void {
    const result = searchWorkspace(projectManager.files$.value, this.query.trim(), this.options());
    this._results = result.matches;
    this._error = result.error || '';
  }

  private handleQueryInput(e: Event): void {
    this.query = (e.target as HTMLInputElement).value;
    this.runSearch();
  }

  private toggleOption(option: 'caseSensitive' | 'useRegex' | 'wholeWord'): void {
    this[option] = !this[option];
    this.runSearch();
  }

  private async openMatch(match: SearchMatch): Promise<void> {
    projectManager.openTab(match.path);
    this.dispatchEvent(new CustomEvent('file-picked', { bubbles: true, composed: true }));
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('spectre-editor-command', {
          detail: { command: 'goto-line', line: match.line, column: match.column }
        })
      );
    }, 40);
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

  render(): TemplateResult {
    const groups = this.groupedResults();
    const summary = this._error
      ? this._error
      : `${this._results.length} match(es) in ${groups.length} file(s)`;
    return html`
      <div class="search-panel">
        <div class="search-strip">
          <div class="search-box">
            ${shellIcon('search')}
            <input
              type="text"
              placeholder="Search workspace…"
              aria-label="Search workspace"
              autocomplete="off"
              spellcheck="false"
              .value=${this.query}
              @input=${this.handleQueryInput}
            />
            <span class="search-kbd">⌘⇧F</span>
          </div>
        </div>
        <div class="search-body">
        <div class="search-options" role="group" aria-label="Search options">
          <button class="opt-btn ${this.caseSensitive ? 'active' : ''}" title="Match case" aria-label="Match case" aria-pressed=${this.caseSensitive} @click=${() => this.toggleOption('caseSensitive')}>Aa</button>
          <button class="opt-btn ${this.wholeWord ? 'active' : ''}" title="Match whole word" aria-label="Match whole word" aria-pressed=${this.wholeWord} @click=${() => this.toggleOption('wholeWord')}>ab</button>
          <button class="opt-btn ${this.useRegex ? 'active' : ''}" title="Use regular expression" aria-label="Use regular expression" aria-pressed=${this.useRegex} @click=${() => this.toggleOption('useRegex')}>.*</button>
        </div>
        ${this.query.trim()
          ? html`
              <div class="search-meta">
                <span class=${this._error ? 'meta-error' : ''}>${summary}</span>
              </div>
            `
          : ''}
        <div class="search-results">
          ${groups.length === 0
            ? html`<div class="empty">${this.query ? 'No matches found' : 'Type to search across all project files'}</div>`
            : groups.map(
                ([path, matches]) => html`
                  <div class="file-group">
                    <div class="file-header"><span title=${path}>${path}</span><span>${matches.length}</span></div>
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
      </div>
    `;
  }
}

customElements.define('workspace-search-panel', WorkspaceSearchPanel);
