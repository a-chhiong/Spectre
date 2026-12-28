import './app-root.js';
import { isTauri } from '../../../packages/state/storage/runtime';

if (typeof document !== 'undefined' && isTauri()) {
  document.documentElement.classList.add('is-tauri');
}

// Styles
import '../../../packages/ui/styles/main.css';
import 'swagger-ui-dist/swagger-ui.css';

// Shared viewers
import '../../../packages/preview/viewers/markdown-viewer';
import '../../../packages/preview/viewers/diagram-viewer.js';
import '../../../packages/preview/code-viewer';

// Web editor & shell components
import './editor/code-editor';
import './editor/tab-bar.js';
import './explorer/folder-header';
import './explorer/folder-tree.js';
import './layout/workspace-layout.js';
import './layout/activity-rail';
import '../../../packages/ui/app-dialog';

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
