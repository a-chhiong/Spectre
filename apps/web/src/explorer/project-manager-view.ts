import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { requestDialog } from '../../../../packages/ui/dialog';
import type { PromptSelectResult } from '../../../../packages/ui/app-dialog';
import { showToast } from '../../../../packages/ui/toast';
import { PROJECT_TEMPLATES, type ProjectTemplateId } from '../../../../packages/core/workspace/project-templates';
import { shellIcon } from '../../../../packages/ui/shell-icons';
import type { ProjectRecord, StorageMode } from '../../../../packages/core/types/workspace';

export class ProjectManagerView extends LitElement {
  static properties = {
    projects: { type: Array },
    currentKey: { type: String },
    mode: { type: String },
    filter: { type: String },
    highlightIndex: { type: Number },
    contextMenu: { type: Object }
  };

  declare projects: ProjectRecord[];
  declare currentKey: string;
  declare mode: StorageMode;
  declare filter: string;
  declare highlightIndex: number;
  declare contextMenu: { x: number; y: number; project: ProjectRecord } | null;

  private subs: Subscription[] = [];
  private _onWindowClick?: () => void;
  private _onWindowKeydown?: (e: KeyboardEvent) => void;

  static styles = css`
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
    .pm-panel {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      padding: 0;
      box-sizing: border-box;
    }
    .project-toolbar {
      height: var(--strip-h, 32px);
      flex: 0 0 var(--strip-h, 32px);
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 0 5px;
      border-bottom: 1px solid var(--border, #e3e6ea);
      box-sizing: border-box;
    }
    .pm-body {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      padding: 7px 6px 0;
      box-sizing: border-box;
    }
    .pt-btn {
      position: relative;
      flex: 0 0 24px;
      width: 24px;
      height: 24px;
      padding: 0;
      display: inline-grid;
      place-items: center;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-2, #5b6471);
      cursor: pointer;
      box-sizing: border-box;
      transition: background 0.12s ease, color 0.12s ease;
    }
    .pt-btn:disabled {
      opacity: 0.42;
      cursor: not-allowed;
    }
    .pt-btn:not(:disabled):hover {
      color: var(--text, #1c2026);
      background: var(--bg-hover, #ebeef2);
    }
    .pt-btn:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: 1px;
    }
    .pt-btn .ic {
      width: 14px;
      height: 14px;
      color: inherit;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .pt-btn.project-danger,
    .pt-btn.project-danger .ic {
      color: var(--danger, #d14343);
    }
    .pt-btn.project-danger:not(:disabled):hover {
      color: var(--danger, #d14343);
      background: color-mix(in srgb, var(--danger, #d14343) 10%, transparent);
    }
    .project-filter {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 30px;
      margin: 2px 2px 6px;
      padding: 0 7px;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 8px;
      background: var(--bg-input, #ffffff);
      color: var(--text-3, #8a93a0);
      box-sizing: border-box;
    }
    .project-filter:focus-within {
      border-color: var(--accent, #0ea5b4);
      box-shadow: 0 0 0 2px var(--accent-ring, rgba(14, 165, 180, 0.26));
    }
    .project-filter .ic {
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
    .project-filter input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: none;
      background: transparent;
      font-family: var(--font-sans);
      font-size: 11.5px;
      color: var(--text, #1c2026);
    }
    .project-filter input::placeholder {
      color: var(--text-3, #8a93a0);
    }
    .project-filter input::-webkit-search-cancel-button {
      display: none;
    }
    .project-list {
      display: flex;
      flex-direction: column;
      gap: 1px;
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding: 0 1px 12px 0;
      scrollbar-width: thin;
      scrollbar-color: color-mix(in srgb, var(--text-3, #8a93a0) 38%, transparent) transparent;
    }
    .project-row {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
      flex: 0 0 30px;
      height: 30px;
      border-radius: 7px;
      transition: background 0.12s ease;
    }
    .project-row:hover,
    .project-row:focus-within {
      background: var(--bg-hover, #ebeef2);
    }
    .project-row.is-selected {
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
    }
    .project-item {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
      height: 100%;
      padding: 0 8px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--text, #1c2026);
      font-family: var(--font-sans);
      font-size: 12px;
      text-align: left;
      white-space: nowrap;
      cursor: pointer;
      box-sizing: border-box;
    }
    .project-item:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: -2px;
    }
    .project-item.is-selected {
      font-weight: 600;
    }
    .project-row-remove {
      width: 0;
      height: 22px;
      flex: 0 0 auto;
      padding: 0;
      margin: 0;
      border: 0;
      border-radius: 5px;
      overflow: hidden;
      opacity: 0;
      pointer-events: none;
      background: transparent;
      color: var(--text-3, #8a93a0);
      display: inline-grid;
      place-items: center;
      cursor: pointer;
      transition: width 0.14s ease, opacity 0.14s ease, margin 0.14s ease, background 0.12s ease, color 0.12s ease;
    }
    .project-row:hover .project-row-remove,
    .project-row:focus-within .project-row-remove {
      width: 24px;
      margin-right: 4px;
      opacity: 1;
      pointer-events: auto;
    }
    .project-row-remove:hover {
      background: color-mix(in srgb, var(--danger, #d14343) 12%, transparent);
      color: var(--danger, #d14343);
    }
    .project-row-remove:focus-visible {
      width: 24px;
      margin-right: 4px;
      opacity: 1;
      pointer-events: auto;
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: -1px;
    }
    .project-row-remove .ic {
      width: 13px;
      height: 13px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .pm-context-menu {
      position: fixed;
      z-index: 9500;
      min-width: 170px;
      padding: 4px;
      border: 1px solid var(--border-strong, #cfd4db);
      border-radius: 8px;
      background: var(--bg-raised, #ffffff);
      box-shadow: var(--shadow-pop, 0 12px 28px rgba(15, 23, 42, 0.16));
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .pm-ctx-item {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      height: 28px;
      padding: 0 9px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text, #1c2026);
      font-family: var(--font-sans);
      font-size: 11.5px;
      text-align: left;
      cursor: pointer;
    }
    .pm-ctx-item:hover {
      background: var(--bg-hover, #ebeef2);
    }
    .pm-ctx-item.is-danger {
      color: var(--danger, #d14343);
    }
    .pm-ctx-item.is-danger:hover {
      background: color-mix(in srgb, var(--danger, #d14343) 10%, transparent);
    }
    .pm-ctx-item .ic {
      width: 13px;
      height: 13px;
      flex-shrink: 0;
    }
    @media (hover: none) {
      .project-row-remove {
        width: 24px;
        margin-right: 4px;
        opacity: 0.72;
        pointer-events: auto;
      }
    }
    .project-item .item-icon {
      width: 15px;
      height: 15px;
      flex: 0 0 15px;
      color: var(--text-2, #5b6471);
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .project-item.is-selected .item-icon {
      color: var(--accent-fg, #087f8c);
    }
    .project-item-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pop-check {
      width: 14px;
      height: 14px;
      margin-left: auto;
      color: var(--accent-fg, #087f8c);
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .project-empty {
      padding: 10px 8px;
      font-size: 11px;
      line-height: 1.45;
      color: var(--text-3, #8a93a0);
      white-space: normal;
    }
    .project-empty strong {
      color: var(--text-2, #5b6471);
      font-weight: 600;
    }
    .hidden-input {
      display: none;
    }

    @media (max-width: 720px) {
      .project-filter {
        height: 34px;
      }
      .project-filter input {
        font-size: 16px;
      }
      .project-item {
        height: 38px;
        flex-basis: 38px;
        font-size: 13px;
      }
      .project-toolbar {
        height: 42px;
        flex-basis: 42px;
        padding: 0 6px;
      }
      .pm-body {
        padding: 7px 6px 0;
      }
      .pt-btn {
        flex-basis: 32px;
        width: 32px;
        height: 30px;
        border-radius: 7px;
      }
      .pt-btn .ic {
        width: 16px;
        height: 16px;
      }
    }
  `;

