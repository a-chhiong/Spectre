import { LitElement, html, css } from 'lit';
import { projectManager } from '../services/project-manager';
import type { DialogOptions } from './app-dialog';
import { PROJECT_TEMPLATES, type ProjectTemplateId } from '../utils/project-templates';
import { commandService } from '../services/commands';

export class MenuDropdown extends LitElement {
  static properties = {
    currentKey: { type: String },
  };

  currentKey: string;

  static styles = css`
    :host {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      width: 220px;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-md);
      box-shadow: var(--glass-shadow);
      padding: 6px 0;
      display: flex;
      flex-direction: column;
      z-index: 200;
    }

    .dropdown-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 16px;
      background: none;
      border: none;
      color: var(--text-primary);
      text-align: left;
      font-size: 0.9rem;
      font-family: var(--font-sans);
      cursor: pointer;
      transition: background-color var(--transition-normal);
      width: 100%;
      box-sizing: border-box;
    }

    .dropdown-item:hover:not(:disabled) {
      background-color: var(--bg-tertiary);
      color: var(--accent-color);
    }

    .dropdown-item:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .shortcut {
      margin-left: auto;
      font-size: 0.75rem;
      color: var(--text-secondary);
    }

    .dropdown-divider {
      height: 1px;
      background-color: var(--border-color);
      margin: 4px 0;
    }

    .dropdown-submenu-trigger {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
    }

    .dropdown-submenu-trigger > svg:last-child {
      margin-left: auto;
    }

    .submenu {
      position: absolute;
      right: 100%;
      top: 0;
      width: 180px;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-md);
      box-shadow: var(--glass-shadow);
      padding: 6px 0;
      display: flex;
      flex-direction: column;
    }

    .hidden-input {
      display: none;
    }

    svg {
      width: 18px;
      height: 18px;
    }
  `;

  constructor() {
    super();
    this.currentKey = '';
  }

  // ZIP triggers
  triggerZipUpload(): void {
    this.shadowRoot?.getElementById('zip-input')?.click();
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
  }

