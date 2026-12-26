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
import '../../../packages/preview/git/git-workspace';
