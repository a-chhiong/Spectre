import { isTauri } from '../../../packages/state/storage/runtime';

if (typeof document !== 'undefined' && isTauri()) {
  document.documentElement.classList.add('is-tauri');
}

// Styles
import '../../../packages/ui/styles/main.css';
import '../../../packages/ui/app-dialog';

// The authoring workspace (editor + preview viewers + CodeMirror) lives in a
// separate chunk. When a desktop cold start lands directly in the Git
// workspace, keep that chunk off the startup critical path and load it on
// demand when the user opens Files/Search/Projects.
let initialExplorerView = '';
try {
  initialExplorerView = localStorage.getItem('spectre_explorer_view') || '';
} catch {
  // ignore storage failures
}
const deferWorkspaceSurface = isTauri() && initialExplorerView === 'git';
if (deferWorkspaceSurface) {
  (window as typeof window & { __SPECTRE_DEFER_WORKSPACE_SURFACE__?: boolean }).__SPECTRE_DEFER_WORKSPACE_SURFACE__ = true;
} else {
  await import('./workspace-surface');
}
await import('./app-root.js');

// Mark light-DOM scroll containers with `.is-scrolling` briefly so the
// auto-hiding scrollbar thumb stays visible while scrolling (matches md-table-scroll).
if (typeof document !== 'undefined') {
  const scrollFadeTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
  document.addEventListener(
    'scroll',
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      target.classList.add('is-scrolling');
      const previous = scrollFadeTimers.get(target);
      if (previous) clearTimeout(previous);
      scrollFadeTimers.set(
        target,
        setTimeout(() => {
          target.classList.remove('is-scrolling');
          scrollFadeTimers.delete(target);
        }, 900)
      );
    },
    { capture: true, passive: true }
  );
}

// Load web fonts after first paint so desktop/offline startup never blocks.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  requestAnimationFrame(() => {
    const id = 'spectre-google-fonts';
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@300;400;500;600;700;800&family=Fira+Code:wght@400;500&display=swap';
    document.head.appendChild(link);
  });
}
