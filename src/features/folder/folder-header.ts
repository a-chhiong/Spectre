import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../services/project-manager';
import { requestDialog } from '../../utils/dialog';
import { showToast } from '../../utils/toast';
import { PROJECT_TEMPLATES, type ProjectTemplateId } from '../../utils/project-templates';
import { shellIcon } from '../../utils/shell-icons';
import type { ProjectRecord, StorageMode } from '../../types/workspace';

export class FolderHeader extends LitElement {
  static properties = {
    projects: { type: Array },
    currentKey: { type: String },
    locked: { type: Boolean },
    mode: { type: String },
    activeView: { type: String },
    open: { type: Boolean },
    filter: { type: String },
    highlightIndex: { type: Number },
    confirmOpen: { type: Boolean },
    pendingRemoveName: { type: String }
  };

  declare projects: ProjectRecord[];
  declare currentKey: string;
  declare locked: boolean;
  declare mode: StorageMode;
  declare activeView: string;
  declare open: boolean;
  declare filter: string;
  declare highlightIndex: number;
  declare confirmOpen: boolean;
  declare pendingRemoveName: string;

  private subs: Subscription[] = [];
  private _pendingRemoveKey = '';
  private _clickOutside?: (e: Event) => void;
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
    .project-menu-wrap {
      position: relative;
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      align-items: center;
    }
    .project-btn {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 5px;
      flex: 1 1 auto;
      height: 24px;
      min-width: 0;
      max-width: 100%;
      padding: 0 4px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text, #1c2026);
      font-family: var(--font-sans);
      cursor: pointer;
      box-sizing: border-box;
    }
    .project-btn:hover,
    .project-btn[aria-expanded='true'] {
      background: var(--bg-hover, #ebeef2);
    }
    .project-btn:focus-visible,
    .icon-btn:focus-visible,
    .pt-btn:focus-visible,
    .pop-item:focus-visible,
    .project-filter:focus-within {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: 1px;
    }
    .project-glyph {
      width: 18px;
      height: 18px;
      color: var(--text-2, #5b6471);
      display: grid;
      place-items: center;
      flex: 0 0 18px;
      transition: color 0.12s ease;
    }
    .project-glyph .ic {
      width: 14px;
      height: 14px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .project-btn:hover .project-glyph,
    .project-btn[aria-expanded='true'] .project-glyph {
      color: var(--text, #1c2026);
    }
    .project-name {
      flex: 1 1 auto;
      min-width: 0;
      font-size: 11.5px;
      font-weight: 650;
      letter-spacing: -0.005em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: left;
    }
    .chev {
      width: 12px;
      height: 12px;
      flex: 0 0 12px;
      color: var(--text-3, #8a93a0);
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .strip-actions {
      display: flex;
      align-items: center;
      gap: 1px;
      flex: 0 0 auto;
    }
    .icon-btn {
      width: 24px;
      height: 24px;
      flex: 0 0 auto;
      padding: 0;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-2, #5b6471);
      display: inline-grid;
      place-items: center;
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }
    .icon-btn .ic {
      width: 15px;
      height: 15px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .icon-btn:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .icon-btn:active {
      transform: translateY(0.5px);
    }
    .icon-btn.is-locked {
      color: var(--accent-fg, #087f8c);
    }

    /* Projects popover */
    .project-pop {
      position: absolute;
      left: 0;
      top: calc(100% + 5px);
      width: 248px;
      padding: 5px;
      border: 1px solid var(--border-strong, #cfd4db);
      border-radius: 11px;
      background: var(--bg-raised, #ffffff);
      box-shadow: var(--shadow-pop, 0 14px 36px rgba(18, 22, 28, 0.14));
      z-index: 300;
      box-sizing: border-box;
      animation: pop-in 0.13s cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes pop-in {
      from { opacity: 0; transform: translateY(-4px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .pop-label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 8px 4px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.085em;
      text-transform: uppercase;
      color: var(--text-3, #8a93a0);
    }
    .pop-count {
      font-family: var(--font-mono);
      font-size: 9px;
      font-weight: 600;
      letter-spacing: 0;
      color: var(--text-3, #8a93a0);
    }
    .project-toolbar {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 0 2px 4px;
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
    .pt-btn:not(:disabled):hover,
    .pt-btn[aria-expanded='true'] {
      color: var(--text, #1c2026);
      border-color: var(--border-strong, #cfd4db);
      background: var(--bg-hover, #ebeef2);
    }
    .pt-btn .ic {
      width: 14px;
      height: 14px;
      color: var(--text-3, #8a93a0);
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .pt-btn:not(:disabled):hover .ic {
      color: var(--text-2, #5b6471);
    }
    .pt-btn.project-danger {
      color: var(--danger, #d14343);
    }
    .pt-btn.project-danger .ic {
      color: var(--danger, #d14343);
    }
    .pt-btn.project-danger:not(:disabled):hover {
      color: var(--danger, #d14343);
      border-color: color-mix(in srgb, var(--danger, #d14343) 26%, var(--border, #e3e6ea));
      background: color-mix(in srgb, var(--danger, #d14343) 10%, transparent);
    }
    .pt-btn[data-tip]::after {
      content: attr(data-tip);
      position: absolute;
      left: 50%;
      bottom: calc(100% + 6px);
      transform: translate(-50%, 2px);
      padding: 4px 7px;
      border-radius: 6px;
      background: #17191d;
      color: #f2f4f6;
      font-size: 10px;
      font-weight: 500;
      line-height: 1.2;
      letter-spacing: 0;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.12s ease, transform 0.12s ease, visibility 0.12s;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.22);
      z-index: 440;
    }
    .pt-btn[data-tip]:hover::after,
    .pt-btn[data-tip]:focus-visible::after {
      opacity: 1;
      visibility: visible;
      transform: translate(-50%, 0);
    }
    .pop-sep {
      height: 1px;
      background: var(--border, #e3e6ea);
      margin: 5px 4px;
    }
    .project-filter {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 28px;
      margin: 0 2px 4px;
      padding: 0 7px;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 7px;
      background: var(--bg-canvas-muted, #f5f6f8);
      color: var(--text-3, #8a93a0);
      box-sizing: border-box;
    }
    .project-filter:focus-within {
      border-color: var(--accent, #0ea5b4);
      box-shadow: 0 0 0 2px var(--accent-ring, rgba(14, 165, 180, 0.26));
      outline: none;
    }
    .project-filter .ic {
      width: 13px;
      height: 13px;
      flex: 0 0 13px;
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
      max-height: 214px;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: color-mix(in srgb, var(--text-3, #8a93a0) 38%, transparent) transparent;
      padding-right: 1px;
    }
    .project-list::-webkit-scrollbar {
      width: 6px;
    }
    .project-list::-webkit-scrollbar-thumb {
      border: 0;
    }
    .pop-item {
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
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      box-sizing: border-box;
    }
    .pop-item:hover,
    .pop-item:focus-visible {
      background: var(--bg-hover, #ebeef2);
      outline: none;
    }
    .pop-item.is-selected {
      font-weight: 600;
    }
    .pop-item .item-icon {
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
    .pop-item.is-selected .item-icon {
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

    /* Mode-aware confirmation dialog */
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
      letter-spacing: -0.01em;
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
    .pm-btn.primary:hover {
      color: var(--accent-fg, #087f8c);
      border-color: color-mix(in srgb, var(--accent, #0ea5b4) 52%, var(--border, #e3e6ea));
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
    }
    .pm-btn.danger {
      color: #fff;
      border-color: transparent;
      background: var(--danger, #d14343);
    }
    .pm-btn.danger:hover {
      color: #fff;
      border-color: transparent;
      background: color-mix(in srgb, var(--danger, #d14343) 88%, #000);
    }

    @media (max-width: 720px) {
      .explorer-strip {
        height: 42px;
        flex-basis: 42px;
        padding: 0 6px;
        gap: 5px;
      }
      .project-btn {
        height: 32px;
        padding: 0 5px;
        gap: 6px;
      }
      .project-glyph {
        width: 20px;
        height: 20px;
        flex-basis: 20px;
      }
      .project-glyph .ic {
        width: 15px;
        height: 15px;
      }
      .project-name {
        font-size: 13px;
      }
      .strip-actions {
        gap: 2px;
      }
      .icon-btn {
        width: 32px;
        height: 32px;
        border-radius: 8px;
      }
      .icon-btn .ic {
        width: 17px;
        height: 17px;
      }
      .project-pop {
        max-height: calc(100dvh - 120px);
        overflow-y: auto;
      }
      .project-filter {
        height: 34px;
        margin: 0 2px 6px;
      }
      .project-filter input {
        font-size: 16px;
      }
      .pop-item {
        height: 38px;
        flex-basis: 38px;
      }
      .pt-btn[data-tip]::after {
        display: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .project-pop {
        animation: none;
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
    this.open = false;
    this.filter = '';
    this.highlightIndex = 0;
    this.confirmOpen = false;
    this.pendingRemoveName = '';
    this._pendingRemoveKey = '';
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.projects$.subscribe((projects) => (this.projects = projects)),
      projectManager.currentProjectKey$.subscribe((key) => (this.currentKey = key)),
      projectManager.projectMode$.subscribe((mode) => (this.mode = mode)),
      projectManager.locked$.subscribe((locked) => (this.locked = locked))
    );

    this._clickOutside = (e: Event) => {
      if (!this.open || this.confirmOpen) return;
      const inside = e.composedPath().some(
        (el) => el instanceof Element && el.classList.contains('project-menu-wrap')
      );
      if (!inside) this.open = false;
    };
    window.addEventListener('click', this._clickOutside);

    this._keydown = (e: KeyboardEvent) => {
      if (this.confirmOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.closeConfirm(true);
          return;
        }
        if (e.key === 'Tab') {
          const focusables = Array.from(
            this.shadowRoot?.querySelectorAll<HTMLElement>('.confirm-card button') || []
          ).filter((el) => !(el as HTMLButtonElement).disabled);
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          const active = this.shadowRoot?.activeElement as HTMLElement | null;
          if (e.shiftKey && active === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && active === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (this.open && e.key === 'Escape') {
        e.preventDefault();
        this.closeMenu(true);
      }
    };
    window.addEventListener('keydown', this._keydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._clickOutside) window.removeEventListener('click', this._clickOutside);
    if (this._keydown) window.removeEventListener('keydown', this._keydown);
  }

  private isPhysical(): boolean {
    return this.mode === 'physical' || projectManager.isTauri;
  }

  private currentProject(): ProjectRecord | undefined {
    return this.projects.find((p) => p.key === this.currentKey);
  }

  private visibleProjects(): ProjectRecord[] {
    const query = this.filter.trim().toLowerCase();
    if (!query) return this.projects;
    return this.projects.filter((project) => project.name.toLowerCase().includes(query));
  }

  private openMenu(): void {
    this.open = true;
    this.filter = '';
    this.highlightIndex = 0;
    void this.updateComplete.then(() => {
      requestAnimationFrame(() => {
        const selected = this.shadowRoot?.querySelector<HTMLElement>('.project-item.is-selected');
        selected?.scrollIntoView({ block: 'nearest' });
        this.shadowRoot?.querySelector<HTMLInputElement>('.project-filter input')?.focus({ preventScroll: true });
      });
    });
  }

  private closeMenu(returnFocus = false): void {
    this.open = false;
    this.filter = '';
    this.highlightIndex = 0;
    if (returnFocus) {
      void this.updateComplete.then(() => {
        this.shadowRoot?.querySelector<HTMLElement>('.project-btn')?.focus();
      });
    }
  }

  private toggleMenu(): void {
    if (this.open) this.closeMenu();
    else this.openMenu();
  }

  private handleFilterInput(e: Event): void {
    this.filter = (e.target as HTMLInputElement).value;
    this.highlightIndex = 0;
  }

  private handlePopoverKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.closeMenu(true);
      return;
    }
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
        const buttons = this.shadowRoot?.querySelectorAll<HTMLButtonElement>('.project-item');
        const target = buttons?.[index];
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
    if (key === this.currentKey) {
      this.closeMenu(true);
      return;
    }
    const name = this.projects.find((p) => p.key === key)?.name || 'project';
    this.closeMenu();
    await projectManager.switchProject(key);
    showToast(`Switched to ${name}`, 'success');
  }

  private async handleNewProject(): Promise<void> {
    this.closeMenu();
    try {
      const name = await requestDialog<string>({
        title: 'New Project',
        message: 'Enter project name:',
        defaultValue: 'My Spectre API',
        type: 'prompt'
      });
      if (!name) return;

      const template = await requestDialog<ProjectTemplateId>({
        title: 'Project Template',
        message: 'Choose a starting point for your project:',
        type: 'select',
        choices: PROJECT_TEMPLATES.map((t) => ({
          value: t.id,
          label: t.label,
          description: t.description
        }))
      });
      if (!template) return;

      await projectManager.createNewProject(name, template === 'blank', template);
      showToast(`Created ${name}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private async handleOpenFolder(): Promise<void> {
    this.closeMenu();
    if (this.isPhysical()) {
      await projectManager.openLocalFolder();
      return;
    }
    this.shadowRoot?.querySelector<HTMLInputElement>('#folder-input')?.click();
  }

  private handleImportZip(): void {
    this.closeMenu();
    this.shadowRoot?.querySelector<HTMLInputElement>('#zip-input')?.click();
  }

  private async handleExportZip(): Promise<void> {
    this.closeMenu();
    try {
      await projectManager.exportProjectZip();
      showToast('Project archive exported', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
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

  private openRemoveConfirm(): void {
    const project = this.currentProject();
    if (!project) return;
    this.closeMenu();
    this._pendingRemoveKey = project.key;
    this.pendingRemoveName = project.name;
    this.confirmOpen = true;
    void this.updateComplete.then(() => {
      requestAnimationFrame(() => {
        this.shadowRoot?.querySelector<HTMLElement>('#pmConfirmCancel')?.focus();
      });
    });
  }

  private closeConfirm(restoreFocus = true): void {
    this.confirmOpen = false;
    this.pendingRemoveName = '';
    this._pendingRemoveKey = '';
    if (restoreFocus) {
      void this.updateComplete.then(() => {
        this.shadowRoot?.querySelector<HTMLElement>('.project-btn')?.focus();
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
      this.shadowRoot?.querySelector<HTMLElement>('.project-btn')?.focus();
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
        <div class="confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="pmConfirmTitle">
          <h3 id="pmConfirmTitle">${physical ? 'Close folder?' : 'Delete project?'}</h3>
          <div class="confirm-name">${this.pendingRemoveName}</div>
          <p class="confirm-copy">
            ${physical
              ? 'This removes the folder from Spectre’s project list. Files on disk are not deleted.'
              : 'This permanently deletes the project and all files stored in this browser sandbox. This cannot be undone.'}
          </p>
          <div class="confirm-actions">
            <button
              class="pm-btn pm-btn-ghost"
              id="pmConfirmCancel"
              @click=${() => this.closeConfirm(true)}
            >Cancel</button>
            <button
              class="pm-btn ${physical ? 'primary' : 'danger'}"
              id="pmConfirmOk"
              @click=${() => void this.handleConfirmRemove()}
            >${physical ? 'Close folder' : 'Delete project'}</button>
          </div>
        </div>
      </div>
    `;
  }

  render(): TemplateResult {
    const project = this.currentProject();
    const physical = this.isPhysical();
    const visible = this.visibleProjects();
    const query = this.filter.trim();
    const countLabel = query ? `${visible.length} of ${this.projects.length}` : String(this.projects.length);
    const showFileCrud = this.activeView === 'files' && !this.locked;
    const projectName = project ? project.name : physical ? 'No folder' : 'Sandbox';
    const triggerTitle = project ? `Project actions · ${project.name}` : 'Project actions';

    const openTip = physical ? 'Open folder…' : 'Load folder…';
    const openLabel = physical ? 'Open folder' : 'Load folder';
    const removeTip = physical
      ? 'Close folder — files on disk stay untouched'
      : 'Delete project… — clears data in this browser sandbox';
    const removeLabel = physical ? 'Close folder' : 'Delete project';

    return html`
      <div class="explorer-strip">
        <div class="project-menu-wrap">
          <button
            class="project-btn"
            aria-haspopup="dialog"
            aria-expanded=${this.open}
            title=${triggerTitle}
            @click=${(e: Event) => {
              e.stopPropagation();
              this.toggleMenu();
            }}
          >
            <span class="project-glyph">${shellIcon('folder')}</span>
            <span class="project-name" title=${projectName}>${projectName}</span>
            ${shellIcon('chev-down', 'chev')}
          </button>

          ${this.open
            ? html`
                <div
                  class="project-pop"
                  role="dialog"
                  aria-label="Projects"
                  @keydown=${this.handlePopoverKeydown}
                >
                  <div class="pop-label">
                    <span>Projects</span>
                    <span class="pop-count">${countLabel}</span>
                  </div>
                  <div class="project-toolbar" role="group" aria-label="Project actions">
                    <button
                      class="pt-btn"
                      data-tip="New project…"
                      aria-label="New project"
                      @click=${() => this.handleNewProject()}
                    >${shellIcon('plus')}</button>
                    <button
                      class="pt-btn"
                      data-tip=${openTip}
                      aria-label=${openLabel}
                      @click=${() => void this.handleOpenFolder()}
                    >${shellIcon('folder')}</button>
                    <button
                      class="pt-btn"
                      data-tip="Import ZIP…"
                      aria-label="Import ZIP"
                      @click=${this.handleImportZip}
                    >${shellIcon('import')}</button>
                    <button
                      class="pt-btn"
                      data-tip="Export current project as ZIP"
                      aria-label="Export current project as ZIP"
                      ?disabled=${!this.currentKey}
                      @click=${() => void this.handleExportZip()}
                    >${shellIcon('export')}</button>
                    <button
                      class="pt-btn ${physical ? '' : 'project-danger'}"
                      data-tip=${removeTip}
                      aria-label=${removeLabel}
                      ?disabled=${!this.currentKey}
                      @click=${() => this.openRemoveConfirm()}
                    >${shellIcon(physical ? 'folder-close' : 'trash')}</button>
                  </div>
                  <div class="pop-sep"></div>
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
                  <div class="project-list" role="listbox" aria-label="Projects">
                    ${visible.length === 0
                      ? html`<div class="project-empty">No projects match <strong>${query}</strong></div>`
                      : visible.map((p, index) => {
                          const selected = p.key === this.currentKey;
                          const highlighted = index === this.highlightIndex;
                          return html`
                            <button
                              class="pop-item project-item ${selected ? 'is-selected' : ''}"
                              role="option"
                              aria-selected=${selected}
                              tabindex=${highlighted ? 0 : -1}
                              title=${p.name}
                              @click=${() => void this.selectProject(p.key)}
                            >
                              ${shellIcon('folder', 'item-icon')}
                              <span class="project-item-name">${p.name}</span>
                              ${selected ? shellIcon('check', 'pop-check') : ''}
                            </button>
                          `;
                        })}
                  </div>
                </div>
              `
            : ''}
        </div>

        <div class="strip-actions">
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

      <input
        id="zip-input"
        class="hidden-input"
        type="file"
        accept=".zip"
        @change=${this.handleZipUpload}
      />
      <input
        id="folder-input"
        class="hidden-input"
        type="file"
        webkitdirectory
        directory
        multiple
        @change=${this.handleFolderUpload}
      />

      ${this.confirmOpen ? this.renderConfirm() : ''}
    `;
  }
}

customElements.define('folder-header', FolderHeader);
