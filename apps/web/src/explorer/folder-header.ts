import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { showToast } from '../../../../packages/ui/toast';
import { shellIcon } from '../../../../packages/ui/shell-icons';
import type { ProjectRecord, StorageMode } from '../../../../packages/core/types/workspace';

export class FolderHeader extends LitElement {
  static properties = {
    projects: { type: Array },
    currentKey: { type: String },
    locked: { type: Boolean },
    mode: { type: String },
    activeView: { type: String },
    confirmOpen: { type: Boolean },
    pendingRemoveName: { type: String }
  };

  declare projects: ProjectRecord[];
  declare currentKey: string;
  declare locked: boolean;
  declare mode: StorageMode;
  declare activeView: string;
  declare confirmOpen: boolean;
  declare pendingRemoveName: string;

  private subs: Subscription[] = [];
  private _pendingRemoveKey = '';
  private _keydown?: (e: KeyboardEvent) => void;

  static styles = css`
    :host {
      display: block;
      width: 100%;
      position: relative;
      z-index: 35;
      font-family: var(--font-sans);
      color: var(--text, #1c2026);
    }
    :host(:has(.confirm-backdrop)) {
      z-index: 9999;
    }
    .explorer-strip {
      height: var(--strip-h, 32px);
      flex: 0 0 var(--strip-h, 32px);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding: 0 5px;
      background: var(--bg-chrome, #f7f8fa);
      border-bottom: 1px solid var(--border, #e3e6ea);
      box-sizing: border-box;
      position: relative;
      user-select: none;
    }
    .strip-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex: 0 0 auto;
    }
    .strip-right {
      margin-left: auto;
    }
    .icon-btn {
      width: 28px;
      height: 26px;
      flex: 0 0 auto;
      padding: 0;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 6px;
      background: var(--bg-canvas-muted, #f5f6f8);
      color: var(--text-2, #5b6471);
      display: inline-grid;
      place-items: center;
      cursor: pointer;
      box-sizing: border-box;
      transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
    }
    .icon-btn .ic {
      width: 14px;
      height: 14px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .icon-btn:hover:not(:disabled) {
      background: var(--bg-hover, #ebeef2);
      border-color: var(--border-strong, #cfd4db);
      color: var(--text, #1c2026);
    }
    .icon-btn:disabled {
      opacity: 0.35;
      cursor: default;
    }
    .icon-btn:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: 1px;
    }
    .icon-btn.is-locked {
      color: var(--accent-fg, #087f8c);
    }
    .icon-btn.project-danger {
      color: var(--danger, #d14343);
    }
    .icon-btn.project-danger:hover:not(:disabled) {
      color: var(--danger, #d14343);
      background: color-mix(in srgb, var(--danger, #d14343) 10%, transparent);
    }
    .hidden-input {
      display: none;
    }

    /* Mode-aware remove confirmation */
    .confirm-backdrop {
      position: fixed;
      inset: 0;
      z-index: 9999;
      display: grid;
      place-items: center;
      padding: 24px;
      background: rgba(15, 18, 23, 0.28);
      backdrop-filter: blur(1px);
      -webkit-backdrop-filter: blur(1px);
    }
    :host-context(html[data-theme='dark']) .confirm-backdrop {
      background: rgba(0, 0, 0, 0.45);
    }
    .confirm-card {
      width: min(380px, 100%);
      padding: 16px;
      border: 1px solid var(--border-strong, #cfd4db);
      border-radius: 12px;
      background: var(--bg-raised, #ffffff);
      box-shadow: var(--shadow-pop, 0 14px 36px rgba(18, 22, 28, 0.14));
      box-sizing: border-box;
    }
    .confirm-card h3 {
      margin: 0 0 5px;
      font-size: 13px;
      font-weight: 700;
      color: var(--text, #1c2026);
    }
    .confirm-name {
      margin-bottom: 6px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text, #1c2026);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .confirm-copy {
      margin: 0 0 14px;
      font-size: 11.5px;
      line-height: 1.5;
      color: var(--text-2, #5b6471);
    }
    .confirm-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .pm-btn {
      height: 28px;
      padding: 0 12px;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 7px;
      background: var(--bg-raised, #ffffff);
      color: var(--text-2, #5b6471);
      font-family: var(--font-sans);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .pm-btn:hover {
      color: var(--text, #1c2026);
      border-color: var(--border-strong, #cfd4db);
      background: var(--bg-hover, #ebeef2);
    }
    .pm-btn-ghost {
      background: transparent;
    }
    .pm-btn.primary {
      color: var(--accent-fg, #087f8c);
      border-color: color-mix(in srgb, var(--accent, #0ea5b4) 35%, var(--border, #e3e6ea));
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
    }
    .pm-btn.danger {
      color: #fff;
      border-color: transparent;
      background: var(--danger, #d14343);
    }

    @media (max-width: 720px) {
      .explorer-strip {
        height: 42px;
        flex-basis: 42px;
        padding: 0 6px;
        gap: 5px;
      }
      .strip-actions {
        gap: 4px;
      }
      .icon-btn {
        width: 32px;
        height: 30px;
        border-radius: 7px;
      }
      .icon-btn .ic {
        width: 16px;
        height: 16px;
      }
    }
  `;

