import { LitElement, html, css, type TemplateResult } from 'lit';
import type {
  GitBranch,
  GitCommit,
  GitRebaseAction,
  GitRebaseTodoItem,
  GitRemoteInfo,
  GitResetMode
} from '../../core/git/types';
import { shellIcon } from '../shell-icons';
import { gitSharedStyles } from './git-styles';

export type GitDialogKind =
  | null
  | 'branch'
  | 'rename'
  | 'tag'
  | 'stash'
  | 'reset'
  | 'fetch'
  | 'pull'
  | 'push'
  | 'clone'
  | 'rebase';

export interface GitDialogState {
  kind: GitDialogKind;
  targetSha?: string;
  branchName?: string;
  currentBranch: string;
  branches: GitBranch[];
  commits: GitCommit[];
  remotes: GitRemoteInfo[];
  error?: string | null;
}

export class SpectreGitDialogs extends LitElement {
  static properties = {
    state: { type: Object },
    nameValue: { type: String, state: true },
    secondaryValue: { type: String, state: true },
    startRef: { type: String, state: true },
    checkA: { type: Boolean, state: true },
    checkB: { type: Boolean, state: true },
    resetMode: { type: String, state: true },
    remoteName: { type: String, state: true },
    rebaseItems: { type: Array, state: true }
  };

  declare state: GitDialogState;
  declare nameValue: string;
  declare secondaryValue: string;
  declare startRef: string;
  declare checkA: boolean;
  declare checkB: boolean;
  declare resetMode: GitResetMode;
  declare remoteName: string;
  declare rebaseItems: GitRebaseTodoItem[];

  private lastKind: GitDialogKind = null;

  static styles = [
    gitSharedStyles,
    css`
      dialog.git-dlg {
        width: min(500px, 94vw);
        display: none;
        flex-direction: column;
      }
      dialog.git-dlg.wide {
        width: min(680px, 96vw);
      }
      dialog.git-dlg[open] {
        display: flex;
      }
      .dlg-head {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 14px 16px 12px;
        border-bottom: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .dlg-badge {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        display: grid;
        place-items: center;
        background: var(--accent-soft);
        border: 1px solid var(--git-accent-border);
        color: var(--accent-fg);
      }
      .dlg-title {
        margin: 0;
        font-size: 13.5px;
        font-weight: 650;
      }
      .dlg-sub {
        margin: 2px 0 0;
        font-size: 11.5px;
        color: var(--text-2, #5b6471);
      }
      .dlg-body {
        padding: 14px 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        max-height: 62vh;
        overflow-y: auto;
      }
      .field {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .field label {
        font-size: 11.5px;
        font-weight: 600;
        color: var(--text-2, #5b6471);
      }
      .check-row {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        font-size: 12px;
        cursor: pointer;
      }
      .check-hint {
        display: block;
        font-size: 10.5px;
        color: var(--text-3, #8a93a0);
        margin-top: 2px;
      }
      .callout {
        padding: 8px 10px;
        border: 1px solid var(--git-danger-border);
        border-radius: 7px;
        background: var(--git-danger-soft);
        color: var(--git-danger);
        font-size: 11.5px;
      }
      .callout.warn {
        border-color: var(--git-warn-border);
        background: var(--git-warn-bg);
        color: var(--git-warn);
      }
      .radio-card {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        padding: 8px 10px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 7px;
        cursor: pointer;
        font-size: 12px;
      }
      .radio-card.selected {
        border-color: var(--git-accent-border);
        background: var(--accent-soft);
      }
      .radio-card.danger.selected {
        border-color: var(--git-danger-border);
        background: var(--git-danger-soft);
      }
      .rebase-row {
        display: grid;
        grid-template-columns: 92px 64px minmax(0, 1fr) auto;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        border: 1px solid var(--border, #e3e6ea);
        border-radius: 6px;
        font-size: 11.5px;
      }
      .rebase-row.dropped {
        opacity: 0.5;
        text-decoration: line-through;
      }
      .dlg-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 16px;
        border-top: 1px solid var(--border, #e3e6ea);
        background: var(--bg-chrome, #f7f8fa);
      }
      .cmd-preview {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 10.5px;
        color: var(--text-3, #8a93a0);
      }
      .foot-actions {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
    `
  ];

