import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { gitService } from '../../state/git/git-service';
import {
  GIT_ACCOUNT_PROVIDERS,
  gitAccounts,
  providerInfo,
  type GitAccount,
  type GitAccountServer
} from '../../state/git/git-accounts';
import { projectManager } from '../../state/project-manager';
import type {
  GitBlameLine,
  GitBranch,
  GitCapabilities,
  GitCommit,
  GitCommitDetail,
  GitConflictData,
  GitDiffFile,
  GitDiffHunk,
  GitFileEntry,
  GitignorePreset,
  GitLogEntry,
  GitMode,
  GitRebaseTodoItem,
  GitReflogEntry,
  GitRemoteInfo,
  GitResetMode,
  GitStash,
  GitStatus,
  GitTag
} from '../../core/git/types';
import { shellIcon, formatColorForPath, formatIconForPath } from '../../ui/shell-icons';
import { showToast } from '../../ui/toast';
import { gitSharedStyles } from '../../ui/git/git-styles';
import '../../ui/git/git-console-window';
import '../../ui/git/git-dialogs';
import '../../ui/git/git-diff-view';
import '../../ui/git/git-graph-view';
import '../../ui/git/git-history-view';
import type { SpectreGitConsole } from '../../ui/git/git-console-window';
import type { GitDialogKind, GitDialogState } from '../../ui/git/git-dialogs';

type GitView = 'changes' | 'graph' | 'stashes' | 'history';
type SearchField = 'all' | 'message' | 'author' | 'sha';

const CHANGES_SPLIT_KEY = 'spectre_git_changes_split';

const SEARCH_FIELD_OPTIONS: Array<{ id: SearchField; label: string }> = [
  { id: 'all', label: 'All fields' },
  { id: 'message', label: 'Commit message' },
  { id: 'author', label: 'Author' },
  { id: 'sha', label: 'SHA' }
];

export class SpectreGitWorkspace extends LitElement {
  static properties = {
    mode: { type: String, state: true },
    capabilities: { type: Object, state: true },
    repoInitialized: { type: Boolean, state: true },
    hasProvider: { type: Boolean, state: true },
    status: { type: Object, state: true },
    commits: { type: Array, state: true },
    branches: { type: Array, state: true },
    tags: { type: Array, state: true },
    stashes: { type: Array, state: true },
    reflog: { type: Array, state: true },
    remotes: { type: Array, state: true },
    logs: { type: Array, state: true },
    hasUnreadLogError: { type: Boolean, state: true },
    gitView: { type: String, state: true },
    selectedFile: { type: String, state: true },
    selectedStaged: { type: Boolean, state: true },
    activeDiff: { type: Object, state: true },
    activeConflict: { type: Object, state: true },
    sideBySide: { type: Boolean, state: true },
    wordWrap: { type: Boolean, state: true },
    ignoreWhitespace: { type: Boolean, state: true },
    showWhitespace: { type: Boolean, state: true },
    contextLines: { type: Number, state: true },
    entireFile: { type: Boolean, state: true },
    fileFilter: { type: String, state: true },
    graphSearch: { type: String, state: true },
    graphSearchField: { type: String, state: true },
    refFilter: { type: String, state: true },
    searchMenuOpen: { type: Boolean, state: true },
    branchFilters: { type: Array, state: true },
    hiddenRefs: { type: Array, state: true },
    sidebarExpanded: { type: Object, state: true },
    showAllTags: { type: Boolean, state: true },
    selectedStashIdx: { type: Number, state: true },
    commitSubject: { type: String, state: true },
    commitBody: { type: String, state: true },
    amendMode: { type: Boolean, state: true },
    commitMenuOpen: { type: Boolean, state: true },
    selectedCommitSha: { type: String, state: true },
    compareCommitSha: { type: String, state: true },
    commitDetail: { type: Object, state: true },
    commitFileDiffs: { type: Object, state: true },
    commitTreePaths: { type: Array, state: true },
    historyPath: { type: String, state: true },
    fileHistory: { type: Array, state: true },
    fileBlame: { type: Array, state: true },
    consoleOpen: { type: Boolean, state: true },
    consoleMinimized: { type: Boolean, state: true },
    consoleMaximized: { type: Boolean, state: true },
    consoleTab: { type: String, state: true },
    consoleFilter: { type: String, state: true },
    dialogKind: { type: String, state: true },
    dialogTargetSha: { type: String, state: true },
    dialogBranchName: { type: String, state: true },
    dialogError: { type: String, state: true },
    undoMenuOpen: { type: Boolean, state: true },
    stashMenuOpen: { type: Boolean, state: true },
    repoMenuOpen: { type: Boolean, state: true },
    branchPopoverOpen: { type: Boolean, state: true },
    branchPopoverFilter: { type: String, state: true },
    branchContextMenu: { type: Object, state: true },
    gitignorePreset: { type: String, state: true },
    sidebarWidth: { type: Number, state: true },
    isResizingSidebar: { type: Boolean, state: true },
    changesSplitRatio: { type: Number, state: true },
    isResizingChanges: { type: Boolean, state: true },
    detailFocused: { type: Boolean, state: true },
    commitListLayout: { type: String, state: true },
    hideSidebar: { type: Boolean },
    busy: { type: Boolean, state: true },
    gitError: { type: String, state: true },
    collapsedDirs: { type: Object, state: true },
    accounts: { type: Array, state: true },
    activeAccountId: { type: String, state: true },
    accountsOpen: { type: Boolean, state: true },
    selectedAccountId: { type: String, state: true },
    accountsTab: { type: String, state: true },
    addingAccount: { type: Boolean, state: true },
    newAccountServer: { type: String, state: true },
    newAccountHost: { type: String, state: true },
    newAccountUsername: { type: String, state: true },
    newAccountToken: { type: String, state: true },
    accountFormError: { type: String, state: true },
    tokenEditing: { type: Boolean, state: true },
    tokenDraft: { type: String, state: true }
  };

  declare mode: GitMode;
  declare capabilities: GitCapabilities;
  declare repoInitialized: boolean;
  declare hasProvider: boolean;
  declare status: GitStatus;
  declare commits: GitCommit[];
  declare branches: GitBranch[];
  declare tags: GitTag[];
  declare stashes: GitStash[];
  declare reflog: GitReflogEntry[];
  declare remotes: GitRemoteInfo[];
  declare logs: GitLogEntry[];
  declare hasUnreadLogError: boolean;
  declare gitView: GitView;
  declare selectedFile: string;
  declare selectedStaged: boolean;
  declare activeDiff: GitDiffFile | null;
  declare activeConflict: GitConflictData | null;
  declare sideBySide: boolean;
  declare wordWrap: boolean;
  declare ignoreWhitespace: boolean;
  declare showWhitespace: boolean;
  declare contextLines: number;
  declare entireFile: boolean;
  declare fileFilter: string;
  declare graphSearch: string;
  declare graphSearchField: SearchField;
  declare refFilter: string;
  declare searchMenuOpen: boolean;
  declare branchFilters: string[];
  declare hiddenRefs: string[];
  declare sidebarExpanded: Record<string, boolean>;
  declare showAllTags: boolean;
  declare selectedStashIdx: number;
  declare commitSubject: string;
  declare commitBody: string;
  declare amendMode: boolean;
  declare commitMenuOpen: boolean;
  declare selectedCommitSha: string;
  declare compareCommitSha: string;
  declare commitDetail: GitCommitDetail | null;
  declare commitFileDiffs: Record<string, GitDiffFile>;
  declare commitTreePaths: string[];
  declare historyPath: string;
  declare fileHistory: GitCommit[];
  declare fileBlame: GitBlameLine[];
  declare consoleOpen: boolean;
  declare consoleMinimized: boolean;
  declare consoleMaximized: boolean;
  declare consoleTab: 'activity' | 'console';
  declare consoleFilter: 'all' | 'errors';
  declare dialogKind: GitDialogKind;
  declare dialogTargetSha: string;
  declare dialogBranchName: string;
  declare dialogError: string | null;
  declare undoMenuOpen: boolean;
  declare stashMenuOpen: boolean;
  declare repoMenuOpen: boolean;
  declare branchPopoverOpen: boolean;
  declare branchPopoverFilter: string;
  declare branchContextMenu: { x: number; y: number; branch: string; isCurrent: boolean } | null;
  declare gitignorePreset: GitignorePreset;
  declare sidebarWidth: number;
  declare isResizingSidebar: boolean;
  declare changesSplitRatio: number | null;
  declare isResizingChanges: boolean;
  declare detailFocused: boolean;
  declare commitListLayout: 'horizontal' | 'vertical';
  declare hideSidebar: boolean;
  declare busy: boolean;
  declare gitError: string;
  declare collapsedDirs: Record<string, boolean>;
  declare accounts: GitAccount[];
  declare activeAccountId: string;
  declare accountsOpen: boolean;
  declare selectedAccountId: string;
  declare accountsTab: 'account' | 'repos';
  declare addingAccount: boolean;
  declare newAccountServer: GitAccountServer;
  declare newAccountHost: string;
  declare newAccountUsername: string;
  declare newAccountToken: string;
  declare accountFormError: string;
  declare tokenEditing: boolean;
  declare tokenDraft: string;

  private subs: Subscription[] = [];

