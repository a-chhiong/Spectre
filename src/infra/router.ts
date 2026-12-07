import type { ProjectManager } from '../services/project-manager';

export interface ParsedHash {
  projectKey: string | null;
  filePath: string | null;
}

/**
 * Dedicated Routing Service for Spectre
 * Synchronizes URL hash state with ProjectManager state
 */
export class RouterService {
  private isListening = false;
  private projectManager: ProjectManager | null = null;

  /**
   * Start listening to URL hash changes and sync project manager state to/from hash
   */
  init(projectManager: ProjectManager): void {
    if (this.isListening) return;
    this.isListening = true;
    this.projectManager = projectManager;

    // Listen to window hash change events (back/forward browser navigation)
    window.addEventListener('hashchange', () => {
      if (!this.projectManager) return;
      const { projectKey, filePath } = this.parseHash();
      if (projectKey && projectKey !== this.projectManager.currentProjectKey$.value) {
        void this.projectManager.switchProject(projectKey, filePath);
      } else if (
        filePath &&
        (!this.projectManager.activeFile$.value || this.projectManager.activeFile$.value.path !== filePath)
      ) {
        this.projectManager.openTab(filePath);
      }
    });

    // Sync state changes from ProjectManager back to the URL hash dynamically
    this.projectManager.activeFile$.subscribe(() => this.updateUrlHash());
    this.projectManager.currentProjectKey$.subscribe(() => this.updateUrlHash());
  }

  /**
   * Parse current URL hash
   */
  parseHash(): ParsedHash {
    const hash = window.location.hash;
    if (!hash.startsWith('#/')) {
      return { projectKey: null, filePath: null };
    }
    const decoded = decodeURIComponent(hash.substring(2));
    const segments = decoded.split('/');
    const first = segments[0];

    if (first.startsWith('project-')) {
      return {
        projectKey: first,
        filePath: segments.slice(1).join('/') || null
      };
    }
    return {
      projectKey: null,
      filePath: segments.join('/') || null
    };
  }

  /**
   * Sync the current project and active file state to the URL hash
   */
  updateUrlHash(): void {
    if (!this.projectManager) return;
    const projectKey = this.projectManager.currentProjectKey$.value;
    const activeFile = this.projectManager.activeFile$.value;
    if (projectKey) {
      const filePart = activeFile ? `/${activeFile.path}` : '';
      const newHash = `#/${projectKey}${filePart}`;
      const url = new URL(window.location.href);
      if (url.search || url.hash !== newHash) {
        url.search = '';
        url.hash = newHash;
        window.history.replaceState(null, '', url.toString());
      }
    }
  }
}

export const routerService = new RouterService();
