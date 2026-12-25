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
    highlightIndex: { type: Number }
  };

  declare projects: ProjectRecord[];
  declare currentKey: string;
  declare mode: StorageMode;
  declare filter: string;
  declare highlightIndex: number;

  private subs: Subscription[] = [];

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
      gap: 4px;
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
      flex: 0 0 28px;
      width: 28px;
      height: 26px;
      padding: 0;
      display: inline-grid;
      place-items: center;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 6px;
      background: var(--bg-canvas-muted, #f5f6f8);
      color: var(--text-2, #5b6471);
      cursor: pointer;
      box-sizing: border-box;
    }
    .pt-btn:disabled {
      opacity: 0.35;
      cursor: default;
    }
    .pt-btn:not(:disabled):hover {
      color: var(--text, #1c2026);
      border-color: var(--border-strong, #cfd4db);
      background: var(--bg-hover, #ebeef2);
    }
    .pt-btn:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: 1px;
    }
    .pt-btn .ic {
      width: 14px;
      height: 14px;
      color: var(--text-2, #5b6471);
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
      border-color: color-mix(in srgb, var(--danger, #d14343) 26%, var(--border, #e3e6ea));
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
    .project-item {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      height: 30px;
      flex: 0 0 30px;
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
    .project-item:hover,
    .project-item:focus-visible {
      background: var(--bg-hover, #ebeef2);
      outline: none;
    }
    .project-item.is-selected {
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      font-weight: 600;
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
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.projects$.subscribe((projects) => (this.projects = projects)),
      projectManager.currentProjectKey$.subscribe((key) => (this.currentKey = key)),
      projectManager.projectMode$.subscribe((mode) => (this.mode = mode))
    );
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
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
    if (key === this.currentKey) return;
    const name = this.projects.find((p) => p.key === key)?.name || 'project';
    await projectManager.switchProject(key);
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
      if (created) showToast(`Created ${result.value}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private async handleOpenFolder(): Promise<void> {
    if (this.isPhysical()) {
      await projectManager.openLocalFolder();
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
                  return html`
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
                  `;
                })}
          </div>
        </div>
      </div>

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