  static styles = [
    gitSharedStyles,
    css`
      :host {
        display: flex;
        flex: 1 1 auto;
        position: relative;
        width: 100%;
        height: 100%;
        min-width: 0;
        min-height: 0;
        background: var(--bg-chrome, #f7f8fa);
        overflow: hidden;
      }
      .git-notices {
        position: absolute;
        top: 38px;
        right: 10px;
        z-index: 45;
        display: flex;
        flex-direction: column;
        gap: 4px;
        max-width: min(420px, calc(100% - 20px));
        pointer-events: none;
      }
      .git-notice {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 5px 8px;
        border: 1px solid var(--git-border-strong, #cfd4db);
        border-radius: 8px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 10px 24px rgba(15, 23, 42, 0.16));
        color: var(--text, #1c2026);
        font-size: 11.5px;
        line-height: 1.25;
        pointer-events: auto;
      }
      .git-notice.is-error {
        border-color: var(--git-danger-border, rgba(209, 67, 67, 0.4));
        background: var(--git-danger-soft, rgba(209, 67, 67, 0.12));
        color: var(--git-danger, #d14343);
      }
      .git-notice .btn.xs {
        height: 20px;
        padding: 0 6px;
        font-size: 10.5px;
        flex-shrink: 0;
      }
      .git-spinner {
        width: 12px;
        height: 12px;
        flex: 0 0 12px;
        border: 1.5px solid var(--border, #e3e6ea);
        border-top-color: var(--accent, #0ea5b4);
        border-radius: 50%;
        animation: git-spin 0.7s linear infinite;
      }
      @keyframes git-spin {
        to { transform: rotate(360deg); }
      }
      .git-loading-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        padding: 32px 28px;
        color: var(--text-2, #5b6471);
        font-size: 12px;
        text-align: center;
      }
      .git-loading-card .git-spinner {
        width: 22px;
        height: 22px;
        flex-basis: 22px;
        border-width: 2px;
      }
      .git-initial-loading {
        flex: 1;
        min-height: 0;
        display: grid;
        place-items: center;
        padding: 24px;
        background: var(--bg-chrome, #f7f8fa);
      }
      .git-initial-loading .git-loading-card {
        width: min(360px, 100%);
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 12px;
        background: var(--bg-raised, #ffffff);
      }
      .shell {
        display: grid;
        grid-template-columns: var(--git-sidebar-w, 260px) 5px minmax(0, 1fr);
        flex: 1;
        min-width: 0;
        min-height: 0;
      }
      .shell.hide-sidebar {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr);
      }
      .shell.hide-sidebar > .sidebar,
      .shell.hide-sidebar > .git-splitter {
        display: none;
      }
      .search-field-btn {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        width: 78px;
        flex: 0 0 78px;
        height: 100%;
        padding: 0 3px 0 5px;
        border: 0;
        border-right: 1px solid var(--border, #e3e6ea);
        background: transparent;
        color: var(--text-2, #5b6471);
        font-family: inherit;
        font-size: 10px;
        white-space: nowrap;
        cursor: pointer;
        overflow: hidden;
      }
      .search-field-btn:hover { color: var(--text, #1c2026); }
      .search-field-btn .search-field-label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .search-field-btn .ic { width: 11px; height: 11px; flex: 0 0 11px; }
      .ref-section-btn {
        color: var(--text, #1c2026);
      }
      .ref-section-btn .ic {
        width: 12px;
        height: 12px;
        color: var(--text-3, #8a93a0);
      }
      .ref-list {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .tags-show-all {
        display: block;
        padding: 3px 8px 3px 28px;
        color: var(--text-2, #5b6471);
        font-size: 11px;
        font-weight: 600;
        text-align: left;
      }
      .tags-show-all:hover {
        color: var(--text, #1c2026);
        text-decoration: none;
      }
      .git-splitter {
        position: relative;
        cursor: col-resize;
        touch-action: none;
        background: transparent;
        border-left: 1px solid var(--border, #e3e6ea);
        box-sizing: border-box;
        z-index: 5;
      }
      .git-splitter:focus-visible {
        outline: 1px solid var(--accent, #0ea5b4);
        outline-offset: -1px;
      }
      .git-splitter:hover,
      .git-splitter.dragging {
        border-left-color: var(--accent, #0ea5b4);
        box-shadow: inset 1px 0 0 var(--accent, #0ea5b4);
      }
      .sidebar {
        position: relative;
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        background: var(--bg-chrome, #f7f8fa);
        container-type: inline-size;
      }
      .repo-toolbar {
        display: flex;
        align-items: center;
        gap: 3px;
        flex: 1;
        min-width: 0;
      }
      /* Keep every repository action + the overflow menu reachable when the
         Git sidebar is dragged down to its 200px minimum width. */
      @container (max-width: 235px) {
        .sidebar > .strip {
          padding: 0 3px;
          gap: 2px;
        }
        .repo-toolbar {
          gap: 1px;
        }
        .repo-toolbar .sep {
          display: none;
        }
        .repo-toolbar .icon-btn,
        .sidebar > .strip > .icon-btn {
          width: 22px;
        }
        .repo-toolbar .repo-action-chev {
          width: 12px;
        }
      }
      .sep {
        width: 1px;
        height: 14px;
        margin: 0 3px;
        background: var(--border, #e3e6ea);
      }
      .badge-dot {
        position: absolute;
        top: 2px;
        right: 2px;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--git-danger);
        border: 1.5px solid var(--bg-chrome, #f7f8fa);
      }
      .badge-num {
        position: absolute;
        top: -2px;
        right: -2px;
        min-width: 13px;
        height: 13px;
        padding: 0 2px;
        border-radius: 999px;
        background: var(--accent, #0ea5b4);
        color: #fff;
        font-size: 8.5px;
        font-weight: 700;
        display: grid;
        place-items: center;
      }
      .nav-list {
        padding: 6px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .nav-btn {
        display: flex;
        align-items: center;
        gap: 7px;
        width: 100%;
        height: 28px;
        padding: 0 8px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--text-2, #5b6471);
        font-family: inherit;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        text-align: left;
      }
      .nav-btn:hover { background: var(--git-row-hover); color: var(--text); }
      .nav-btn.active { background: var(--accent-soft); color: var(--accent-fg); font-weight: 600; }
      .repo-action-split {
        display: inline-flex;
        align-items: center;
      }
      .repo-action-chev {
        display: inline-grid;
        place-items: center;
        width: 14px;
        height: 24px;
        margin-left: -2px;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--text-3, #8a93a0);
        cursor: pointer;
      }
      .repo-action-chev:hover:not(:disabled),
      .repo-action-chev.is-active {
        background: var(--git-row-hover);
        color: var(--text, #1c2026);
      }
      .repo-action-chev:disabled { opacity: 0.4; cursor: not-allowed; }
      .sidebar-filter {
        position: relative;
        padding: 6px 6px 4px;
      }
      .filter-input-wrap {
        display: flex;
        align-items: center;
        gap: 4px;
        height: 25px;
        padding: 0 5px 0 7px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 6px;
        background: var(--bg-input, #ffffff);
      }
      .filter-input-wrap:focus-within {
        border-color: var(--accent, #0ea5b4);
        box-shadow: 0 0 0 2px var(--accent-ring, rgba(14, 165, 180, 0.2));
      }
      .filter-input-wrap > .ic { color: var(--text-3, #8a93a0); width: 12px; height: 12px; }
      .filter-input {
        flex: 1;
        min-width: 0;
        height: 100%;
        border: 0;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: inherit;
        font-size: 11px;
        outline: none;
      }
      .filter-clear-btn {
        display: inline-grid;
        place-items: center;
        width: 16px;
        height: 16px;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--text-3, #8a93a0);
        cursor: pointer;
      }
      .filter-clear-btn:hover { background: var(--git-row-hover); color: var(--text, #1c2026); }
      .side-scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 6px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .side-scroll.changes-scroll {
        padding: 0;
        overflow: hidden;
        gap: 0;
      }
      .changes-sections {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .file-section {
        min-height: 0;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .file-section.unstaged {
        flex: 1 1 auto;
      }
      .file-section.unstaged.has-split {
        flex: var(--unstaged-flex, 0.55) 1 0;
      }
      .file-section.staged {
        flex: 0 1 auto;
        max-height: 46%;
      }
      .file-section.staged.has-split {
        flex: var(--staged-flex, 0.45) 1 0;
        max-height: none;
      }
      .zero-state-wrap {
        flex: 1;
        min-height: 0;
        display: grid;
        place-items: center;
        padding: 24px;
        overflow: auto;
      }
      .zero-state-wrap .empty-card {
        margin: 0;
      }
      .zero-state-select {
        min-width: 196px;
        width: auto;
      }
      .change-file-list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 2px 6px 6px;
      }
      .file-section-empty {
        padding: 10px 8px;
        font-size: 11px;
        color: var(--text-3, #8a93a0);
      }
      .changes-splitter {
        flex: 0 0 7px;
        height: 7px;
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: row-resize;
        touch-action: none;
        outline: none;
        border: 0;
        background: transparent;
      }
      .changes-splitter::before {
        content: '';
        position: absolute;
        left: 0;
        right: 0;
        top: 3px;
        height: 1px;
        background: var(--border, #e3e6ea);
        transition: background 0.12s ease;
      }
      .changes-splitter:hover::before,
      .changes-splitter:focus-visible::before,
      .changes-splitter.dragging::before {
        background: var(--git-accent-border, rgba(14, 165, 180, 0.38));
      }
      .changes-splitter:focus-visible {
        box-shadow: inset 0 0 0 1px var(--git-accent-border, rgba(14, 165, 180, 0.38));
      }
      .ref-section-btn {
        display: flex;
        align-items: center;
        gap: 5px;
        width: 100%;
        height: 24px;
        padding: 0 6px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--text-2, #5b6471);
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
        text-align: left;
      }
      .ref-section-btn:hover { background: var(--git-row-hover); color: var(--text, #1c2026); }
      .ref-row {
        display: flex;
        align-items: center;
        gap: 2px;
        border-radius: 5px;
      }
      .ref-row:hover { background: var(--git-row-hover); }
      .ref-row.active { background: var(--accent-soft); color: var(--accent-fg); }
      .ref-row-main {
        flex: 1;
        min-width: 0;
        display: flex;
        align-items: center;
        gap: 6px;
        height: 25px;
        padding: 0 6px;
        border: 0;
        background: transparent;
        color: inherit;
        font-family: inherit;
        font-size: 11.5px;
        text-align: left;
        cursor: pointer;
      }
      .ref-action-btn {
        display: inline-grid;
        place-items: center;
        width: 20px;
        height: 20px;
        flex: 0 0 20px;
        padding: 0;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: var(--text-3, #8a93a0);
        cursor: pointer;
        opacity: 0;
      }
      .ref-row:hover .ref-action-btn,
      .ref-row:focus-within .ref-action-btn,
      .ref-action-btn.is-on,
      .ref-action-btn.always-on { opacity: 1; }
      .ref-action-btn:hover:not(:disabled) { background: rgba(0, 0, 0, 0.06); color: var(--text, #1c2026); }
      .ref-action-btn.is-on { color: var(--accent-fg, #087f8c); }
      .ref-action-btn:disabled { opacity: 0.25; cursor: not-allowed; }
      .ref-meta { font-size: 10px; font-weight: 600; color: var(--accent-fg); }
      .ref-meta.warn { color: var(--git-warn); }
      .popover.bottom-pop {
        top: auto;
        bottom: 8px;
        right: 6px;
        left: 6px;
        width: auto;
      }
      .popover.search-pop {
        top: 34px;
        left: 6px;
        right: auto;
        width: 170px;
      }
      .composer-subject-row {
        position: relative;
        display: flex;
        align-items: center;
      }
      .composer-subject-row .form-input {
        padding-right: 46px;
      }
      .char-count {
        position: absolute;
        right: 8px;
        font-family: var(--font-mono);
        font-size: 10px;
        color: var(--text-3, #8a93a0);
        pointer-events: none;
      }
      .composer-hint {
        font-size: 10.5px;
        color: var(--text-3, #8a93a0);
      }
      .commit-split {
        position: relative;
        display: inline-flex;
        align-items: center;
      }
      .commit-split-main {
        border-top-right-radius: 0;
        border-bottom-right-radius: 0;
      }
      .commit-split-caret {
        padding: 0 6px;
        border-top-left-radius: 0;
        border-bottom-left-radius: 0;
        border-left: 1px solid rgba(255, 255, 255, 0.28);
      }
      .commit-split-menu {
        position: absolute;
        bottom: calc(100% + 5px);
        right: 0;
        min-width: 176px;
        padding: 4px;
        border: 1px solid var(--git-border-strong);
        border-radius: 8px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 12px 28px rgba(0, 0, 0, 0.16));
        z-index: 50;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .ctx-menu {
        position: fixed;
        z-index: 9500;
        min-width: 176px;
        padding: 4px;
        border: 1px solid var(--git-border-strong);
        border-radius: 8px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 12px 28px rgba(15, 23, 42, 0.16));
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .ctx-sep { height: 1px; margin: 3px 6px; background: var(--border, #e3e6ea); }
      .section-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 3px 6px;
        font-size: 11.5px;
        font-weight: 600;
        color: var(--text, #1c2026);
      }
      .section-head-left {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .section-count {
        min-width: 16px;
        height: 16px;
        padding: 0 5px;
        border-radius: 999px;
        background: var(--bg-hover, #ebeef2);
        color: var(--text-2, #5b6471);
        font-family: var(--font-mono);
        font-size: 10px;
        font-weight: 600;
        line-height: 16px;
        text-align: center;
      }
      .section-head .btn.xs {
        height: 21px;
        padding: 0 8px;
        font-size: 11px;
      }
      .tree-folder {
        display: flex;
        align-items: center;
        gap: 5px;
        width: 100%;
        min-width: 0;
        height: 25px;
        padding: 0 6px;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: inherit;
        font-size: 12px;
        text-align: left;
        cursor: pointer;
      }
      .tree-folder:hover {
        background: var(--git-row-hover);
      }
      .tree-chev {
        width: 12px;
        flex: 0 0 12px;
        display: inline-flex;
        color: var(--text-3, #8a93a0);
      }
      .tree-folder-ic {
        display: inline-flex;
        color: var(--git-warn, #d97706);
        flex-shrink: 0;
      }
      .tree-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .file-row {
        display: flex;
        align-items: center;
        gap: 6px;
        height: 26px;
        padding: 0 6px;
        border-radius: 5px;
        cursor: pointer;
        font-size: 11.5px;
      }
      .file-row:hover { background: var(--git-row-hover); }
      .file-row.selected { background: var(--accent-soft); }
      .file-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .file-row .row-act { opacity: 0; }
      .file-row:hover .row-act, .file-row:focus-within .row-act { opacity: 1; }
      .main {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        background: var(--bg-editor, #ffffff);
      }
      .composer {
        flex: 0 0 auto;
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 8px 10px;
        border-top: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .composer-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      textarea.form-input {
        height: auto;
        min-height: 46px;
        padding: 6px 8px;
        resize: vertical;
      }
      .banner {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        padding: 7px 12px;
        border-top: 1px solid var(--git-warn-border);
        background: var(--git-warn-bg);
        font-size: 12px;
      }
      .banner.conflict {
        border-top-color: var(--git-danger-border);
        background: var(--git-danger-soft);
      }
      .popover {
        position: absolute;
        top: 34px;
        right: 6px;
        width: 240px;
        max-width: calc(100% - 12px);
        max-height: calc(100% - 44px);
        overflow-y: auto;
        padding: 6px;
        border: 1px solid var(--git-border-strong);
        border-radius: 9px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 12px 30px rgba(0, 0, 0, 0.2));
        z-index: 40;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .menu-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 6px 8px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: inherit;
        font-size: 11.5px;
        text-align: left;
        cursor: pointer;
      }
      .menu-item:hover:not(:disabled) { background: var(--git-row-hover); }
      .menu-item:disabled { opacity: 0.45; cursor: not-allowed; }

      /* Git accounts (repository menu + Accounts modal) */
      .repo-account-row { gap: 8px; padding: 6px 8px; }
      .account-avatar {
        position: relative;
        width: 22px;
        height: 22px;
        flex: 0 0 22px;
        display: grid;
        place-items: center;
        border-radius: 50%;
        color: #fff;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
      }
      .account-avatar .ic { width: 13px; height: 13px; }
      .account-avatar.lg { width: 36px; height: 36px; flex-basis: 36px; font-size: 15px; }
      .account-dot {
        position: absolute;
        right: -1px;
        bottom: -1px;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--git-success, #10b981);
        box-shadow: 0 0 0 1.5px var(--bg-raised, #ffffff);
      }
      .account-dot.offline { background: var(--git-warn, #d97706); }
      .repo-account-text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .repo-account-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 11.5px;
        font-weight: 600;
      }
      .repo-account-meta {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--text-3, #8a93a0);
        font-size: 10px;
      }
      .repo-account-action {
        flex-shrink: 0;
        color: var(--accent-fg, #087f8c);
        font-size: 10.5px;
        font-weight: 600;
      }

      .accounts-overlay {
        position: fixed;
        inset: 0;
        z-index: 120;
        display: grid;
        place-items: center;
        padding: 24px;
        background: rgba(15, 23, 42, 0.45);
      }
      .modal.accounts-modal {
        width: min(760px, 100%);
        max-height: min(620px, calc(100vh - 48px));
        display: flex;
        flex-direction: column;
        padding: 0;
        border: 1px solid var(--git-border-strong, #cfd4db);
        border-radius: 12px;
        background: var(--bg-raised, #ffffff);
        box-shadow: var(--shadow-pop, 0 18px 45px rgba(0, 0, 0, 0.25));
        color: var(--text, #1c2026);
        overflow: hidden;
      }
      .modal.accounts-modal.is-adding { width: min(640px, 100%); }
      .accounts-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 12px 16px;
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .accounts-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 600;
      }
      .accounts-title .ic { color: var(--text-2, #5b6471); }
      .accounts-body {
        display: grid;
        grid-template-columns: 216px minmax(0, 1fr);
        min-height: 360px;
        max-height: min(500px, calc(100vh - 170px));
        overflow: hidden;
      }
      .accounts-side {
        display: flex;
        flex-direction: column;
        min-height: 0;
        border-right: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .accounts-side-title {
        padding: 10px 12px 6px;
        color: var(--text-3, #8a93a0);
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.045em;
        text-transform: uppercase;
      }
      .accounts-list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 0 6px 6px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .accounts-empty {
        padding: 10px 8px;
        color: var(--text-3, #8a93a0);
        font-size: 11px;
        line-height: 1.45;
      }
      .account-row {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        min-width: 0;
        padding: 6px 8px;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: inherit;
        text-align: left;
        cursor: pointer;
      }
      .account-row:hover { background: var(--git-row-hover, #ebeef2); }
      .account-row.active { background: var(--accent, #0ea5b4); color: var(--on-accent, #ffffff); }
      .account-row.active .account-row-server { color: color-mix(in srgb, var(--on-accent, #ffffff) 72%, transparent); }
      .account-row-text { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .account-row-server { color: var(--text-3, #8a93a0); font-size: 10px; line-height: 1.2; }
      .account-row-name {
        max-width: 132px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 12px;
        font-weight: 600;
        line-height: 1.25;
      }
      .account-row .account-avatar { width: 26px; height: 26px; flex-basis: 26px; font-size: 12px; }
      .accounts-side-foot {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 6px;
        border-top: 1px solid var(--border, #e3e6ea);
      }
      .accounts-side-foot .icon-btn-plain {
        display: inline-grid;
        place-items: center;
        width: 26px;
        height: 26px;
        padding: 0;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 6px;
        background: var(--bg-raised, #ffffff);
        color: var(--text, #1c2026);
        cursor: pointer;
      }
      .accounts-side-foot .icon-btn-plain:hover:not(:disabled) {
        background: var(--git-row-hover, #ebeef2);
      }
      .accounts-side-foot .icon-btn-plain:disabled { opacity: 0.4; cursor: not-allowed; }
      .accounts-detail {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
        overflow-y: auto;
        background: var(--bg-raised, #ffffff);
      }
      .accounts-empty-detail {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: 24px;
        color: var(--text-2, #5b6471);
        font-size: 11.5px;
        text-align: center;
      }
      .account-hero {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 14px 18px 10px;
      }
      .account-hero-text { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
      .account-hero-name { font-size: 13px; font-weight: 600; }
      .account-hero-link {
        color: var(--accent-fg, #087f8c);
        font-size: 11.5px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .account-tabs {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 0 18px;
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .account-tab {
        height: 30px;
        padding: 0 10px;
        border: 0;
        border-bottom: 2px solid transparent;
        background: transparent;
        color: var(--text-2, #5b6471);
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 600;
        margin-bottom: -1px;
        cursor: pointer;
      }
      .account-tab:hover { color: var(--text, #1c2026); }
      .account-tab.active { color: var(--text, #1c2026); border-bottom-color: var(--accent-fg, #087f8c); }
      .account-pane { padding: 14px 18px 16px; display: flex; flex-direction: column; gap: 4px; }
      .account-fields {
        display: grid;
        grid-template-columns: 128px minmax(0, 1fr);
        row-gap: 9px;
        column-gap: 12px;
        align-items: center;
        max-width: 420px;
        font-size: 11.5px;
      }
      .account-fields dt { color: var(--text-2, #5b6471); text-align: right; }
      .account-fields dd { margin: 0; display: flex; align-items: center; gap: 6px; min-width: 0; }
      .account-fields dd .ic { color: var(--text-3, #8a93a0); }
      .status-pill { display: inline-flex; align-items: center; gap: 6px; }
      .status-pill .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--git-success, #10b981); }
      .status-pill.offline .dot { background: var(--git-warn, #d97706); }
      .status-pill.offline { color: var(--git-warn, #d97706); }
      .account-actions { display: flex; flex-direction: column; gap: 8px; margin-top: 4px; }
      .token-form {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        padding: 8px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 7px;
        background: var(--bg-chrome, #f7f8fa);
        max-width: 420px;
      }
      .token-form input,
      .add-account-form input {
        height: 28px;
        padding: 0 8px;
        border: 1px solid var(--border-strong, #cfd4db);
        border-radius: 6px;
        background: var(--bg-input, #ffffff);
        color: var(--text, #1c2026);
        font-family: inherit;
        font-size: 12px;
        outline: none;
      }
      .token-form input { flex: 1; min-width: 140px; height: 26px; font-size: 11.5px; }
      .token-form input:focus,
      .add-account-form input:focus {
        border-color: var(--accent, #0ea5b4);
        box-shadow: 0 0 0 2px var(--accent-ring, rgba(14, 165, 180, 0.18));
      }
      .check-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        color: var(--text, #1c2026);
        font-size: 11.5px;
        cursor: pointer;
      }
      .check-label input { margin: 0; accent-color: var(--accent, #0ea5b4); }
      .account-hint {
        color: var(--text-3, #8a93a0);
        font-size: 10.5px;
        line-height: 1.5;
        max-width: 440px;
      }
      .account-repos { display: flex; flex-direction: column; gap: 6px; }
      .account-repo-row {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 7px 10px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 8px;
        background: var(--bg-chrome, #f7f8fa);
        font-size: 11.5px;
      }
      .account-repo-row .ic { color: var(--text-3, #8a93a0); }
      .account-repo-name {
        font-family: var(--font-mono);
        font-size: 11px;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .account-repo-meta { margin-left: auto; color: var(--text-3, #8a93a0); font-size: 10.5px; white-space: nowrap; }
      .accounts-foot {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        padding: 10px 16px;
        border-top: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .accounts-add-body {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 16px 18px;
        overflow-y: auto;
      }
      .account-provider-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
      }
      .provider-tile {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-start;
        gap: 7px;
        min-height: 82px;
        padding: 10px 6px 8px;
        border: 1px solid transparent;
        border-radius: 8px;
        background: transparent;
        color: var(--text, #1c2026);
        font-family: inherit;
        font-size: 11px;
        line-height: 1.3;
        text-align: center;
        cursor: pointer;
      }
      .provider-tile:hover { background: var(--git-row-hover, #ebeef2); }
      .provider-tile.active {
        border-color: var(--accent, #0ea5b4);
        background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      }
      .provider-badge {
        display: grid;
        place-items: center;
        width: 28px;
        height: 28px;
        border-radius: 7px;
        color: #fff;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.02em;
      }
      .provider-label { max-width: 100%; }
      .add-account-form { display: flex; flex-direction: column; gap: 10px; max-width: 440px; }
      .add-account-form label {
        display: flex;
        flex-direction: column;
        gap: 4px;
        color: var(--text-2, #5b6471);
        font-size: 11px;
      }
      .account-error { color: var(--git-danger, #d14343); font-size: 11px; }
      @media (max-width: 680px) {
        .accounts-body { grid-template-columns: 1fr; max-height: none; overflow-y: auto; }
        .accounts-side { border-right: 0; border-bottom: 1px solid var(--border, #e3e6ea); max-height: 170px; }
        .account-provider-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 820px) {
        .shell {
          grid-template-columns: minmax(0, 1fr);
          grid-template-rows: auto minmax(0, 1fr);
        }
        /* Local Changes still needs both file trees; cap it so the diff keeps
           the majority of the workspace height. */
        .shell.view-changes:not(.hide-sidebar):not(.is-detail-focused) {
          grid-template-rows: minmax(180px, 36%) minmax(0, 1fr);
        }
        /* The column splitter has no meaning in the stacked layout and would
           otherwise take a grid row as a blank gap between sidebar and main. */
        .git-splitter { display: none; }
        .sidebar {
          min-height: 0;
          border-right: 0;
          border-bottom: 1px solid var(--border, #e3e6ea);
        }
        .nav-list {
          flex-direction: row;
          gap: 4px;
          padding: 4px 6px;
        }
        .nav-btn {
          flex: 1 1 0;
          width: auto;
          height: 30px;
          padding: 0 6px;
        }
        .sidebar-filter { padding: 4px 6px; }
        .file-row,
        .tree-folder { height: 32px; }

        /* Refs are secondary in the narrow all-commits/stash views. Lay the
           section tree out as a short horizontal ribbon instead of a tall
           stacked sidebar that starves the graph below. */
        .shell:not(.view-changes):not(.hide-sidebar) .side-scroll {
          flex: 0 1 auto;
          flex-direction: row;
          align-items: flex-start;
          gap: 10px;
          max-height: 112px;
          padding: 4px 6px 6px;
          overflow-x: auto;
          overflow-y: hidden;
          overscroll-behavior: contain;
        }
        .shell:not(.view-changes):not(.hide-sidebar) .side-scroll > div {
          flex: 0 0 auto;
          min-width: 104px;
          max-width: 240px;
          max-height: 100px;
          display: flex;
          flex-direction: column;
          gap: 2px;
          overflow-y: auto;
          overscroll-behavior: contain;
        }
        .shell:not(.view-changes):not(.hide-sidebar) .side-scroll > div + div {
          padding-left: 9px;
          border-left: 1px solid var(--border, #e3e6ea);
        }
      }
      /* Focused commit review: hide the changes sidebar + list and let the
         commit detail/diff fill the entire Git workspace on any screen size. */
      .shell.is-detail-focused {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr);
      }
      .shell.is-detail-focused > .sidebar,
      .shell.is-detail-focused > .git-splitter {
        display: none;
      }
    `
  ];