  constructor() {
    super();
    this.state = {
      kind: null,
      currentBranch: 'main',
      branches: [],
      commits: [],
      remotes: []
    };
    this.nameValue = '';
    this.secondaryValue = '';
    this.startRef = '';
    this.checkA = true;
    this.checkB = false;
    this.resetMode = 'mixed';
    this.remoteName = 'origin';
    this.rebaseItems = [];
  }

  updated(changed: Map<PropertyKey, unknown>): void {
    if (!changed.has('state')) return;
    const kind = this.state?.kind ?? null;
    if (kind !== this.lastKind) {
      this.lastKind = kind;
      this.seedDraft(kind);
    }
    const dlg = this.renderRoot.querySelector<HTMLDialogElement>('dialog.git-dlg');
    if (!dlg) return;
    if (kind && !dlg.open) {
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    } else if (!kind && dlg.open) {
      if (typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
    }
  }

  private seedDraft(kind: GitDialogKind): void {
    this.remoteName = this.state.remotes[0]?.name || 'origin';
    this.resetMode = 'mixed';
    this.secondaryValue = '';
    this.checkA = false;
    this.checkB = false;
    this.nameValue = '';
    this.startRef = this.state.targetSha || this.state.commits[0]?.sha || '';

    if (kind === 'branch') {
      this.checkA = true;
    } else if (kind === 'rename') {
      this.nameValue = this.state.branchName || this.state.currentBranch;
    } else if (kind === 'stash') {
      this.checkA = true;
    } else if (kind === 'fetch') {
      this.checkB = true;
    } else if (kind === 'push') {
      this.nameValue = this.state.currentBranch;
    } else if (kind === 'pull') {
      this.nameValue = this.state.currentBranch;
    } else if (kind === 'clone') {
      this.nameValue = '';
      this.secondaryValue = '';
      this.checkB = true;
    } else if (kind === 'rebase') {
      this.startRef = this.state.targetSha || this.state.branches.find((b) => !b.isCurrent)?.name || '';
      this.rebaseItems = this.state.commits
        .slice(0, 6)
        .reverse()
        .map((c) => ({
          sha: c.sha,
          shortSha: c.shortSha,
          subject: c.subject,
          action: 'pick' as GitRebaseAction
        }));
    }
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private submit(e: Event): void {
    e.preventDefault();
    const k = this.state.kind;
    if (!k) return;
    if (k === 'branch') {
      this.emit('dialog-submit', { kind: k, name: this.nameValue, startRef: this.startRef, checkout: this.checkA });
    } else if (k === 'rename') {
      this.emit('dialog-submit', { kind: k, oldName: this.state.branchName || this.state.currentBranch, newName: this.nameValue });
    } else if (k === 'tag') {
      this.emit('dialog-submit', { kind: k, name: this.nameValue, targetSha: this.startRef, message: this.secondaryValue });
    } else if (k === 'stash') {
      this.emit('dialog-submit', { kind: k, message: this.nameValue, includeUntracked: this.checkA });
    } else if (k === 'reset') {
      this.emit('dialog-submit', { kind: k, targetSha: this.state.targetSha, mode: this.resetMode });
    } else if (k === 'fetch') {
      this.emit('dialog-submit', { kind: k, remote: this.remoteName, all: this.checkA, prune: this.checkB });
    } else if (k === 'pull') {
      this.emit('dialog-submit', { kind: k, remote: this.remoteName, branch: this.nameValue, rebase: this.checkA, autostash: this.checkB });
    } else if (k === 'push') {
      this.emit('dialog-submit', { kind: k, remote: this.remoteName, branch: this.nameValue, forceWithLease: this.checkA, pushTags: this.checkB });
    } else if (k === 'clone') {
      this.emit('dialog-submit', { kind: k, url: this.nameValue, dir: this.secondaryValue, branch: this.startRef, shallow: this.checkA, submodules: this.checkB });
    } else if (k === 'rebase') {
      this.emit('dialog-submit', { kind: k, baseRef: this.startRef, items: this.rebaseItems });
    }
  }

  private meta(): { icon: string; title: string; subtitle: string; submitLabel: string; cmd: string; danger?: boolean; wide?: boolean } {
    const k = this.state.kind;
    switch (k) {
      case 'branch':
        return {
          icon: 'branch',
          title: 'New Branch',
          subtitle: 'Create a local branch pointing at the selected commit.',
          submitLabel: this.checkA ? 'Create & Checkout' : 'Create Branch',
          cmd: `${this.checkA ? 'git switch -c' : 'git branch'} ${this.nameValue || '<name>'}`
        };
      case 'rename':
        return {
          icon: 'branch',
          title: 'Rename Branch',
          subtitle: `Rename ${this.state.branchName || this.state.currentBranch}.`,
          submitLabel: 'Rename',
          cmd: `git branch -m ${this.state.branchName || this.state.currentBranch} ${this.nameValue || '<name>'}`
        };
      case 'tag':
        return {
          icon: 'tag',
          title: 'New Tag',
          subtitle: 'Create a lightweight or annotated tag.',
          submitLabel: 'Create Tag',
          cmd: this.secondaryValue.trim()
            ? `git tag -a ${this.nameValue || '<tag>'} -m "..."`
            : `git tag ${this.nameValue || '<tag>'}`
        };
      case 'stash':
        return {
          icon: 'stash',
          title: 'Save Stash',
          subtitle: 'Snapshot uncommitted changes into refs/stash.',
          submitLabel: 'Save Stash',
          cmd: `git stash push${this.checkA ? ' --include-untracked' : ''}${this.nameValue.trim() ? ` -m "${this.nameValue.trim()}"` : ''}`
        };
      case 'reset':
        return {
          icon: 'undo',
          title: 'Reset Current Branch',
          subtitle: `Move ${this.state.currentBranch} to ${(this.state.targetSha || '').slice(0, 7)}.`,
          submitLabel: this.resetMode === 'hard' ? 'Hard Reset' : 'Reset',
          cmd: `git reset --${this.resetMode} ${(this.state.targetSha || '').slice(0, 7)}`,
          danger: this.resetMode === 'hard'
        };
      case 'fetch':
        return {
          icon: 'git-fetch',
          title: 'Fetch Remotes',
          subtitle: 'Download objects and refs without modifying your working tree.',
          submitLabel: 'Fetch',
          cmd: `git fetch ${this.checkA ? '--all' : this.remoteName}${this.checkB ? ' --prune' : ''}`
        };
      case 'pull':
        return {
          icon: 'git-pull',
          title: 'Pull Remote Changes',
          subtitle: `Update ${this.state.currentBranch} from ${this.remoteName}.`,
          submitLabel: 'Pull',
          cmd: `git pull${this.checkA ? ' --rebase' : ''}${this.checkB ? ' --autostash' : ''} ${this.remoteName}`
        };
      case 'push':
        return {
          icon: 'git-push',
          title: 'Push Changes',
          subtitle: `Upload commits from ${this.nameValue || this.state.currentBranch} to ${this.remoteName}.`,
          submitLabel: this.checkA ? 'Force Push' : 'Push',
          cmd: `git push${this.checkA ? ' --force-with-lease' : ''} ${this.remoteName} ${this.nameValue || this.state.currentBranch}${this.checkB ? ' && --tags' : ''}`,
          danger: this.checkA
        };
      case 'clone':
        return {
          icon: 'git-pull',
          title: 'Clone Repository',
          subtitle: 'Download a remote repository into a local folder.',
          submitLabel: 'Clone',
          cmd: `git clone${this.checkA ? ' --depth 1' : ''}${this.checkB ? ' --recurse-submodules' : ''} ${this.nameValue || '<url>'} ${this.secondaryValue || '<dir>'}`
        };
      case 'rebase':
        return {
          icon: 'rebase',
          title: 'Interactive Rebase',
          subtitle: 'Reorder, squash, reword, edit, or drop commits.',
          submitLabel: 'Start Rebase',
          cmd: `git rebase -i ${this.startRef || '<base>'}`,
          wide: true
        };
      default:
        return { icon: 'git', title: '', subtitle: '', submitLabel: 'OK', cmd: '' };
    }
  }

  private moveRebaseRow(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.rebaseItems.length) return;
    const copy = [...this.rebaseItems];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    this.rebaseItems = copy;
  }

  private renderBody(): TemplateResult {
    const k = this.state.kind;
    if (k === 'branch') {
      return html`
        <div class="field">
          <label for="dlg-branch-name">Branch name</label>
          <input id="dlg-branch-name" class="form-input mono" .value=${this.nameValue} placeholder="feat/my-branch" autofocus @input=${(e: Event) => (this.nameValue = (e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="dlg-branch-start">Start from commit</label>
          <select id="dlg-branch-start" class="form-input mono" .value=${this.startRef} @change=${(e: Event) => (this.startRef = (e.target as HTMLSelectElement).value)}>
            ${this.state.commits.slice(0, 15).map((c) => html`<option value=${c.sha}>${c.shortSha} — ${c.subject.slice(0, 48)}</option>`)}
          </select>
        </div>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkA} @change=${(e: Event) => (this.checkA = (e.target as HTMLInputElement).checked)} />
          <span>Checkout branch after creating<span class="check-hint">Switches HEAD immediately.</span></span>
        </label>
      `;
    }
    if (k === 'rename') {
      return html`
        <div class="field">
          <label for="dlg-rename-name">New branch name</label>
          <input id="dlg-rename-name" class="form-input mono" .value=${this.nameValue} autofocus @input=${(e: Event) => (this.nameValue = (e.target as HTMLInputElement).value)} />
        </div>
      `;
    }
    if (k === 'tag') {
      return html`
        <div class="field">
          <label for="dlg-tag-name">Tag name</label>
          <input id="dlg-tag-name" class="form-input mono" .value=${this.nameValue} placeholder="v0.3.0" autofocus @input=${(e: Event) => (this.nameValue = (e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="dlg-tag-target">Target commit</label>
          <select id="dlg-tag-target" class="form-input mono" .value=${this.startRef} @change=${(e: Event) => (this.startRef = (e.target as HTMLSelectElement).value)}>
            ${this.state.commits.slice(0, 15).map((c) => html`<option value=${c.sha}>${c.shortSha} — ${c.subject.slice(0, 48)}</option>`)}
          </select>
        </div>
        <div class="field">
          <label for="dlg-tag-msg">Annotation message (optional)</label>
          <input id="dlg-tag-msg" class="form-input" .value=${this.secondaryValue} placeholder="Release notes summary" @input=${(e: Event) => (this.secondaryValue = (e.target as HTMLInputElement).value)} />
        </div>
      `;
    }
    if (k === 'stash') {
      return html`
        <div class="field">
          <label for="dlg-stash-msg">Message (optional)</label>
          <input id="dlg-stash-msg" class="form-input" .value=${this.nameValue} placeholder="WIP snapshot" autofocus @input=${(e: Event) => (this.nameValue = (e.target as HTMLInputElement).value)} />
        </div>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkA} @change=${(e: Event) => (this.checkA = (e.target as HTMLInputElement).checked)} />
          <span>Include untracked files<span class="check-hint">Uses --include-untracked.</span></span>
        </label>
      `;
    }
    if (k === 'reset') {
      const options: Array<[GitResetMode, string, string]> = [
        ['soft', 'Soft (--soft)', 'Move branch pointer only. Keep all changes staged.'],
        ['mixed', 'Mixed (--mixed)', 'Move branch pointer and unstage changes. Keep files edited.'],
        ['hard', 'Hard (--hard)', 'Discard all staged and unstaged changes permanently.']
      ];
      return html`
        ${options.map(
          ([mode, label, desc]) => html`
            <label class="radio-card ${this.resetMode === mode ? 'selected' : ''} ${mode === 'hard' ? 'danger' : ''}">
              <input type="radio" name="resetMode" .checked=${this.resetMode === mode} @change=${() => (this.resetMode = mode)} />
              <span><strong>${label}</strong><span class="check-hint">${desc}</span></span>
            </label>
          `
        )}
        ${this.resetMode === 'hard' ? html`<div class="callout">Hard reset discards uncommitted work in the working tree.</div>` : ''}
      `;
    }
    if (k === 'fetch') {
      return html`
        <div class="field">
          <label for="dlg-fetch-remote">Remote</label>
          <input id="dlg-fetch-remote" class="form-input mono" .value=${this.remoteName} ?disabled=${this.checkA} @input=${(e: Event) => (this.remoteName = (e.target as HTMLInputElement).value)} />
        </div>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkA} @change=${(e: Event) => (this.checkA = (e.target as HTMLInputElement).checked)} />
          <span>Fetch all remotes (--all)</span>
        </label>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkB} @change=${(e: Event) => (this.checkB = (e.target as HTMLInputElement).checked)} />
          <span>Prune deleted remote branches (--prune)</span>
        </label>
      `;
    }
    if (k === 'pull') {
      return html`
        <div class="field">
          <label for="dlg-pull-remote">Remote</label>
          <input id="dlg-pull-remote" class="form-input mono" .value=${this.remoteName} @input=${(e: Event) => (this.remoteName = (e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="dlg-pull-branch">Branch</label>
          <input id="dlg-pull-branch" class="form-input mono" .value=${this.nameValue} @input=${(e: Event) => (this.nameValue = (e.target as HTMLInputElement).value)} />
        </div>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkA} @change=${(e: Event) => (this.checkA = (e.target as HTMLInputElement).checked)} />
          <span>Rebase instead of merge (--rebase)</span>
        </label>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkB} @change=${(e: Event) => (this.checkB = (e.target as HTMLInputElement).checked)} />
          <span>Stash and reapply local changes (--autostash)</span>
        </label>
      `;
    }
    if (k === 'push') {
      return html`
        <div class="field">
          <label for="dlg-push-remote">Remote</label>
          <input id="dlg-push-remote" class="form-input mono" .value=${this.remoteName} @input=${(e: Event) => (this.remoteName = (e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="dlg-push-branch">Branch</label>
          <input id="dlg-push-branch" class="form-input mono" .value=${this.nameValue} @input=${(e: Event) => (this.nameValue = (e.target as HTMLInputElement).value)} />
        </div>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkB} @change=${(e: Event) => (this.checkB = (e.target as HTMLInputElement).checked)} />
          <span>Push all tags (--tags)</span>
        </label>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkA} @change=${(e: Event) => (this.checkA = (e.target as HTMLInputElement).checked)} />
          <span>Force push safely (--force-with-lease)</span>
        </label>
        ${this.checkA ? html`<div class="callout warn">Force push rewrites remote history safely with --force-with-lease.</div>` : ''}
      `;
    }
    if (k === 'clone') {
      return html`
        <div class="field">
          <label for="dlg-clone-url">Repository URL</label>
          <input id="dlg-clone-url" class="form-input mono" .value=${this.nameValue} placeholder="https://github.com/org/repo.git" autofocus @input=${(e: Event) => (this.nameValue = (e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="dlg-clone-dir">Destination folder</label>
          <input id="dlg-clone-dir" class="form-input mono" .value=${this.secondaryValue} placeholder="D:/GitHub/repo" @input=${(e: Event) => (this.secondaryValue = (e.target as HTMLInputElement).value)} />
        </div>
        <div class="field">
          <label for="dlg-clone-branch">Branch (optional)</label>
          <input id="dlg-clone-branch" class="form-input mono" .value=${this.startRef} placeholder="default branch" @input=${(e: Event) => (this.startRef = (e.target as HTMLInputElement).value)} />
        </div>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkA} @change=${(e: Event) => (this.checkA = (e.target as HTMLInputElement).checked)} />
          <span>Shallow clone (--depth 1)</span>
        </label>
        <label class="check-row">
          <input type="checkbox" .checked=${this.checkB} @change=${(e: Event) => (this.checkB = (e.target as HTMLInputElement).checked)} />
          <span>Include submodules (--recurse-submodules)</span>
        </label>
      `;
    }
    if (k === 'rebase') {
      const actions: GitRebaseAction[] = ['pick', 'reword', 'edit', 'squash', 'fixup', 'drop'];
      return html`
        <div class="field">
          <label for="dlg-rebase-base">Rebase onto</label>
          <input id="dlg-rebase-base" class="form-input mono" .value=${this.startRef} @input=${(e: Event) => (this.startRef = (e.target as HTMLInputElement).value)} />
        </div>
        ${this.rebaseItems.map(
          (item, i) => html`
            <div class="rebase-row ${item.action === 'drop' ? 'dropped' : ''}">
              <select
                class="form-input"
                aria-label="Rebase action for ${item.shortSha}"
                .value=${item.action}
                @change=${(e: Event) => {
                  const action = (e.target as HTMLSelectElement).value as GitRebaseAction;
                  this.rebaseItems = this.rebaseItems.map((row, idx) => (idx === i ? { ...row, action } : row));
                }}
              >
                ${actions.map((a) => html`<option value=${a}>${a}</option>`)}
              </select>
              <span class="mono" style="color: var(--text-3);">${item.shortSha}</span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.subject}</span>
              <span style="display:inline-flex;gap:2px;">
                <button type="button" class="icon-btn" aria-label="Move up" @click=${() => this.moveRebaseRow(i, -1)}>${shellIcon('arrow-up', 'ic')}</button>
                <button type="button" class="icon-btn" aria-label="Move down" @click=${() => this.moveRebaseRow(i, 1)}>${shellIcon('arrow-down', 'ic')}</button>
              </span>
            </div>
          `
        )}
      `;
    }
    return html``;
  }

