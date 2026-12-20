import { LitElement, html, css } from 'lit';
import { ContextProvider } from '@lit/context';
import { WorkspaceContext } from './context/workspace-context';
import { projectManager } from './services/project-manager';
import { commandService } from './services/commands';
import { settingsService, MERMAID_THEME_CHOICES, MERMAID_FIT_MODES } from './services/settings';
import { findPointerLine } from './utils/symbol-refs';
import { gotoLineWhenReady } from './features/editor/editor-tools';
import './components/workspace-sidebar';
import './components/outline-panel';
import './components/format-toolbar';
import './components/command-palette';
import './components/workspace-search-panel';

export class AppRoot extends LitElement {
  static properties = {
    treeVisible: { type: Boolean },
    editorVisible: { type: Boolean },
    previewVisible: { type: Boolean },
    focusMode: { type: Boolean },
    activeFile: { type: Object },
    files: { type: Array }
  };

  // Render in Light DOM to allow clean layout flows
  createRenderRoot() {
    return this;
  }

  constructor() {
    super();
    const initialWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
    this.treeVisible = initialWidth >= 1200;
    this.editorVisible = true;
    this.previewVisible = true;
    this.focusMode = false;
    this.activeFile = null;
    this.files = [];
    this._focusRestore = null;

    this.subs = [];
    this._commandDisposers = [];

    // Initialize the context provider to feed global state down to shared core components
    new ContextProvider(this, { context: WorkspaceContext, initialValue: projectManager });
  }

