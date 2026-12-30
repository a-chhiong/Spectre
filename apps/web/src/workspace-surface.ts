// Heavy authoring workspace stack: editor (CodeMirror), preview viewers
// (Markdown/DBML/Mermaid/PlantUML/Swagger/YAML/HTML), and the workspace
// layout/sidebar. This module is intentionally loaded as a separate chunk so
// a cold start into the Git workspace does not parse/compile it on the
// critical path.
import 'swagger-ui-dist/swagger-ui.css';
import '../../../packages/preview/viewers/markdown-viewer';
import '../../../packages/preview/viewers/diagram-viewer.js';
import '../../../packages/preview/code-viewer';
import './editor/code-editor';
import './editor/tab-bar.js';
import './explorer/folder-header';
import './explorer/folder-tree.js';
import './layout/workspace-layout.js';
import './layout/workspace-sidebar';
import './explorer/project-manager-view';
import './explorer/workspace-search-panel';
