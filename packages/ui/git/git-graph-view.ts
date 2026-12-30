import { LitElement, html, css, svg, type TemplateResult } from 'lit';
import { computeGraphLanes } from '../../core/git/parsers';
import type {
  GitCommit,
  GitCommitDetail,
  GitCommitFile,
  GitDiffFile,
  GitGraphLaneRow
} from '../../core/git/types';
import { copyPlainText } from '../clipboard';
import { shellIcon, formatColorForPath, formatIconForPath } from '../shell-icons';
import { showToast } from '../toast';
import { gitSharedStyles } from './git-styles';
import './git-diff-view';

const GRAPH_SPLIT_KEY = 'spectre_git_graph_split_ratio';

interface ChangeTreeEntry extends GitCommitFile {
  unchanged?: boolean;
}

const LANE_COLORS = ['#3b82f6', '#8b5cf6', '#f59e0b', '#0d9488'];

type GraphColId = 'graph' | 'description' | 'author' | 'date' | 'sha';

const COL_META: Record<GraphColId, { label: string; min: number; max: number; def: number }> = {
  graph: { label: 'Graph', min: 44, max: 220, def: 78 },
  description: { label: 'Description', min: 120, max: 900, def: 260 },
  author: { label: 'Author', min: 60, max: 260, def: 124 },
  date: { label: 'Date', min: 56, max: 180, def: 84 },
  sha: { label: 'SHA', min: 54, max: 140, def: 72 }
};
const DEFAULT_COL_ORDER: GraphColId[] = ['graph', 'description', 'author', 'date', 'sha'];
const COLS_STORAGE_KEY = 'spectre_git_graph_cols_v1';
const CHANGES_TREE_WIDTH_KEY = 'spectre_git_changes_tree_width';
const CHANGES_TREE_DEFAULT_WIDTH = 248;
const CHANGES_TREE_MIN_WIDTH = 140;
const CHANGES_TREE_MAX_WIDTH = 560;
const CHANGES_DIFF_MIN_WIDTH = 220;

function defaultColWidths(): Record<GraphColId, number> {
  return {
    graph: COL_META.graph.def,
    description: COL_META.description.def,
    author: COL_META.author.def,
    date: COL_META.date.def,
    sha: COL_META.sha.def
  };
}

export class SpectreGitGraph extends LitElement {
  static properties = {
    commits: { type: Array },
    selectedSha: { type: String },
    compareSha: { type: String },
    detail: { type: Object },
    searchQuery: { type: String },
    searchField: { type: String },
    hideSearchInput: { type: Boolean },
    commitFileDiffs: { type: Object },
    commitTreePaths: { type: Array },
    activeFilterChips: { type: Array },
    sideBySide: { type: Boolean },
    wordWrap: { type: Boolean },
    ignoreWhitespace: { type: Boolean },
    showWhitespace: { type: Boolean },
    contextLines: { type: Number },
    entireFile: { type: Boolean },
    detailTab: { type: String, state: true },
    detailExpanded: { type: Boolean, state: true },
    graphOnly: { type: Boolean, state: true },
    listLayout: { type: String },
    columnOrder: { type: Array, state: true },
    colWidths: { type: Object, state: true },
    dragColId: { type: String, state: true },
    dragOverColId: { type: String, state: true },
    contextMenu: { type: Object, state: true },
    splitRatio: { type: Number, state: true },
    isResizingSplit: { type: Boolean, state: true },
    expandedFiles: { type: Object, state: true },
    changesSelectedFile: { type: String, state: true },
    changesTreeFilter: { type: String, state: true },
    changesTreeShowAll: { type: Boolean, state: true },
    changesTreeFlat: { type: Boolean, state: true },
    changesTreeWidth: { type: Number, state: true },
    isResizingChangesTree: { type: Boolean, state: true },
    changesCollapsedDirs: { type: Object, state: true }
  };

  declare columnOrder: GraphColId[];
  declare colWidths: Record<GraphColId, number>;
  declare dragColId: GraphColId | null;
  declare dragOverColId: GraphColId | null;
  declare contextMenu: {
    x: number;
    y: number;
    sha: string;
    shortSha: string;
    anchor?: 'button' | 'pointer';
  } | null;
  private _onWindowClick?: () => void;
  private _onWindowKeydown?: (e: KeyboardEvent) => void;

  declare commits: GitCommit[];
  declare selectedSha: string;
  private resizedCols = new Set<GraphColId>();
  declare compareSha: string;
  declare detail: GitCommitDetail | null;
  declare searchQuery: string;
  declare searchField: 'all' | 'message' | 'author' | 'sha';
  declare hideSearchInput: boolean;
  declare commitFileDiffs: Record<string, GitDiffFile>;
  declare commitTreePaths: string[];
  declare activeFilterChips: Array<{ key: string; label: string }>;
  declare sideBySide: boolean;
  declare wordWrap: boolean;
  declare ignoreWhitespace: boolean;
  declare showWhitespace: boolean;
  declare contextLines: number;
  declare entireFile: boolean;
  declare detailTab: 'commit' | 'changes';
  declare detailExpanded: boolean;
  declare graphOnly: boolean;
  declare listLayout: 'horizontal' | 'vertical';
  declare splitRatio: number;
  declare isResizingSplit: boolean;
  declare expandedFiles: Record<string, boolean>;
  declare changesSelectedFile: string;
  declare changesTreeFilter: string;
  declare changesTreeShowAll: boolean;
  declare changesTreeFlat: boolean;
  declare changesTreeWidth: number;
  declare isResizingChangesTree: boolean;
  declare changesCollapsedDirs: Record<string, boolean>;

