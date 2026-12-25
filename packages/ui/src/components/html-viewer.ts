import { LitElement, html } from 'lit';
import type { WorkspaceFile } from '../../../core/src/types/workspace';
import './html-viewer.css';

/**
 * html-viewer — Static HTML previewer using a script-disabled sandboxed iframe.
 * Isolates document styles/markup cleanly while blocking JS execution in both
 * Tauri desktop and Pure Web App modes.
 */
export class HtmlViewer extends LitElement {
  static properties = {
    activeFile: { type: Object },
    theme: { type: String }
  };

  activeFile: WorkspaceFile | null;
  theme: string;

  createRenderRoot(): this {
    return this;
  }

  constructor() {
    super();
    this.activeFile = null;
    this.theme = 'light';
  }

  render() {
    if (!this.activeFile) {
      return html`
        <div class="html-viewer-host">
          <div class="html-viewer-placeholder">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="9" y1="15" x2="15" y2="15"></line>
            </svg>
            <span>No active HTML file selected.</span>
          </div>
        </div>
      `;
    }

    return html`
      <div class="html-viewer-host">
        <iframe
          class="html-preview-frame"
          sandbox=""
          referrerpolicy="no-referrer"
          title="Static HTML Preview"
          .srcdoc=${this.activeFile.content || ''}
        ></iframe>
      </div>
    `;
  }
}

customElements.define('html-viewer', HtmlViewer);
