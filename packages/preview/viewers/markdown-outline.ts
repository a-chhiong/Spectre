import { LitElement, html, css, type TemplateResult } from 'lit';
import { quietScrollbarStyles } from '../../ui/styles/scrollbars';

export interface MarkdownOutlineItem {
  id: string;
  label: string;
  level: number;
}

export class MarkdownOutline extends LitElement {
  static properties = {
    headings: { type: Array },
    isOpen: { type: Boolean },
    activeId: { type: String },
    searchValue: { type: String }
  };

  declare headings: MarkdownOutlineItem[];
  declare isOpen: boolean;
  declare activeId: string;
  declare searchValue: string;

  private _keydownHandler: (e: KeyboardEvent) => void;

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: block;
      position: absolute;
      inset: 0;
      z-index: 20;
      pointer-events: none;
    }
    * {
      box-sizing: border-box;
    }
    .markdown-outline-scrim {
      display: none;
      position: absolute;
      inset: 0;
      z-index: 14;
      background: rgba(10, 12, 16, 0.38);
      pointer-events: auto;
    }
    .markdown-outline-panel {
      position: absolute;
      top: 12px;
      left: 12px;
      bottom: 12px;
      width: 280px;
      display: flex;
      flex-direction: column;
      background: var(--glass-bg, rgba(255, 255, 255, 0.85));
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.4));
      border-radius: var(--border-radius-lg, 12px);
      box-shadow: var(--glass-shadow, 0 12px 48px 0 rgba(0, 0, 0, 0.15));
      transform: translateX(calc(-100% - 24px));
      transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), visibility 0.22s;
      visibility: hidden;
      pointer-events: none;
      z-index: 15;
    }
    .markdown-outline-panel.open {
      transform: translateX(0);
      visibility: visible;
      pointer-events: auto;
    }
    .panel-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      border-bottom: 1px solid var(--border-color);
    }
    .panel-close {
      background: none;
      border: none;
      color: var(--text-secondary);
      cursor: pointer;
      line-height: 1;
      padding: 4px;
      margin-left: -4px;
      border-radius: var(--border-radius-sm);
      transition: all 0.2s;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .panel-close:hover {
      color: var(--text-primary);
      background: var(--bg-tertiary);
    }
    .panel-search {
      flex: 1;
      position: relative;
    }
    .panel-search input {
      width: 100%;
      padding: 6px 28px 6px 12px;
      background: var(--bg-tertiary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-sm);
      color: var(--text-primary);
      font-family: var(--font-sans);
      font-size: 0.85rem;
      transition: border-color var(--transition-normal);
    }
    .panel-search input:focus {
      outline: none;
      border-color: var(--accent-color);
    }
    .search-clear {
      position: absolute;
      right: 24px;
      top: 50%;
      transform: translateY(-50%);
      background: none;
      border: none;
      color: var(--text-secondary);
      cursor: pointer;
      font-size: 1rem;
      padding: 0;
      line-height: 1;
    }
    .search-clear:hover {
      color: var(--text-primary);
    }
    .panel-list {
      flex: 1;
      overflow-y: auto;
      padding: 8px;
      scrollbar-width: none;
      -ms-overflow-style: none;
    }
    .panel-list::-webkit-scrollbar {
      display: none;
    }
    .outline-item {
      display: flex;
      align-items: center;
      width: 100%;
      min-height: 30px;
      padding: 4px 8px;
      border: 0;
      border-right: 2px solid transparent;
      border-radius: var(--border-radius-sm);
      background: transparent;
      color: var(--text-primary);
      font-family: var(--font-sans);
      font-size: 0.85rem;
      text-align: left;
      cursor: pointer;
      margin-bottom: 2px;
      transition: background-color var(--transition-normal), border-color var(--transition-normal);
    }
    .outline-item:hover {
      background-color: var(--bg-tertiary);
    }
    .outline-item.active {
      background-color: var(--bg-tertiary);
      color: var(--accent-color);
      border-right-color: var(--accent-color);
      font-weight: 500;
    }
    .outline-item[data-level='1'] {
      font-weight: 600;
    }
    .outline-item-label {
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .empty {
      padding: 16px 12px;
      color: var(--text-secondary);
      font-size: 0.85rem;
      text-align: center;
    }
    @media (max-width: 720px) {
      .markdown-outline-scrim.open {
        display: block;
      }
      .markdown-outline-panel {
        top: 8px;
        left: 8px;
        bottom: 8px;
        width: min(300px, calc(100% - 24px));
        border-radius: 14px;
      }
      .panel-header {
        padding: 10px 12px;
        gap: 8px;
      }
      .panel-close {
        width: 40px;
        height: 40px;
        padding: 0;
        margin-left: 0;
        flex-shrink: 0;
      }
      .panel-search input {
        height: 40px;
        padding: 8px 34px 8px 12px;
        font-size: 16px;
      }
      .search-clear {
        right: 4px;
        width: 36px;
        height: 36px;
        font-size: 1.3rem;
      }
      .panel-list {
        padding: 4px 8px 8px;
      }
      .outline-item {
        min-height: 42px;
        padding: 8px;
        font-size: 0.9rem;
      }
    }
  `;

  constructor() {
    super();
    this.headings = [];
    this.isOpen = false;
    this.activeId = '';
    this.searchValue = '';
    this._keydownHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    };
  }

  connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('keydown', this._keydownHandler);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this._keydownHandler);
  }

  private isPhoneViewport(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches;
  }

  private close(): void {
    this.isOpen = false;
    this.dispatchEvent(
      new CustomEvent('outline-open-change', {
        detail: { open: false },
        bubbles: true,
        composed: true
      })
    );
  }

  private handleSearch(e: Event): void {
    this.searchValue = (e.target as HTMLInputElement).value;
  }

  private clearSearch(): void {
    this.searchValue = '';
    const input = this.shadowRoot?.querySelector<HTMLInputElement>('.panel-search input');
    if (input) input.value = '';
  }

  private filteredHeadings(): MarkdownOutlineItem[] {
    const query = this.searchValue.trim().toLowerCase();
    if (!query) return this.headings;
    return this.headings.filter((heading) => heading.label.toLowerCase().includes(query));
  }

  private selectHeading(heading: MarkdownOutlineItem): void {
    if (this.isPhoneViewport()) {
      this.close();
    }
    this.dispatchEvent(
      new CustomEvent('heading-click', {
        detail: { id: heading.id },
        bubbles: true,
        composed: true
      })
    );
  }

  render(): TemplateResult {
    const headings = this.filteredHeadings();
    return html`
      <div
        class="markdown-outline-scrim ${this.isOpen ? 'open' : ''}"
        @click=${() => this.close()}
      ></div>
      <div
        class="markdown-outline-panel ${this.isOpen ? 'open' : ''}"
        role="dialog"
        aria-label="Document outline"
        aria-hidden=${!this.isOpen}
      >
        <div class="panel-header">
          <button
            class="panel-close"
            type="button"
            aria-label="Close outline"
            title="Close outline"
            @click=${() => this.close()}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>
          <div class="panel-search">
            <input
              type="search"
              placeholder="Filter headings..."
              aria-label="Filter headings"
              .value=${this.searchValue}
              @input=${this.handleSearch}
            />
            ${this.searchValue
              ? html`<button class="search-clear" type="button" aria-label="Clear search" @click=${() => this.clearSearch()}>×</button>`
              : ''}
          </div>
        </div>
        <div class="panel-list">
          ${headings.length === 0
            ? html`<div class="empty">${this.searchValue.trim() ? 'No matching headings.' : 'No headings in this document.'}</div>`
            : headings.map(
                (heading) => html`
                  <button
                    type="button"
                    class="outline-item ${heading.id === this.activeId ? 'active' : ''}"
                    data-level=${heading.level}
                    style="padding-left: ${8 + (heading.level - 1) * 12}px"
                    title=${heading.label}
                    @click=${() => this.selectHeading(heading)}
                  >
                    <span class="outline-item-label">${heading.label}</span>
                  </button>
                `
              )}
        </div>
      </div>
    `;
  }
}

customElements.define('markdown-outline', MarkdownOutline);
