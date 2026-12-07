import { LitElement, html, css } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../services/project-manager';
import type { FsStatus, ProjectRecord, StorageMode } from '../types/workspace';

export class AppFooter extends LitElement {
  static properties = {
    projects: { type: Array },
    currentKey: { type: String },
    mode: { type: String },
    fsStatus: { type: String },
    locked: { type: Boolean }
  };

  static styles = css`
    :host {
      display: block;
      width: 100%;
      flex-shrink: 0;
      z-index: 50;
    }

    .footer-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: calc(var(--footer-height, 22px) + env(safe-area-inset-bottom, 0px));
      padding-top: 0;
      padding-left: max(20px, env(safe-area-inset-left, 0px));
      padding-right: max(20px, env(safe-area-inset-right, 0px));
      padding-bottom: env(safe-area-inset-bottom, 0px);
      width: 100%;
      box-sizing: border-box;
      background: var(--bg-secondary);
      border-top: 1px solid var(--border-color);
      font-size: 0.7rem;
      font-family: var(--font-sans);
      color: var(--text-secondary);
      user-select: none;
    }

    .footer-left,
    .footer-right {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
    }

    .status-dot.virtual {
      border: 1.5px solid var(--text-secondary);
      background: transparent;
      box-sizing: border-box;
    }

    .status-dot.ready {
      background: #10b981;
    }

    .status-dot.dirty,
    .status-dot.saving {
      background: #f59e0b;
    }

    .status-dot.conflict,
    .status-dot.missing-folder {
      background: #ef4444;
    }

    .project-label {
      font-weight: 600;
      color: var(--text-primary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .lock-label {
      color: var(--text-secondary);
      font-weight: 500;
    }

    .status-text {
      white-space: nowrap;
    }

    .status-text.dirty {
      color: #d97706;
      font-weight: 600;
      cursor: pointer;
    }

    .status-text.conflict,
    .status-text.missing {
      color: var(--color-error, #ef4444);
      font-weight: 600;
    }

    .footer-pill {
      border: 1px solid var(--border-color);
      background: var(--bg-tertiary);
      color: var(--text-primary);
      border-radius: 3px;
      padding: 1px 6px;
      font-size: 0.65rem;
      font-weight: 600;
      font-family: var(--font-sans);
      cursor: pointer;
      line-height: 1.3;
    }

    .footer-pill:hover {
      border-color: var(--accent-color);
      color: var(--accent-color);
    }

    .footer-pill.danger {
      background: rgba(239, 68, 68, 0.12);
      border-color: rgba(239, 68, 68, 0.4);
      color: var(--color-error, #ef4444);
    }

    @media (max-width: 767px) {
      .lock-label {
        display: none;
      }
    }
  `;

  projects: ProjectRecord[] = [];
  currentKey = '';
  mode: StorageMode = 'virtual';
  fsStatus: FsStatus = 'ready';
  locked = true;
  private subs: Subscription[] = [];

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(projectManager.projects$.subscribe((p) => (this.projects = p)));
    this.subs.push(projectManager.currentProjectKey$.subscribe((k) => (this.currentKey = k)));
    this.subs.push(projectManager.projectMode$.subscribe((m) => (this.mode = m)));
    this.subs.push(projectManager.fsStatus$.subscribe((s) => (this.fsStatus = s)));
    this.subs.push(projectManager.locked$.subscribe((l) => (this.locked = l)));
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
  }

  private handleSaveClick(): void {
    void projectManager.saveActiveFileNow();
  }

  private handleResolveClick(): void {
    this.dispatchEvent(
      new CustomEvent('resolve-fs-conflict', {
        bubbles: true,
        composed: true
      })
    );
  }

  private handleRelocateClick(): void {
    void projectManager.relocateCurrentFolder();
  }

  private handleOpenFolderClick(): void {
    void projectManager.openLocalFolder();
  }

  render() {
    const project = this.projects.find((p) => p.key === this.currentKey);
    const lockText = this.locked ? 'Read-only' : 'Editable';
    const isPhysical = this.mode === 'physical';

    const dotClass = !isPhysical
      ? 'virtual'
      : !project
        ? 'virtual'
        : this.fsStatus;

    let leftContent;
    if (isPhysical && !project) {
      leftContent = html`<span class="project-label">No folder open</span>`;
    } else if (project) {
      const prefix = isPhysical ? 'Disk' : 'Sandbox';
      leftContent = html`
        <span class="project-label" title=${project.rootPath || project.name}>
          ${prefix}: ${project.name}
          <span class="lock-label"> · ${lockText}</span>
        </span>
      `;
    } else {
      leftContent = html`<span class="project-label">Sandbox</span>`;
    }

    let rightContent;
    if (!isPhysical) {
      rightContent = html`<span class="status-text">Saved in browser</span>`;
    } else if (!project) {
      rightContent = html`
        <button class="footer-pill" @click=${this.handleOpenFolderClick}>
          Open Folder (⌘O)
        </button>
      `;
    } else if (this.fsStatus === 'missing-folder') {
      rightContent = html`
        <span class="status-text missing">Folder missing</span>
        <button class="footer-pill danger" @click=${this.handleRelocateClick}>Relocate</button>
      `;
    } else if (this.fsStatus === 'conflict') {
      rightContent = html`
        <span class="status-text conflict">Changed on disk</span>
        <button class="footer-pill danger" @click=${this.handleResolveClick}>Resolve</button>
      `;
    } else if (this.fsStatus === 'saving') {
      rightContent = html`<span class="status-text dirty">Saving...</span>`;
    } else if (this.fsStatus === 'dirty') {
      rightContent = html`
        <span class="status-text dirty" title="Click or press Cmd/Ctrl+S to save" @click=${this.handleSaveClick}>
          Unsaved • ⌘S
        </span>
      `;
    } else {
      rightContent = html`<span class="status-text">Saved to disk</span>`;
    }

    return html`
      <footer class="footer-bar">
        <div class="footer-left">
          <span class="status-dot ${dotClass}"></span>
          ${leftContent}
        </div>
        <div class="footer-right">
          ${rightContent}
        </div>
      </footer>
    `;
  }
}

customElements.define('app-footer', AppFooter);