  constructor() {
    super();
    this.projects = [];
    this.currentKey = '';
    this.mode = 'virtual';
    this.filter = '';
    this.highlightIndex = 0;
    this.contextMenu = null;
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.projects$.subscribe((projects) => (this.projects = projects)),
      projectManager.currentProjectKey$.subscribe((key) => (this.currentKey = key)),
      projectManager.projectMode$.subscribe((mode) => (this.mode = mode))
    );
    this._onWindowClick = () => {
      if (this.contextMenu) this.contextMenu = null;
    };
    this._onWindowKeydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.contextMenu) {
        e.preventDefault();
        this.contextMenu = null;
      }
    };
    window.addEventListener('click', this._onWindowClick);
    window.addEventListener('keydown', this._onWindowKeydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._onWindowClick) window.removeEventListener('click', this._onWindowClick);
    if (this._onWindowKeydown) window.removeEventListener('keydown', this._onWindowKeydown);
  }

  private openFilesView(): void {
    this.dispatchEvent(
      new CustomEvent('explorer-view-request', {
        detail: { view: 'files' },
        bubbles: true,
        composed: true
      })
    );
  }

  private openRowContextMenu(e: MouseEvent, project: ProjectRecord): void {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - 186));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - 90));
    this.contextMenu = { x, y, project };
  }

  private async handleRemoveProject(project: ProjectRecord): Promise<void> {
    this.contextMenu = null;
    const physical = this.isPhysical();
    const confirmed = await requestDialog<boolean>({
      title: physical ? 'Remove folder from list?' : 'Delete project?',
      message: physical
        ? `Remove "${project.name}" from Spectre's project list? Files on disk stay untouched.`
        : `Permanently delete "${project.name}" and all files stored in this browser sandbox?`,
      type: 'confirm',
      confirmLabel: physical ? 'Remove' : 'Delete'
    });
    if (!confirmed) return;
    try {
      if (physical) {
        await projectManager.closeFolder(project.key);
        showToast(`Removed ${project.name} · files on disk stay untouched`, 'success');
      } else {
        await projectManager.deleteProject(project.key);
        showToast(`Deleted ${project.name} · cleared from this browser sandbox`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private isPhysical(): boolean {
    return this.mode === 'physical' || projectManager.isTauri;
  }

  private visibleProjects(): ProjectRecord[] {
    const query = this.filter.trim().toLowerCase();
    if (!query) return this.projects;
    return this.projects.filter((project) => project.name.toLowerCase().includes(query));
  }

  private handleFilterInput(e: Event): void {
    this.filter = (e.target as HTMLInputElement).value;
    this.highlightIndex = 0;
  }

  private handleListKeydown(e: KeyboardEvent): void {
    const items = this.visibleProjects();
    if (items.length === 0) return;
    const isFilterInput = e.target instanceof HTMLInputElement;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      let index = this.highlightIndex;
      if (e.key === 'Home' || (isFilterInput && e.key === 'ArrowDown')) index = 0;
      else if (e.key === 'End' || (isFilterInput && e.key === 'ArrowUp')) index = items.length - 1;
      else if (e.key === 'ArrowDown') index = Math.min(items.length - 1, Math.max(0, index + 1));
      else index = Math.max(0, index - 1);
      this.highlightIndex = index;
      void this.updateComplete.then(() => {
        const buttons = this.renderRoot.querySelectorAll<HTMLButtonElement>('.project-item');
        const target = buttons[index];
        if (target) {
          target.focus();
          target.scrollIntoView({ block: 'nearest' });
        }
      });
      return;
    }
    if (e.key === 'Enter' && isFilterInput) {
      e.preventDefault();
      const index = Math.min(Math.max(0, this.highlightIndex), items.length - 1);
      void this.selectProject(items[index].key);
    }
  }

  private async selectProject(key: string): Promise<void> {
    this.contextMenu = null;
    if (key === this.currentKey) {
      this.openFilesView();
      return;
    }
    const name = this.projects.find((p) => p.key === key)?.name || 'project';
    await projectManager.switchProject(key);
    this.openFilesView();
    showToast(`Switched to ${name}`, 'success');
  }

  private async handleNewProject(): Promise<void> {
    try {
      const result = await requestDialog<PromptSelectResult>({
        title: 'New Project',
        message: 'Enter a project name and choose a starting point:',
        type: 'prompt-select',
        defaultValue: 'My Spectre API',
        confirmLabel: 'Create Project',
        choices: PROJECT_TEMPLATES.map((t) => ({
          value: t.id,
          label: t.label,
          description: t.description,
          icon: t.icon
        }))
      });
      if (!result) return;
      const template = result.choice as ProjectTemplateId;
      const created = await projectManager.createNewProject(
        result.value,
        template === 'blank',
        template
      );
      if (created) {
        this.openFilesView();
        showToast(`Created ${result.value}`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private async handleOpenFolder(): Promise<void> {
    if (this.isPhysical()) {
      const opened = await projectManager.openLocalFolder();
      if (opened) this.openFilesView();
      return;
    }
    this.renderRoot.querySelector<HTMLInputElement>('#pm-folder-input')?.click();
  }

  private async handleFolderUpload(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const files = input.files;
    if (files && files.length > 0) {
      try {
        await projectManager.importProjectFolder(files);
        this.openFilesView();
        showToast('Imported folder', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), 'error');
      }
    }
    input.value = '';
  }

  private handleImportZip(): void {
    this.renderRoot.querySelector<HTMLInputElement>('#pm-zip-input')?.click();
  }

  private async handleZipUpload(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      try {
        await projectManager.importProjectZip(file);
        this.openFilesView();
        showToast('Imported project archive', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err), 'error');
      }
    }
    input.value = '';
  }

  render(): TemplateResult {
    const physical = this.isPhysical();
    const visible = this.visibleProjects();
    const query = this.filter.trim();
    const openTip = physical ? 'Open folder…' : 'Load folder…';
    const openLabel = physical ? 'Open folder' : 'Load folder';

    return html`
      <div class="pm-panel">
        <div class="project-toolbar" role="group" aria-label="Project actions">
          <button
            class="pt-btn"
            title="New project…"
            aria-label="New project"
            @click=${() => void this.handleNewProject()}
          >${shellIcon('plus')}</button>
          <button
            class="pt-btn"
            title=${openTip}
            aria-label=${openLabel}
            @click=${() => void this.handleOpenFolder()}
          >${shellIcon('folder')}</button>
          <button
            class="pt-btn"
            title="Import ZIP…"
            aria-label="Import ZIP"
            @click=${this.handleImportZip}
          >${shellIcon('import')}</button>
        </div>

        <div class="pm-body">
          <div class="project-filter">
            ${shellIcon('search')}
            <input
              class="project-filter-input"
              type="search"
              placeholder="Filter projects…"
              autocomplete="off"
              spellcheck="false"
              aria-label="Filter projects"
              .value=${this.filter}
              @input=${this.handleFilterInput}
            />
          </div>

          <div class="project-list" role="listbox" aria-label="Projects" @keydown=${this.handleListKeydown}>
            ${this.projects.length === 0
              ? html`<div class="project-empty"><strong>No projects yet.</strong><br />Create a new project or open a folder to get started.</div>`
              : visible.length === 0
                ? html`<div class="project-empty">No projects match <strong>${query}</strong></div>`
                : visible.map((p, index) => {
                  const selected = p.key === this.currentKey;
                  const highlighted = index === this.highlightIndex;
                  const removeTip = physical
                    ? 'Remove folder from list (files on disk stay untouched)'
                    : 'Delete project from browser sandbox';
                  return html`
                    <div
                      class="project-row ${selected ? 'is-selected' : ''}"
                      @contextmenu=${(e: MouseEvent) => this.openRowContextMenu(e, p)}
                    >
                      <button
                        class="project-item ${selected ? 'is-selected' : ''}"
                        role="option"
                        aria-selected=${selected}
                        tabindex=${highlighted ? 0 : -1}
                        title=${p.name}
                        @click=${() => void this.selectProject(p.key)}
                      >
                        ${shellIcon('projects', 'item-icon')}
                        <span class="project-item-name">${p.name}</span>
                        ${selected ? shellIcon('check', 'pop-check') : ''}
                      </button>
                      <button
                        type="button"
                        class="project-row-remove"
                        title=${removeTip}
                        aria-label=${physical ? `Remove ${p.name}` : `Delete ${p.name}`}
                        @click=${(e: Event) => {
                          e.stopPropagation();
                          void this.handleRemoveProject(p);
                        }}
                      >${shellIcon(physical ? 'folder-close' : 'trash')}</button>
                    </div>
                  `;
                })}
          </div>
        </div>
      </div>

      ${this.contextMenu
        ? html`
            <div
              class="pm-context-menu"
              role="menu"
              style="left:${this.contextMenu.x}px;top:${this.contextMenu.y}px"
              @click=${(e: Event) => e.stopPropagation()}
            >
              <button
                type="button"
                class="pm-ctx-item"
                role="menuitem"
                @click=${() => void this.selectProject(this.contextMenu!.project.key)}
              >
                ${shellIcon('folder')}
                <span>Open project</span>
              </button>
              <button
                type="button"
                class="pm-ctx-item is-danger"
                role="menuitem"
                @click=${() => void this.handleRemoveProject(this.contextMenu!.project)}
              >
                ${shellIcon(physical ? 'folder-close' : 'trash')}
                <span>${physical ? 'Remove from list…' : 'Delete project…'}</span>
              </button>
            </div>
          `
        : ''}

      <input
        id="pm-zip-input"
        class="hidden-input"
        type="file"
        accept=".zip"
        @change=${this.handleZipUpload}
      />
      <input
        id="pm-folder-input"
        class="hidden-input"
        type="file"
        webkitdirectory
        directory
        multiple
        @change=${this.handleFolderUpload}
      />
    `;
  }
}

customElements.define('project-manager-view', ProjectManagerView);