  constructor() {
    super();
    this.mode = 'sandbox';
    this.capabilities = gitService.capabilities$.value;
    this.repoInitialized = false;
    this.hasProvider = false;
    this.status = gitService.status$.value;
    this.commits = [];
    this.branches = [];
    this.tags = [];
    this.stashes = [];
    this.reflog = [];
    this.remotes = [];
    this.logs = [];
    this.hasUnreadLogError = false;
    this.setGitView('changes');
    this.selectedFile = '';
    this.selectedStaged = false;
    this.activeDiff = null;
    this.activeConflict = null;
    this.sideBySide = false;
    this.wordWrap = false;
    this.ignoreWhitespace = false;
    this.showWhitespace = false;
    this.contextLines = 3;
    this.entireFile = false;
    this.fileFilter = '';
    this.graphSearch = '';
    this.graphSearchField = 'all';
    this.refFilter = '';
    this.searchMenuOpen = false;
    this.branchFilters = [];
    this.hiddenRefs = [];
    this.sidebarExpanded = SpectreGitWorkspace.readSidebarSections();
    this.showAllTags = false;
    this.selectedStashIdx = -1;
    this.commitSubject = '';
    this.commitBody = '';
    this.amendMode = false;
    this.commitMenuOpen = false;
    this.selectedCommitSha = '';
    this.compareCommitSha = '';
    this.commitDetail = null;
    this.commitFileDiffs = {};
    this.commitTreePaths = [];
    this.historyPath = '';
    this.fileHistory = [];
    this.fileBlame = [];
    this.consoleOpen = false;
    this.consoleMinimized = false;
    this.consoleMaximized = false;
    this.consoleTab = 'activity';
    this.consoleFilter = 'all';
    this.dialogKind = null;
    this.dialogTargetSha = '';
    this.dialogBranchName = '';
    this.dialogError = null;
    this.undoMenuOpen = false;
    this.stashMenuOpen = false;
    this.repoMenuOpen = false;
    this.branchPopoverOpen = false;
    this.branchPopoverFilter = '';
    this.branchContextMenu = null;
    this.gitignorePreset = 'spectre';
    this.isResizingSidebar = false;
    this.sidebarWidth = SpectreGitWorkspace.readSidebarWidth();
    this.changesSplitRatio = SpectreGitWorkspace.readChangesSplit();
    this.isResizingChanges = false;
    this.detailFocused = false;
    this.commitListLayout = SpectreGitWorkspace.readCommitListLayout();
    this.hideSidebar = false;
    this.busy = false;
    this.gitError = '';
    this.collapsedDirs = {};
    this.accounts = gitAccounts.accounts$.value;
    this.activeAccountId = gitAccounts.activeAccountId$.value;
    this.accountsOpen = false;
    this.selectedAccountId = '';
    this.accountsTab = 'account';
    this.addingAccount = false;
    this.newAccountServer = 'GitHub';
    this.newAccountHost = 'github.com';
    this.newAccountUsername = '';
    this.newAccountToken = '';
    this.accountFormError = '';
    this.tokenEditing = false;
    this.tokenDraft = '';
  }

  private static readSidebarSections(): Record<string, boolean> {
    const defaults: Record<string, boolean> = {
      branches: true,
      remotes: true,
      tags: false,
      stashes: false,
      submodules: false,
      hidden: true
    };
    try {
      const raw = localStorage.getItem('spectre_git_sidebar_sections');
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return defaults;
      for (const key of ['branches', 'remotes', 'tags', 'stashes', 'submodules', 'hidden']) {
        if (typeof parsed[key] === 'boolean') defaults[key] = parsed[key] as boolean;
      }
    } catch {
      // ignore storage failures
    }
    return defaults;
  }

  private persistSidebarSections(): void {
    try {
      localStorage.setItem('spectre_git_sidebar_sections', JSON.stringify(this.sidebarExpanded));
    } catch {
      // ignore storage failures
    }
  }

  private static readChangesSplit(): number | null {
    try {
      const raw = Number(localStorage.getItem(CHANGES_SPLIT_KEY));
      if (Number.isFinite(raw) && raw >= 0.15 && raw <= 0.85) return raw;
    } catch {
      // ignore storage failures
    }
    return null;
  }