  render(): TemplateResult {
    const m = this.meta();
    return html`
      <dialog
        class="git-dlg ${m.wide ? 'wide' : ''}"
        aria-labelledby="git-dlg-title"
        @cancel=${(e: Event) => {
          e.preventDefault();
          this.emit('dialog-close');
        }}
        @click=${(e: MouseEvent) => {
          if (e.target === e.currentTarget) this.emit('dialog-close');
        }}
      >
        <form @submit=${this.submit}>
          <div class="dlg-head">
            <div class="dlg-badge">${shellIcon(m.icon, 'ic')}</div>
            <div style="flex:1;min-width:0;">
              <h1 id="git-dlg-title" class="dlg-title">${m.title}</h1>
              <p class="dlg-sub">${m.subtitle}</p>
            </div>
            <button type="button" class="icon-btn" aria-label="Close dialog" @click=${() => this.emit('dialog-close')}>
              ${shellIcon('close', 'ic')}
            </button>
          </div>
          <div class="dlg-body">
            ${this.state.error ? html`<div class="callout">${this.state.error}</div>` : ''}
            ${this.renderBody()}
          </div>
          <div class="dlg-foot">
            <span class="cmd-preview mono" title=${m.cmd}>${m.cmd}</span>
            <div class="foot-actions">
              <button type="button" class="btn" @click=${() => this.emit('dialog-close')}>Cancel</button>
              <button type="submit" class="btn ${m.danger ? 'danger' : 'primary'}">${m.submitLabel}</button>
            </div>
          </div>
        </form>
      </dialog>
    `;
  }
}

customElements.define('spectre-git-dialogs', SpectreGitDialogs);