  static styles = [
    gitSharedStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        min-width: 0;
        container-type: inline-size;
        background: var(--bg-editor, #ffffff);
      }
      .split {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .list {
        flex: var(--graph-top-flex, 0.52) 1 0;
        min-height: 110px;
        overflow-y: auto;
        overflow-x: auto;
      }
      :host(.list-vertical) .split {
        flex-direction: row;
      }
      :host(.list-vertical) .list {
        flex: var(--graph-top-flex, 0.52) 1 0;
        min-width: 260px;
        min-height: 0;
        height: 100%;
      }
      :host(.list-vertical) .detail {
        flex: var(--graph-bot-flex, 0.48) 1 0;
        min-width: 320px;
        height: 100%;
        border-left: 1px solid var(--border, #e3e6ea);
      }
      .split.graph-only .detail,
      .split.graph-only .graph-h-splitter {
        display: none;
      }
      .split.graph-only .list {
        flex: 1 1 auto;
      }
      .graph-h-splitter {
        flex: 0 0 1px;
        height: 1px;
        position: relative;
        cursor: row-resize;
        touch-action: none;
        background: var(--border, #e3e6ea);
        z-index: 4;
      }
      :host(.list-vertical) .graph-h-splitter {
        width: 1px;
        height: auto;
        align-self: stretch;
        cursor: col-resize;
      }
      .graph-h-splitter::before {
        content: '';
        position: absolute;
        inset: -4px 0;
      }
      :host(.list-vertical) .graph-h-splitter::before {
        inset: 0 -4px;
      }
      .graph-h-splitter:hover,
      .graph-h-splitter.dragging {
        background: var(--accent, #0ea5b4);
        box-shadow: 0 0 0 1px var(--accent, #0ea5b4);
      }
      .layout-toggle {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
      }
      .graph-topbar .layout-toggle {
        padding-right: 8px;
        margin-right: 2px;
        border-right: 1px solid var(--border, #e3e6ea);
      }
      .layout-toggle .ic { width: 14px; height: 14px; }
      /* Respond to the graph pane's own width, not the viewport: with a wide
         sidebar or an embedded webview the main pane can be narrow even on a
         desktop-sized window. */
      @container (max-width: 720px) {
        :host(.list-vertical) .split { flex-direction: column; }
        :host(.list-vertical) .list {
          flex: var(--graph-top-flex, 0.52) 1 0;
          width: 100%;
          min-width: 0;
          min-height: max(200px, 42%);
          height: auto;
        }
        :host(.list-vertical) .detail {
          width: 100%;
          height: auto;
          min-width: 0;
          border-left: 0;
        }
        :host(.list-vertical) .graph-h-splitter {
          width: auto;
          height: 1px;
          cursor: row-resize;
        }
        :host(.list-vertical) .graph-h-splitter::before { inset: -4px 0; }

        .list {
          min-height: max(200px, 42%);
          overflow-x: hidden;
        }
        /* Graph-only must still fill the pane in narrow vertical mode; the
           stacked vertical rule above would otherwise cap it at 42% height
           and leave an empty void under the first couple of rows. */
        :host(.list-vertical) .split.graph-only .list,
        .split.graph-only .list {
          flex: 1 1 0;
          width: 100%;
          height: auto;
          min-height: 0;
        }
        /* Drop secondary metadata columns instead of forcing a horizontal
           scrollbar in the narrow commit list. Metadata stays in Details. */
        .row:not(.vertical) {
          grid-template-columns: var(--graph-graph-w, 78px) minmax(0, 1fr);
          min-width: 0;
          height: 32px;
        }
        .row:not(.vertical) > [data-col="author"],
        .row:not(.vertical) > [data-col="date"],
        .row:not(.vertical) > [data-col="sha"] { display: none; }
        .row:not(.vertical) > [data-col="graph"] { grid-column: 1; grid-row: 1; }
        .row:not(.vertical) > [data-col="description"] { grid-column: 2; grid-row: 1; }
        .graph-header:not(.vertical) {
          grid-template-columns: var(--graph-graph-w, 78px) minmax(0, 1fr);
          min-width: 0;
        }
        .graph-header:not(.vertical) > .col-author,
        .graph-header:not(.vertical) > .col-date,
        .graph-header:not(.vertical) > .col-sha { display: none; }
        .graph-header:not(.vertical) > .col-graph { grid-column: 1; }
        .graph-header:not(.vertical) > .col-description { grid-column: 2; }
      }
      .strip-filters {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex: 0 1 auto;
        min-width: 0;
        max-width: 48%;
        overflow-x: auto;
        overflow-y: hidden;
        scrollbar-width: none;
      }
      .strip-filters::-webkit-scrollbar {
        display: none;
      }
      .filter-chip {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        flex: 0 0 auto;
        height: 20px;
        padding: 0 4px 0 6px;
        border: 1px solid var(--git-accent-border);
        border-radius: 5px;
        background: var(--accent-soft, rgba(14, 165, 180, 0.12));
        color: var(--accent-fg, #087f8c);
        font-family: var(--font-mono, monospace);
        font-size: 10.5px;
        font-weight: 600;
        white-space: nowrap;
      }
      .filter-chip button {
        display: inline-grid;
        place-items: center;
        width: 14px;
        height: 14px;
        padding: 0;
        border: 0;
        border-radius: 3px;
        background: transparent;
        color: inherit;
        cursor: pointer;
      }
      .filter-chip button:hover {
        background: rgba(0, 0, 0, 0.08);
      }
      .strip-filters .link-btn {
        flex: 0 0 auto;
        font-size: 10.5px;
        white-space: nowrap;
      }
      .compare-panel {
        flex: 0 0 auto;
        padding: 6px 12px;
        border-bottom: 1px solid var(--border, #e3e6ea);
        background: var(--bg-canvas-muted, #f5f6f8);
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .compare-panel-head {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 11px;
        font-weight: 600;
      }
      .compare-row {
        display: flex;
        align-items: center;
        gap: 7px;
        font-size: 11px;
        min-width: 0;
      }
      .compare-row .cc-msg {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--text-2, #5b6471);
      }
      .commit-files-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 2px 6px;
        font-size: 11.5px;
        font-weight: 600;
        color: var(--text-2, #5b6471);
      }
      .commit-file-row {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        min-height: 26px;
        padding: 2px 6px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: inherit;
        font-family: inherit;
        font-size: 11.5px;
        text-align: left;
        cursor: pointer;
      }
      .commit-file-row:hover { background: var(--git-row-hover); }
      .commit-file-row.expanded { background: var(--accent-soft, rgba(14, 165, 180, 0.08)); }
      .commit-file-row .file-hist { opacity: 0; }
      .commit-file-row:hover .file-hist { opacity: 1; }
      .commit-file-diff {
        margin: 2px 0 8px 18px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 6px;
        overflow: hidden;
      }
      .diff-loading {
        padding: 8px 12px;
        font-size: 11px;
        color: var(--text-3, #8a93a0);
      }
      .detail-body.changes-mode {
        padding: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .commit-changes {
        flex: 1;
        min-height: 0;
        display: grid;
        grid-template-columns: var(--git-changes-tree-w, 248px) 1px minmax(0, 1fr);
        overflow: hidden;
      }
      /* Keep the diff usable next to the changed-files tree in narrow panes. */
      @container (max-width: 720px) {
        .commit-changes {
          grid-template-columns: min(var(--git-changes-tree-w, 248px), 38%) 1px minmax(0, 1fr);
        }
      }
      /* Phone-width Changes tab: stack the file tree above the diff so the
         diff toolbar and code keep the full pane width. */
      @container (max-width: 520px) {
        .commit-changes {
          grid-template-columns: minmax(0, 1fr);
          grid-template-rows: minmax(88px, 32%) minmax(0, 1fr);
        }
        .changes-tree-splitter { display: none; }
        .commit-diff-pane { border-top: 1px solid var(--border, #e3e6ea); }
      }
      .changes-tree-pane {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        background: var(--bg-chrome, #f7f8fa);
      }
      .changes-tree-splitter {
        position: relative;
        width: 1px;
        min-height: 0;
        cursor: col-resize;
        touch-action: none;
        background: var(--border, #e3e6ea);
        z-index: 4;
      }
      .changes-tree-splitter::before {
        content: '';
        position: absolute;
        inset: 0 -4px;
      }
      .changes-tree-splitter:hover,
      .changes-tree-splitter.dragging {
        background: var(--accent, #0ea5b4);
        box-shadow: 0 0 0 1px var(--accent, #0ea5b4);
      }
      .tree-search-row {
        flex: 0 0 var(--strip-h, 32px);
        height: var(--strip-h, 32px);
        display: flex;
        align-items: center;
        gap: 3px;
        padding: 0 6px;
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .tree-scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 4px;
      }
      .tree-folder-btn {
        display: flex;
        align-items: center;
        gap: 5px;
        width: 100%;
        height: 24px;
        padding: 0 5px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: inherit;
        font-size: 11.5px;
        text-align: left;
        cursor: pointer;
      }
      .tree-folder-btn:hover { background: var(--git-row-hover); }
      .tree-file-row {
        display: flex;
        align-items: center;
        gap: 5px;
        width: 100%;
        height: 24px;
        padding: 0 5px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: inherit;
        font-size: 11.5px;
        text-align: left;
        cursor: pointer;
      }
      .tree-file-row:hover { background: var(--git-row-hover); }
      .tree-file-row.selected { background: var(--accent-soft, rgba(14, 165, 180, 0.14)); color: var(--accent-fg, #087f8c); }
      .tree-file-row.unchanged { color: var(--text-3, #8a93a0); }
      .tree-row-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .commit-diff-pane {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        overflow: hidden;
        background: var(--bg-editor, #ffffff);
      }
      .row {
        display: grid;
        grid-template-columns: var(--graph-cols, 78px minmax(260px, 1fr) 124px 84px 72px);
        min-width: var(--graph-min-w, 0px);
        align-items: center;
        height: 30px;
        padding: 0;
        font-size: 12px;
        cursor: pointer;
      }
      .row > * {
        padding: 0 6px;
        min-width: 0;
      }
      .row > .cell-graph {
        padding: 0;
      }
      .row.vertical {
        grid-template-columns: var(--graph-graph-w, 78px) minmax(0, 1fr);
        min-width: 0;
        height: 48px;
        align-items: stretch;
      }
      .row.vertical > * {
        display: flex;
        align-items: center;
        min-width: 0;
      }
      .row.vertical > .cell-graph {
        justify-content: flex-start;
      }
      .row.vertical .lane-svg {
        height: 48px;
      }
      .graph-v-content {
        flex-direction: column;
        align-items: stretch !important;
        justify-content: center;
        gap: 2px;
        overflow: hidden;
      }
      .graph-v-top {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        font-size: 10px;
        color: var(--text-3, #8a93a0);
      }
      .graph-v-top .author {
        flex: 0 1 auto;
        font-size: 10.5px;
      }
      .graph-v-top .avatar {
        flex-basis: 16px;
        width: 16px;
        height: 16px;
        font-size: 7.5px;
      }
      .graph-v-top .sha {
        margin-left: auto;
      }
      .graph-v-bottom {
        display: flex !important;
        align-items: center;
        gap: 5px;
        min-width: 0;
        overflow: hidden;
      }
      .graph-header.vertical {
        grid-template-columns: var(--graph-graph-w, 78px) minmax(0, 1fr);
        min-width: 0;
      }
      .graph-header {
        position: sticky;
        top: 0;
        z-index: 3;
        display: grid;
        grid-template-columns: var(--graph-cols, 78px minmax(260px, 1fr) 124px 84px 72px);
        min-width: var(--graph-min-w, 0px);
        height: 24px;
        background: var(--bg-chrome, #f7f8fa);
        border-bottom: 1px solid var(--border, #e3e6ea);
        font-size: 10.5px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--text-3, #8a93a0);
        user-select: none;
      }
      .col-head {
        position: relative;
        display: flex;
        align-items: center;
        min-width: 0;
        padding: 0 8px;
        overflow: hidden;
        white-space: nowrap;
        cursor: grab;
      }
      .col-head.dragging {
        opacity: 0.45;
      }
      .col-head.drag-over {
        background: var(--accent-soft, rgba(14, 165, 180, 0.12));
        box-shadow: inset 2px 0 0 var(--accent, #0ea5b4);
        color: var(--accent-fg, #087f8c);
      }
      .col-resizer {
        position: absolute;
        top: 4px;
        right: 0;
        bottom: 4px;
        width: 7px;
        cursor: col-resize;
        touch-action: none;
      }
      .col-resizer::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        right: 3px;
        width: 1px;
        background: var(--border, #e3e6ea);
      }
      .col-resizer:hover::after {
        background: var(--accent, #0ea5b4);
        width: 2px;
      }
      .row:hover {
        background: var(--git-row-hover);
      }
      .row.selected {
        background: var(--accent-soft);
      }
      .row.compare {
        box-shadow: inset 3px 0 0 var(--git-chart-2);
      }
      .lane-svg {
        display: block;
        height: 30px;
      }
      .msg-cell {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        overflow: hidden;
      }
      .msg-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .author {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        overflow: hidden;
        font-size: 11px;
        color: var(--text-2, #5b6471);
        white-space: nowrap;
      }
      .author-text {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .avatar {
        flex: 0 0 18px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        display: inline-grid;
        place-items: center;
        font-size: 8.5px;
        font-weight: 700;
        letter-spacing: 0.02em;
        color: #fff;
        background: var(--accent, #0ea5b4);
      }
      .time, .sha {
        font-size: 11px;
        color: var(--text-3, #8a93a0);
        white-space: nowrap;
      }
      .detail {
        flex: var(--graph-bot-flex, 0.48) 1 0;
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow: hidden;
        background: var(--bg-editor, #ffffff);
      }
      .detail-body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 12px 14px;
      }
      .author-head {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 10px;
      }
      .author-sq {
        width: 32px;
        height: 32px;
        flex: 0 0 32px;
        border-radius: 6px;
        display: grid;
        place-items: center;
        color: #fff;
        font-size: 13px;
        font-weight: 700;
      }
      .author-meta {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-width: 0;
      }
      .author-label {
        font-size: 9.5px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-3, #8a93a0);
      }
      .author-name {
        font-size: 12.5px;
        font-weight: 650;
        color: var(--text, #1c2026);
      }
      .author-sub {
        font-size: 11px;
        color: var(--text-3, #8a93a0);
      }
      .meta-grid {
        display: grid;
        grid-template-columns: 58px minmax(0, 1fr);
        gap: 4px 10px;
        font-size: 11.5px;
        align-items: center;
      }
      .meta-grid > * {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .meta-key {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-align: right;
        text-transform: uppercase;
        color: var(--text-3, #8a93a0);
      }
      .sha-line {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex-wrap: wrap;
      }
      .parent-link {
        border: 0;
        padding: 0;
        background: transparent;
        color: var(--accent-fg, #087f8c);
        font-family: var(--font-mono);
        font-size: 11.5px;
        cursor: pointer;
        text-decoration: underline;
        margin-right: 6px;
      }
      .detail-divider {
        height: 1px;
        margin: 10px 0;
        background: var(--border, #e3e6ea);
      }
      .detail-subject {
        margin: 0 0 4px;
        font-size: 13.5px;
        font-weight: 650;
        color: var(--text, #1c2026);
      }
      .file-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 4px 6px;
        border-radius: 5px;
        font-size: 11.5px;
      }
      .file-row:hover { background: var(--git-row-hover); }
      .file-row .file-hist {
        opacity: 0;
      }
      .file-row:hover .file-hist {
        opacity: 1;
      }
      .ctx-menu {
        position: fixed;
        z-index: 9500;
        min-width: 180px;
        padding: 4px;
        border: 1px solid var(--git-border-strong);
        border-radius: 8px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 12px 28px rgba(15, 23, 42, 0.16));
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .ctx-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        height: 27px;
        padding: 0 9px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: var(--font-sans);
        font-size: 11.5px;
        text-align: left;
        cursor: pointer;
      }
      .ctx-item:hover { background: var(--git-row-hover); }
      .ctx-item.danger { color: var(--git-danger); }
      .ctx-sep { height: 1px; margin: 3px 6px; background: var(--border, #e3e6ea); }
      :host(.is-detail-focused) .split {
        flex-direction: column;
      }
      :host(.is-detail-focused) .list,
      :host(.is-detail-focused) .graph-h-splitter {
        display: none;
      }
      :host(.is-detail-focused) .detail {
        flex: 1 1 auto;
        width: 100%;
        height: auto;
        min-width: 0;
        border-left: 0;
      }
      /* Chromium supports single-class :host() selectors reliably; avoid
         combining :host(...) with :not(...), which silently fails to match. */
      :host(.is-graph-focused) .list {
        display: block;
        flex: 1 1 auto;
        width: 100%;
        height: auto;
        min-height: 0;
      }
    `
  ];

  constructor() {
    super();
    this.commits = [];
    this.selectedSha = '';
    this.compareSha = '';
    this.detail = null;
    this.searchQuery = '';
    this.searchField = 'all';
    this.hideSearchInput = false;
    this.commitFileDiffs = {};
    this.commitTreePaths = [];
    this.activeFilterChips = [];
    this.sideBySide = false;
    this.wordWrap = false;
    this.ignoreWhitespace = false;
    this.showWhitespace = false;
    this.contextLines = 3;
    this.entireFile = false;
    this.detailTab = 'commit';
    this.detailExpanded = false;
    this.graphOnly = false;
    this.listLayout = 'horizontal';
    this.columnOrder = [...DEFAULT_COL_ORDER];
    this.splitRatio = SpectreGitGraph.readSplitRatio('horizontal');
    this.colWidths = defaultColWidths();
    this.dragColId = null;
    this.dragOverColId = null;
    this.contextMenu = null;
    this.isResizingSplit = false;
    this.expandedFiles = {};
    this.changesSelectedFile = '';
    this.changesTreeFilter = '';
    this.changesTreeShowAll = false;
    this.changesTreeFlat = false;
    this.changesTreeWidth = SpectreGitGraph.readChangesTreeWidth();
    this.isResizingChangesTree = false;
    this.changesCollapsedDirs = {};
    this.loadColumnPrefs();
  }

  private static readChangesTreeWidth(): number {
    try {
      const raw = Number(localStorage.getItem(CHANGES_TREE_WIDTH_KEY));
      if (
        Number.isFinite(raw) &&
        raw >= CHANGES_TREE_MIN_WIDTH &&
        raw <= CHANGES_TREE_MAX_WIDTH
      ) {
        return Math.round(raw);
      }
    } catch {
      // ignore storage errors
    }
    return CHANGES_TREE_DEFAULT_WIDTH;
  }

  private persistChangesTreeWidth(): void {
    try {
      localStorage.setItem(CHANGES_TREE_WIDTH_KEY, String(this.changesTreeWidth));
    } catch {
      // ignore storage errors
    }
  }

  private clampChangesTreeWidth(containerWidth: number, desired: number): number {
    const upper = Math.max(
      CHANGES_TREE_MIN_WIDTH,
      Math.min(
        CHANGES_TREE_MAX_WIDTH,
        Math.floor(containerWidth - CHANGES_DIFF_MIN_WIDTH)
      )
    );
    return Math.max(CHANGES_TREE_MIN_WIDTH, Math.min(upper, Math.round(desired)));
  }

  private onChangesTreeSplitDown = (e: PointerEvent): void => {
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    const container = handle.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0) return;
    this.isResizingChangesTree = true;
    handle.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent): void => {
      this.changesTreeWidth = this.clampChangesTreeWidth(
        rect.width,
        ev.clientX - rect.left
      );
    };
    const onUp = (ev: PointerEvent): void => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      try {
        handle.releasePointerCapture(ev.pointerId);
      } catch {
        // already released
      }
      this.isResizingChangesTree = false;
      this.persistChangesTreeWidth();
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };

  private onChangesTreeSplitKey = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    const rect = handle.parentElement?.getBoundingClientRect();
    const step = e.shiftKey ? 40 : 16;
    const delta = e.key === 'ArrowLeft' ? -step : step;
    this.changesTreeWidth = this.clampChangesTreeWidth(
      rect?.width || 10000,
      this.changesTreeWidth + delta
    );
    this.persistChangesTreeWidth();
  };

  private resetChangesTreeWidth = (): void => {
    this.changesTreeWidth = CHANGES_TREE_DEFAULT_WIDTH;
    this.persistChangesTreeWidth();
  };

  private static splitKey(layout: 'horizontal' | 'vertical'): string {
    return `${GRAPH_SPLIT_KEY}_${layout}`;
  }

  private static readSplitRatio(layout: 'horizontal' | 'vertical' = 'horizontal'): number {
    try {
      const raw = Number(
        localStorage.getItem(SpectreGitGraph.splitKey(layout)) ??
          (layout === 'horizontal' ? localStorage.getItem(GRAPH_SPLIT_KEY) : null)
      );
      if (Number.isFinite(raw) && raw >= 0.2 && raw <= 0.8) return raw;
    } catch {
      // ignore storage errors
    }
    return layout === 'vertical' ? 0.42 : 0.52;
  }

  private persistSplitRatio(): void {
    try {
      localStorage.setItem(SpectreGitGraph.splitKey(this.listLayout), this.splitRatio.toFixed(3));
      if (this.listLayout === 'horizontal') {
        localStorage.setItem(GRAPH_SPLIT_KEY, this.splitRatio.toFixed(3));
      }
    } catch {
      // ignore storage errors
    }
  }

  private onSplitDown = (e: PointerEvent): void => {
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    const container = handle.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const vertical = this.listLayout === 'vertical' && rect.width > 0;
    if (vertical ? rect.width <= 0 : rect.height <= 0) return;
    this.isResizingSplit = true;
    handle.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent): void => {
      const ratio = vertical
        ? (ev.clientX - rect.left) / rect.width
        : (ev.clientY - rect.top) / rect.height;
      this.splitRatio = Math.max(0.2, Math.min(0.8, ratio));
    };
    const onUp = (ev: PointerEvent): void => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      try {
        handle.releasePointerCapture(ev.pointerId);
      } catch {
        // already released
      }
      this.isResizingSplit = false;
      this.persistSplitRatio();
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };

  private resetSplitRatio = (): void => {
    this.splitRatio = this.listLayout === 'vertical' ? 0.42 : 0.52;
    this.persistSplitRatio();
  };

  connectedCallback(): void {
    super.connectedCallback();
    this._onWindowClick = () => {
      if (this.contextMenu) this.contextMenu = null;
    };
    this._onWindowKeydown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (this.contextMenu) {
        e.preventDefault();
        this.contextMenu = null;
      } else if (this.detailExpanded) {
        e.preventDefault();
        this.setDetailExpanded(false);
      }
    };
    window.addEventListener('click', this._onWindowClick);
    window.addEventListener('keydown', this._onWindowKeydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this._onWindowClick) window.removeEventListener('click', this._onWindowClick);
    if (this._onWindowKeydown) window.removeEventListener('keydown', this._onWindowKeydown);
  }

  private setDetailExpanded(expanded: boolean): void {
    if (this.detailExpanded === expanded) return;
    this.detailExpanded = expanded;
    this.emit('detail-focus-change', { expanded });
  }

  private openCommitMenu(
    x: number,
    y: number,
    sha: string,
    shortSha: string,
    anchor: 'button' | 'pointer' = 'pointer'
  ): void {
    const cx = Math.min(x, Math.max(8, window.innerWidth - 196));
    const cy = Math.min(y, Math.max(8, window.innerHeight - 230));
    this.contextMenu = { x: cx, y: cy, sha, shortSha, anchor };
  }

  private loadColumnPrefs(): void {
    try {
      const raw = localStorage.getItem(COLS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { order?: string[]; widths?: Record<string, number> };
      if (
        Array.isArray(parsed.order) &&
        parsed.order.length === DEFAULT_COL_ORDER.length &&
        DEFAULT_COL_ORDER.every((id) => parsed.order!.includes(id))
      ) {
        this.columnOrder = parsed.order as GraphColId[];
      }
      if (parsed.widths && typeof parsed.widths === 'object') {
        const next = defaultColWidths();
        for (const id of DEFAULT_COL_ORDER) {
          const w = Number(parsed.widths[id]);
          if (Number.isFinite(w)) next[id] = Math.max(COL_META[id].min, Math.min(COL_META[id].max, Math.round(w)));
        }
        this.colWidths = next;
      }
    } catch {
      // ignore corrupt prefs
    }
  }

  private persistColumnPrefs(): void {
    try {
      localStorage.setItem(
        COLS_STORAGE_KEY,
        JSON.stringify({ order: this.columnOrder, widths: this.colWidths })
      );
    } catch {
      // ignore storage failures
    }
  }

  private gridTemplate(): string {
    return this.columnOrder
      .map((id) =>
        id === 'description' && !this.resizedCols.has('description')
          ? `minmax(${this.colWidths.description}px, 1fr)`
          : `${this.colWidths[id]}px`
      )
      .join(' ');
  }

  private gridMinWidth(): number {
    return this.columnOrder.reduce((sum, id) => sum + this.colWidths[id], 0);
  }

  private onResizeDown(e: PointerEvent, id: GraphColId): void {
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget as HTMLElement;
    const startX = e.clientX;
    const startW =
      id === 'description' && !this.resizedCols.has('description')
        ? (handle.parentElement?.getBoundingClientRect().width ?? this.colWidths[id])
        : this.colWidths[id];
    this.resizedCols.add(id);
    handle.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent): void => {
      const meta = COL_META[id];
      const next = Math.max(meta.min, Math.min(meta.max, Math.round(startW + ev.clientX - startX)));
      this.colWidths = { ...this.colWidths, [id]: next };
    };
    const onUp = (ev: PointerEvent): void => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      try {
        handle.releasePointerCapture(ev.pointerId);
      } catch {
        // already released
      }
      this.persistColumnPrefs();
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  }

  private resetColumn(id: GraphColId): void {
    this.resizedCols.delete(id);
    this.colWidths = { ...this.colWidths, [id]: COL_META[id].def };
    this.persistColumnPrefs();
  }

  private onColDrop(target: GraphColId): void {
    const source = this.dragColId;
    this.dragColId = null;
    this.dragOverColId = null;
    if (!source || source === target) return;
    const order = [...this.columnOrder];
    const from = order.indexOf(source);
    const to = order.indexOf(target);
    if (from < 0 || to < 0) return;
    order[from] = target;
    order[to] = source;
    this.columnOrder = order;
    this.persistColumnPrefs();
  }

  private renderColumnHeader(): TemplateResult {
    if (this.listLayout === 'vertical') {
      return html`
        <div class="graph-header vertical" role="row">
          <div class="col-head" role="columnheader">
            <span>Graph</span>
            <span
              class="col-resizer"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize Graph column"
              title="Drag to resize · Double-click to reset"
              @pointerdown=${(e: PointerEvent) => this.onResizeDown(e, 'graph')}
              @dblclick=${(e: Event) => {
                e.stopPropagation();
                this.resetColumn('graph');
              }}
            ></span>
          </div>
          <div class="col-head" role="columnheader" style="cursor:default;">
            <span>Commit · Author · Date · SHA</span>
          </div>
        </div>
      `;
    }
    return html`
      <div class="graph-header" role="row">
        ${this.columnOrder.map(
          (id) => html`
            <div
              class="col-head col-${id} ${this.dragColId === id ? 'dragging' : ''} ${this.dragOverColId === id && this.dragColId !== id ? 'drag-over' : ''}"
              role="columnheader"
              draggable="true"
              title="Drag to swap columns"
              @dragstart=${(e: DragEvent) => {
                this.dragColId = id;
                e.dataTransfer?.setData('text/plain', id);
                if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
              }}
              @dragover=${(e: DragEvent) => {
                if (!this.dragColId) return;
                e.preventDefault();
                this.dragOverColId = id;
              }}
              @dragleave=${() => {
                if (this.dragOverColId === id) this.dragOverColId = null;
              }}
              @drop=${(e: DragEvent) => {
                e.preventDefault();
                this.onColDrop(id);
              }}
              @dragend=${() => {
                this.dragColId = null;
                this.dragOverColId = null;
              }}
            >
              <span>${COL_META[id].label}</span>
              <span
                class="col-resizer"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize ${COL_META[id].label} column"
                draggable="false"
                title="Drag to resize · Double-click to reset"
                @pointerdown=${(e: PointerEvent) => this.onResizeDown(e, id)}
                @dblclick=${(e: Event) => {
                  e.stopPropagation();
                  this.resetColumn(id);
                }}
                @dragstart=${(e: Event) => e.preventDefault()}
              ></span>
            </div>
          `
        )}
      </div>
    `;
  }

  private renderCell(id: GraphColId, c: GitCommit, lane: GitGraphLaneRow | undefined): TemplateResult {
    switch (id) {
      case 'graph':
        return html`<span class="cell-graph" data-col="graph">${this.renderLaneSvg(lane, 30, c.parents.length > 1)}</span>`;
      case 'description':
        return html`
          <div class="msg-cell" data-col="description">
            ${c.refs.slice(0, 3).map(
              (r) => html`<span class="pill ${r.kind === 'main' ? 'accent' : r.kind === 'tag' ? 'warn' : ''}">${r.label}</span>`
            )}
            <span class="msg-text" title=${c.subject}>${c.subject}</span>
          </div>
        `;
      case 'author': {
        const hueColor = LANE_COLORS[(c.author.charCodeAt(0) || 0) % LANE_COLORS.length];
        return html`
          <span class="author" title=${c.author} data-col="author">
            <span class="avatar" style="background:${hueColor}">${c.initials || c.author.slice(0, 2).toUpperCase()}</span>
            <span class="author-text">${c.author}</span>
          </span>
        `;
      }
      case 'date':
        return html`<span class="time" data-col="date">${c.relativeTime}</span>`;
      default:
        return html`<span class="sha mono" data-col="sha">${c.shortSha}</span>`;
    }
  }

  private scrollSelectedFileIntoView(): void {
    if (this.detailTab !== 'changes') return;
    const root = this.renderRoot;
    const selected = root.querySelector<HTMLElement>('.tree-file-row.selected');
    if (selected && typeof selected.scrollIntoView === 'function') {
      selected.scrollIntoView({ block: 'nearest' });
    }
  }

  willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('listLayout')) {
      const nextLayout = this.listLayout === 'vertical' ? 'vertical' : 'horizontal';
      this.splitRatio = SpectreGitGraph.readSplitRatio(nextLayout);
      this.isResizingSplit = false;
    }
  }

  updated(changed: Map<PropertyKey, unknown>): void {
    this.style.setProperty('--graph-cols', this.gridTemplate());
    this.style.setProperty('--graph-min-w', `${this.gridMinWidth()}px`);
    this.style.setProperty('--graph-graph-w', `${this.colWidths.graph}px`);
    this.style.setProperty('--graph-top-flex', String(this.splitRatio));
    this.style.setProperty('--graph-bot-flex', String(1 - this.splitRatio));
    this.style.setProperty('--git-changes-tree-w', `${this.changesTreeWidth}px`);
    this.classList.toggle('is-detail-focused', this.detailExpanded);
    this.classList.toggle('is-graph-focused', this.detailExpanded && this.graphOnly);
    this.classList.toggle('list-vertical', this.listLayout === 'vertical');
    if (changed.has('detail') && this.detail) {
      const firstFile = this.detail.files[0]?.path || '';
      if (!this.changesSelectedFile || (!this.changesTreeShowAll && !this.detail.files.some((f) => f.path === this.changesSelectedFile))) {
        this.changesSelectedFile = firstFile;
      }
      if (this.detailTab === 'changes' && this.changesSelectedFile) {
        this.ensureFileDiff(this.changesSelectedFile);
      }
    }
    if (changed.has('detailTab') && this.detailTab === 'changes' && this.detail) {
      const sel = this.changesSelectedFile || this.detail.files[0]?.path || '';
      if (sel) {
        this.changesSelectedFile = sel;
        if (this.detail.files.some((f) => f.path === sel)) this.ensureFileDiff(sel);
      }
    }
    if ((changed.has('ignoreWhitespace') || changed.has('entireFile') || changed.has('contextLines')) && this.detail) {
      for (const path of Object.keys(this.expandedFiles)) {
        if (this.expandedFiles[path]) this.ensureFileDiff(path);
      }
      if (this.detailTab === 'changes' && this.changesSelectedFile && this.detail.files.some((f) => f.path === this.changesSelectedFile)) {
        this.ensureFileDiff(this.changesSelectedFile);
      }
    }
    if (changed.has('changesSelectedFile') || changed.has('detailTab') || changed.has('changesTreeFilter') || changed.has('changesTreeFlat')) {
      this.scrollSelectedFileIntoView();
    }
    if (changed.has('selectedSha') && this.selectedSha) {
      const row = this.renderRoot.querySelector<HTMLElement>(`.row[data-sha="${this.selectedSha}"]`);
      if (row && typeof row.scrollIntoView === 'function') {
        row.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private targetSha(): string {
    return this.compareSha || this.detail?.commit.sha || '';
  }

  private baseShaForDiff(): string | undefined {
    return this.compareSha ? this.selectedSha : undefined;
  }

  private diffCacheKey(path: string): string {
    return `${this.baseShaForDiff() || ''}:${this.targetSha()}:${path}:${this.contextLines}:${this.ignoreWhitespace ? 1 : 0}:${this.entireFile ? 1 : 0}`;
  }

  private ensureFileDiff(path: string): void {
    const sha = this.targetSha();
    if (!sha || !path) return;
    const key = this.diffCacheKey(path);
    if (this.commitFileDiffs[key]) return;
    this.emit('request-commit-file-diff', {
      cacheKey: key,
      sha,
      baseSha: this.baseShaForDiff(),
      path,
      context: this.contextLines,
      ignoreWhitespace: this.ignoreWhitespace,
      entireFile: this.entireFile
    });
  }

  private filteredCommits(): GitCommit[] {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return this.commits;
    return this.commits.filter((c) => {
      if (this.searchField === 'author') return c.author.toLowerCase().includes(q) || c.authorEmail.toLowerCase().includes(q);
      if (this.searchField === 'sha') return c.sha.toLowerCase().includes(q);
      if (this.searchField === 'message') return c.subject.toLowerCase().includes(q) || c.body.toLowerCase().includes(q);
      return (
        c.subject.toLowerCase().includes(q) ||
        c.body.toLowerCase().includes(q) ||
        c.author.toLowerCase().includes(q) ||
        c.authorEmail.toLowerCase().includes(q) ||
        c.sha.toLowerCase().includes(q)
      );
    });
  }

  private renderLaneSvg(lane: GitGraphLaneRow | undefined, height = 30, isMerge = false): TemplateResult {
    if (!lane) return html`<span></span>`;
    const spacing = 14;
    const width = this.colWidths.graph;
    const xOf = (idx: number) => 12 + idx * spacing;
    const nodeColor = LANE_COLORS[lane.colorIndex % LANE_COLORS.length];
    const topLanes = lane.topLanes ?? lane.activeLanes;
    const bottomLanes = lane.bottomLanes ?? lane.activeLanes;
    const incoming = (lane.incomingEdges ?? []).filter((edge) => edge.fromLane !== edge.toLane);
    const outgoing = (lane.outgoingEdges ?? lane.mergeEdges).filter((edge) => edge.fromLane !== edge.toLane);
    const topSet = new Set(topLanes);
    const incomingSources = new Set(incoming.map((edge) => edge.fromLane));
    // Lanes consumed by a collapse edge curve into the node instead of also
    // drawing a straight stub; newly-created parent lanes start with the
    // outgoing curve rather than an extra vertical segment.
    const visibleTopLanes = topLanes.filter((lIdx) => !incomingSources.has(lIdx));
    const visibleBottomLanes = bottomLanes.filter(
      (lIdx) => lIdx === lane.lane || (topSet.has(lIdx) && !incomingSources.has(lIdx))
    );
    const mid = height / 2;
    return html`
      <svg class="lane-svg" width=${width} height=${height} viewBox="0 0 ${width} ${height}" shape-rendering="geometricPrecision" aria-hidden="true" data-merge=${isMerge ? 'true' : 'false'}>
        ${visibleTopLanes.map((lIdx) => {
          const x = xOf(lIdx);
          return svg`<line x1=${x} y1="0" x2=${x} y2=${mid} stroke=${LANE_COLORS[lIdx % LANE_COLORS.length]} stroke-width="2" opacity="0.72" />`;
        })}
        ${visibleBottomLanes.map((lIdx) => {
          const x = xOf(lIdx);
          return svg`<line x1=${x} y1=${mid} x2=${x} y2=${height} stroke=${LANE_COLORS[lIdx % LANE_COLORS.length]} stroke-width="2" opacity="0.72" />`;
        })}
        ${incoming.map((edge) => {
          const x1 = xOf(edge.fromLane);
          const x2 = xOf(edge.toLane);
          return svg`<path d="M ${x1} 0 C ${x1} ${mid * 0.6}, ${x2} ${mid * 0.4}, ${x2} ${mid}" fill="none" stroke=${LANE_COLORS[edge.colorIndex % LANE_COLORS.length]} stroke-width="2" opacity="0.88" />`;
        })}
        ${outgoing.map((edge) => {
          const x1 = xOf(edge.fromLane);
          const x2 = xOf(edge.toLane);
          return svg`<path d="M ${x1} ${mid} C ${x1} ${mid + (height - mid) * 0.6}, ${x2} ${mid + (height - mid) * 0.4}, ${x2} ${height}" fill="none" stroke=${LANE_COLORS[edge.colorIndex % LANE_COLORS.length]} stroke-width="2" opacity="0.88" />`;
        })}
        ${isMerge
          ? svg`<circle cx=${xOf(lane.lane)} cy=${mid} r="6.2" fill="none" stroke=${nodeColor} stroke-width="1.4" opacity="0.5" />`
          : ''}
        ${svg`<circle cx=${xOf(lane.lane)} cy=${mid} r="4.5" fill=${nodeColor} stroke="var(--bg-editor, #ffffff)" stroke-width="1.5" />`}
      </svg>
    `;
  }

  private renderCompareHeader(): TemplateResult | string {
    if (!this.compareSha) return '';
    const base = this.commits.find((c) => c.sha === this.selectedSha);
    const target = this.commits.find((c) => c.sha === this.compareSha);
    if (!base || !target) return '';
    const renderRow = (c: GitCommit) => {
      const color = LANE_COLORS[(c.author.charCodeAt(0) || 0) % LANE_COLORS.length];
      return html`
        <div class="compare-row">
          <span class="avatar" style="background:${color}">${c.initials || c.author.slice(0, 2).toUpperCase()}</span>
          <span style="font-weight:600;">${c.author}</span>
          <span class="mono" style="color:var(--accent-fg);">${c.shortSha}</span>
          <span style="color:var(--text-3);">${c.relativeTime}</span>
          <span class="cc-msg" title=${c.subject}>${c.subject}</span>
        </div>
      `;
    };
    return html`
      <div class="compare-panel">
        <div class="compare-panel-head">
          <span>Compare</span>
          <span class="mono">${base.shortSha}</span>
          <span>↔</span>
          <span class="mono">${target.shortSha}</span>
          <button type="button" class="link-btn" @click=${() => this.emit('commit-clear-compare')}>Clear</button>
        </div>
        ${renderRow(base)}
        ${renderRow(target)}
      </div>
    `;
  }

  private renderExpandableFiles(detail: GitCommitDetail): TemplateResult {
    if (detail.files.length === 0) {
      return html`<p class="empty-desc">No changed files.</p>`;
    }
    const allExpanded = detail.files.every((f) => this.expandedFiles[f.path]);
    const toggleAll = (): void => {
      if (allExpanded) {
        this.expandedFiles = {};
      } else {
        const next: Record<string, boolean> = {};
        for (const f of detail.files) {
          next[f.path] = true;
          this.ensureFileDiff(f.path);
        }
        this.expandedFiles = next;
      }
    };
    return html`
      <div class="commit-files-head">
        <span>${this.compareSha ? `Files changed (${detail.files.length})` : `Changed files (${detail.files.length})`}</span>
        <button type="button" class="link-btn" @click=${toggleAll}>
          ${allExpanded ? 'Collapse All' : 'Expand All'}
        </button>
      </div>
      ${detail.files.map((f) => {
        const isExp = Boolean(this.expandedFiles[f.path]);
        const cached = this.commitFileDiffs[this.diffCacheKey(f.path)] ?? null;
        return html`
          <div
            class="commit-file-row ${isExp ? 'expanded' : ''}"
            role="button"
            tabindex="0"
            aria-expanded=${isExp ? 'true' : 'false'}
            @click=${() => {
              const nextExp = !isExp;
              this.expandedFiles = { ...this.expandedFiles, [f.path]: nextExp };
              if (nextExp) this.ensureFileDiff(f.path);
            }}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const nextExp = !isExp;
                this.expandedFiles = { ...this.expandedFiles, [f.path]: nextExp };
                if (nextExp) this.ensureFileDiff(f.path);
              }
            }}
          >
            <span style="display:inline-flex;color:var(--text-3);">${shellIcon(isExp ? 'chev-down' : 'chev-right', 'ic')}</span>
            <span class="file-status st-${f.status}">${f.status}</span>
            <span style="color:${formatColorForPath(f.path)};display:inline-flex;">${formatIconForPath(f.path, 'ic')}</span>
            <span class="mono" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title=${f.path}>${f.path}</span>
            <span class="mono" style="color:var(--git-add-fg);">+${f.additions}</span>
            <span class="mono" style="color:var(--git-del-fg);">−${f.deletions}</span>
            <button
              type="button"
              class="icon-btn file-hist"
              aria-label="File history"
              title="File history"
              @click=${(e: Event) => {
                e.stopPropagation();
                this.emit('open-history', { path: f.path });
              }}
            >${shellIcon('history', 'ic')}</button>
          </div>
          ${isExp
            ? html`
                <div class="commit-file-diff">
                  ${cached
                    ? html`<spectre-git-diff
                        .diff=${cached}
                        .readOnly=${true}
                        .compact=${true}
                        .sideBySide=${this.sideBySide}
                        .wordWrap=${this.wordWrap}
                        .ignoreWhitespace=${this.ignoreWhitespace}
                        .showWhitespace=${this.showWhitespace}
                        .contextLines=${this.contextLines}
                        .entireFile=${this.entireFile}
                      ></spectre-git-diff>`
                    : html`<div class="diff-loading">Loading diff…</div>`}
                </div>
              `
            : ''}
        `;
      })}
    `;
  }

  private renderChangesTab(detail: GitCommitDetail): TemplateResult {
    const changedByPath = new Map(detail.files.map((f) => [f.path, f]));
    const allEntries: ChangeTreeEntry[] = [];
    if (this.changesTreeShowAll && this.commitTreePaths.length > 0) {
      const seen = new Set<string>();
      for (const p of this.commitTreePaths) {
        seen.add(p);
        const changed = changedByPath.get(p);
        if (changed) allEntries.push(changed);
        else allEntries.push({ path: p, status: 'M', additions: 0, deletions: 0, unchanged: true });
      }
      for (const f of detail.files) {
        if (!seen.has(f.path)) allEntries.push(f);
      }
    } else {
      allEntries.push(...detail.files);
    }

    const q = this.changesTreeFilter.trim().toLowerCase();
    const visible = q ? allEntries.filter((e) => e.path.toLowerCase().includes(q)) : allEntries;
    const selected =
      allEntries.find((e) => e.path === this.changesSelectedFile) ||
      visible.find((e) => !e.unchanged) ||
      visible[0] ||
      null;

    const collectDirs = (): string[] => {
      const dirs = new Set<string>();
      for (const entry of visible) {
        const parts = entry.path.split('/').filter(Boolean);
        let cur = '';
        for (let i = 0; i < parts.length - 1; i++) {
          cur = cur ? `${cur}/${parts[i]}` : parts[i];
          dirs.add(cur);
        }
      }
      return Array.from(dirs);
    };

    const renderEntryButton = (entry: ChangeTreeEntry, depth: number): TemplateResult => {
      const base = this.changesTreeFlat ? entry.path : (entry.path.split('/').pop() || entry.path);
      const isSel = selected?.path === entry.path;
      return html`
        <button
          type="button"
          class="tree-file-row ${isSel ? 'selected' : ''} ${entry.unchanged ? 'unchanged' : ''}"
          style="padding-left:${6 + depth * 12}px"
          title=${entry.path}
          @click=${() => {
            this.changesSelectedFile = entry.path;
            if (!entry.unchanged) this.ensureFileDiff(entry.path);
          }}
        >
          ${entry.unchanged
            ? html`<span style="width:17px;flex:0 0 17px;"></span>`
            : html`<span class="file-status st-${entry.status}">${entry.status}</span>`}
          <span style="color:${formatColorForPath(entry.path)};display:inline-flex;">${formatIconForPath(entry.path, 'ic')}</span>
          <span class="tree-row-name">${base}</span>
        </button>
      `;
    };

    const renderTreeContent = (): TemplateResult | TemplateResult[] => {
      if (visible.length === 0) {
        return html`<p class="empty-desc" style="padding:10px;">No matching files.</p>`;
      }
      if (this.changesTreeFlat) {
        return visible.map((e) => renderEntryButton(e, 0));
      }
      interface Node { dirs: Map<string, Node>; files: ChangeTreeEntry[] }
      const root: Node = { dirs: new Map(), files: [] };
      for (const entry of visible) {
        const parts = entry.path.split('/').filter(Boolean);
        let cur = root;
        for (let i = 0; i < parts.length - 1; i++) {
          const seg = parts[i];
          let child = cur.dirs.get(seg);
          if (!child) {
            child = { dirs: new Map(), files: [] };
            cur.dirs.set(seg, child);
          }
          cur = child;
        }
        cur.files.push(entry);
      }
      const walk = (node: Node, prefix: string, depth: number): TemplateResult[] => {
        const out: TemplateResult[] = [];
        for (const [name, child] of Array.from(node.dirs.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
          const full = prefix ? `${prefix}/${name}` : name;
          const collapsed = Boolean(this.changesCollapsedDirs[full]);
          out.push(html`
            <button
              type="button"
              class="tree-folder-btn"
              style="padding-left:${4 + depth * 12}px"
              aria-expanded=${collapsed ? 'false' : 'true'}
              @click=${() => {
                this.changesCollapsedDirs = { ...this.changesCollapsedDirs, [full]: !collapsed };
              }}
            >
              <span style="display:inline-flex;color:var(--text-3);">${shellIcon(collapsed ? 'chev-right' : 'chev-down', 'ic')}</span>
              <span style="display:inline-flex;color:var(--git-warn);">${shellIcon('folder', 'ic')}</span>
              <span class="tree-row-name">${name}</span>
            </button>
          `);
          if (!collapsed) out.push(...walk(child, full, depth + 1));
        }
        for (const f of node.files.slice().sort((a, b) => a.path.localeCompare(b.path))) {
          out.push(renderEntryButton(f, depth));
        }
        return out;
      };
      return walk(root, '', 0);
    };

    const cachedDiff = selected && !selected.unchanged
      ? (this.commitFileDiffs[this.diffCacheKey(selected.path)] ?? null)
      : null;

    return html`
      <div class="commit-changes">
        <aside class="changes-tree-pane">
          <div class="tree-search-row">
            <input
              type="search"
              class="form-input"
              style="height:22px;font-size:11px;flex:1;min-width:0;"
              placeholder="Search files…"
              aria-label="Search files in commit changes"
              .value=${this.changesTreeFilter}
              @input=${(e: Event) => (this.changesTreeFilter = (e.target as HTMLInputElement).value)}
            />
            <button
              type="button"
              class="icon-btn ${this.changesTreeShowAll ? 'is-active' : ''}"
              aria-label="Show unchanged files"
              aria-pressed=${this.changesTreeShowAll ? 'true' : 'false'}
              title=${this.changesTreeShowAll ? 'Show changed files only' : 'Show unchanged files too'}
              @click=${() => {
                this.changesTreeShowAll = !this.changesTreeShowAll;
                if (this.changesTreeShowAll && this.commitTreePaths.length === 0) {
                  this.emit('request-commit-tree', { sha: this.targetSha() });
                }
              }}
            >${shellIcon(this.changesTreeShowAll ? 'eye-off' : 'eye', 'ic')}</button>
            <button
              type="button"
              class="icon-btn ${this.changesTreeFlat ? 'is-active' : ''}"
              aria-label="Toggle flat or folder tree"
              aria-pressed=${this.changesTreeFlat ? 'true' : 'false'}
              title=${this.changesTreeFlat ? 'Show folder tree' : 'Show flat file list'}
              @click=${() => (this.changesTreeFlat = !this.changesTreeFlat)}
            >${shellIcon('list-tree', 'ic')}</button>
            <button
              type="button"
              class="icon-btn"
              aria-label="Expand all folders"
              title="Expand all folders"
              @click=${() => (this.changesCollapsedDirs = {})}
            >${shellIcon('expand', 'ic')}</button>
            <button
              type="button"
              class="icon-btn"
              aria-label="Collapse all folders"
              title="Collapse all folders"
              @click=${() => {
                const next: Record<string, boolean> = {};
                for (const d of collectDirs()) next[d] = true;
                this.changesCollapsedDirs = next;
              }}
            >${shellIcon('collapse', 'ic')}</button>
          </div>
          <div class="tree-scroll">${renderTreeContent()}</div>
        </aside>
        <div
          class="changes-tree-splitter ${this.isResizingChangesTree ? 'dragging' : ''}"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize changed files and diff"
          title="Drag to resize · Double-click to reset"
          tabindex="0"
          @pointerdown=${this.onChangesTreeSplitDown}
          @keydown=${this.onChangesTreeSplitKey}
          @dblclick=${this.resetChangesTreeWidth}
        ></div>
        <section class="commit-diff-pane">
          ${!selected
            ? html`<div class="empty-card"><p class="empty-desc">Select a file to view changes.</p></div>`
            : selected.unchanged
              ? html`
                  <div class="strip">
                    <span class="mono" style="font-size:11.5px;font-weight:600;" title=${selected.path}>${selected.path}</span>
                    <span class="pill">Unchanged</span>
                  </div>
                  <div class="empty-card"><p class="empty-desc">This file is unchanged in this commit.</p></div>
                `
              : cachedDiff
                ? html`<spectre-git-diff
                    .diff=${cachedDiff}
                    .readOnly=${true}
                    .sideBySide=${this.sideBySide}
                    .wordWrap=${this.wordWrap}
                    .ignoreWhitespace=${this.ignoreWhitespace}
                    .showWhitespace=${this.showWhitespace}
                    .contextLines=${this.contextLines}
                    .entireFile=${this.entireFile}
                  ></spectre-git-diff>`
                : html`
                    <div class="strip">
                      <span class="mono" style="font-size:11.5px;font-weight:600;" title=${selected.path}>${selected.path}</span>
                      <span class="pill">Loading</span>
                    </div>
                    <div class="diff-loading">Loading diff for ${selected.path}…</div>
                  `}
        </section>
      </div>
    `;
  }

  private renderDetailBody(detail: GitCommitDetail): TemplateResult {
    const c = detail.commit;
    if (this.detailTab === 'changes') {
      return this.renderChangesTab(detail);
    }
    const hueColor = LANE_COLORS[(c.author.charCodeAt(0) || 0) % LANE_COLORS.length];
    return html`
      <div class="author-head">
        <span class="author-sq" style="background:${hueColor}">${c.initials || c.author.slice(0, 1).toUpperCase()}</span>
        <div class="author-meta">
          <span class="author-label">Author</span>
          <span class="author-name">${c.author}${c.authorEmail.trim() ? html` <span class="author-sub">&lt;${c.authorEmail}&gt;</span>` : ''}</span>
          <span class="author-sub">${c.dateLabel}${c.relativeTime ? ` · ${c.relativeTime}` : ''}</span>
        </div>
      </div>

      <div class="meta-grid">
        ${c.refs.length > 0
          ? html`
              <span class="meta-key">Refs</span>
              <span style="display:flex;gap:4px;flex-wrap:wrap;">
                ${c.refs.map(
                  (r) => html`<span class="pill ${r.kind === 'main' ? 'accent' : r.kind === 'tag' ? 'warn' : ''}">${r.label}</span>`
                )}
              </span>
            `
          : ''}
        <span class="meta-key">SHA</span>
        <span class="sha-line mono">
          <span>${c.sha}</span>
          <button
            type="button"
            class="icon-btn"
            aria-label="Copy SHA"
            title="Copy SHA"
            @click=${() => void copyPlainText(c.sha).then((ok) => showToast(ok ? `Copied ${c.shortSha}` : 'Copy failed', ok ? 'success' : 'error'))}
          >${shellIcon('copy', 'ic')}</button>
        </span>
        <span class="meta-key">Parents</span>
        <span>
          ${c.parents.length === 0
            ? html`<span class="author-sub">(root)</span>`
            : c.parents.map(
                (p) => html`<button type="button" class="parent-link" @click=${() => this.emit('commit-select', { sha: p })}>${p.slice(0, 7)}</button>`
              )}
        </span>
      </div>

      <div class="detail-divider"></div>
      <h2 class="detail-subject">${c.subject}</h2>
      ${c.body ? html`<p class="empty-desc" style="white-space:pre-wrap;margin:2px 0 0;">${c.body}</p>` : ''}

      <div class="detail-divider"></div>
      ${this.renderExpandableFiles(detail)}
    `;
  }

  render(): TemplateResult {
    const visible = this.filteredCommits();
    const lanes = computeGraphLanes(visible);
    const layout: 'horizontal' | 'vertical' = this.listLayout === 'vertical' ? 'vertical' : 'horizontal';
    const focusTarget = this.graphOnly
      ? 'commit graph'
      : this.detailTab === 'changes'
        ? 'changes'
        : 'commit details';
    const focusEnterLabel = `Focus ${focusTarget}`;
    const focusExitLabel = `Exit focused ${focusTarget}`;
    const focusDisabled = !this.detailExpanded && !this.graphOnly && !this.detail;

    return html`
      <div class="strip graph-topbar">
        <div class="git-tabs" role="tablist" aria-label="Git workspace views">
          <button
            type="button"
            role="tab"
            class="git-tab"
            aria-selected=${this.graphOnly ? 'true' : 'false'}
            @click=${() => {
              this.graphOnly = true;
            }}
          >
            Graph <span class="pill mono" title=${`${visible.length} commit${visible.length === 1 ? '' : 's'}`}>${visible.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="git-tab"
            aria-selected=${!this.graphOnly && this.detailTab === 'commit' ? 'true' : 'false'}
            @click=${() => {
              this.graphOnly = false;
              this.detailTab = 'commit';
            }}
          >Commit</button>
          <button
            type="button"
            role="tab"
            class="git-tab"
            aria-selected=${!this.graphOnly && this.detailTab === 'changes' ? 'true' : 'false'}
            @click=${() => {
              this.graphOnly = false;
              this.detailTab = 'changes';
            }}
          >
            Changes ${this.detail ? html`<span class="pill mono">${this.detail.files.length}</span>` : ''}
          </button>
        </div>
        ${this.activeFilterChips.length > 0
          ? html`
              <div class="strip-filters" role="status" aria-label="Active commit filters">
                ${this.activeFilterChips.map(
                  (chip) => html`
                    <span class="filter-chip" title=${`Filtered by ${chip.label}`}>
                      <span>${chip.label}</span>
                      <button
                        type="button"
                        aria-label="Remove filter ${chip.label}"
                        @click=${() => this.emit('remove-filter-chip', { key: chip.key })}
                      >×</button>
                    </span>
                  `
                )}
                ${this.activeFilterChips.length > 1
                  ? html`<button type="button" class="link-btn" @click=${() => this.emit('clear-all-filters')}>Clear all</button>`
                  : ''}
              </div>
            `
          : ''}
        ${this.searchQuery.trim()
          ? html`<span class="pill accent" title=${`Filtered by "${this.searchQuery.trim()}"`}>Filtered</span>`
          : ''}
        <span style="flex:1;"></span>
        ${!this.hideSearchInput
          ? html`
              <select
                class="form-input"
                style="width:94px;height:22px;font-size:11px;padding:0 4px;"
                aria-label="Search field"
                .value=${this.searchField}
                @change=${(e: Event) => {
                  this.searchField = (e.target as HTMLSelectElement).value as 'all' | 'message' | 'author' | 'sha';
                }}
              >
                <option value="all">All fields</option>
                <option value="message">Message</option>
                <option value="author">Author</option>
                <option value="sha">SHA</option>
              </select>
              <input
                type="search"
                class="form-input"
                style="max-width:200px;height:22px;font-size:11px;"
                placeholder="Search commits…"
                aria-label="Search commits"
                .value=${this.searchQuery}
                @input=${(e: Event) => {
                  this.searchQuery = (e.target as HTMLInputElement).value;
                }}
              />
            `
          : ''}
        ${this.compareSha
          ? html`<button type="button" class="btn xs" @click=${() => this.emit('commit-clear-compare')}>Clear compare</button>`
          : ''}
        <div class="layout-toggle" role="group" aria-label="Commit list layout">
          <button
            type="button"
            class="icon-btn"
            aria-label="Horizontal commit list layout"
            aria-pressed=${layout === 'horizontal' ? 'true' : 'false'}
            title="Horizontal: commit list above details"
            @click=${() => this.emit('commit-list-layout-change', { layout: 'horizontal' })}
          >
            <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2"></rect>
              <path d="M3 10h18"></path>
              <path d="M8 7h5M8 14h7"></path>
            </svg>
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Vertical commit list layout"
            aria-pressed=${layout === 'vertical' ? 'true' : 'false'}
            title="Vertical: commit list beside details"
            @click=${() => this.emit('commit-list-layout-change', { layout: 'vertical' })}
          >
            <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2"></rect>
              <path d="M10 4v16"></path>
              <path d="M5.5 8h2M12.5 8h5"></path>
            </svg>
          </button>
        </div>
        <button
          type="button"
          class="icon-btn"
          aria-label="Commit actions"
          aria-haspopup="menu"
          aria-expanded=${this.contextMenu?.anchor === 'button' && this.contextMenu.sha === this.detail?.commit.sha ? 'true' : 'false'}
          title=${this.detail ? 'Commit actions' : 'Select a commit for actions'}
          ?disabled=${!this.detail}
          @click=${(e: MouseEvent) => {
            e.stopPropagation();
            if (!this.detail) return;
            const { sha, shortSha } = this.detail.commit;
            if (this.contextMenu?.anchor === 'button' && this.contextMenu.sha === sha) {
              this.contextMenu = null;
              return;
            }
            const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
            this.openCommitMenu(rect.right - 180, rect.bottom + 4, sha, shortSha, 'button');
          }}
        >
          ${shellIcon('more', 'ic')}
        </button>
        <button
          type="button"
          class="icon-btn ${this.detailExpanded ? 'is-active' : ''}"
          aria-label=${this.detailExpanded ? focusExitLabel : focusEnterLabel}
          title=${this.detailExpanded ? 'Exit focus view (Esc)' : focusEnterLabel}
          aria-pressed=${this.detailExpanded ? 'true' : 'false'}
          ?disabled=${focusDisabled}
          @click=${(e: MouseEvent) => {
            e.stopPropagation();
            this.setDetailExpanded(!this.detailExpanded);
          }}
        >
          ${this.detailExpanded
            ? html`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"></path></svg>`
            : shellIcon('fullscreen', 'ic')}
        </button>
      </div>

      <div class="split ${this.graphOnly ? 'graph-only' : ''}">
        <div class="list" role="listbox" aria-label="Commit history">
          ${this.renderColumnHeader()}
          ${visible.length === 0
            ? html`<div class="empty-card"><p class="empty-desc">No commits match your filter.</p></div>`
            : visible.map((c, idx) => {
                const isSelected = c.sha === this.selectedSha;
                const isCompare = c.sha === this.compareSha;
                const hueColor = LANE_COLORS[(c.author.charCodeAt(0) || 0) % LANE_COLORS.length];
                return html`
                  <div
                    class="row ${layout} ${isSelected ? 'selected' : ''} ${isCompare ? 'compare' : ''}"
                    role="option"
                    aria-selected=${isSelected ? 'true' : 'false'}
                    data-sha=${c.sha}
                    @click=${(e: MouseEvent) => {
                      if ((e.ctrlKey || e.metaKey) && this.selectedSha && c.sha !== this.selectedSha) {
                        this.emit('commit-compare', { baseSha: this.selectedSha, targetSha: c.sha });
                      } else {
                        this.emit('commit-select', { sha: c.sha });
                      }
                    }}
                    @contextmenu=${(e: MouseEvent) => {
                      e.preventDefault();
                      e.stopPropagation();
                      this.emit('commit-select', { sha: c.sha });
                      this.openCommitMenu(e.clientX, e.clientY, c.sha, c.shortSha);
                    }}
                    @dblclick=${() => {
                      this.emit('commit-select', { sha: c.sha });
                      this.graphOnly = false;
                      this.setDetailExpanded(true);
                    }}
                  >
                    ${layout === 'vertical'
                      ? html`
                          <span class="cell-graph">${this.renderLaneSvg(lanes[idx], 48, c.parents.length > 1)}</span>
                          <div class="graph-v-content">
                            <div class="graph-v-top">
                              <span class="author" title=${c.author}>
                                <span class="avatar" style="background:${hueColor}">${c.initials || c.author.slice(0, 2).toUpperCase()}</span>
                                <span class="author-text">${c.author}</span>
                              </span>
                              <span class="time">${c.relativeTime}</span>
                              <span class="sha mono">${c.shortSha}</span>
                            </div>
                            <div class="graph-v-bottom">
                              ${c.refs.slice(0, 3).map(
                                (r) => html`<span class="pill ${r.kind === 'main' ? 'accent' : r.kind === 'tag' ? 'warn' : ''}">${r.label}</span>`
                              )}
                              <span class="msg-text" title=${c.subject}>${c.subject}</span>
                            </div>
                          </div>
                        `
                      : this.columnOrder.map((id) => this.renderCell(id, c, lanes[idx]))}
                  </div>
                `;
              })}
        </div>

        <div
          class="graph-h-splitter ${this.isResizingSplit ? 'dragging' : ''}"
          role="separator"
          tabindex="0"
          aria-orientation=${layout === 'vertical' ? 'vertical' : 'horizontal'}
          aria-label="Resize commit list and details"
          title=${`Drag to resize · Double-click to reset (${layout} layout)`}
          @pointerdown=${this.onSplitDown}
          @dblclick=${this.resetSplitRatio}
        ></div>

        <div class="detail">
          ${this.renderCompareHeader()}
          <div class="detail-body ${this.detailTab === 'changes' ? 'changes-mode' : ''}">
            ${this.detail
              ? this.renderDetailBody(this.detail)
              : html`<p class="empty-desc" style="padding:12px;">Select a commit above to inspect metadata and changed files. Ctrl/Cmd+Click another commit to compare.</p>`}
          </div>
        </div>
      </div>

      ${this.contextMenu
        ? html`
            <div
              class="ctx-menu"
              role="menu"
              style="left:${this.contextMenu.x}px;top:${this.contextMenu.y}px"
              @click=${(e: Event) => e.stopPropagation()}
            >
              <button
                type="button"
                class="ctx-item"
                role="menuitem"
                @click=${() => {
                  const m = this.contextMenu!;
                  this.contextMenu = null;
                  void copyPlainText(m.sha).then((ok) =>
                    showToast(ok ? `Copied ${m.shortSha}` : 'Copy failed', ok ? 'success' : 'error')
                  );
                }}
              >${shellIcon('copy', 'ic')} Copy SHA</button>
              <div class="ctx-sep"></div>
              <button
                type="button"
                class="ctx-item"
                role="menuitem"
                @click=${() => {
                  const sha = this.contextMenu!.sha;
                  this.contextMenu = null;
                  this.emit('commit-action', { action: 'branch', sha });
                }}
              >${shellIcon('branch', 'ic')} New branch here…</button>
              <button
                type="button"
                class="ctx-item"
                role="menuitem"
                @click=${() => {
                  const sha = this.contextMenu!.sha;
                  this.contextMenu = null;
                  this.emit('commit-action', { action: 'tag', sha });
                }}
              >${shellIcon('tag', 'ic')} New tag here…</button>
              <button
                type="button"
                class="ctx-item"
                role="menuitem"
                @click=${() => {
                  const sha = this.contextMenu!.sha;
                  this.contextMenu = null;
                  this.emit('commit-action', { action: 'detach', sha });
                }}
              >${shellIcon('commit', 'ic')} Checkout detached</button>
              <div class="ctx-sep"></div>
              <button
                type="button"
                class="ctx-item"
                role="menuitem"
                @click=${() => {
                  const sha = this.contextMenu!.sha;
                  this.contextMenu = null;
                  this.emit('commit-action', { action: 'cherry-pick', sha });
                }}
              >Cherry-pick</button>
              <button
                type="button"
                class="ctx-item"
                role="menuitem"
                @click=${() => {
                  const sha = this.contextMenu!.sha;
                  this.contextMenu = null;
                  this.emit('commit-action', { action: 'revert', sha });
                }}
              >Revert</button>
              <div class="ctx-sep"></div>
              <button
                type="button"
                class="ctx-item danger"
                role="menuitem"
                @click=${() => {
                  const sha = this.contextMenu!.sha;
                  this.contextMenu = null;
                  this.emit('commit-action', { action: 'reset', sha });
                }}
              >Reset branch here…</button>
            </div>
          `
        : ''}
    `;
  }
}

customElements.define('spectre-git-graph', SpectreGitGraph);
