import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { showToast } from '../../../../packages/ui/toast';
import type { FsStatus, ProjectRecord, StorageMode } from '../../../../packages/core/types/workspace';

export class ExplorerStatusFoot extends LitElement {
  static properties = {
    projects: { type: Array },
    currentKey: { type: String },
    mode: { type: String },
    fsStatus: { type: String },
    dirtyPaths: { type: Array }
  };

  declare projects: ProjectRecord[];
  declare currentKey: string;
  declare mode: StorageMode;
  declare fsStatus: FsStatus;
  declare dirtyPaths: string[];

  private subs: Subscription[] = [];

  static styles = css`
    :host {
      display: block;
      flex: 0 0 auto;
      font-family: var(--font-sans);
    }
    .foot {
      width: 100%;
      height: 30px;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 11px;
      border: 0;
      border-top: 1px solid var(--border, #e3e6ea);
      background: var(--bg-chrome, #f7f8fa);
      color: var(--text-2, #5b6471);
      font-family: var(--font-sans);
      font-size: 10.5px;
      text-align: left;
      white-space: nowrap;
      overflow: hidden;
      cursor: pointer;
      box-sizing: border-box;
    }
    .foot:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .foot:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: -2px;
    }
    .status-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex: 0 0 auto;
      background: var(--green, #10b981);
      transition: background 0.15s ease;
    }
    .status-dot.virtual {
      background: transparent;
      border: 1.5px solid var(--text-2, #5b6471);
      box-sizing: border-box;
    }
    .status-dot.dirty,
    .status-dot.saving {
      background: var(--amber, #f59e0b);
    }
    .status-dot.conflict,
    .status-dot.missing-folder {
      background: var(--danger, #ef4444);
    }
    .foot-mode {
      font-weight: 600;
      color: var(--text-2, #5b6471);
    }
    .foot-sep {
      color: var(--text-3, #8a93a0);
      opacity: 0.6;
    }
    .foot-state {
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .foot-state.is-dirty,
    .foot-state.is-saving {
      color: var(--amber, #f59e0b);
      font-weight: 600;
    }
    .foot-state.is-error {
      color: var(--danger, #ef4444);
      font-weight: 600;
    }
    .foot-action {
      color: var(--accent-fg, #087f8c);
      font-weight: 650;
      margin-left: 2px;
    }
    @media (max-width: 720px) {
      .foot {
        height: 40px;
        padding: 0 14px;
        gap: 7px;
        font-size: 12px;
      }
    }
  `;

  constructor() {
    super();
    this.projects = [];
    this.currentKey = '';
    this.mode = 'virtual';
    this.fsStatus = 'ready';
    this.dirtyPaths = [];
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.projects$.subscribe((p) => (this.projects = p)),
      projectManager.currentProjectKey$.subscribe((k) => (this.currentKey = k)),
      projectManager.projectMode$.subscribe((m) => (this.mode = m)),
      projectManager.fsStatus$.subscribe((s) => (this.fsStatus = s)),
      projectManager.dirtyPaths$.subscribe((p) => (this.dirtyPaths = p))
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
  }

  private handleClick(): void {
    const physical = this.mode === 'physical' || projectManager.isTauri;
    const project = this.projects.find((p) => p.key === this.currentKey);

    if (physical && !project) {
      void projectManager.openLocalFolder();
      return;
    }
    if (physical && this.fsStatus === 'missing-folder') {
      void projectManager.relocateCurrentFolder();
      return;
    }
    if (physical && this.fsStatus === 'conflict') {
      this.dispatchEvent(
        new CustomEvent('resolve-fs-conflict', { bubbles: true, composed: true })
      );
      return;
    }
    const active = projectManager.activeFile$.value;
    if (!active) {
      showToast(project ? 'Nothing to save' : 'No project open', 'info');
      return;
    }
    void projectManager.saveActiveFileNow();
  }

  private handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.handleClick();
    }
  }

  render(): TemplateResult {
    const physical = this.mode === 'physical' || projectManager.isTauri;
    const project = this.projects.find((p) => p.key === this.currentKey);
    const hasDirty = this.dirtyPaths.length > 0;
    const dirty = this.fsStatus === 'dirty' || hasDirty;
    const saving = this.fsStatus === 'saving';

    let modeLabel = physical ? 'Disk' : 'Sandbox';
    if (physical && !project) modeLabel = 'Disk';
    let stateText = '';
    let stateClass = '';
    let actionText = '';
    let dotClass = '';

    if (!physical) {
      if (!project) {
        dotClass = 'virtual';
        stateText = 'No project open';
      } else {
        dotClass = dirty || saving ? 'dirty' : '';
        if (saving) {
          stateText = 'Saving…';
          stateClass = 'is-saving';
        } else if (dirty) {
          stateText = 'Unsaved · ⌘S';
          stateClass = 'is-dirty';
        } else {
          stateText = 'Saved in browser';
        }
      }
    } else if (!project) {
      dotClass = 'virtual';
      stateText = 'Open folder…';
      actionText = 'Open folder';
    } else if (this.fsStatus === 'missing-folder') {
      dotClass = 'missing-folder';
      stateText = 'Folder missing';
      stateClass = 'is-error';
      actionText = 'Relocate';
    } else if (this.fsStatus === 'conflict') {
      dotClass = 'conflict';
      stateText = 'Changed on disk';
      stateClass = 'is-error';
      actionText = 'Resolve';
    } else if (saving) {
      dotClass = 'saving';
      stateText = 'Saving…';
      stateClass = 'is-saving';
    } else if (dirty) {
      dotClass = 'dirty';
      stateText = 'Unsaved · ⌘S';
      stateClass = 'is-dirty';
    } else {
      stateText = 'Saved to disk';
    }

    const actionLabel = actionText
      ? `${modeLabel} · ${stateText} · ${actionText}`
      : `${modeLabel} · ${stateText} — click to save`;

    return html`
      <div
        class="foot"
        role="button"
        tabindex="0"
        title=${actionLabel}
        aria-label=${actionLabel}
        @click=${this.handleClick}
        @keydown=${this.handleKeydown}
      >
        <span class="status-dot ${dotClass}"></span>
        <span class="foot-mode">${modeLabel}</span>
        <span class="foot-sep">·</span>
        <span class="foot-state ${stateClass}">${stateText}</span>
        ${actionText ? html`<span class="foot-action">· ${actionText}</span>` : ''}
      </div>
    `;
  }
}

customElements.define('explorer-status-foot', ExplorerStatusFoot);