  async connectedCallback() {
    super.connectedCallback();

    // Subscribe to state streams
    this.subs.push(projectManager.activeFile$.subscribe(af => this.activeFile = af));
    this.subs.push(projectManager.files$.subscribe(f => this.files = f));

    // Handle toggling panel events & auto-closing mobile drawer on file selection
    this.addEventListener('toggle-panel', this.handleTogglePanel);
    this.addEventListener('file-picked', this.handleFilePicked);
    
    // Handle relative file jumps in editor or markdown previewer
    this.addEventListener('open-ref-file', this.handleOpenRefFile);
    this._windowOpenRefHandler = (e) => this.handleOpenRefFile(e);
    window.addEventListener('spectre-open-ref', this._windowOpenRefHandler);

    // Catch global dialog requests from anywhere in your app tree
    this.addEventListener('show-global-dialog', this.handleShowGlobalDialog);
    this.addEventListener('resolve-fs-conflict', this.handleResolveFsConflict);

    this.registerGlobalCommands();

    // Global keyboard shortcuts (Cmd/Ctrl+S save, Cmd/Ctrl+O open folder in Tauri)
    this._keydownHandler = (e) => {
      if (e.key === 'Escape' && this.focusMode) {
        e.preventDefault();
        this.setFocusMode(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        this.setFocusMode(!this.focusMode);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 's') {
          e.preventDefault();
          void projectManager.saveActiveFileNow();
        } else if (key === 'o' && projectManager.isTauri) {
          e.preventDefault();
          void projectManager.openLocalFolder();
        }
      }
    };
    window.addEventListener('keydown', this._keydownHandler);

    this._destroyed = false;
    this._beforeUnloadHandler = (e) => {
      if (!projectManager.isTauri && projectManager.hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', this._beforeUnloadHandler);

    if (projectManager.isTauri) {
      void this._setupTauriCloseGuard();
    }

    // Bootstrap database and load active projects
    await projectManager.init();
  }

  async _setupTauriCloseGuard() {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    if (this._destroyed) return;
    const appWindow = getCurrentWindow();
    const unlisten = await appWindow.onCloseRequested(async (event) => {
      if (this._isHandlingClose) return;
      if (!projectManager.hasUnsavedChanges()) return;

      event.preventDefault();
      this._isHandlingClose = true;
      try {
        const dirty = projectManager.getDirtyPaths();
        const names = dirty.slice(0, 3).map((p) => p.split('/').pop() || p);
        const message = dirty.length === 1
          ? `Save changes to "${names[0]}" before closing? Your changes will be lost if you don't save them.`
          : `You have ${dirty.length} unsaved files (${names.join(', ')}${dirty.length > 3 ? ', ...' : ''}). Save changes before closing?`;

        const choice = await new Promise((resolve) => {
          this.handleShowGlobalDialog({
            detail: {
              options: {
                title: 'Unsaved Changes',
                message,
                type: 'unsaved-close'
              },
              resolve
            }
          });
        });

        if (choice === 'save') {
          const ok = await projectManager.savePathsNow();
          if (ok) await appWindow.destroy();
        } else if (choice === 'discard') {
          await projectManager.discardUnsavedChanges();
          await appWindow.destroy();
        }
      } finally {
        this._isHandlingClose = false;
      }
    });
    if (this._destroyed) {
      unlisten();
    } else {
      this._unlistenClose = unlisten;
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._destroyed = true;
    this.subs.forEach(s => s.unsubscribe());
    this.removeEventListener('toggle-panel', this.handleTogglePanel);
    this.removeEventListener('file-picked', this.handleFilePicked);
    this.removeEventListener('open-ref-file', this.handleOpenRefFile);
    this.removeEventListener('show-global-dialog', this.handleShowGlobalDialog);
    this.removeEventListener('resolve-fs-conflict', this.handleResolveFsConflict);
    if (this._windowOpenRefHandler) {
      window.removeEventListener('spectre-open-ref', this._windowOpenRefHandler);
    }
    this._commandDisposers.forEach((d) => d());
    this._commandDisposers = [];
    if (this._keydownHandler) {
      window.removeEventListener('keydown', this._keydownHandler);
    }
    if (this._beforeUnloadHandler) {
      window.removeEventListener('beforeunload', this._beforeUnloadHandler);
    }
    if (this._unlistenClose) {
      this._unlistenClose();
      this._unlistenClose = null;
    }
  }

  async handleResolveFsConflict() {
    const conflict = projectManager.conflictInfo$.value;
    if (!conflict) return;
    const choice = await new Promise((resolve) => {
      this.handleShowGlobalDialog({
        detail: {
          options: {
            title: 'File Changed on Disk',
            message: `"${conflict.path}" was modified outside Spectre while you had unsaved edits.\n\nChoose whether to reload the latest file from disk or overwrite it with your current editor buffer.`,
            type: 'conflict'
          },
          resolve
        }
      });
    });

    if (choice === 'reload' || choice === 'overwrite') {
      await projectManager.resolveConflict(choice);
    }
  }

  async handleShowGlobalDialog(e) {
    const { options, resolve } = e.detail;
    const dialogEl = document.getElementById('global-dialog');
    
    if (dialogEl) {
      // Await user interactions directly inside the template dialog instance
      const result = await dialogEl.open(options);
      // Send the selection payload straight back down to your execution context
      resolve(result);
    } else {
      resolve(null);
    }
  }

  handleFilePicked = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && this.treeVisible) {
      this.treeVisible = false;
    }
  };

  handleTogglePanel(e) {
    const { panel } = e.detail;
    if (panel === 'tree') {
      this.treeVisible = !this.treeVisible;
    } else if (panel === 'editor') {
      this.editorVisible = !this.editorVisible;
    } else if (panel === 'preview') {
      this.previewVisible = !this.previewVisible;
    }
  }

  setFocusMode(enabled) {
    if (enabled === this.focusMode) return;
    if (enabled) {
      this._focusRestore = {
        treeVisible: this.treeVisible,
        editorVisible: this.editorVisible,
        previewVisible: this.previewVisible
      };
      this.focusMode = true;
      this.treeVisible = false;
      this.editorVisible = true;
      this.previewVisible = false;
    } else {
      this.focusMode = false;
      if (this._focusRestore) {
        this.treeVisible = this._focusRestore.treeVisible;
        this.editorVisible = this._focusRestore.editorVisible;
        this.previewVisible = this._focusRestore.previewVisible;
      } else {
        this.treeVisible = true;
        this.editorVisible = true;
        this.previewVisible = true;
      }
      this._focusRestore = null;
    }
    this.classList.toggle('focus-mode', this.focusMode);
    requestAnimationFrame(() => window.dispatchEvent(new Event('workspace-resize')));
  }

  registerGlobalCommands() {
    const disposers = [
      commandService.register({
        id: 'view.toggleFocus',
        title: 'Toggle Focus Mode',
        category: 'View',
        shortcut: 'Ctrl+Shift+M',
        keywords: 'zen distraction free writing',
        run: () => this.setFocusMode(!this.focusMode)
      }),
      commandService.register({
        id: 'view.toggleTree',
        title: 'Toggle File Explorer',
        category: 'View',
        run: () => this.handleTogglePanel({ detail: { panel: 'tree' } })
      }),
      commandService.register({
        id: 'view.toggleEditor',
        title: 'Toggle Editor Panel',
        category: 'View',
        run: () => this.handleTogglePanel({ detail: { panel: 'editor' } })
      }),
      commandService.register({
        id: 'view.togglePreview',
        title: 'Toggle Preview Panel',
        category: 'View',
        run: () => this.handleTogglePanel({ detail: { panel: 'preview' } })
      }),
      commandService.register({
        id: 'view.toggleTheme',
        title: 'Toggle Light / Dark Theme',
        category: 'View',
        run: () => projectManager.setTheme(projectManager.theme$.value === 'dark' ? 'light' : 'dark')
      }),
      commandService.register({
        id: 'settings.toggleSpellcheck',
        title: 'Toggle Spellcheck',
        category: 'Settings',
        keywords: 'spelling dictionary',
        run: () => settingsService.toggleSpellcheck()
      }),
      commandService.register({
        id: 'settings.toggleScrollSync',
        title: 'Toggle Editor–Preview Scroll Sync',
        category: 'Settings',
        keywords: 'scroll synchronize preview',
        run: () => settingsService.toggleScrollSync()
      }),
      commandService.register({
        id: 'settings.increaseFontSize',
        title: 'Increase Font Size',
        category: 'Settings',
        run: () => settingsService.increaseFontSize()
      }),
      commandService.register({
        id: 'settings.decreaseFontSize',
        title: 'Decrease Font Size',
        category: 'Settings',
        run: () => settingsService.decreaseFontSize()
      }),
      commandService.register({
        id: 'settings.resetFontSize',
        title: 'Reset Font Size',
        category: 'Settings',
        run: () => settingsService.resetFontSize()
      })
    ];
    const styles = ['unified', 'github', 'striped', 'bordered', 'minimal'];
    for (const style of styles) {
      disposers.push(
        commandService.register({
          id: `settings.tableStyle.${style}`,
          title: `Markdown Table Style: ${style}`,
          category: 'Settings',
          keywords: 'table preset appearance',
          run: () => settingsService.setTableStyle(style)
        })
      );
    }
    for (const theme of MERMAID_THEME_CHOICES) {
      disposers.push(
        commandService.register({
          id: `settings.mermaidLightTheme.${theme}`,
          title: `Mermaid Theme (Light): ${theme}`,
          category: 'Settings',
          keywords: 'mermaid diagram style light',
          run: () => settingsService.setMermaidLightTheme(theme)
        }),
        commandService.register({
          id: `settings.mermaidDarkTheme.${theme}`,
          title: `Mermaid Theme (Dark): ${theme}`,
          category: 'Settings',
          keywords: 'mermaid diagram style dark',
          run: () => settingsService.setMermaidDarkTheme(theme)
        })
      );
    }
    for (const fit of MERMAID_FIT_MODES) {
      disposers.push(
        commandService.register({
          id: `settings.mermaidFit.${fit}`,
          title: `Diagram Fit: ${fit}`,
          category: 'Settings',
          keywords: 'mermaid plantuml diagram fit actual stretch width',
          run: () => settingsService.setMermaidFit(fit)
        })
      );
    }
    const tintPresets = [
      { id: 'reset', title: 'Reset Tint Color (Default Teal)', value: '' },
      { id: 'blue', title: 'Tint Color: Blue', value: '#3b82f6' },
      { id: 'violet', title: 'Tint Color: Violet', value: '#8b5cf6' },
      { id: 'green', title: 'Tint Color: Green', value: '#22c55e' },
      { id: 'amber', title: 'Tint Color: Amber', value: '#f59e0b' },
      { id: 'rose', title: 'Tint Color: Rose', value: '#f43f5e' }
    ];
    for (const tint of tintPresets) {
      disposers.push(
        commandService.register({
          id: `settings.tintColor.${tint.id}`,
          title: tint.title,
          category: 'Settings',
          keywords: 'accent color tint appearance theme reset',
          run: () => {
            if (tint.value) settingsService.setTintColor(tint.value);
            else settingsService.resetTintColor();
          }
        })
      );
    }
    this._commandDisposers.push(...disposers);
  }

  handleOpenRefFile(e) {
    const { refPath, pointer } = e.detail;
    const active = this.activeFile;
    if (!active) return;

    // Helper to resolve relative path strings
    const resolvePath = (basePath, relativePath) => {
      const baseSegments = basePath ? basePath.split('/') : [];
      baseSegments.pop(); // remove file name segment to get current directory
      const relSegments = relativePath.split('/');

      for (const seg of relSegments) {
        if (seg === '.' || seg === '') continue;
        if (seg === '..') {
          if (baseSegments.length > 0) baseSegments.pop();
        } else {
          baseSegments.push(seg);
        }
      }
      return baseSegments.join('/');
    };

    const resolved = resolvePath(active.path, refPath);
    
    // Check if resolved file exists (exact or with common extensions like .dbml)
    let fileExists = this.files.find(f => f.path === resolved && f.type === 'file');
    if (!fileExists) {
      fileExists = this.files.find(f => f.path === resolved + '.dbml' && f.type === 'file');
    }
    
    if (fileExists) {
      projectManager.openTab(fileExists.path);
      if (pointer) {
        const line = findPointerLine(fileExists.path, fileExists.content, pointer);
        if (line) gotoLineWhenReady(fileExists.path, line);
      }
    } else {
      // If file doesn't exist, prompt to create it! (Super user-friendly!)
      if (confirm(`Referenced file "${resolved}" does not exist. Would you like to create it?`)) {
        let content = '';
        const lowerResolved = resolved.toLowerCase();
        if (lowerResolved.endsWith('.md') || lowerResolved.endsWith('.markdown')) {
          content = `# ${resolved.split('/').pop().replace(/\.(md|markdown)$/i, '')}\n\nDocumentation.`;
        } else if (lowerResolved.endsWith('.yaml') || lowerResolved.endsWith('.yml')) {
          content = `# Reference schema\ntype: object`;
        } else if (lowerResolved.endsWith('.json')) {
          content = `{\n  "type": "object"\n}`;
        } else if (
          lowerResolved.endsWith('.puml') ||
          lowerResolved.endsWith('.plantuml') ||
          lowerResolved.endsWith('.wsd') ||
          lowerResolved.endsWith('.pu') ||
          lowerResolved.endsWith('.iuml')
        ) {
          content = `@startuml\n\n@enduml`;
        } else if (lowerResolved.endsWith('.mermaid') || lowerResolved.endsWith('.mmd')) {
          content = `graph TD\n    A --> B`;
        }
        
        // Create the file directories
        const parts = resolved.split('/');
        parts.pop(); // remove filename
        let dirAccumulator = '';
        const createDirs = async () => {
          for (const part of parts) {
            dirAccumulator = dirAccumulator ? `${dirAccumulator}/${part}` : part;
            const dirExists = this.files.some(f => f.type === 'dir' && f.path === dirAccumulator);
            if (!dirExists) {
              await projectManager.createFile(dirAccumulator, 'dir', '');
            }
          }
          await projectManager.createFile(resolved, 'file', content);
        };
        createDirs();
      }
    }
  }



  render() {
    return html`
      <!-- App Header Bar -->
      <app-header 
        .treeVisible=${this.treeVisible}
        .editorVisible=${this.editorVisible}
        .previewVisible=${this.previewVisible}
      ></app-header>

      <!-- Drag columns layout -->
      <workspace-layout
        class=${this.focusMode ? 'focus-mode' : ''}
        .treeVisible=${this.treeVisible}
        .editorVisible=${this.editorVisible}
        .previewVisible=${this.previewVisible}
      >
        <!-- Column 1 slot -->
        <workspace-sidebar slot="tree">
          <folder-tree slot="files"></folder-tree>
          <outline-panel slot="outline"></outline-panel>
        </workspace-sidebar>

        <!-- Column 2 slot -->
        <div slot="editor" style="display: flex; flex-direction: column; height: 100%;">
          <tab-bar></tab-bar>
          <format-toolbar></format-toolbar>
          <code-editor style="flex: 1; overflow: hidden;"></code-editor>
        </div>

        <!-- Column 3 slot -->
        <code-viewer slot="preview"></code-viewer>
      </workspace-layout>

      <app-footer class="no-print"></app-footer>

      ${this.focusMode
        ? html`<button class="focus-exit-btn no-print" @click=${() => this.setFocusMode(false)} title="Exit Focus Mode (Esc)">Exit Focus (Esc)</button>`
        : ''}

      <command-palette></command-palette>
      <workspace-search-panel></workspace-search-panel>
      <app-dialog id="global-dialog"></app-dialog>
    `;
  }
}
customElements.define('app-root', AppRoot);