import './app-root.js';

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
