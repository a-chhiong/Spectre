import { gitService } from '../../../../packages/state/git/git-service';
import '../../../../packages/preview/git/git-workspace';
import { postToHost } from './bridge';
import { createVsCodeGitProvider } from './vscode-git-transport';

export function refreshVsCodeGitWorkspace(): void {
  void gitService.refreshAll();
}

export function mountVsCodeGitWorkspace(root: HTMLElement, cwd: string): HTMLElement {
  const provider = createVsCodeGitProvider(cwd);
  gitService.setExternalProvider(provider);

  const el = document.createElement('spectre-git-workspace');
  el.style.display = 'flex';
  el.style.width = '100%';
  el.style.height = '100vh';
  el.addEventListener('git-open-file', (e: Event) => {
    const path = (e as CustomEvent<{ path?: string }>).detail?.path;
    if (path) postToHost({ type: 'git-open-file', path });
  });
  root.replaceChildren(el);
  return el;
}