  private onChangesSplitterDown = (e: PointerEvent): void => {
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    const container = handle.parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.height <= 0) return;
    this.isResizingChanges = true;
    handle.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent): void => {
      const ratio = (ev.clientY - rect.top) / rect.height;
      this.changesSplitRatio = Math.max(0.15, Math.min(0.85, ratio));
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
      this.isResizingChanges = false;
      if (this.changesSplitRatio !== null) {
        try {
          localStorage.setItem(CHANGES_SPLIT_KEY, this.changesSplitRatio.toFixed(3));
        } catch {
          // ignore storage failures
        }
      }
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };

  private resetChangesSplit = (): void => {
    this.changesSplitRatio = null;
    try {
      localStorage.removeItem(CHANGES_SPLIT_KEY);
    } catch {
      // ignore storage failures
    }
  };

  private closeAllPopovers(): void {
    this.undoMenuOpen = false;
    this.stashMenuOpen = false;
    this.repoMenuOpen = false;
    this.searchMenuOpen = false;
    this.branchPopoverOpen = false;
    this.commitMenuOpen = false;
    this.branchContextMenu = null;
  }

  private get activeAccountInfo(): GitAccount | undefined {
    return this.accounts.find((a) => a.id === this.activeAccountId) || this.accounts[0];
  }

  private get selectedAccountInfo(): GitAccount | undefined {
    return this.accounts.find((a) => a.id === this.selectedAccountId) || this.accounts[0];
  }

  private openAccountsModal(): void {
    this.repoMenuOpen = false;
    const selected = this.activeAccountInfo;
    this.selectedAccountId = selected?.id || '';
    this.accountsTab = 'account';
    this.addingAccount = false;
    this.tokenEditing = false;
    this.tokenDraft = '';
    this.accountFormError = '';
    this.accountsOpen = true;
  }

  private closeAccountsModal(): void {
    this.accountsOpen = false;
    this.addingAccount = false;
    this.tokenEditing = false;
    this.tokenDraft = '';
    this.newAccountToken = '';
    this.accountFormError = '';
  }

  private openAddAccountForm(): void {
    const info = providerInfo('GitHub');
    this.addingAccount = true;
    this.tokenEditing = false;
    this.tokenDraft = '';
    this.newAccountServer = info.server;
    this.newAccountHost = info.host;
    this.newAccountUsername = '';
    this.newAccountToken = '';
    this.accountFormError = '';
  }

  private selectAccountProvider(server: string): void {
    const info = providerInfo(server as GitAccountServer);
    this.newAccountServer = info.server;
    this.newAccountHost = info.host;
    this.accountFormError = '';
  }

  private async submitAddAccount(): Promise<void> {
    try {
      const account = await gitAccounts.addAccount({
        server: this.newAccountServer,
        host: this.newAccountHost,
        username: this.newAccountUsername,
        token: this.newAccountToken
      });
      this.selectedAccountId = account.id;
      this.addingAccount = false;
      this.newAccountToken = '';
      this.newAccountUsername = '';
      this.tokenEditing = false;
      this.tokenDraft = '';
      this.accountFormError = '';
      this.accountsTab = 'account';
      showToast(`Added ${account.server} account ${account.username}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.accountFormError = msg;
      showToast(msg, 'error');
    }
  }

  private async saveAccountToken(): Promise<void> {
    const account = this.selectedAccountInfo;
    if (!account) return;
    try {
      await gitAccounts.updateToken(account.id, this.tokenDraft);
      this.tokenEditing = false;
      this.tokenDraft = '';
      showToast(`${account.username} is online`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(msg, 'error');
    }
  }

  private async removeSelectedAccount(): Promise<void> {
    if (this.accounts.length <= 1) {
      showToast('Keep at least one account', 'info');
      return;
    }
    const account = this.selectedAccountInfo;
    if (!account) return;
    await gitAccounts.removeAccount(account.id);
    this.selectedAccountId = gitAccounts.activeAccountId$.value || this.accounts[0]?.id || '';
    this.tokenEditing = false;
    this.tokenDraft = '';
    showToast(`Removed ${account.username}`, 'info');
  }

  private static readSidebarWidth(): number {
    try {
      const raw = Number(localStorage.getItem('spectre_git_sidebar_w'));
      if (Number.isFinite(raw) && raw > 0) return Math.max(200, Math.min(520, Math.round(raw)));
    } catch {
      // ignore storage failures
    }
    return 260;
  }

  private onSplitterDown = (e: PointerEvent): void => {
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    const startX = e.clientX;
    const startW = this.sidebarWidth;
    this.isResizingSidebar = true;
    handle.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent): void => {
      this.sidebarWidth = Math.max(200, Math.min(520, Math.round(startW + ev.clientX - startX)));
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
      this.isResizingSidebar = false;
      try {
        localStorage.setItem('spectre_git_sidebar_w', String(this.sidebarWidth));
      } catch {
        // ignore storage failures
      }
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };

  private resetSidebarWidth = (): void => {
    this.sidebarWidth = 260;
    try {
      localStorage.setItem('spectre_git_sidebar_w', '260');
    } catch {
      // ignore storage failures
    }
  };

  connectedCallback(): void {
    super.connectedCallback();
    gitService.bindToProjectManager();
    this.subs.push(
      gitService.provider$.subscribe((p) => (this.hasProvider = Boolean(p))),
      gitService.activeMode$.subscribe((m) => (this.mode = m)),
      gitService.busy$.subscribe((v) => (this.busy = v)),
      gitService.lastError$.subscribe((e) => (this.gitError = e || '')),
      gitService.capabilities$.subscribe((c) => (this.capabilities = c)),
      gitService.repoInitialized$.subscribe((v) => (this.repoInitialized = v)),
      gitService.status$.subscribe((s) => {
        this.status = s;
        if (s.paused?.kind === 'merge' && s.conflictedCount === 0 && !this.commitSubject && s.mergeMsg) {
          this.commitSubject = s.mergeMsg;
        }
        if (s.isRepo && s.files.length > 0 && !s.files.some((f) => f.path === this.selectedFile)) {
          const first = s.files.find((f) => f.conflicted) || s.files[0];
          void this.selectFile(first.path, first.staged && !first.unstaged);
        } else if (s.isRepo && s.files.length === 0) {
          this.activeDiff = null;
          this.activeConflict = null;
        }
      }),
      gitService.commits$.subscribe((c) => {
        this.commits = c;
        if (c.length > 0 && !this.selectedCommitSha) {
          void this.selectCommit(c[0].sha);
        }
      }),
      gitService.branches$.subscribe((b) => (this.branches = b)),
      gitService.tags$.subscribe((t) => (this.tags = t)),
      gitService.stashes$.subscribe((s) => (this.stashes = s)),
      gitService.reflog$.subscribe((r) => (this.reflog = r)),
      gitService.remotes$.subscribe((r) => (this.remotes = r)),
      gitService.logs$.subscribe((l) => (this.logs = l)),
      gitService.hasUnreadLogError$.subscribe((v) => (this.hasUnreadLogError = v)),
      gitAccounts.accounts$.subscribe((accounts) => {
        this.accounts = accounts;
        if (this.selectedAccountId && !accounts.some((a) => a.id === this.selectedAccountId)) {
          this.selectedAccountId = accounts[0]?.id || '';
        }
      }),
      gitAccounts.activeAccountId$.subscribe((id) => (this.activeAccountId = id))
    );
    void gitAccounts.load();
    window.addEventListener('keydown', this.onAccountsKeydown);
  }

  private static readCommitListLayout(): 'horizontal' | 'vertical' {
    try {
      const raw = localStorage.getItem('spectre_git_commit_list_layout');
      return raw === 'vertical' ? 'vertical' : 'horizontal';
    } catch {
      return 'horizontal';
    }
  }

  setCommitListLayout(layout: 'horizontal' | 'vertical'): void {
    this.commitListLayout = layout === 'vertical' ? 'vertical' : 'horizontal';
    try {
      localStorage.setItem('spectre_git_commit_list_layout', this.commitListLayout);
    } catch {
      // ignore storage failures
    }
  }

  setGitView(view: GitView, options: { focus?: boolean } = {}): void {
    this.gitView = view;
    if (view !== 'graph' && this.detailFocused) {
      this.detailFocused = false;
    }
    if (options.focus && view !== 'graph') {
      this.detailFocused = false;
    }
  }

  /** Public hooks used by the VS Code native sidebar / webview bridge. */
  showGitView(view: string): void {
    if (view === 'changes' || view === 'graph' || view === 'stashes' || view === 'history') {
      if (view !== 'graph' && this.detailFocused) this.detailFocused = false;
      this.gitView = view;
      this.emitSelectionChange();
    }
  }

  applyBranchFilter(key: string | null): void {
    this.branchFilters = key ? [key] : [];
    if (key) this.setGitView('graph');
    this.emitSelectionChange();
  }

  private emitSelectionChange(): void {
    this.dispatchEvent(
      new CustomEvent('git-selection-change', {
        detail: {
          view: this.gitView,
          file: this.selectedFile,
          staged: this.selectedStaged,
          sha: this.selectedCommitSha
        },
        bubbles: true,
        composed: true
      })
    );
  }

  async revealChangedFile(path: string, staged?: boolean): Promise<void> {
    if (!path) return;
    const entry = this.status.files.find((f) => f.path === path);
    const isStaged = staged ?? Boolean(entry?.staged && !entry?.unstaged);
    await this.selectFile(path, isStaged);
  }

  async revealCommit(sha: string): Promise<void> {
    if (!sha) return;
    this.setGitView('graph');
    await this.selectCommit(sha);
  }

  updated(): void {
    this.style.setProperty('--git-sidebar-w', `${this.sidebarWidth}px`);
    if (this.changesSplitRatio !== null) {
      this.style.setProperty('--unstaged-flex', String(this.changesSplitRatio));
      this.style.setProperty('--staged-flex', String(1 - this.changesSplitRatio));
    } else {
      this.style.removeProperty('--unstaged-flex');
      this.style.removeProperty('--staged-flex');
    }
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    window.removeEventListener('keydown', this.onAccountsKeydown);
  }

  private onAccountsKeydown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.accountsOpen) {
      e.preventDefault();
      this.closeAccountsModal();
    }
  };

  private async runAction(label: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
      await gitService.refreshAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      gitService.lastError$.next(msg);
      showToast(`${label}: ${msg}`, 'error');
    }
  }

  openBranchSwitcher(): void {
    if (!this.repoInitialized) return;
    const next = !this.branchPopoverOpen;
    this.closeAllPopovers();
    this.branchPopoverOpen = next;
    this.branchPopoverFilter = '';
  }

  async selectFile(path: string, staged: boolean, revealLarge = false): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    this.selectedFile = path;
    this.selectedStaged = staged;
    this.setGitView('changes');
    this.emitSelectionChange();

    const entry = this.status.files.find((f) => f.path === path);
    try {
      if (entry?.conflicted) {
        this.activeDiff = null;
        this.activeConflict = await provider.getConflictData(path);
        return;
      }

      this.activeConflict = null;
      this.activeDiff = await provider.getDiff(path, {
        staged,
        context: this.contextLines,
        ignoreWhitespace: this.ignoreWhitespace,
        entireFile: this.entireFile,
        revealLarge
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.activeDiff = null;
      gitService.lastError$.next(msg);
      showToast(`Load diff: ${msg}`, 'error');
    }
  }

  async selectCommit(sha: string): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    this.selectedCommitSha = sha;
    this.compareCommitSha = '';
    this.commitTreePaths = [];
    this.emitSelectionChange();
    try {
      this.commitDetail = await provider.getCommitDetail(sha);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.commitDetail = null;
      gitService.lastError$.next(msg);
      showToast(`Load commit: ${msg}`, 'error');
    }
  }

  async compareCommits(baseSha: string, targetSha: string): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    this.compareCommitSha = targetSha;
    this.commitTreePaths = [];
    try {
      this.commitDetail = await provider.compareCommits(baseSha, targetSha);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.commitDetail = null;
      gitService.lastError$.next(msg);
      showToast(`Compare commits: ${msg}`, 'error');
    }
  }

  private async handleRequestCommitFileDiff(
    e: CustomEvent<{ cacheKey: string; sha: string; baseSha?: string; path: string; context?: number; ignoreWhitespace?: boolean; entireFile?: boolean }>
  ): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    const { cacheKey, sha, baseSha, path, context, ignoreWhitespace, entireFile } = e.detail;
    try {
      const diff = await provider.getCommitFileDiff(sha, path, {
        baseSha,
        context,
        ignoreWhitespace,
        entireFile
      });
      this.commitFileDiffs = { ...this.commitFileDiffs, [cacheKey]: diff };
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private async handleRequestCommitTree(e: CustomEvent<{ sha: string }>): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider?.getCommitTreePaths || !e.detail.sha) return;
    try {
      this.commitTreePaths = await provider.getCommitTreePaths(e.detail.sha);
    } catch {
      this.commitTreePaths = [];
    }
  }

  async openHistory(path: string): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    this.historyPath = path;
    this.setGitView('history');
    try {
      const [history, blame] = await Promise.all([
        provider.getFileHistory(path, 50),
        provider.getFileBlame(path)
      ]);
      this.fileHistory = history;
      this.fileBlame = blame;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.fileHistory = [];
      this.fileBlame = [];
      gitService.lastError$.next(msg);
      showToast(`Load history: ${msg}`, 'error');
    }
  }

  private openDialog(kind: GitDialogKind, opts: { targetSha?: string; branchName?: string } = {}): void {
    this.dialogKind = kind;
    this.dialogTargetSha = opts.targetSha || '';
    this.dialogBranchName = opts.branchName || '';
    this.dialogError = null;
    this.repoMenuOpen = false;
    this.undoMenuOpen = false;
  }

  private async handleDialogSubmit(e: CustomEvent): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    const d = e.detail;
    try {
      this.dialogError = null;
      switch (d.kind) {
        case 'branch':
          await provider.createBranch(d.name, d.startRef, d.checkout);
          showToast(`Created branch ${d.name}`, 'success');
          break;
        case 'rename':
          await provider.renameBranch(d.oldName, d.newName);
          showToast(`Renamed to ${d.newName}`, 'success');
          break;
        case 'tag':
          await provider.createTag(d.name, d.targetSha, d.message);
          showToast(`Created tag ${d.name}`, 'success');
          break;
        case 'stash':
          await provider.saveStash(d.message, d.includeUntracked);
          showToast('Saved stash', 'success');
          break;
        case 'reset':
          await provider.resetBranch(d.targetSha, d.mode as GitResetMode);
          showToast(`Reset (${d.mode}) complete`, d.mode === 'hard' ? 'info' : 'success');
          break;
        case 'fetch': {
          const msg = await provider.fetchRemote(d.remote, d.all, d.prune);
          showToast(msg, 'success');
          break;
        }
        case 'pull': {
          const msg = await provider.pullRemote({
            remote: d.remote,
            branch: d.branch,
            rebase: d.rebase,
            autostash: d.autostash
          });
          showToast(msg, 'success');
          break;
        }
        case 'push': {
          const msg = await provider.pushRemote({
            remote: d.remote,
            branch: d.branch,
            forceWithLease: d.forceWithLease,
            pushTags: d.pushTags
          });
          showToast(msg, 'success');
          break;
        }
        case 'clone':
          await provider.cloneRepo({
            url: d.url,
            dir: d.dir,
            branch: d.branch,
            shallow: d.shallow,
            submodules: d.submodules
          });
          showToast('Repository cloned', 'success');
          break;
        case 'rebase': {
          const res = await provider.startInteractiveRebase(d.baseRef, d.items as GitRebaseTodoItem[]);
          showToast(res.message, res.conflicted ? 'info' : 'success');
          break;
        }
      }
      this.dialogKind = null;
      await gitService.refreshAll();
    } catch (err) {
      this.dialogError = err instanceof Error ? err.message : String(err);
    }
  }

  private async handleConsoleRun(e: CustomEvent<{ command: string }>): Promise<void> {
    const provider = gitService.provider$.value;
    const consoleEl = this.renderRoot.querySelector<SpectreGitConsole>('spectre-git-console');
    if (!provider) {
      if (consoleEl) {
        consoleEl.appendResult(e.detail.command, {
          stdout: '',
          stderr: 'Open or create a project in Projects before running Git commands.',
          exitCode: 1,
          durationMs: 0
        });
      }
      return;
    }
    const res = await provider.runConsoleCommand(e.detail.command);
    if (consoleEl) consoleEl.appendResult(e.detail.command, res);
    await gitService.refreshAll();
  }

  private async handleExportZip(): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider?.exportZipWithGit) return;
    try {
      const blob = await provider.exportZipWithGit();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'spectre-repo-with-git.zip';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported ZIP including .git/', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private async handleCommit(opts: { stageAll?: boolean; pushAfter?: boolean } = {}): Promise<void> {
    const provider = gitService.provider$.value;
    if (!provider) return;
    try {
      if (opts.stageAll) {
        await provider.stageAll();
      }
      const { sha } = await provider.commit(this.commitSubject, this.commitBody, this.amendMode);
      this.commitSubject = '';
      this.commitBody = '';
      this.amendMode = false;
      this.commitMenuOpen = false;
      this.commitFileDiffs = {};
      if (opts.pushAfter && this.capabilities.remotes) {
        const msg = await provider.pushRemote({
          remote: this.remotes[0]?.name || 'origin',
          branch: this.status.branch || 'main'
        });
        showToast(`Committed ${sha.slice(0, 7)} · ${msg}`, 'success');
      } else {
        showToast(`Committed ${sha.slice(0, 7)}`, 'success');
      }
      await gitService.refreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    }
  }

  private renderFileTreeEntries(entries: GitFileEntry[], stagedSection: boolean, conflictedSection = false): TemplateResult[] {
    interface TreeNode {
      dirs: Map<string, TreeNode>;
      files: GitFileEntry[];
    }
    const root: TreeNode = { dirs: new Map(), files: [] };
    const seenPaths = new Set<string>();
    for (const entry of entries) {
      const normalizedPath = entry.path.replace(/\\/g, '/').replace(/^\.\//, '');
      if (!normalizedPath || seenPaths.has(normalizedPath)) continue;
      seenPaths.add(normalizedPath);
      const parts = normalizedPath.split('/').filter(Boolean);
      let node = root;
      for (let i = 0; i < parts.length - 1; i++) {
        const seg = parts[i];
        let child = node.dirs.get(seg);
        if (!child) {
          child = { dirs: new Map(), files: [] };
          node.dirs.set(seg, child);
        }
        node = child;
      }
      node.files.push(entry);
    }

    const prefix = stagedSection ? 's:' : conflictedSection ? 'c:' : 'u:';
    const renderNode = (node: TreeNode, dirPrefix: string, depth: number): TemplateResult[] => {
      const out: TemplateResult[] = [];
      for (const [name, child] of Array.from(node.dirs.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
        const fullDir = dirPrefix ? `${dirPrefix}/${name}` : name;
        const key = `${prefix}${fullDir}`;
        const collapsed = Boolean(this.collapsedDirs[key]);
        out.push(html`
          <button
            type="button"
            class="tree-folder"
            style="padding-left:${6 + depth * 12}px"
            aria-expanded=${collapsed ? 'false' : 'true'}
            @click=${() => {
              this.collapsedDirs = { ...this.collapsedDirs, [key]: !collapsed };
            }}
          >
            <span class="tree-chev">${shellIcon(collapsed ? 'chev-right' : 'chev-down', 'ic')}</span>
            <span class="tree-folder-ic">${shellIcon('folder', 'ic')}</span>
            <span class="tree-name" title=${fullDir}>${name}</span>
          </button>
        `);
        if (!collapsed) out.push(...renderNode(child, fullDir, depth + 1));
      }
      for (const entry of node.files.slice().sort((a, b) => a.path.localeCompare(b.path))) {
        const isSelected = this.selectedFile === entry.path && this.selectedStaged === stagedSection;
        const baseName = entry.path.split('/').pop() || entry.path;
        out.push(html`
          <div
            class="file-row ${isSelected ? 'selected' : ''}"
            style="padding-left:${6 + depth * 12}px"
            @click=${() => void this.selectFile(entry.path, stagedSection)}
          >
            <span style="color:${formatColorForPath(entry.path)};display:inline-flex;">${formatIconForPath(entry.path, 'ic')}</span>
            <span class="file-name" title=${entry.path}>${baseName}</span>
            ${!conflictedSection
              ? html`
                  <button
                    type="button"
                    class="icon-btn row-act"
                    aria-label=${stagedSection ? `Unstage ${entry.path}` : `Stage ${entry.path}`}
                    @click=${(e: Event) => {
                      e.stopPropagation();
                      void this.runAction(stagedSection ? 'Unstage' : 'Stage', () => {
                        const p = gitService.provider$.value!;
                        return stagedSection ? p.unstageFile(entry.path) : p.stageFile(entry.path);
                      });
                    }}
                  >
                    ${shellIcon(stagedSection ? 'minus' : 'plus', 'ic')}
                  </button>
                `
              : ''}
          </div>
        `);
      }
      return out;
    };
    return renderNode(root, '', 0);
  }

  private renderSidebarChanges(
    conflicted: GitFileEntry[],
    unstagedAll: GitFileEntry[],
    unstagedShown: GitFileEntry[],
    stagedAll: GitFileEntry[],
    stagedShown: GitFileEntry[],
    query: string
  ): TemplateResult {
    const q = query.trim();
    if (this.status.paused?.kind === 'merge') {
      return html`
        <div class="changes-sections">
          ${conflicted.length > 0
            ? html`
                <div class="file-section" style="flex:0 0 auto;max-height:48%;">
                  <div class="section-head">
                    <span class="section-head-left">
                      <span>Conflicted</span>
                    </span>
                    <span style="font-size:10.5px;font-weight:600;color:var(--git-warn);">Resolve</span>
                  </div>
                  <div class="change-file-list">
                    ${this.renderFileTreeEntries(conflicted, false, true)}
                  </div>
                </div>
              `
            : ''}
          <div class="file-section" style="flex:1 1 0;">
            <div class="section-head">
              <span class="section-head-left">
                <span>Staged</span>
              </span>
              <span style="font-size:10.5px;color:var(--text-3);">Merge index</span>
            </div>
            <div class="change-file-list">
              ${stagedShown.length > 0
                ? this.renderFileTreeEntries(stagedShown, true, false)
                : html`<div class="file-section-empty">No staged merge files</div>`}
            </div>
          </div>
        </div>
      `;
    }

    if (q && unstagedShown.length === 0 && stagedShown.length === 0) {
      return html`
        <div style="padding:14px 12px;font-size:11.5px;color:var(--text-2);display:flex;flex-direction:column;gap:6px;align-items:flex-start;">
          <span>No changed files match “${q}”.</span>
          <button type="button" class="link-btn" @click=${() => (this.fileFilter = '')}>Clear filter</button>
        </div>
      `;
    }

    const hasSplit = this.changesSplitRatio !== null;

    return html`
      <div class="changes-sections">
        <div class="file-section unstaged ${hasSplit ? 'has-split' : ''}">
          <div class="section-head">
            <span class="section-head-left">
              <span>Unstaged</span>
            </span>
            <button
              type="button"
              class="btn xs"
              ?disabled=${unstagedAll.length === 0}
              @click=${() =>
                void this.runAction('Stage all', () => gitService.provider$.value!.stageAll())}
            >Stage</button>
          </div>
          <div class="change-file-list">
            ${unstagedShown.length > 0
              ? this.renderFileTreeEntries(unstagedShown, false)
              : html`<div class="file-section-empty">${q ? 'No matching files' : 'Working tree clean'}</div>`}
          </div>
        </div>

        <div
          class="changes-splitter ${this.isResizingChanges ? 'dragging' : ''}"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize Unstaged and Staged sections"
          aria-valuemin="15"
          aria-valuemax="85"
          aria-valuenow=${Math.round((this.changesSplitRatio ?? 0.55) * 100)}
          tabindex="0"
          title="Drag to resize Unstaged / Staged · Double-click to reset"
          @pointerdown=${this.onChangesSplitterDown}
          @dblclick=${this.resetChangesSplit}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            const cur = this.changesSplitRatio ?? 0.55;
            const next = Math.min(0.85, Math.max(0.15, cur + (e.key === 'ArrowUp' ? -0.04 : 0.04)));
            this.changesSplitRatio = next;
            try {
              localStorage.setItem(CHANGES_SPLIT_KEY, next.toFixed(3));
            } catch {
              // ignore
            }
          }}
        ></div>

        <div class="file-section staged ${hasSplit ? 'has-split' : ''}">
          <div class="section-head">
            <span class="section-head-left">
              <span>Staged</span>
            </span>
            <button
              type="button"
              class="btn xs"
              ?disabled=${stagedAll.length === 0}
              @click=${() =>
                void this.runAction('Unstage all', () => gitService.provider$.value!.unstageAll())}
            >Unstage</button>
          </div>
          <div class="change-file-list">
            ${stagedShown.length > 0
              ? this.renderFileTreeEntries(stagedShown, true)
              : html`<div class="file-section-empty">${q ? 'No matching files' : 'Nothing staged yet'}</div>`}
          </div>
        </div>
      </div>
    `;
  }

  private isRefHidden(key: string): boolean {
    return this.hiddenRefs.includes(key);
  }

  private refFilterLabel(key: string): string {
    const idx = key.indexOf(':');
    const val = idx >= 0 ? key.slice(idx + 1) : key;
    return key.startsWith('folder:') ? `${val}/*` : val;
  }

  private toggleRefFilter(key: string, multi: boolean): void {
    const active = this.branchFilters.includes(key);
    if (multi) {
      this.branchFilters = active
        ? this.branchFilters.filter((k) => k !== key)
        : [...this.branchFilters, key];
    } else {
      this.branchFilters = active && this.branchFilters.length === 1 ? [] : [key];
    }
    this.setGitView('graph');
  }

  private hideRefKey(key: string): void {
    if (!this.hiddenRefs.includes(key)) {
      this.hiddenRefs = [...this.hiddenRefs, key];
    }
    this.branchFilters = this.branchFilters.filter((k) => {
      if (k === key) return false;
      if (key.startsWith('folder:') && k.startsWith(`branch:${key.slice(7)}/`)) return false;
      return true;
    });
  }

  private filteredGraphCommits(): GitCommit[] {
    const base = this.hiddenRefs.length === 0
      ? this.commits
      : this.commits.map((c) => ({
          ...c,
          refs: c.refs.filter((r) => {
            const key = r.kind === 'tag' ? `tag:${r.label}` : r.kind === 'remote' ? `remote:${r.label}` : `branch:${r.label}`;
            return !this.hiddenRefs.includes(key);
          })
        }));

    if (this.branchFilters.length === 0) return base;
    const tipShas = new Set<string>();
    for (const key of this.branchFilters) {
      if (key.startsWith('branch:')) {
        const name = key.slice(7);
        const b = this.branches.find((x) => !x.isRemote && x.name === name);
        if (b) tipShas.add(b.sha);
      } else if (key.startsWith('folder:')) {
        const prefix = `${key.slice(7)}/`;
        for (const b of this.branches) {
          if (!b.isRemote && b.name.startsWith(prefix)) tipShas.add(b.sha);
        }
      } else if (key.startsWith('remote:')) {
        const name = key.slice(7);
        const b = this.branches.find((x) => x.isRemote && x.name === name);
        if (b) tipShas.add(b.sha);
      } else if (key.startsWith('tag:')) {
        const name = key.slice(4);
        const t = this.tags.find((x) => x.name === name);
        if (t) tipShas.add(t.sha);
      }
    }
    if (tipShas.size === 0) return [];
    const bySha = new Map(base.map((c) => [c.sha, c]));
    const reachable = new Set<string>();
    const stack = Array.from(tipShas);
    while (stack.length > 0) {
      const sha = stack.pop()!;
      if (reachable.has(sha)) continue;
      reachable.add(sha);
      const c = bySha.get(sha);
      if (c) stack.push(...c.parents);
    }
    return base.filter((c) => reachable.has(c.sha));
  }

  private renderRefsSidebar(): TemplateResult {
    const q = this.gitView === 'stashes' ? this.refFilter.trim().toLowerCase() : '';
    const matches = (s: string) => !q || s.toLowerCase().includes(q);
    const secOpen = (k: string) => (q ? true : Boolean(this.sidebarExpanded[k]));
    const toggleSec = (k: string) => {
      this.sidebarExpanded = { ...this.sidebarExpanded, [k]: !secOpen(k) };
      this.persistSidebarSections();
    };

    const funnelBtn = (key: string) => html`
      <button
        type="button"
        class="ref-action-btn ${this.branchFilters.includes(key) ? 'is-on' : ''}"
        aria-label="Filter commits by ${this.refFilterLabel(key)}"
        aria-pressed=${this.branchFilters.includes(key) ? 'true' : 'false'}
        title="Filter commits by ${this.refFilterLabel(key)} (Ctrl/Cmd+Click multi-select)"
        @click=${(e: MouseEvent) => {
          e.stopPropagation();
          this.toggleRefFilter(key, e.ctrlKey || e.metaKey);
        }}
      >${shellIcon('filter', 'ic')}</button>
    `;

    const eyeBtn = (key: string, disabled = false) => html`
      <button
        type="button"
        class="ref-action-btn"
        aria-label="Hide ${this.refFilterLabel(key)}"
        title=${disabled ? 'Checked-out branch stays visible' : `Hide ${this.refFilterLabel(key)}`}
        ?disabled=${disabled}
        @click=${(e: Event) => {
          e.stopPropagation();
          this.hideRefKey(key);
        }}
      >${shellIcon('eye-off', 'ic')}</button>
    `;

    const localBranches = this.branches.filter((b) => !b.isRemote);
    const rootBranches = localBranches.filter((b) => !b.name.includes('/') && !this.isRefHidden(`branch:${b.name}`) && matches(b.name));
    const folderMap = new Map<string, GitBranch[]>();
    for (const b of localBranches) {
      if (!b.name.includes('/')) continue;
      const folder = b.name.split('/')[0];
      if (this.isRefHidden(`folder:${folder}`) || this.isRefHidden(`branch:${b.name}`)) continue;
      if (!matches(folder) && !matches(b.name)) continue;
      const list = folderMap.get(folder) || [];
      list.push(b);
      folderMap.set(folder, list);
    }

    const remoteBranches = this.branches.filter((b) => b.isRemote && !this.isRefHidden(`remote:${b.name}`) && matches(b.name));
    const remoteGroups = new Map<string, GitBranch[]>();
    for (const b of remoteBranches) {
      const remoteName = b.name.includes('/') ? b.name.split('/')[0] : b.name;
      const list = remoteGroups.get(remoteName) || [];
      list.push(b);
      remoteGroups.set(remoteName, list);
    }
    const visibleTags = this.tags
      .filter((t) => !this.isRefHidden(`tag:${t.name}`) && matches(t.name))
      .slice()
      .sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' }));
    const tagsExpanded = this.showAllTags || Boolean(q);
    const shownTags = tagsExpanded ? visibleTags : visibleTags.slice(0, 10);
    const visibleStashes = this.stashes
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => matches(s.message) || matches(s.branch) || matches(s.id));

    const branchRow = (b: GitBranch, shortLabel?: string, indent = false): TemplateResult => html`
      <div
        class="ref-row"
        @contextmenu=${(e: MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          this.branchContextMenu = {
            x: Math.min(e.clientX, Math.max(8, window.innerWidth - 190)),
            y: Math.min(e.clientY, Math.max(8, window.innerHeight - 210)),
            branch: b.name,
            isCurrent: b.isCurrent
          };
        }}
      >
        <button
          type="button"
          class="ref-row-main"
          style=${indent ? 'padding-left:20px;' : ''}
          title=${b.isCurrent ? `${b.name} · Current branch · Click to inspect` : `${b.name} · Double-click to checkout · Right-click for actions`}
          @click=${() => {
            this.setGitView('graph');
            if (b.sha) void this.selectCommit(b.sha);
          }}
          @dblclick=${() => {
            if (!b.isCurrent) {
              void this.runAction('Checkout branch', () => gitService.provider$.value!.switchBranch(b.name));
            }
          }}
        >
          ${shellIcon(b.isCurrent ? 'check' : 'branch', 'ic')}
          <span class="file-name">${shortLabel || b.name}</span>
          ${b.ahead > 0 ? html`<span class="ref-meta">↑${b.ahead}</span>` : ''}
          ${b.behind > 0 ? html`<span class="ref-meta warn">↓${b.behind}</span>` : ''}
        </button>
        ${funnelBtn(`branch:${b.name}`)}
        ${eyeBtn(`branch:${b.name}`, b.isCurrent)}
      </div>
    `;

    const shownBranchCount = rootBranches.length + Array.from(folderMap.values()).reduce((acc, list) => acc + list.length, 0);

    return html`
      <div>
        <button type="button" class="ref-section-btn" aria-expanded=${secOpen('branches') ? 'true' : 'false'} @click=${() => toggleSec('branches')}>
          ${shellIcon(secOpen('branches') ? 'chev-down' : 'chev-right', 'ic')}
          <span style="flex:1;">Branches</span>
        </button>
        ${secOpen('branches')
          ? html`
              ${rootBranches.map((b) => branchRow(b))}
              ${Array.from(folderMap.entries()).map(([folder, list]) => {
                const fOpen = q ? true : this.sidebarExpanded[`f:${folder}`] !== false;
                const containsCurrent = list.some((b) => b.isCurrent);
                return html`
                  <div class="ref-row">
                    <button
                      type="button"
                      class="ref-row-main"
                      aria-expanded=${fOpen ? 'true' : 'false'}
                      @click=${() => (this.sidebarExpanded = { ...this.sidebarExpanded, [`f:${folder}`]: !fOpen })}
                    >
                      ${shellIcon(fOpen ? 'chev-down' : 'chev-right', 'ic')}
                      <span style="color:var(--git-warn);display:inline-flex;">${shellIcon('folder', 'ic')}</span>
                      <span class="file-name">${folder}</span>
                    </button>
                    ${funnelBtn(`folder:${folder}`)}
                    ${eyeBtn(`folder:${folder}`, containsCurrent)}
                  </div>
                  ${fOpen ? list.map((b) => branchRow(b, b.name.slice(folder.length + 1), true)) : ''}
                `;
              })}
            `
          : ''}
      </div>

      ${remoteBranches.length > 0 || this.capabilities.remotes
        ? html`
            <div>
              <button type="button" class="ref-section-btn" aria-expanded=${secOpen('remotes') ? 'true' : 'false'} @click=${() => toggleSec('remotes')}>
                ${shellIcon(secOpen('remotes') ? 'chev-down' : 'chev-right', 'ic')}
                <span style="flex:1;">Remotes</span>
              </button>
              ${secOpen('remotes')
                ? remoteGroups.size > 0
                  ? Array.from(remoteGroups.entries()).map(([remoteName, list]) => {
                      const groupOpen = q ? true : this.sidebarExpanded[`r:${remoteName}`] !== false;
                      return html`
                        <div class="ref-row">
                          <button
                            type="button"
                            class="ref-row-main"
                            aria-expanded=${groupOpen ? 'true' : 'false'}
                            title="${remoteName} · Remote"
                            @click=${() => {
                              this.sidebarExpanded = { ...this.sidebarExpanded, [`r:${remoteName}`]: !groupOpen };
                              this.persistSidebarSections();
                            }}
                          >
                            ${shellIcon(groupOpen ? 'chev-down' : 'chev-right', 'ic')}
                            ${shellIcon('cloud', 'ic')}
                            <span class="file-name">${remoteName}</span>
                          </button>
                        </div>
                        ${groupOpen
                          ? list.map((b) => html`
                              <div class="ref-row">
                                <button
                                  type="button"
                                  class="ref-row-main"
                                  style="padding-left:28px;"
                                  title="${b.name} · Remote branch · Click to inspect"
                                  @click=${() => {
                                    this.setGitView('graph');
                                    if (b.sha) void this.selectCommit(b.sha);
                                  }}
                                >
                                  ${shellIcon('branch', 'ic')}
                                  <span class="file-name">${b.name.slice(remoteName.length + 1) || b.name}</span>
                                </button>
                                ${funnelBtn(`remote:${b.name}`)}
                                ${eyeBtn(`remote:${b.name}`)}
                              </div>
                            `)
                          : ''}
                      `;
                    })
                  : html`<div class="file-section-empty">No remotes configured</div>`
                : ''}
            </div>
          `
        : ''}

      <div>
        <button type="button" class="ref-section-btn" aria-expanded=${secOpen('tags') ? 'true' : 'false'} @click=${() => toggleSec('tags')}>
          ${shellIcon(secOpen('tags') ? 'chev-down' : 'chev-right', 'ic')}
          <span style="flex:1;">Tags</span>
        </button>
        ${secOpen('tags')
          ? visibleTags.length > 0
            ? html`
                <div class="ref-list">${shownTags.map((t) => html`
                  <div class="ref-row">
                    <button
                      type="button"
                      class="ref-row-main"
                      title="${t.name} · Tag · Click to inspect"
                      @click=${() => {
                        this.setGitView('graph');
                        if (t.sha) void this.selectCommit(t.sha);
                      }}
                    >
                      ${shellIcon('tag', 'ic')}
                      <span class="file-name">${t.name}</span>
                      ${this.capabilities.remotes && !t.pushed ? html`<span class="ref-meta warn">local</span>` : ''}
                    </button>
                    ${funnelBtn(`tag:${t.name}`)}
                    ${eyeBtn(`tag:${t.name}`)}
                  </div>
                `)}</div>
                ${visibleTags.length > 10 && !q
                  ? shownTags.length < visibleTags.length
                    ? html`<button
                        type="button"
                        class="link-btn tags-show-all"
                        @click=${() => (this.showAllTags = true)}
                      >Show all tags (${visibleTags.length})</button>`
                    : html`<button
                        type="button"
                        class="link-btn tags-show-all"
                        @click=${() => (this.showAllTags = false)}
                      >Show less</button>`
                  : ''}
              `
            : html`<div class="file-section-empty">No tags</div>`
          : ''}
      </div>

      <div>
        <button type="button" class="ref-section-btn" aria-expanded=${secOpen('stashes') ? 'true' : 'false'} @click=${() => toggleSec('stashes')}>
          ${shellIcon(secOpen('stashes') ? 'chev-down' : 'chev-right', 'ic')}
          <span style="flex:1;">Stashes</span>
        </button>
        ${secOpen('stashes')
          ? visibleStashes.length > 0
            ? visibleStashes.map(({ s, idx }) => html`
                <div class="ref-row ${this.gitView === 'stashes' && this.selectedStashIdx === idx ? 'active' : ''}">
                  <button
                    type="button"
                    class="ref-row-main"
                    title="${s.id} · ${s.branch}"
                    @click=${() => {
                      this.setGitView('stashes');
                      this.selectedStashIdx = idx;
                    }}
                  >
                    ${shellIcon('stash', 'ic')}
                    <span class="file-name">${s.message}</span>
                  </button>
                </div>
              `)
            : html`<div class="file-section-empty">No stashes</div>`
          : ''}
      </div>

      <div>
        <button type="button" class="ref-section-btn" aria-expanded=${secOpen('submodules') ? 'true' : 'false'} @click=${() => toggleSec('submodules')}>
          ${shellIcon(secOpen('submodules') ? 'chev-down' : 'chev-right', 'ic')}
          <span style="flex:1;">Submodules</span>
        </button>
        ${secOpen('submodules')
          ? html`<div class="file-section-empty">No submodules in this repository</div>`
          : ''}
      </div>

      ${this.hiddenRefs.length > 0
        ? html`
            <div>
              <button type="button" class="ref-section-btn" aria-expanded=${secOpen('hidden') ? 'true' : 'false'} @click=${() => toggleSec('hidden')}>
                ${shellIcon(secOpen('hidden') ? 'chev-down' : 'chev-right', 'ic')}
                <span style="flex:1;">Hidden (${this.hiddenRefs.length})</span>
              </button>
              ${secOpen('hidden')
                ? this.hiddenRefs.map((key) => html`
                    <div class="ref-row">
                      <span class="ref-row-main" style="color:var(--text-3);">${this.refFilterLabel(key)}</span>
                      <button
                        type="button"
                        class="ref-action-btn always-on"
                        aria-label="Show ${this.refFilterLabel(key)}"
                        title="Show ${this.refFilterLabel(key)} again"
                        @click=${() => (this.hiddenRefs = this.hiddenRefs.filter((k) => k !== key))}
                      >${shellIcon('eye', 'ic')}</button>
                    </div>
                  `)
                : ''}
            </div>
          `
        : ''}
    `;
  }

  private hasDetectedNativeGitDir(): boolean {
    if (this.mode !== 'sandbox') return false;
    const key = projectManager.currentProjectKey$.value;
    if (!key) return false;
    try {
      if (localStorage.getItem(`spectre_native_git_dir_${key}`) === '1') return true;
    } catch {
      // ignore storage failures
    }
    return projectManager.files$.value.some((f) => f.path === '.git' || f.path.startsWith('.git/'));
  }

  private renderZeroState(): TemplateResult {
    if (this.busy) {
      return html`
        <div class="zero-state-wrap">
          <div class="empty-card git-loading-card" role="status" aria-live="polite">
            <span class="git-spinner" aria-hidden="true"></span>
            <strong>Reading repository…</strong>
            <span>Scanning Git metadata and changed files. Large native .git folders may take a few seconds.</span>
          </div>
        </div>
      `;
    }
    if (!this.hasProvider) {
      return html`
        <div class="zero-state-wrap">
          <div class="empty-card">
            ${shellIcon('projects', 'ic')}
            <h2 class="empty-title">Open a Project First</h2>
            <p class="empty-desc">
              Select or create a workspace project in Projects before initializing or inspecting a Git repository.
            </p>
            <button
              type="button"
              class="btn primary"
              @click=${() =>
                this.dispatchEvent(
                  new CustomEvent('explorer-view-request', {
                    detail: { view: 'projects' },
                    bubbles: true,
                    composed: true
                  })
                )}
            >
              ${shellIcon('projects', 'ic')} Open Projects
            </button>
          </div>
        </div>
      `;
    }
    const canClone = this.capabilities.remotes;
    const nativeGitDetected = this.hasDetectedNativeGitDir();
    return html`
      <div class="zero-state-wrap">
        <div class="empty-card">
          ${shellIcon('git', 'ic')}
          <h2 class="empty-title">${nativeGitDetected ? 'Native .git Repository Detected' : 'Initialize or Clone a Repository'}</h2>
          <p class="empty-desc">
            ${nativeGitDetected
              ? 'This uploaded folder contains a native .git/ directory, but Browser Sandbox can only store files in IndexedDB — it cannot read binary Git packfiles or run git. Your files are intact: open this folder in Spectre Desktop or VS Code for full history and remotes, or start a new browser-only Git history from the current files below.'
              : this.mode === 'sandbox'
                ? 'Browser Sandbox stores Git history locally in IndexedDB. Initialize a local repo here or use Desktop / VS Code for remotes.'
                : 'This folder is not a Git repository yet. Initialize a new repo with a .gitignore template or clone from a remote URL.'}
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;align-items:center;">
            <select
              class="form-input zero-state-select"
              aria-label=".gitignore template"
              .value=${this.gitignorePreset}
              @change=${(e: Event) => (this.gitignorePreset = (e.target as HTMLSelectElement).value as GitignorePreset)}
            >
              <option value="spectre">Spectre Docs .gitignore</option>
              <option value="node">Node / TS .gitignore</option>
              <option value="none">No .gitignore</option>
            </select>
            <button
              type="button"
              class="btn primary"
              @click=${() => {
                const p = gitService.provider$.value;
                if (!p) {
                  showToast('Open or create a project first', 'info');
                  return;
                }
                void this.runAction('Init repo', () => p.initRepo(this.gitignorePreset));
              }}
            >
              ${shellIcon('git', 'ic')} ${nativeGitDetected ? 'Initialize Sandbox Repo' : 'Initialize Repository'}
            </button>
            <button
              type="button"
              class="btn"
              ?disabled=${!canClone}
              title=${canClone ? 'Clone a remote repository' : 'Cloning requires Desktop or VS Code'}
              @click=${() => this.openDialog('clone')}
            >
              ${shellIcon('git-pull', 'ic')} Clone…
            </button>
          </div>
        </div>
      </div>
    `;
  }

  private renderBanners(): TemplateResult | string {
    const st = this.status;
    if (st.paused?.kind === 'merge' && st.conflictedCount > 0) {
      return html`
        <div class="banner conflict" role="status">
          <span><strong>Merging</strong> · ${st.conflictedCount} conflicted file(s) remaining</span>
          <span style="display:flex;gap:6px;">
            <button
              type="button"
              class="btn xs ghost-danger"
              @click=${() => void this.runAction('Abort merge', () => gitService.provider$.value!.abortMerge())}
            >Abort Merge</button>
          </span>
        </div>
      `;
    }
    if (st.paused?.kind === 'rebase') {
      return html`
        <div class="banner" role="status">
          <span><strong>Rebase paused</strong></span>
          <span style="display:flex;gap:6px;">
            <button type="button" class="btn xs primary" @click=${() => void this.runAction('Continue rebase', () => gitService.provider$.value!.continueRebase())}>Continue Rebase</button>
            <button type="button" class="btn xs ghost-danger" @click=${() => void this.runAction('Skip', () => gitService.provider$.value!.skipRebaseStep())}>Skip</button>
            <button type="button" class="btn xs ghost-danger" @click=${() => void this.runAction('Abort rebase', () => gitService.provider$.value!.abortRebase())}>Abort</button>
          </span>
        </div>
      `;
    }
    if (st.detachedHead) {
      return html`
        <div class="banner" role="status">
          <span><strong>HEAD detached at ${st.detachedHead.shortSha}</strong> · Commits here won't belong to a branch.</span>
          <span style="display:flex;gap:6px;">
            <button type="button" class="btn xs primary" @click=${() => this.openDialog('branch', { targetSha: st.detachedHead!.sha })}>
              ${shellIcon('branch', 'ic')} Create branch here…
            </button>
            ${st.detachedHead.prevBranch
              ? html`<button type="button" class="btn xs" @click=${() => void this.runAction('Switch branch', () => gitService.provider$.value!.switchBranch(st.detachedHead!.prevBranch!))}>
                  Return to ${st.detachedHead.prevBranch}
                </button>`
              : ''}
          </span>
        </div>
      `;
    }
    return '';
  }

  private renderMain(): TemplateResult {
    if (!this.repoInitialized) {
      return this.renderZeroState();
    }

    if (this.gitView === 'graph') {
      const graphCommits = this.filteredGraphCommits();
      const chips = this.branchFilters.map((key) => ({ key, label: this.refFilterLabel(key) }));
      return html`
        <spectre-git-graph
          .commits=${graphCommits}
          .selectedSha=${this.selectedCommitSha}
          .compareSha=${this.compareCommitSha}
          .detail=${this.commitDetail}
          .listLayout=${this.commitListLayout}
          .searchQuery=${this.graphSearch}
          .searchField=${this.graphSearchField}
          .hideSearchInput=${!this.hideSidebar}
          @commit-list-layout-change=${(e: CustomEvent<{ layout?: string }>) => {
            this.setCommitListLayout(e.detail?.layout === 'vertical' ? 'vertical' : 'horizontal');
          }}
          .commitFileDiffs=${this.commitFileDiffs}
          .commitTreePaths=${this.commitTreePaths}
          .activeFilterChips=${chips}
          .sideBySide=${this.sideBySide}
          .wordWrap=${this.wordWrap}
          .ignoreWhitespace=${this.ignoreWhitespace}
          .showWhitespace=${this.showWhitespace}
          .contextLines=${this.contextLines}
          .entireFile=${this.entireFile}
          @diff-option=${(e: CustomEvent<{ key: string; value?: boolean; delta?: number }>) => {
            if (e.detail.key === 'sideBySide') this.sideBySide = !this.sideBySide;
            if (e.detail.key === 'wordWrap') this.wordWrap = typeof e.detail.value === 'boolean' ? e.detail.value : !this.wordWrap;
            if (e.detail.key === 'showWhitespace') this.showWhitespace = typeof e.detail.value === 'boolean' ? e.detail.value : !this.showWhitespace;
            if (e.detail.key === 'ignoreWhitespace') this.ignoreWhitespace = !this.ignoreWhitespace;
            if (e.detail.key === 'entireFile') this.entireFile = !this.entireFile;
            if (e.detail.key === 'contextDelta') {
              this.entireFile = false;
              this.contextLines = Math.max(0, Math.min(20, this.contextLines + (e.detail.delta ?? 0)));
            }
          }}
          @request-commit-file-diff=${(e: CustomEvent) => void this.handleRequestCommitFileDiff(e)}
          @request-commit-tree=${(e: CustomEvent<{ sha: string }>) => void this.handleRequestCommitTree(e)}
          @remove-filter-chip=${(e: CustomEvent<{ key: string }>) => {
            this.branchFilters = this.branchFilters.filter((k) => k !== e.detail.key);
          }}
          @clear-all-filters=${() => {
            this.branchFilters = [];
            this.graphSearch = '';
          }}
          @detail-focus-change=${(e: CustomEvent<{ expanded?: boolean }>) => {
            this.detailFocused = Boolean(e.detail?.expanded);
          }}
          @commit-select=${(e: CustomEvent<{ sha: string }>) => void this.selectCommit(e.detail.sha)}
          @commit-compare=${(e: CustomEvent<{ baseSha: string; targetSha: string }>) =>
            void this.compareCommits(e.detail.baseSha, e.detail.targetSha)}
          @commit-clear-compare=${() => void this.selectCommit(this.selectedCommitSha)}
          @open-history=${(e: CustomEvent<{ path: string }>) => void this.openHistory(e.detail.path)}
          @open-file=${(e: CustomEvent<{ path: string }>) =>
            this.dispatchEvent(new CustomEvent('git-open-file', { detail: { path: e.detail.path }, bubbles: true, composed: true }))}
          @commit-action=${(e: CustomEvent<{ action: string; sha: string }>) => {
            const { action, sha } = e.detail;
            if (action === 'branch') this.openDialog('branch', { targetSha: sha });
            else if (action === 'tag') this.openDialog('tag', { targetSha: sha });
            else if (action === 'reset') this.openDialog('reset', { targetSha: sha });
            else if (action === 'detach') void this.runAction('Checkout detached', () => gitService.provider$.value!.checkoutDetached(sha));
            else if (action === 'cherry-pick') void this.runAction('Cherry-pick', () => gitService.provider$.value!.cherryPick(sha).then(() => {}));
            else if (action === 'revert') void this.runAction('Revert', () => gitService.provider$.value!.revertCommit(sha).then(() => {}));
          }}
        ></spectre-git-graph>
      `;
    }

    if (this.gitView === 'history') {
      return html`
        <spectre-git-history
          .path=${this.historyPath}
          .history=${this.fileHistory}
          .blame=${this.fileBlame}
          @history-back=${() => (this.setGitView('changes'))}
          @history-open-commit=${(e: CustomEvent<{ sha: string }>) => {
            this.setGitView('graph');
            void this.selectCommit(e.detail.sha);
          }}
        ></spectre-git-history>
      `;
    }

    if (this.gitView === 'stashes') {
      return html`
        <div class="strip"><span style="font-size:12px;font-weight:600;">Stashes (${this.stashes.length})</span></div>
        <div class="side-scroll" style="padding:14px;">
          ${this.stashes.length === 0
            ? html`<div class="empty-card"><p class="empty-desc">No stashes saved.</p></div>`
            : this.stashes.map(
                (st) => html`
                  <div class="empty-card" style="max-width:none;margin:0 0 8px;flex-direction:row;justify-content:space-between;text-align:left;">
                    <div>
                      <strong>${st.message}</strong>
                      <div class="empty-desc mono">${st.id} · ${st.branch} · ${st.relativeTime}</div>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn xs primary" @click=${() => void this.runAction('Pop stash', () => gitService.provider$.value!.popStash(st.index))}>Pop</button>
                      <button type="button" class="btn xs" @click=${() => void this.runAction('Apply stash', () => gitService.provider$.value!.applyStash(st.index))}>Apply</button>
                      <button type="button" class="btn xs ghost-danger" @click=${() => void this.runAction('Drop stash', () => gitService.provider$.value!.dropStash(st.index))}>Drop</button>
                    </div>
                  </div>
                `
              )}
        </div>
      `;
    }

    const isMergeCommit = this.status.paused?.kind === 'merge' && this.status.conflictedCount === 0;
    const hideComposer =
      (this.status.paused?.kind === 'merge' && this.status.conflictedCount > 0) ||
      this.status.paused?.kind === 'rebase';
    const canCommit = isMergeCommit || this.status.stagedCount > 0 || this.amendMode;

    return html`
      <spectre-git-diff
              .diff=${this.activeDiff}
              .conflict=${this.activeConflict}
              .sideBySide=${this.sideBySide}
              .wordWrap=${this.wordWrap}
              .ignoreWhitespace=${this.ignoreWhitespace}
              .showWhitespace=${this.showWhitespace}
              .contextLines=${this.contextLines}
              .entireFile=${this.entireFile}
              .stagedMode=${this.selectedStaged}
              .isClean=${this.status.dirtyCount === 0}
              @diff-option=${(e: CustomEvent<{ key: string; value?: boolean; delta?: number }>) => {
                if (e.detail.key === 'sideBySide') this.sideBySide = !this.sideBySide;
                if (e.detail.key === 'wordWrap') this.wordWrap = typeof e.detail.value === 'boolean' ? e.detail.value : !this.wordWrap;
                if (e.detail.key === 'showWhitespace') this.showWhitespace = typeof e.detail.value === 'boolean' ? e.detail.value : !this.showWhitespace;
                if (e.detail.key === 'ignoreWhitespace') {
                  this.ignoreWhitespace = !this.ignoreWhitespace;
                  if (this.selectedFile) void this.selectFile(this.selectedFile, this.selectedStaged);
                }
                if (e.detail.key === 'entireFile') {
                  this.entireFile = !this.entireFile;
                  if (this.selectedFile) void this.selectFile(this.selectedFile, this.selectedStaged);
                }
                if (e.detail.key === 'contextDelta') {
                  this.entireFile = false;
                  this.contextLines = Math.max(0, Math.min(20, this.contextLines + (e.detail.delta ?? 0)));
                  if (this.selectedFile) void this.selectFile(this.selectedFile, this.selectedStaged);
                }
              }}
              @diff-reveal-large=${(e: CustomEvent<{ path: string }>) =>
                void this.selectFile(e.detail.path, this.selectedStaged, true)}
              @stage-file=${(e: CustomEvent<{ path: string }>) =>
                void this.runAction('Stage', () => gitService.provider$.value!.stageFile(e.detail.path))}
              @unstage-file=${(e: CustomEvent<{ path: string }>) =>
                void this.runAction('Unstage', () => gitService.provider$.value!.unstageFile(e.detail.path))}
              @stage-lines=${(e: CustomEvent<{ path: string; hunk: GitDiffHunk; lineIndices: number[] }>) =>
                void this.runAction('Stage lines', async () => {
                  await gitService.provider$.value!.stageLines(e.detail.path, e.detail.hunk, e.detail.lineIndices);
                  await this.selectFile(e.detail.path, false);
                })}
              @unstage-lines=${(e: CustomEvent<{ path: string; hunk: GitDiffHunk; lineIndices: number[] }>) =>
                void this.runAction('Unstage lines', async () => {
                  await gitService.provider$.value!.unstageLines(e.detail.path, e.detail.hunk, e.detail.lineIndices);
                  await this.selectFile(e.detail.path, true);
                })}
              @discard-lines=${(e: CustomEvent<{ path: string; hunk: GitDiffHunk; lineIndices: number[] }>) =>
                void this.runAction('Discard lines', async () => {
                  await gitService.provider$.value!.discardLines(e.detail.path, e.detail.hunk, e.detail.lineIndices);
                  await this.selectFile(e.detail.path, false);
                })}
              @conflict-save=${(e: CustomEvent<{ path: string; content: string }>) =>
                void this.runAction('Resolve conflict', async () => {
                  await gitService.provider$.value!.resolveConflictFile(e.detail.path, e.detail.content);
                  this.activeConflict = null;
                })}
              @open-history=${(e: CustomEvent<{ path: string }>) => void this.openHistory(e.detail.path)}
              @open-file=${(e: CustomEvent<{ path: string }>) =>
                this.dispatchEvent(new CustomEvent('git-open-file', { detail: { path: e.detail.path }, bubbles: true, composed: true }))}
            ></spectre-git-diff>

      ${this.renderBanners()}

      ${hideComposer
        ? ''
        : html`
            <div class="composer">
              <div class="composer-subject-row">
                <input
                  type="text"
                  class="form-input"
                  placeholder=${isMergeCommit ? "Merge branch message (.git/MERGE_MSG)" : this.amendMode ? 'Amend commit summary (50 chars)…' : 'Commit subject'}
                  aria-label="Commit subject"
                  .value=${this.commitSubject}
                  @input=${(e: Event) => (this.commitSubject = (e.target as HTMLInputElement).value)}
                  @keydown=${(e: KeyboardEvent) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canCommit) {
                      e.preventDefault();
                      void this.handleCommit();
                    }
                  }}
                />
                <span class="char-count" style="color:${this.commitSubject.length > 50 ? 'var(--git-warn)' : ''}">${this.commitSubject.length}/50</span>
              </div>
              <textarea
                class="form-input"
                rows="2"
                placeholder=${isMergeCommit ? 'Optional merge commit description' : 'Description (optional)'}
                aria-label="Commit description"
                .value=${this.commitBody}
                @input=${(e: Event) => (this.commitBody = (e.target as HTMLTextAreaElement).value)}
              ></textarea>
              <div class="composer-foot">
                <div style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  ${isMergeCommit
                    ? html`<span class="composer-hint">Merging · .git/MERGE_MSG</span>`
                    : html`
                        <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-2);">
                          <input
                            type="checkbox"
                            .checked=${this.amendMode}
                            @change=${(e: Event) => (this.amendMode = (e.target as HTMLInputElement).checked)}
                          />
                          Amend
                        </label>
                        <span class="composer-hint">${this.amendMode && this.commits[0] ? `Amends ${this.commits[0].shortSha}` : 'Ctrl/Cmd + Enter'}</span>
                      `}
                </div>
                ${isMergeCommit
                  ? html`
                      <div style="display:inline-flex;gap:6px;">
                        <button type="button" class="btn xs ghost-danger" @click=${() => void this.runAction('Abort merge', () => gitService.provider$.value!.abortMerge())}>Abort Merge</button>
                        <button
                          type="button"
                          class="btn primary"
                          ?disabled=${!canCommit}
                          @click=${() => void this.handleCommit()}
                        >${shellIcon('check', 'ic')} Commit Merge (${this.status.stagedCount})</button>
                      </div>
                    `
                  : html`
                      <div class="commit-split">
                        <button
                          type="button"
                          class="btn primary commit-split-main"
                          ?disabled=${!canCommit}
                          @click=${() => void this.handleCommit()}
                        >
                          ${shellIcon('check', 'ic')}
                          ${this.amendMode ? 'Amend Commit' : `Commit (${this.status.stagedCount})`}
                        </button>
                        <button
                          type="button"
                          class="btn primary commit-split-caret"
                          aria-label="More commit options"
                          aria-haspopup="menu"
                          aria-expanded=${this.commitMenuOpen ? 'true' : 'false'}
                          @click=${(e: Event) => {
                            e.stopPropagation();
                            const next = !this.commitMenuOpen;
                            this.closeAllPopovers();
                            this.commitMenuOpen = next;
                          }}
                        >${shellIcon('chev-down', 'ic')}</button>
                        ${this.commitMenuOpen
                          ? html`
                              <div class="commit-split-menu" role="menu" @click=${(e: Event) => e.stopPropagation()}>
                                ${this.capabilities.remotes
                                  ? html`
                                      <button
                                        type="button"
                                        class="menu-item"
                                        role="menuitem"
                                        ?disabled=${!canCommit}
                                        @click=${() => void this.handleCommit({ pushAfter: true })}
                                      >Commit &amp; Push</button>
                                    `
                                  : ''}
                                <button
                                  type="button"
                                  class="menu-item"
                                  role="menuitem"
                                  ?disabled=${this.status.unstagedCount === 0}
                                  @click=${() => void this.handleCommit({ stageAll: true })}
                                >Stage All &amp; Commit</button>
                                <button
                                  type="button"
                                  class="menu-item"
                                  role="menuitem"
                                  ?disabled=${this.commits.length === 0}
                                  @click=${() => {
                                    this.amendMode = true;
                                    if (!this.commitSubject && this.commits[0]) {
                                      this.commitSubject = this.commits[0].subject;
                                    }
                                    this.commitMenuOpen = false;
                                  }}
                                >Amend last commit</button>
                              </div>
                            `
                          : ''}
                      </div>
                    `}
              </div>
            </div>
          `}
    `;
  }

  private renderAccountRepos(account: GitAccount): TemplateResult {
    return html`
      <div class="account-pane">
        ${account.repos.length > 0
          ? html`
              <div class="account-repos">
                ${account.repos.map(
                  (repo) => html`
                    <div class="account-repo-row">
                      ${shellIcon(repo.visibility === 'Private' ? 'lock' : 'cloud', 'ic')}
                      <span class="account-repo-name">${repo.name}</span>
                      <span class="account-repo-meta">${repo.visibility} · ${repo.access}</span>
                    </div>
                  `
                )}
              </div>
            `
          : html`<div class="account-hint">No repositories are linked to this account yet. Your saved token stays in secure storage.</div>`}
        <div class="account-hint">
          Repositories ${account.username} can access with this ${account.authType.toLowerCase()}. Push / pull availability follows the access level.
        </div>
      </div>
    `;
  }

  private renderAccountDetail(account: GitAccount): TemplateResult {
    return html`
      <section class="accounts-detail">
        <div class="account-hero">
          <span class="account-avatar lg" style="background:${account.color}">
            ${account.username.slice(0, 1).toUpperCase()}
          </span>
          <div class="account-hero-text">
            <span class="account-hero-name">${account.username}</span>
            <span class="account-hero-link">https://${account.host}/${account.username}</span>
          </div>
        </div>
        <div class="account-tabs" role="tablist" aria-label="Account details">
          <button
            type="button"
            class="account-tab ${this.accountsTab === 'account' ? 'active' : ''}"
            role="tab"
            aria-selected=${this.accountsTab === 'account' ? 'true' : 'false'}
            @click=${() => {
              this.accountsTab = 'account';
              this.tokenEditing = false;
              this.tokenDraft = '';
            }}
          >Account</button>
          <button
            type="button"
            class="account-tab ${this.accountsTab === 'repos' ? 'active' : ''}"
            role="tab"
            aria-selected=${this.accountsTab === 'repos' ? 'true' : 'false'}
            @click=${() => {
              this.accountsTab = 'repos';
              this.tokenEditing = false;
              this.tokenDraft = '';
            }}
          >Repositories</button>
        </div>
        ${this.accountsTab === 'repos'
          ? this.renderAccountRepos(account)
          : html`
              <div class="account-pane">
                <dl class="account-fields">
                  <dt>Server Type</dt>
                  <dd>${shellIcon('git', 'ic')} ${account.server}</dd>
                  <dt>Authentication Type</dt>
                  <dd>${account.authType}</dd>
                  <dt>Username</dt>
                  <dd>${account.username}</dd>
                  <dt>Status</dt>
                  <dd>
                    <span class="status-pill ${account.status === 'online' ? '' : 'offline'}">
                      <span class="dot"></span>
                      ${account.status === 'online' ? 'Online' : 'Offline — token needs updating'}
                    </span>
                  </dd>
                </dl>
                <div class="account-actions">
                  ${this.tokenEditing
                    ? html`
                        <div class="token-form">
                          <input
                            id="account-token-input"
                            type="password"
                            placeholder="Paste a new personal access token…"
                            autocomplete="off"
                            aria-label="New personal access token"
                            .value=${this.tokenDraft}
                            @input=${(e: Event) => {
                              this.tokenDraft = (e.target as HTMLInputElement).value;
                            }}
                          />
                          <button type="button" class="btn xs primary" @click=${() => void this.saveAccountToken()}>
                            Save token
                          </button>
                          <button
                            type="button"
                            class="btn xs"
                            @click=${() => {
                              this.tokenEditing = false;
                              this.tokenDraft = '';
                            }}
                          >Cancel</button>
                        </div>
                      `
                    : html`
                        <button
                          type="button"
                          class="btn xs"
                          style="align-self:flex-start;"
                          @click=${() => {
                            this.tokenEditing = true;
                            this.tokenDraft = '';
                          }}
                        >Update token…</button>
                      `}
                  <label class="check-label">
                    <input
                      id="account-notifications"
                      type="checkbox"
                      .checked=${account.notifications}
                      @change=${(e: Event) =>
                        gitAccounts.setNotifications(account.id, (e.target as HTMLInputElement).checked)}
                    />
                    Enable Notifications
                  </label>
                  <div class="account-hint">
                    Tokens are stored in the OS keychain on Desktop (Tauri) and VS Code SecretStorage in the extension — never localStorage or IndexedDB.
                  </div>
                </div>
              </div>
            `}
      </section>
    `;
  }

  private renderAddAccountPanel(): TemplateResult {
    return html`
      <div class="accounts-add-body">
        <div class="account-provider-grid" role="radiogroup" aria-label="Git provider">
          ${GIT_ACCOUNT_PROVIDERS.map(
            (provider) => html`
              <button
                type="button"
                class="provider-tile ${this.newAccountServer === provider.server ? 'active' : ''}"
                role="radio"
                aria-checked=${this.newAccountServer === provider.server ? 'true' : 'false'}
                @click=${() => this.selectAccountProvider(provider.server)}
              >
                <span class="provider-badge" style="background:${provider.color}">${provider.badge}</span>
                <span class="provider-label">${provider.label}</span>
              </button>
            `
          )}
        </div>
        <div class="add-account-form">
          <label>
            Server host
            <input
              id="new-account-host"
              type="text"
              placeholder="github.com"
              autocomplete="off"
              .value=${this.newAccountHost}
              @input=${(e: Event) => {
                this.newAccountHost = (e.target as HTMLInputElement).value;
              }}
            />
          </label>
          <label>
            Username
            <input
              id="new-account-username"
              type="text"
              placeholder="e.g. a-chhiong"
              autocomplete="off"
              .value=${this.newAccountUsername}
              @input=${(e: Event) => {
                this.newAccountUsername = (e.target as HTMLInputElement).value;
              }}
            />
          </label>
          <label>
            Access token
            <input
              id="new-account-token"
              type="password"
              placeholder="Personal access token (leave empty to add offline)"
              autocomplete="off"
              .value=${this.newAccountToken}
              @input=${(e: Event) => {
                this.newAccountToken = (e.target as HTMLInputElement).value;
              }}
            />
          </label>
          ${this.accountFormError
            ? html`<div class="account-error" role="alert">${this.accountFormError}</div>`
            : ''}
          <div class="account-hint">
            Tokens are stored in the OS keychain on Desktop (Tauri) and VS Code SecretStorage in the extension — never localStorage or IndexedDB.
          </div>
        </div>
      </div>
      <div class="accounts-foot">
        <button
          type="button"
          class="btn"
          @click=${() => {
            this.addingAccount = false;
            this.accountFormError = '';
            this.newAccountToken = '';
          }}
        >Cancel</button>
        <button type="button" class="btn primary" @click=${() => void this.submitAddAccount()}>
          Add account
        </button>
      </div>
    `;
  }

  private renderAccountsModal(): TemplateResult {
    const selected = this.selectedAccountInfo;
    const accounts = this.accounts;
    return html`
      <div
        class="accounts-overlay"
        @click=${(e: Event) => {
          if (e.target === e.currentTarget) this.closeAccountsModal();
        }}
      >
        <div
          class="modal accounts-modal ${this.addingAccount ? 'is-adding' : ''}"
          role="dialog"
          aria-modal="true"
          aria-label=${this.addingAccount ? 'Add Account' : 'Accounts'}
          @click=${(e: Event) => e.stopPropagation()}
        >
          <div class="modal-head accounts-head">
            <div class="accounts-title">${shellIcon('user', 'ic')}<span>${this.addingAccount ? 'Add Account' : 'Accounts'}</span></div>
            <button
              type="button"
              class="icon-btn"
              aria-label="Close accounts"
              title="Close"
              @click=${() => this.closeAccountsModal()}
            >${shellIcon('close', 'ic')}</button>
          </div>
          ${this.addingAccount
            ? this.renderAddAccountPanel()
            : html`
                <div class="accounts-body">
                  <aside class="accounts-side">
                    <div class="accounts-side-title">Accounts</div>
                    <div class="accounts-list">
                      ${accounts.length === 0
                        ? html`<div class="accounts-empty">No accounts yet. Use + to connect a Git provider.</div>`
                        : accounts.map(
                            (account) => html`
                              <button
                                type="button"
                                class="account-row ${account.id === selected?.id ? 'active' : ''}"
                                @click=${() => {
                                  gitAccounts.setActive(account.id);
                                  this.selectedAccountId = account.id;
                                  this.tokenEditing = false;
                                  this.tokenDraft = '';
                                }}
                              >
                                <span class="account-avatar" style="background:${account.color}">
                                  ${account.username.slice(0, 1).toUpperCase()}
                                  <span class="account-dot ${account.status === 'online' ? '' : 'offline'}"></span>
                                </span>
                                <span class="account-row-text">
                                  <span class="account-row-server">${account.server}</span>
                                  <span class="account-row-name" title=${account.username}>${account.username}</span>
                                </span>
                              </button>
                            `
                          )}
                    </div>
                    <div class="accounts-side-foot">
                      <button
                        type="button"
                        class="icon-btn-plain"
                        title="Add account"
                        aria-label="Add account"
                        @click=${() => this.openAddAccountForm()}
                      >${shellIcon('plus', 'ic')}</button>
                      <button
                        type="button"
                        class="icon-btn-plain"
                        title=${accounts.length <= 1 ? 'Keep at least one account' : 'Remove selected account'}
                        aria-label="Remove selected account"
                        ?disabled=${accounts.length <= 1}
                        @click=${() => void this.removeSelectedAccount()}
                      >${shellIcon('minus', 'ic')}</button>
                    </div>
                  </aside>
                  ${selected
                    ? this.renderAccountDetail(selected)
                    : html`
                        <section class="accounts-detail">
                          <div class="accounts-empty-detail">
                            <span>Connect a Git provider account to manage tokens and notifications.</span>
                            <button type="button" class="btn xs primary" @click=${() => this.openAddAccountForm()}>
                              Add account…
                            </button>
                          </div>
                        </section>
                      `}
                </div>
                <div class="accounts-foot">
                  <button type="button" class="btn" @click=${() => this.closeAccountsModal()}>Close</button>
                </div>
              `}
        </div>
      </div>
    `;
  }

  render(): TemplateResult {
    const q = this.fileFilter.trim().toLowerCase();
    const filterFn = (f: GitFileEntry) => !q || f.path.toLowerCase().includes(q);
    const conflicted = this.status.files.filter((f) => f.conflicted && filterFn(f));
    const unstagedAll = this.status.files.filter((f) => f.unstaged && !f.conflicted);
    const stagedAll = this.status.files.filter((f) => f.staged && !f.conflicted);
    const unstaged = unstagedAll.filter(filterFn);
    const staged = stagedAll.filter(filterFn);
    const remoteEnabled = this.capabilities.remotes && this.repoInitialized;
    const activeAccount = this.activeAccountInfo;
    const localMode = this.gitView === 'changes';
    const graphMode = this.gitView === 'graph';
    const graphCommitList = this.filteredGraphCommits();
    const activeSearchVal = graphMode ? this.graphSearch : localMode ? this.fileFilter : this.refFilter;
    const activeSearchPlaceholder = graphMode
      ? 'Search commits…'
      : localMode
        ? 'Filter changed files'
        : 'Filter refs';
    const graphFieldLabel = SEARCH_FIELD_OPTIONS.find((o) => o.id === this.graphSearchField)?.label || 'All fields';
    const dialogState: GitDialogState = {
      kind: this.dialogKind,
      targetSha: this.dialogTargetSha,
      branchName: this.dialogBranchName,
      currentBranch: this.status.branch || 'main',
      branches: this.branches,
      commits: this.commits,
      remotes: this.remotes,
      error: this.dialogError
    };

    const bpq = this.branchPopoverFilter.trim().toLowerCase();
    const switcherBranches = this.branches.filter((b) => !b.isRemote && (!bpq || b.name.toLowerCase().includes(bpq)));

    // First repository scan: a single calm centered loader instead of an empty
    // shell plus duplicate top-right notice.
    if (!this.repoInitialized && this.busy) {
      return html`
        ${this.gitError
          ? html`
              <div class="git-notices" aria-live="polite">
                <div class="git-notice is-error" role="alert">
                  <span style="min-width:0;overflow-wrap:anywhere;">${this.gitError}</span>
                  <button type="button" class="btn xs" @click=${() => void gitService.refreshAll()}>Retry</button>
                  <button
                    type="button"
                    class="icon-btn"
                    aria-label="Dismiss Git error"
                    @click=${() => gitService.lastError$.next(null)}
                  >${shellIcon('close', 'ic')}</button>
                </div>
              </div>
            `
          : ''}
        <div class="git-initial-loading" role="status" aria-live="polite">
          <div class="empty-card git-loading-card">
            <span class="git-spinner" aria-hidden="true"></span>
            <strong>Reading repository…</strong>
            <span>Scanning Git metadata and changed files. Large native .git folders may take a few seconds.</span>
          </div>
        </div>
      `;
    }

    return html`
      ${(this.busy && this.repoInitialized) || this.gitError
        ? html`
            <div class="git-notices" aria-live="polite">
              ${this.busy && this.repoInitialized
                ? html`<div class="git-notice" role="status">
                    <span class="git-spinner" aria-hidden="true"></span>
                    <span>Refreshing repository…</span>
                  </div>`
                : ''}
              ${this.gitError
                ? html`<div class="git-notice is-error" role="alert">
                    <span style="min-width:0;overflow-wrap:anywhere;">${this.gitError}</span>
                    <button
                      type="button"
                      class="btn xs"
                      @click=${() => void gitService.refreshAll()}
                    >Retry</button>
                    <button
                      type="button"
                      class="icon-btn"
                      aria-label="Dismiss Git error"
                      @click=${() => gitService.lastError$.next(null)}
                    >${shellIcon('close', 'ic')}</button>
                  </div>`
                : ''}
            </div>
          `
        : ''}
      <div class="shell view-${this.gitView} ${this.detailFocused ? 'is-detail-focused' : ''} ${this.hideSidebar ? 'hide-sidebar' : ''}" style="--git-sidebar-w:${this.sidebarWidth}px" @click=${() => this.closeAllPopovers()}>
        <aside class="sidebar">
          <div class="strip">
            <div class="repo-toolbar" role="toolbar" aria-label="Repository actions">
              <button
                type="button"
                class="icon-btn"
                aria-label="Fetch"
                title=${remoteEnabled ? 'Fetch remotes' : 'Remote fetch requires Desktop or VS Code'}
                ?disabled=${!remoteEnabled}
                @click=${() => this.openDialog('fetch')}
              >${shellIcon('git-fetch', 'ic')}</button>
              <button
                type="button"
                class="icon-btn"
                aria-label="Pull"
                title=${remoteEnabled ? 'Pull changes' : 'Remote pull requires Desktop or VS Code'}
                ?disabled=${!remoteEnabled}
                @click=${() => this.openDialog('pull')}
              >${shellIcon('git-pull', 'ic')}</button>
              <button
                type="button"
                class="icon-btn"
                aria-label="Push"
                title=${remoteEnabled && !this.status.detachedHead ? 'Push changes' : 'Push unavailable'}
                ?disabled=${!remoteEnabled || Boolean(this.status.detachedHead)}
                @click=${() => this.openDialog('push')}
              >
                ${shellIcon('git-push', 'ic')}
                ${this.status.ahead > 0 && remoteEnabled ? html`<span class="badge-num">${this.status.ahead}</span>` : ''}
              </button>
              <div class="repo-action-split">
                <button
                  type="button"
                  class="icon-btn"
                  aria-label="Stash"
                  title="Save stash"
                  ?disabled=${!this.repoInitialized}
                  @click=${() => this.openDialog('stash')}
                >${shellIcon('stash', 'ic')}</button>
                <button
                  type="button"
                  class="repo-action-chev ${this.stashMenuOpen ? 'is-active' : ''}"
                  aria-label="Stash options"
                  title="Recent stashes"
                  ?disabled=${!this.repoInitialized}
                  @click=${(e: Event) => {
                    e.stopPropagation();
                    const next = !this.stashMenuOpen;
                    this.closeAllPopovers();
                    this.stashMenuOpen = next;
                  }}
                >${shellIcon('chev-down', 'ic')}</button>
              </div>
              <div class="repo-action-split">
                <button
                  type="button"
                  class="icon-btn"
                  aria-label="Undo"
                  title="Undo last HEAD move (reset)"
                  ?disabled=${!this.repoInitialized}
                  @click=${() => {
                    const prev = this.reflog[1] || this.reflog[0];
                    if (prev) this.openDialog('reset', { targetSha: prev.sha });
                    else {
                      this.closeAllPopovers();
                      this.undoMenuOpen = true;
                    }
                  }}
                >${shellIcon('undo', 'ic')}</button>
                <button
                  type="button"
                  class="repo-action-chev ${this.undoMenuOpen ? 'is-active' : ''}"
                  aria-label="Undo and reflog"
                  title="Undo & reflog history"
                  ?disabled=${!this.repoInitialized}
                  @click=${(e: Event) => {
                    e.stopPropagation();
                    const next = !this.undoMenuOpen;
                    this.closeAllPopovers();
                    this.undoMenuOpen = next;
                  }}
                >${shellIcon('chev-down', 'ic')}</button>
              </div>
              <span class="sep"></span>
              <button
                type="button"
                class="icon-btn ${this.consoleOpen ? 'is-active' : ''}"
                aria-label="Git Console and Activity"
                aria-pressed=${this.consoleOpen ? 'true' : 'false'}
                title="Git Console & Activity"
                @click=${() => {
                  this.consoleOpen = !this.consoleOpen;
                  if (this.consoleOpen) {
                    this.consoleMinimized = false;
                    if (this.consoleTab === 'activity') gitService.clearUnreadErrors();
                  }
                }}
              >
                ${shellIcon('terminal', 'ic')}
                ${this.hasUnreadLogError ? html`<span class="badge-dot" aria-hidden="true"></span>` : ''}
              </button>
            </div>
            <button
              type="button"
              class="icon-btn"
              aria-label="Repository menu"
              @click=${(e: Event) => {
                e.stopPropagation();
                const next = !this.repoMenuOpen;
                this.closeAllPopovers();
                this.repoMenuOpen = next;
              }}
            >${shellIcon('more', 'ic')}</button>
          </div>

          ${this.stashMenuOpen
            ? html`
                <div class="popover" role="menu" @click=${(e: Event) => e.stopPropagation()}>
                  <button type="button" class="menu-item" @click=${() => this.openDialog('stash')}>
                    ${shellIcon('stash', 'ic')} Save new stash…
                  </button>
                  ${this.stashes.length > 0
                    ? html`
                        <div class="ctx-sep"></div>
                        <div class="section-head"><span>Recent Stashes</span></div>
                        ${this.stashes.slice(0, 4).map(
                          (st) => html`
                            <button
                              type="button"
                              class="menu-item"
                              @click=${() => {
                                this.stashMenuOpen = false;
                                this.setGitView('stashes');
                                this.selectedStashIdx = st.index;
                              }}
                            >
                              <span class="mono" style="color:var(--accent-fg);">${st.id}</span>
                              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${st.message}</span>
                            </button>
                          `
                        )}
                      `
                    : html`<div class="file-section-empty">No stashes saved</div>`}
                </div>
              `
            : ''}

          ${this.undoMenuOpen
            ? html`
                <div class="popover" role="menu" @click=${(e: Event) => e.stopPropagation()}>
                  <div class="section-head"><span>Reflog</span></div>
                  ${this.reflog.slice(0, 6).map(
                    (r) => html`
                      <button
                        type="button"
                        class="menu-item"
                        @click=${() => {
                          this.undoMenuOpen = false;
                          this.openDialog('reset', { targetSha: r.sha });
                        }}
                      >
                        <span class="mono" style="color:var(--accent-fg);">${r.shortSha}</span>
                        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${r.action}: ${r.message}</span>
                      </button>
                    `
                  )}
                </div>
              `
            : ''}

          ${this.repoMenuOpen
            ? html`
                <div class="popover" role="menu" @click=${(e: Event) => e.stopPropagation()}>
                  <button type="button" class="menu-item" @click=${() => { this.repoMenuOpen = false; void gitService.refreshAll(); }}>
                    ${shellIcon('git-fetch', 'ic')} Refresh status
                  </button>
                  ${this.capabilities.remotes
                    ? html`<button type="button" class="menu-item" @click=${() => this.openDialog('clone')}>${shellIcon('git-pull', 'ic')} Clone repository…</button>`
                    : ''}
                  ${this.repoInitialized
                    ? html`
                        <button type="button" class="menu-item" @click=${() => this.openDialog('branch')}>${shellIcon('branch', 'ic')} New branch…</button>
                        <button type="button" class="menu-item" @click=${() => this.openDialog('tag')}>${shellIcon('tag', 'ic')} New tag…</button>
                        ${this.capabilities.interactiveRebase
                          ? html`<button type="button" class="menu-item" @click=${() => this.openDialog('rebase')}>${shellIcon('rebase', 'ic')} Interactive rebase…</button>`
                          : ''}
                      `
                    : ''}
                  ${this.capabilities.exportZipWithGit && this.repoInitialized
                    ? html`<button type="button" class="menu-item" @click=${() => { this.repoMenuOpen = false; void this.handleExportZip(); }}>
                        ${shellIcon('export', 'ic')} Export ZIP (.git/)…
                      </button>`
                    : ''}
                  ${this.capabilities.nativeTerminal
                    ? html`<button type="button" class="menu-item" @click=${() => { this.repoMenuOpen = false; void gitService.provider$.value?.openNativeTerminal?.(); }}>
                        ${shellIcon('terminal', 'ic')} Open native terminal
                      </button>`
                    : ''}
                  ${this.mode !== 'sandbox'
                    ? html`
                        <div class="ctx-sep"></div>
                        <div class="section-head"><span>Accounts</span></div>
                        <button
                          type="button"
                          class="menu-item repo-account-row"
                          title=${activeAccount
                            ? `Accounts — ${activeAccount.server} · ${activeAccount.username} · ${activeAccount.status === 'online' ? 'Online' : 'Offline'}`
                            : 'Accounts — connect a Git provider'}
                          @click=${() => this.openAccountsModal()}
                        >
                          <span
                            class="account-avatar"
                            style="background:${activeAccount ? activeAccount.color : 'var(--text-3, #8a93a0)'}"
                          >
                            ${activeAccount ? activeAccount.username.slice(0, 1).toUpperCase() : shellIcon('user', 'ic')}
                            ${activeAccount
                              ? html`<span class="account-dot ${activeAccount.status === 'online' ? '' : 'offline'}"></span>`
                              : ''}
                          </span>
                          <span class="repo-account-text">
                            <span class="repo-account-name">${activeAccount ? activeAccount.username : 'No account connected'}</span>
                            <span class="repo-account-meta">${activeAccount
                              ? `${activeAccount.server} · ${activeAccount.status === 'online' ? 'Online' : 'Offline'}${this.accounts.length > 1 ? ` · ${this.accounts.length} accounts` : ''}`
                              : 'Add a Git provider account'}</span>
                          </span>
                          <span class="repo-account-action">${activeAccount ? 'Accounts…' : 'Add account…'}</span>
                        </button>
                      `
                    : ''}
                </div>
              `
            : ''}

          ${this.repoInitialized
            ? html`
                <div class="nav-list">
                  <button type="button" class="nav-btn ${this.gitView === 'changes' ? 'active' : ''}" @click=${() => (this.setGitView('changes'))}>
                    ${shellIcon('files', 'ic')}
                    <span style="flex:1;">Local Changes</span>
                    <span class="pill ${this.status.dirtyCount > 0 ? 'warn' : ''}">${this.status.dirtyCount}</span>
                  </button>
                  <button type="button" class="nav-btn ${this.gitView === 'graph' ? 'active' : ''}" @click=${() => (this.setGitView('graph'))}>
                    ${shellIcon('commit', 'ic')}
                    <span style="flex:1;">All Commits</span>
                    <span class="pill ${this.branchFilters.length > 0 ? 'accent' : ''}">${this.branchFilters.length > 0 ? `${graphCommitList.length}/${this.commits.length}` : this.commits.length}</span>
                  </button>
                </div>

                <div class="sidebar-filter">
                  <div class="filter-input-wrap">
                    ${shellIcon('search', 'ic')}
                    ${graphMode
                      ? html`
                          <button
                            type="button"
                            class="search-field-btn"
                            aria-label="Commit search field"
                            title="Choose search field"
                            @click=${(e: Event) => {
                              e.stopPropagation();
                              const next = !this.searchMenuOpen;
                              this.closeAllPopovers();
                              this.searchMenuOpen = next;
                            }}
                          ><span class="search-field-label">${graphFieldLabel}</span>${shellIcon('chev-down', 'ic')}</button>
                        `
                      : ''}
                    <input
                      type="search"
                      class="filter-input"
                      placeholder=${activeSearchPlaceholder}
                      aria-label=${activeSearchPlaceholder}
                      .value=${activeSearchVal}
                      @input=${(e: Event) => {
                        const v = (e.target as HTMLInputElement).value;
                        if (graphMode) this.graphSearch = v;
                        else if (localMode) this.fileFilter = v;
                        else this.refFilter = v;
                      }}
                      @keydown=${(e: KeyboardEvent) => {
                        if (e.key === 'Escape') {
                          if (graphMode) this.graphSearch = '';
                          else if (localMode) this.fileFilter = '';
                          else this.refFilter = '';
                        }
                      }}
                    />
                    ${activeSearchVal
                      ? html`
                          <button
                            type="button"
                            class="filter-clear-btn"
                            aria-label="Clear search"
                            @click=${() => {
                              if (graphMode) this.graphSearch = '';
                              else if (localMode) this.fileFilter = '';
                              else this.refFilter = '';
                            }}
                          >${shellIcon('close', 'ic')}</button>
                        `
                      : ''}
                  </div>
                  ${graphMode && this.searchMenuOpen
                    ? html`
                        <div class="popover search-pop" role="menu" @click=${(e: Event) => e.stopPropagation()}>
                          ${SEARCH_FIELD_OPTIONS.map(
                            (opt) => html`
                              <button
                                type="button"
                                class="menu-item"
                                role="menuitemradio"
                                aria-checked=${this.graphSearchField === opt.id ? 'true' : 'false'}
                                @click=${() => {
                                  this.graphSearchField = opt.id;
                                  this.searchMenuOpen = false;
                                }}
                              >
                                <span style="width:14px;display:inline-flex;">${this.graphSearchField === opt.id ? shellIcon('check', 'ic') : ''}</span>
                                <span>${opt.label}</span>
                              </button>
                            `
                          )}
                        </div>
                      `
                    : ''}
                </div>

                <div class="side-scroll ${localMode ? 'changes-scroll' : ''}">
                  ${localMode
                    ? this.renderSidebarChanges(conflicted, unstagedAll, unstaged, stagedAll, staged, this.fileFilter)
                    : this.renderRefsSidebar()}
                </div>
              `
            : html`<div class="side-scroll"><p class="empty-desc" style="padding:12px;">Not a Git repository</p></div>`}

          ${this.branchPopoverOpen
            ? html`
                <div class="popover bottom-pop" role="dialog" aria-label="Switch branch" @click=${(e: Event) => e.stopPropagation()}>
                  <input
                    type="search"
                    class="form-input"
                    style="height:24px;font-size:11px;margin-bottom:4px;"
                    placeholder="Switch branch…"
                    aria-label="Filter branches"
                    .value=${this.branchPopoverFilter}
                    @input=${(e: Event) => (this.branchPopoverFilter = (e.target as HTMLInputElement).value)}
                  />
                  <div style="max-height:180px;overflow-y:auto;display:flex;flex-direction:column;gap:1px;">
                    ${switcherBranches.map(
                      (b) => html`
                        <button
                          type="button"
                          class="menu-item"
                          @click=${() => {
                            this.branchPopoverOpen = false;
                            if (!b.isCurrent) {
                              void this.runAction('Switch branch', () => gitService.provider$.value!.switchBranch(b.name));
                            }
                          }}
                        >
                          <span style="width:14px;display:inline-flex;">${b.isCurrent ? shellIcon('check', 'ic') : shellIcon('branch', 'ic')}</span>
                          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${b.name}</span>
                        </button>
                      `
                    )}
                  </div>
                  <div class="ctx-sep"></div>
                  <button
                    type="button"
                    class="menu-item"
                    @click=${() => {
                      this.branchPopoverOpen = false;
                      this.openDialog('branch');
                    }}
                  >${shellIcon('plus', 'ic')} New branch…</button>
                </div>
              `
            : ''}

        </aside>

        ${this.branchContextMenu
          ? html`
              <div
                class="ctx-menu"
                role="menu"
                style="left:${this.branchContextMenu.x}px;top:${this.branchContextMenu.y}px"
                @click=${(e: Event) => e.stopPropagation()}
              >
                <button
                  type="button"
                  class="menu-item"
                  ?disabled=${this.branchContextMenu.isCurrent}
                  @click=${() => {
                    const name = this.branchContextMenu!.branch;
                    this.branchContextMenu = null;
                    void this.runAction('Checkout branch', () => gitService.provider$.value!.switchBranch(name));
                  }}
                >Checkout ${this.branchContextMenu.branch}</button>
                <button
                  type="button"
                  class="menu-item"
                  ?disabled=${this.branchContextMenu.isCurrent}
                  @click=${() => {
                    const name = this.branchContextMenu!.branch;
                    this.branchContextMenu = null;
                    void this.runAction('Merge branch', () => gitService.provider$.value!.mergeBranch(name).then(() => {}));
                  }}
                >Merge into ${this.status.branch}</button>
                <div class="ctx-sep"></div>
                <button
                  type="button"
                  class="menu-item"
                  @click=${() => {
                    const name = this.branchContextMenu!.branch;
                    this.branchContextMenu = null;
                    this.openDialog('branch', { branchName: name });
                  }}
                >New branch from here…</button>
                <button
                  type="button"
                  class="menu-item"
                  @click=${() => {
                    const name = this.branchContextMenu!.branch;
                    this.branchContextMenu = null;
                    this.openDialog('rename', { branchName: name });
                  }}
                >Rename…</button>
                <button
                  type="button"
                  class="menu-item"
                  style="color:var(--git-danger);"
                  ?disabled=${this.branchContextMenu.isCurrent}
                  @click=${() => {
                    const name = this.branchContextMenu!.branch;
                    this.branchContextMenu = null;
                    void this.runAction('Delete branch', () => gitService.provider$.value!.deleteBranch(name));
                  }}
                >Delete branch</button>
              </div>
            `
          : ''}

        <div
          class="git-splitter ${this.isResizingSidebar ? 'dragging' : ''}"
          role="separator"
          tabindex="0"
          aria-orientation="vertical"
          aria-label="Resize Git sidebar"
          title="Drag to resize · Double-click to reset"
          @pointerdown=${this.onSplitterDown}
          @dblclick=${this.resetSidebarWidth}
        ></div>
        <main class="main">${this.renderMain()}</main>
      </div>

      <spectre-git-console
        .open=${this.consoleOpen}
        .minimized=${this.consoleMinimized}
        .maximized=${this.consoleMaximized}
        .activeTab=${this.consoleTab}
        .filter=${this.consoleFilter}
        .mode=${this.mode}
        .branch=${this.status.branch}
        .logs=${this.logs}
        .capabilities=${this.capabilities}
        @console-close=${() => { this.consoleOpen = false; this.consoleMinimized = false; }}
        @console-minimize=${() => { this.consoleMinimized = true; }}
        @console-restore=${() => { this.consoleMinimized = false; if (this.consoleTab === 'activity') gitService.clearUnreadErrors(); }}
        @console-toggle-maximize=${() => { this.consoleMaximized = !this.consoleMaximized; }}
        @console-tab=${(e: CustomEvent<{ tab: 'activity' | 'console' }>) => {
          this.consoleTab = e.detail.tab;
          if (this.consoleTab === 'activity') gitService.clearUnreadErrors();
        }}
        @console-filter=${(e: CustomEvent<{ filter: 'all' | 'errors' }>) => { this.consoleFilter = e.detail.filter; }}
        @console-toggle-log=${(e: CustomEvent<{ id: number }>) => gitService.toggleLogExpanded(e.detail.id)}
        @console-clear-logs=${() => gitService.clearLogs()}
        @console-run=${(e: CustomEvent<{ command: string }>) => void this.handleConsoleRun(e)}
        @console-open-terminal=${() => void gitService.provider$.value?.openNativeTerminal?.()}
      ></spectre-git-console>

      <spectre-git-dialogs
        .state=${dialogState}
        @dialog-close=${() => { this.dialogKind = null; this.dialogError = null; }}
        @dialog-submit=${(e: CustomEvent) => void this.handleDialogSubmit(e)}
      ></spectre-git-dialogs>

      ${this.accountsOpen ? this.renderAccountsModal() : ''}
    `;
  }
}

customElements.define('spectre-git-workspace', SpectreGitWorkspace);