  async handleZipUpload(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      try {
        await projectManager.importProjectZip(file);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        alert('Failed to import ZIP file: ' + message);
      }
    }
    input.value = ''; // Reset input
  }

  // Folder triggers
  triggerFolderUpload(): void {
    this.shadowRoot?.getElementById('folder-input')?.click();
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
  }

  async handleFolderUpload(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const files = input.files;
    if (files && files.length > 0) {
      try {
        await projectManager.importProjectFolder(files);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        alert('Failed to import Folder: ' + message);
      }
    }
    input.value = ''; // Reset input
  }

  // Helper method to request a dialog prompt from the global root window layer
  _requestDialog<T = unknown>(options: DialogOptions): Promise<T> {
    return new Promise((resolve) => {
      const event = new CustomEvent('show-global-dialog', {
        bubbles: true,
        composed: true,
        detail: { options, resolve }
      });
      this.dispatchEvent(event);
    });
  }

  async handleNewProject(): Promise<void> {
    // 1. Prompt for Project Name via event bridge
    const name = await this._requestDialog<string | null>({
      title: 'New Project',
      message: 'Enter project name:',
      defaultValue: 'My Spectre API',
      type: 'prompt'
    });

    // If the user presses Cancel or submits empty string, abort early
    if (!name) {
      this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
      return;
    }

    // 2. Template picker
    const template = await this._requestDialog<ProjectTemplateId | null>({
      title: 'Project Template',
      message: 'Choose a starting point for your project:',
      type: 'select',
      choices: PROJECT_TEMPLATES.map((t) => ({
        value: t.id,
        label: t.label,
        description: t.description
      }))
    });

    if (template) {
      void projectManager.createNewProject(name, template === 'blank', template);
    }

    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
  }

  async handleSaveProject(): Promise<void> {
    const key = this.currentKey;
    
    await this._requestDialog({
      title: 'Project Saved',
      message: `Project successfully saved locally.\n\nYour Project Key is:\n${key}`,
      type: 'alert'
    });

    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
  }

  async handleDeleteProject(): Promise<void> {
    const confirmed = await this._requestDialog<boolean>({
      title: 'Delete Project',
      message: 'Are you sure you want to delete this project and all its files permanently?\n\nWARNING: This action is PERMANENT and CANNOT be undone. All files will be lost.',
      type: 'confirm'
    });

    if (confirmed) {
      try {
        const keyToDelete = this.currentKey;
        await projectManager.deleteProject(keyToDelete);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await this._requestDialog({
          title: 'Deletion Failed',
          message: 'Failed to delete project: ' + message,
          type: 'alert'
        });
      }
    }
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
  }

  handleExportZip(): void {
    void projectManager.exportProjectZip();
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
  }

  handleFocusMode(): void {
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
    void commandService.execute('view.toggleFocus');
  }

  async handleOpenFolder(): Promise<void> {
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
    await projectManager.openLocalFolder();
  }

  async handleOpenSampleProject(): Promise<void> {
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
    await projectManager.createSampleProjectInTauri();
  }

  async handleSaveNow(): Promise<void> {
    await projectManager.saveActiveFileNow();
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
  }

  async handleCloseFolder(): Promise<void> {
    const keyToClose = this.currentKey;
    if (keyToClose) {
      await projectManager.closeFolder(keyToClose);
    }
    this.dispatchEvent(new CustomEvent('close-menu', { bubbles: true, composed: true }));
  }

  render() {
    if (projectManager.isTauri) {
      const hasFolder = Boolean(this.currentKey);
      return html`
        <button class="dropdown-item" @click=${this.handleOpenFolder}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
          <span>Open Folder...</span>
          <span class="shortcut">⌘O</span>
        </button>

        <button class="dropdown-item" @click=${this.handleOpenSampleProject}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="9" y1="15" x2="15" y2="15"></line></svg>
          <span>Open Sample Project</span>
        </button>

        <button class="dropdown-item" @click=${this.handleNewProject}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          <span>New Project...</span>
        </button>

        <button class="dropdown-item" ?disabled=${!hasFolder} @click=${this.handleSaveNow}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
          <span>Save</span>
          <span class="shortcut">⌘S</span>
        </button>

        <div class="dropdown-divider"></div>

        <button class="dropdown-item" @click=${this.handleFocusMode}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path></svg>
          <span>Focus Mode</span>
          <span class="shortcut">⌘⇧M</span>
        </button>

        <button class="dropdown-item" ?disabled=${!hasFolder} @click=${this.handleExportZip}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          <span>Export ZIP</span>
        </button>

        <button class="dropdown-item" @click=${this.triggerZipUpload}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
          <span>Import ZIP</span>
        </button>

        <button class="dropdown-item" ?disabled=${!hasFolder} @click=${this.handleCloseFolder}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          <span>Close Folder</span>
        </button>
        <input id="zip-input" type="file" class="hidden-input" accept=".zip" @change=${this.handleZipUpload} />
      `;
    }

    return html`
      <button class="dropdown-item" @click=${this.triggerFolderUpload}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
        <span>Load Folder</span>
      </button>

      <button class="dropdown-item" @click=${this.triggerZipUpload}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
        <span>Import ZIP</span>
      </button>

      <button class="dropdown-item" @click=${this.handleExportZip}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
        <span>Export ZIP</span>
      </button>

      <div class="dropdown-divider"></div>

      <button class="dropdown-item" @click=${this.handleNewProject}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
        <span>New Project</span>
      </button>

      <button class="dropdown-item" @click=${this.handleFocusMode}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path></svg>
        <span>Focus Mode</span>
        <span class="shortcut">⌘⇧M</span>
      </button>

      <button class="dropdown-item" style="color: var(--color-error);" @click=${this.handleDeleteProject}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
        <span>Delete Project</span>
      </button>

      <!-- Hidden standard file inputs for import parsing -->
      <input 
        id="zip-input" 
        type="file" 
        class="hidden-input" 
        accept=".zip" 
        @change=${this.handleZipUpload}
      />
      <input 
        id="folder-input" 
        type="file" 
        class="hidden-input" 
        webkitdirectory 
        directory 
        multiple 
        @change=${this.handleFolderUpload}
      />
    `;
  }
}

customElements.define('menu-dropdown', MenuDropdown);
