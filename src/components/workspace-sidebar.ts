import { LitElement, html, css } from 'lit';

export class WorkspaceSidebar extends LitElement {
  static properties = {
    activeTab: { type: String }
  };

  activeTab: 'files' | 'outline' = 'files';

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      min-width: 0;
      background: var(--bg-secondary);
    }
    .tabs {
      display: flex;
      align-items: stretch;
      height: var(--tabbar-height, 30px);
      flex-shrink: 0;
      border-bottom: 1px solid var(--border-color);
      background: var(--bg-secondary);
    }
    .tab {
      flex: 1;
      border: none;
      background: none;
      color: var(--text-secondary);
      font-family: var(--font-sans);
      font-size: 0.68rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 0 6px;
      border-bottom: 2px solid transparent;
      transition: color 0.15s, border-color 0.15s, background 0.15s;
    }
    .tab:hover {
      color: var(--text-primary);
      background: var(--bg-tertiary);
    }
    .tab.active {
      color: var(--text-primary);
      border-bottom-color: var(--accent-color);
      background: var(--bg-primary);
    }
    .tab svg {
      width: 12px;
      height: 12px;
      flex-shrink: 0;
    }
    .pane {
      flex: 1;
      min-height: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .pane[hidden] {
      display: none;
    }
    slot::slotted(*) {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      width: 100%;
      height: 100%;
    }
  `;

  constructor() {
    super();
    try {
      const saved = localStorage.getItem('spectre_sidebar_tab');
      if (saved === 'outline' || saved === 'files') this.activeTab = saved;
    } catch {
      // ignore
    }
  }

  private setTab(tab: 'files' | 'outline'): void {
    this.activeTab = tab;
    try {
      localStorage.setItem('spectre_sidebar_tab', tab);
    } catch {
      // ignore
    }
    requestAnimationFrame(() => window.dispatchEvent(new Event('workspace-resize')));
  }

  render() {
    return html`
      <div class="tabs" role="tablist" aria-label="Sidebar">
        <button
          class="tab ${this.activeTab === 'files' ? 'active' : ''}"
          role="tab"
          aria-selected=${this.activeTab === 'files'}
          @click=${() => this.setTab('files')}
          title="Explorer"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
          Files
        </button>
        <button
          class="tab ${this.activeTab === 'outline' ? 'active' : ''}"
          role="tab"
          aria-selected=${this.activeTab === 'outline'}
          @click=${() => this.setTab('outline')}
          title="Document Outline"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
          Outline
        </button>
      </div>
      <div class="pane" ?hidden=${this.activeTab !== 'files'}>
        <slot name="files"></slot>
      </div>
      <div class="pane" ?hidden=${this.activeTab !== 'outline'}>
        <slot name="outline"></slot>
      </div>
    `;
  }
}

customElements.define('workspace-sidebar', WorkspaceSidebar);