  constructor() {
    super();
    this.projects = [];
    this.currentKey = '';
    this.locked = true;
    this.mode = 'virtual';
    this.activeView = 'files';
    this.confirmOpen = false;
    this.pendingRemoveName = '';
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.projects$.subscribe((projects) => (this.projects = projects)),
      projectManager.currentProjectKey$.subscribe((key) => (this.currentKey = key)),
      projectManager.projectMode$.subscribe((mode) => (this.mode = mode)),
      projectManager.locked$.subscribe((locked) => (this.locked = locked))
    );
    this._keydown = (e: KeyboardEvent) => {
      if (!this.confirmOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.closeConfirm(true);
      }
    };
    window.addEventListener('keydown', this._keydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._keydown) window.removeEventListener('keydown', this._keydown);
  }

  private isPhysical(): boolean {
    return this.mode === 'physical' || projectManager.isTauri;
  }

  private currentProject(): ProjectRecord | undefined {
    return this.projects.find((p) => p.key === this.currentKey);
  }

  private async handleExportZip(): Promise<void> {
    try {
      await projectManager.exportProjectZip();
      showToast('Project archive exported', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private openRemoveConfirm(): void {
    const project = this.currentProject();
    if (!project) return;
    this._pendingRemoveKey = project.key;
    this.pendingRemoveName = project.name;
    this.confirmOpen = true;
    void this.updateComplete.then(() => {
      requestAnimationFrame(() => {
        this.shadowRoot?.querySelector<HTMLElement>('#pmRemoveCancel')?.focus();
      });
    });
  }

  private closeConfirm(restoreFocus = true): void {
    this.confirmOpen = false;
    this.pendingRemoveName = '';
    this._pendingRemoveKey = '';
    if (restoreFocus) {
      void this.updateComplete.then(() => {
        this.shadowRoot?.querySelector<HTMLElement>('.project-remove-btn')?.focus();
      });
    }
  }

  private async handleConfirmRemove(): Promise<void> {
    const key = this._pendingRemoveKey;
    const name = this.pendingRemoveName;
    const physical = this.isPhysical();
    if (!key) {
      this.closeConfirm();
      return;
    }
    this.closeConfirm(false);
    try {
      if (physical) {
        await projectManager.closeFolder(key);
        showToast(`Closed ${name} · files on disk stay untouched`, 'success');
      } else {
        await projectManager.deleteProject(key);
        showToast(`Deleted ${name} · cleared from this browser sandbox`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
    void this.updateComplete.then(() => {
      this.shadowRoot?.querySelector<HTMLElement>('.project-remove-btn')?.focus();
    });
  }

  private emit(eventName: string): void {
    this.dispatchEvent(new CustomEvent(eventName, { bubbles: true, composed: true }));
  }

  private renderConfirm(): TemplateResult {
    const physical = this.isPhysical();
    return html`
      <div
        class="confirm-backdrop"
        @click=${(e: Event) => {
          if (e.target === e.currentTarget) this.closeConfirm(true);
        }}
      >
        <div class="confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="pmRemoveTitle">
          <h3 id="pmRemoveTitle">${physical ? 'Close folder?' : 'Delete project?'}</h3>
          <div class="confirm-name">${this.pendingRemoveName}</div>
          <p class="confirm-copy">
            ${physical
              ? "This removes the folder from Spectre's project list. Files on disk are not deleted."
              : 'This permanently deletes the project and all files stored in this browser sandbox. This cannot be undone.'}
          </p>
          <div class="confirm-actions">
            <button
              class="pm-btn pm-btn-ghost"
              id="pmRemoveCancel"
              @click=${() => this.closeConfirm(true)}
            >Cancel</button>
            <button
              class="pm-btn ${physical ? 'primary' : 'danger'}"
              @click=${() => void this.handleConfirmRemove()}
            >${physical ? 'Close folder' : 'Delete project'}</button>
          </div>
        </div>
      </div>
    `;
  }

  render(): TemplateResult {
    if (this.activeView !== 'files') return html``;
    const physical = this.isPhysical();
    const showFileCrud = !this.locked;
    const removeTip = physical
      ? 'Close folder — files on disk stay untouched'
      : 'Delete project… — clears data in this browser sandbox';
    const removeLabel = physical ? 'Close folder' : 'Delete project';

    return html`
      <div class="explorer-strip">
        <div class="strip-actions strip-left">
          <button
            class="icon-btn"
            title="Export current project as ZIP"
            aria-label="Export current project as ZIP"
            ?disabled=${!this.currentKey}
            @click=${() => void this.handleExportZip()}
          >${shellIcon('export')}</button>
          <button
            class="icon-btn project-remove-btn ${physical ? '' : 'project-danger'}"
            title=${removeTip}
            aria-label=${removeLabel}
            ?disabled=${!this.currentKey}
            @click=${() => this.openRemoveConfirm()}
          >${shellIcon(physical ? 'folder-close' : 'trash')}</button>
        </div>
        <div class="strip-actions strip-right">
          ${showFileCrud
            ? html`
                <button
                  class="icon-btn"
                  title="New file"
                  aria-label="New file"
                  @click=${() => this.emit('create-file')}
                >${shellIcon('file-plus')}</button>
                <button
                  class="icon-btn"
                  title="New folder"
                  aria-label="New folder"
                  @click=${() => this.emit('create-folder')}
                >${shellIcon('folder-plus')}</button>
              `
            : ''}
          <button
            class="icon-btn ${this.locked ? 'is-locked' : ''}"
            title=${this.locked ? 'View only — click to unlock editing' : 'Editing enabled — click to lock'}
            aria-label=${this.locked ? 'Unlock editing' : 'Lock project'}
            aria-pressed=${!this.locked}
            @click=${() => this.emit('lock-toggle')}
          >${shellIcon(this.locked ? 'lock' : 'unlock')}</button>
        </div>
      </div>

      ${this.confirmOpen ? this.renderConfirm() : ''}
    `;
  }
}

customElements.define('folder-header', FolderHeader);
