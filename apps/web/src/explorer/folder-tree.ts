import { LitElement, html, css, type TemplateResult } from 'lit';
import { quietScrollbarStyles } from '../../../../packages/ui/styles/scrollbars';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import { renderEntryIcon } from '../../../../packages/ui/file-icons';
import type { EntryType, WorkspaceFile } from '../../../../packages/core/types/workspace';

export interface FolderTreeDialogOptions {
  title: string;
  message: string;
  type?: 'prompt' | 'alert' | 'confirm' | string;
  defaultValue?: string;
}

interface TreeNode {
  name: string;
  type: EntryType;
  path: string;
  children: Record<string, TreeNode>;
}

interface ShowGlobalDialogDetail {
  options: FolderTreeDialogOptions;
  resolve: (value: unknown) => void;
}

function getStarterContent(filename: string): string {
  const lower = filename.toLowerCase();
  const baseName = (filename.split('/').pop() || '').replace(/\.[^/.]+$/, '') || 'untitled';

  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    return `# ${baseName}\n\nAdd documentation here.\n`;
  }
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) {
    return `# Schema definition\ntype: object\nproperties:\n  name:\n    type: string\n`;
  }
  if (lower.endsWith('.json')) {
    return `{\n  "name": ${JSON.stringify(baseName)}\n}\n`;
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>${baseName}</title>\n</head>\n<body>\n  <h1>${baseName}</h1>\n</body>\n</html>\n`;
  }
  if (lower.endsWith('.xml')) {
    return `<?xml version="1.0" encoding="UTF-8"?>\n<root>\n</root>\n`;
  }
  if (lower.endsWith('.dbml')) {
    return `Table users {\n  id integer [primary key]\n  username varchar\n  created_at timestamp\n}\n`;
  }
  if (
    lower.endsWith('.puml') ||
    lower.endsWith('.plantuml') ||
    lower.endsWith('.wsd') ||
    lower.endsWith('.pu') ||
    lower.endsWith('.iuml')
  ) {
    return `@startuml\n\n@enduml\n`;
  }
  if (lower.endsWith('.mmd') || lower.endsWith('.mermaid')) {
    return `graph TD\n  A[Start] --> B[End]\n`;
  }
  return '';
}

export class FolderTree extends LitElement {
  static properties = {
    files: { type: Array },
    activeFile: { type: Object },
    collapsedPaths: { type: Object },
    locked: { type: Boolean },
    dirtyPaths: { type: Array },
    suspended: { type: Boolean }
  };

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      min-width: 0;
      background-color: var(--bg-chrome, #f7f8fa);
      user-select: none;
      font-family: var(--font-sans);
    }

    .tree-content {
      flex: 1;
      overflow-y: auto;
      padding: 7px 6px 12px;
    }
    .tree-content::-webkit-scrollbar {
      width: 10px;
      height: 10px;
      background: transparent;
    }
    .tree-content::-webkit-scrollbar-track {
      background: transparent;
    }
    .tree-content::-webkit-scrollbar-button {
      display: none;
      width: 0;
      height: 0;
    }
    .tree-content::-webkit-scrollbar-corner {
      background: transparent;
    }
    .tree-content::-webkit-scrollbar-thumb {
      background-color: color-mix(in srgb, var(--text-secondary, #5b6471) 30%, transparent);
      border: 2px solid transparent;
      border-radius: 999px;
      background-clip: padding-box;
    }
    .tree-content:hover::-webkit-scrollbar-thumb,
    .tree-content:focus-within::-webkit-scrollbar-thumb,
    .tree-content.is-scrolling::-webkit-scrollbar-thumb {
      background-color: color-mix(in srgb, var(--text-secondary, #5b6471) 62%, transparent);
      background-clip: padding-box;
    }
    @supports (-moz-appearance: none) {
      .tree-content {
        scrollbar-width: thin;
        scrollbar-color: color-mix(in srgb, var(--text-secondary, #5b6471) 30%, transparent) transparent;
      }
      .tree-content:hover,
      .tree-content:focus-within,
      .tree-content.is-scrolling {
        scrollbar-color: color-mix(in srgb, var(--text-secondary, #5b6471) 62%, transparent) transparent;
      }
    }

    .node {
      display: flex;
      flex-direction: column;
    }

    .row {
      display: flex;
      align-items: center;
      gap: 5px;
      width: 100%;
      height: 27px;
      flex: 0 0 27px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text-2, #5b6471);
      font-size: 12px;
      font-family: var(--font-sans);
      text-align: left;
      position: relative;
      white-space: nowrap;
      cursor: pointer;
      box-sizing: border-box;
      transition: background-color 0.12s ease, color 0.12s ease;
    }

    .row:hover {
      background-color: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }

    .row.folder-row {
      font-weight: 550;
    }

    .row.active {
      background-color: var(--accent-soft, rgba(14, 165, 180, 0.1));
      color: var(--text, #1c2026);
      font-weight: 600;
    }
    .row.active::before {
      content: '';
      position: absolute;
      left: -6px;
      top: 5px;
      bottom: 5px;
      width: 2px;
      border-radius: 0 2px 2px 0;
      background: var(--accent, #0ea5b4);
    }

    .row-actions {
      display: none;
      align-items: center;
      gap: 2px;
      margin-left: 4px;
      flex: 0 0 auto;
    }
    .row:hover .row-actions {
      display: flex;
    }

    .row-btn {
      background: none;
      border: none;
      color: var(--text-3, #8a93a0);
      cursor: pointer;
      padding: 2px;
      border-radius: 4px;
      display: flex;
      align-items: center;
    }
    .row-btn:hover {
      color: var(--text, #1c2026);
      background-color: var(--bg-hover, #ebeef2);
    }
    .row-btn svg {
      width: 13px;
      height: 13px;
    }

    .arrow-icon {
      width: 12px;
      height: 12px;
      flex: 0 0 12px;
      color: var(--text-3, #8a93a0);
      transition: transform 0.12s ease;
    }
    .arrow-icon.open {
      transform: rotate(90deg);
    }
    .file-spacer {
      width: 12px;
      flex: 0 0 12px;
    }

    .entry-icon {
      display: flex;
      align-items: center;
      flex: 0 0 16px;
    }
    .entry-icon .file-icon,
    .entry-icon svg {
      width: 16px;
      height: 16px;
      flex-shrink: 0;
      display: block;
    }

    .label {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .dirty-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--amber, #f59e0b);
      flex: 0 0 auto;
      margin-left: auto;
    }

    .empty-tree {
      padding: 16px 10px;
      font-size: 11.5px;
      color: var(--text-3, #8a93a0);
      text-align: center;
      line-height: 1.55;
    }

    @media (max-width: 720px) {
      .tree-content {
        padding: 8px 8px 14px;
      }
      .row {
        height: 38px;
        flex-basis: 38px;
        border-radius: 8px;
        font-size: 13px;
        gap: 6px;
      }
      .row.active::before {
        left: -8px;
        top: 8px;
        bottom: 8px;
      }
      .entry-icon .file-icon,
      .entry-icon svg {
        width: 18px;
        height: 18px;
      }
      .arrow-icon {
        width: 14px;
        height: 14px;
        flex-basis: 14px;
      }
    }
  `;

  files: WorkspaceFile[] = [];
  activeFile: WorkspaceFile | null = null;
  collapsedPaths: Set<string> = new Set();
  locked = true;
  dirtyPaths: string[] = [];
  suspended = false;
  private subs: Subscription[] = [];

  constructor() {
    super();
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(projectManager.files$.subscribe((f) => {
      this.files = f;
      if (projectManager.collapseTreeNextSwitch) {
        const dirs = f.filter((file) => file.type === 'dir').map((file) => file.path);
        this.collapsedPaths = new Set(dirs);
        projectManager.collapseTreeNextSwitch = false;
      }
    }));
    this.subs.push(projectManager.activeFile$.subscribe((af) => (this.activeFile = af)));
    this.subs.push(projectManager.locked$.subscribe((l) => (this.locked = l)));
    this.subs.push(projectManager.dirtyPaths$.subscribe((p) => (this.dirtyPaths = p)));
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
  }

  private _requestDialog<T = string | boolean | null>(
    options: FolderTreeDialogOptions
  ): Promise<T> {
    return new Promise<T>((resolve) => {
      const event = new CustomEvent<ShowGlobalDialogDetail>('show-global-dialog', {
        bubbles: true,
        composed: true,
        detail: { options, resolve: resolve as (value: unknown) => void }
      });
      this.dispatchEvent(event);
    });
  }

  toggleFolder(path: string): void {
    const nextCollapsed = new Set(this.collapsedPaths);
    if (nextCollapsed.has(path)) {
      nextCollapsed.delete(path);
    } else {
      nextCollapsed.add(path);
    }
    this.collapsedPaths = nextCollapsed;
  }

  handleFileClick(path: string): void {
    projectManager.openTab(path);
    this.dispatchEvent(new CustomEvent('file-picked', { bubbles: true, composed: true }));
  }

  async promptCreateFile(parentPath = ''): Promise<void> {
    const filename = await this._requestDialog<string | null | undefined>({
      title: 'Create New File',
      message: 'Enter filename (e.g. schema.yaml, data.json, page.html, model.dbml, readme.md, flow.mmd, or diagram.puml):',
      type: 'prompt'
    });

    if (!filename) return;

    const fullPath = parentPath ? `${parentPath}/${filename}` : filename;

    if (this.files.some((f) => f.path === fullPath)) {
      await this._requestDialog({
        title: 'Duplicate Target',
        message: 'A file with this name already exists.',
        type: 'alert'
      });
      return;
    }

    projectManager.createFile(fullPath, 'file', getStarterContent(filename));
  }

  async promptCreateFolder(parentPath = ''): Promise<void> {
    const foldername = await this._requestDialog<string | null | undefined>({
      title: 'Create New Folder',
      message: 'Enter folder name:',
      type: 'prompt'
    });

    if (!foldername) return;

    const fullPath = parentPath ? `${parentPath}/${foldername}` : foldername;

    if (this.files.some((f) => f.path === fullPath)) {
      await this._requestDialog({
        title: 'Duplicate Target',
        message: 'A folder with this name already exists.',
        type: 'alert'
      });
      return;
    }

    projectManager.createFile(fullPath, 'dir', '');
  }

  async handleDeleteNode(e: Event, path: string, type: EntryType): Promise<void> {
    e.stopPropagation();
    const isTauri = projectManager.isTauri;
    const isDir = type === 'dir';
    const title = isTauri
      ? (isDir ? 'Move Folder to Trash' : 'Move File to Trash')
      : (isDir ? 'Delete Folder Warning' : 'Delete File Confirmation');
    const promptMsg = isTauri
      ? (isDir
        ? `Move folder "${path}" and all its contents to Trash? You can restore it from your system Trash later.`
        : `Move file "${path}" to Trash? You can restore it from your system Trash later.`)
      : (isDir
        ? `Delete folder "${path}" and all its contents?`
        : `Delete file "${path}"?`);

    const confirmed = await this._requestDialog<boolean>({
      title,
      message: promptMsg,
      type: 'confirm'
    });

    if (confirmed) {
      projectManager.deleteFile(path, type);
    }
  }

  async handleRenameNode(e: Event, path: string, type: EntryType): Promise<void> {
    e.stopPropagation();
    const segments = path.split('/');
    const oldName = segments.pop() || '';
    const parent = segments.join('/');

    const newName = await this._requestDialog<string | null | undefined>({
      title: 'Rename Resource',
      message: `Rename "${oldName}" to:`,
      defaultValue: oldName,
      type: 'prompt'
    });

    if (!newName || newName === oldName) return;

    const newPath = parent ? `${parent}/${newName}` : newName;

    if (this.files.some((f) => f.path === newPath)) {
      await this._requestDialog({
        title: 'Resource Collision',
        message: 'A file or folder with that name already exists.',
        type: 'alert'
      });
      return;
    }

    projectManager.renameFile(path, newPath, type);
  }

  buildTree(files: WorkspaceFile[]): TreeNode {
    const root: TreeNode = { name: '', type: 'dir', children: {}, path: '' };

    files.forEach((file) => {
      if (file.path === '.git' || file.path.startsWith('.git/')) return;
      const parts = file.path.split('/');
      let current = root;
      parts.forEach((part, index) => {
        const isLast = index === parts.length - 1;
        const currentPath = parts.slice(0, index + 1).join('/');

        if (isLast) {
          current.children[part] = {
            name: part,
            type: file.type,
            path: file.path,
            children: {}
          };
        } else {
          if (!current.children[part]) {
            current.children[part] = {
              name: part,
              type: 'dir',
              path: currentPath,
              children: {}
            };
          }
          current = current.children[part];
        }
      });
    });

    return root;
  }

  renderNode(node: TreeNode, depth = 0): TemplateResult {
    const isRoot = depth === 0;
    const sortedKeys = Object.keys(node.children).sort((a, b) => {
      const nodeA = node.children[a];
      const nodeB = node.children[b];
      if (nodeA.type === 'dir' && nodeB.type !== 'dir') return -1;
      if (nodeA.type !== 'dir' && nodeB.type === 'dir') return 1;
      return a.localeCompare(b);
    });

    return html`
      ${!isRoot ? this.renderRow(node, depth) : ''}
      ${(isRoot || (node.type === 'dir' && !this.collapsedPaths.has(node.path)))
        ? sortedKeys.map((key) => this.renderNode(node.children[key], depth + 1))
        : ''}
    `;
  }

  renderRow(node: TreeNode, depth: number): TemplateResult {
    const isDir = node.type === 'dir';
    const isCollapsed = this.collapsedPaths.has(node.path);
    const isActive = this.activeFile && this.activeFile.path === node.path;
    const isDirty = !isDir && this.dirtyPaths.includes(node.path);
    const level = Math.max(0, depth - 1);
    const paddingLeft = isDir ? 3 + level * 12 : 20 + level * 12;

    return html`
      <div
        class="row ${isDir ? 'folder-row' : 'file-row'} ${isActive ? 'active' : ''}"
        style="padding-left: ${paddingLeft}px; padding-right: 6px;"
        role="treeitem"
        aria-level=${depth}
        aria-expanded=${isDir ? String(!isCollapsed) : undefined}
        @click=${() => isDir ? this.toggleFolder(node.path) : this.handleFileClick(node.path)}
      >
        ${isDir
          ? html`
              <svg class="arrow-icon ${!isCollapsed ? 'open' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            `
          : html`<span class="file-spacer"></span>`
        }

        <span class="entry-icon">
          ${renderEntryIcon(node.name, isDir, !isCollapsed)}
        </span>

        <span class="label" title=${node.path}>${node.name}</span>

        ${isDirty ? html`<span class="dirty-dot" title="Unsaved changes"></span>` : ''}

        <div class="row-actions">
          ${!this.locked && isDir
            ? html`
                <button class="row-btn" title="Add File" @click=${(e: Event) => { e.stopPropagation(); this.promptCreateFile(node.path); }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                </button>
                <button class="row-btn" title="Add Folder" @click=${(e: Event) => { e.stopPropagation(); this.promptCreateFolder(node.path); }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="12" y1="11" x2="12" y2="17"></line><line x1="9" y1="14" x2="15" y2="14"></line></svg>
                </button>
              `
            : ''
          }
          ${!this.locked
            ? html`
                <button class="row-btn" title="Rename" @click=${(e: Event) => this.handleRenameNode(e, node.path, node.type)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="16 3 21 8 8 21 3 21 3 16 16 3"></polygon></svg>
                </button>
                <button class="row-btn" style="color: var(--color-error);" title="Delete" @click=${(e: Event) => this.handleDeleteNode(e, node.path, node.type)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
              `
            : ''
          }
        </div>
      </div>
    `;
  }

  render(): TemplateResult {
    if (this.suspended) {
      return html`<div class="tree-content" role="tree" aria-label="Workspace files"></div>`;
    }
    const tree = this.buildTree(this.files);
    return html`
      <div class="tree-content" role="tree" aria-label="Workspace files">
        ${this.files.length === 0
          ? html`<div class="empty-tree">No files yet.</div>`
          : this.renderNode(tree)}
      </div>
    `;
  }
}

customElements.define('folder-tree', FolderTree);
