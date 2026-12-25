import { LitElement, html, css, type TemplateResult } from 'lit';
import '../explorer/folder-header';
import '../explorer/explorer-status-foot';

export class WorkspaceSidebar extends LitElement {
  static properties = {
    activeView: { type: String }
  };

  declare activeView: 'files' | 'search' | 'outline' | 'projects';

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      min-width: 0;
      background: var(--bg-chrome, #f7f8fa);
      position: relative;
      z-index: 35;
      overflow: visible;
      font-family: var(--font-sans);
    }
    .explorer-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .pane {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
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
      min-width: 0;
    }
  `;

  constructor() {
    super();
    this.activeView = 'files';
  }

  render(): TemplateResult {
    return html`
      ${this.activeView === 'files'
        ? html`<folder-header .activeView=${this.activeView}></folder-header>`
        : ''}
      <div class="explorer-body">
        <div class="pane" ?hidden=${this.activeView !== 'files'}>
          <slot name="files"></slot>
        </div>
        <div class="pane" ?hidden=${this.activeView !== 'search'}>
          <slot name="search"></slot>
        </div>
        <div class="pane" ?hidden=${this.activeView !== 'outline'}>
          <slot name="outline"></slot>
        </div>
        <div class="pane" ?hidden=${this.activeView !== 'projects'}>
          <slot name="projects"></slot>
        </div>
      </div>
      <explorer-status-foot></explorer-status-foot>
    `;
  }
}

customElements.define('workspace-sidebar', WorkspaceSidebar);
