import { LitElement, html, css, type TemplateResult } from 'lit';
import type { Subscription } from 'rxjs';
import { projectManager } from '../../../../packages/state/project-manager';
import {
  settingsService,
  CODE_FONT_CHOICES,
  type CodeFontChoice
} from '../../../../packages/state/settings';
import { gitService } from '../../../../packages/state/git/git-service';
import { updateService, type UpdateInfo } from '../../../../packages/state/update-service';
import { shellIcon } from '../../../../packages/ui/shell-icons';
import packageJson from '../../../../package.json';

export type ExplorerView = 'files' | 'search' | 'outline' | 'projects' | 'git';
export type LayoutMode = 'split' | 'editor' | 'preview';

const icon = (name: string, className = 'ic'): TemplateResult => shellIcon(name, className);

export class ActivityRail extends LitElement {
  static properties = {
    explorerOpen: { type: Boolean },
    explorerView: { type: String },
    layout: { type: String },
    phoneMode: { type: Boolean },
    theme: { type: String },
    isFullscreen: { type: Boolean },
    prefsOpen: { type: Boolean },
    fontSize: { type: Number },
    lineNumbers: { type: Boolean },
    spellcheck: { type: Boolean },
    scrollSync: { type: Boolean },
    codeFont: { type: String },
    gitDirtyCount: { type: Number },
    gitConflictCount: { type: Number },
    gitInitialized: { type: Boolean },
    updateInfo: { type: Object },
    updateChecking: { type: Boolean },
    updateError: { type: String },
    dismissedUpdateVersion: { type: String }
  };

  declare explorerOpen: boolean;
  declare explorerView: ExplorerView;
  declare layout: LayoutMode;
  declare phoneMode: boolean;
  declare theme: string;
  declare isFullscreen: boolean;
  declare prefsOpen: boolean;
  declare fontSize: number;
  declare lineNumbers: boolean;
  declare spellcheck: boolean;
  declare scrollSync: boolean;
  declare codeFont: CodeFontChoice;
  declare gitDirtyCount: number;
  declare gitConflictCount: number;
  declare gitInitialized: boolean;
  declare updateInfo: UpdateInfo | null;
  declare updateChecking: boolean;
  declare updateError: string | null;
  declare dismissedUpdateVersion: string;

  private subs: Subscription[] = [];
  private _clickOutside?: (e: Event) => void;
  private _keydown?: (e: KeyboardEvent) => void;
  private _fullscreenChange?: () => void;

  static styles = css`
    :host {
      display: block;
      width: var(--rail-w, 46px);
      flex: 0 0 var(--rail-w, 46px);
      height: 100%;
      position: relative;
      z-index: 60;
    }

    .rail {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      padding: 0 0 8px;
      background: var(--bg-rail, #eef0f3);
      border-right: 1px solid var(--border, #e3e6ea);
      box-sizing: border-box;
      user-select: none;
    }

    .rail-logo {
      width: 100%;
      height: var(--strip-h, 32px);
      flex: 0 0 var(--strip-h, 32px);
      display: grid;
      place-items: center;
    }
    .rail-logo img {
      width: 20px;
      height: 20px;
      display: block;
      border-radius: 6px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.18);
    }
    .rail-spacer {
      flex: 1;
      min-height: 12px;
    }
    .rail-views {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      margin-top: 4px;
      position: relative;
    }

    .rail-btn {
      position: relative;
      width: 30px;
      height: 30px;
      flex: 0 0 auto;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--text-2, #5b6471);
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }
    .rail-btn .ic {
      width: 17px;
      height: 17px;
      display: block;
      flex: 0 0 auto;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .rail-btn:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .rail-btn.is-active {
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      color: var(--accent-fg, #087f8c);
    }
    .rail-btn.is-active::before {
      content: '';
      position: absolute;
      left: -8px;
      top: 7px;
      bottom: 7px;
      width: 2px;
      border-radius: 0 2px 2px 0;
      background: var(--accent, #0ea5b4);
    }
    .rail-badge {
      position: absolute;
      top: 2px;
      right: 1px;
      min-width: 14px;
      height: 14px;
      padding: 0 3px;
      border-radius: 999px;
      background: var(--accent, #0ea5b4);
      color: #fff;
      font-size: 8.5px;
      font-weight: 700;
      line-height: 14px;
      text-align: center;
      border: 1.5px solid var(--bg-rail, #eef0f3);
      box-sizing: border-box;
      pointer-events: none;
    }
    .rail-badge.is-conflict {
      background: var(--danger, #d14343);
    }
    .rail-btn[aria-expanded='true'] {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .rail-btn[aria-expanded='true'].rail-gear {
      color: var(--accent-fg, #087f8c);
    }
    .rail-btn:focus-visible,
    .view-seg:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: 1px;
    }

    /* Visible custom tooltips (hover / keyboard focus) */
    [data-tip]::after {
      content: attr(data-tip);
      position: absolute;
      left: calc(100% + 8px);
      top: 50%;
      transform: translate(-2px, -50%);
      padding: 4px 7px;
      border-radius: 6px;
      background: #17191d;
      color: #f2f4f6;
      font-family: var(--font-sans);
      font-size: 10px;
      font-weight: 500;
      line-height: 1.2;
      letter-spacing: 0;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.12s ease, transform 0.12s ease, visibility 0.12s;
      box-shadow: 0 6px 16px rgba(0, 0, 0, 0.22);
      z-index: 500;
    }
    [data-tip]:hover::after,
    [data-tip]:focus-visible::after {
      opacity: 1;
      visibility: visible;
      transform: translate(0, -50%);
    }

    .view-switch {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
      position: relative;
    }
    .view-seg {
      position: relative;
      width: 30px;
      height: 30px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--text-2, #5b6471);
      display: grid;
      place-items: center;
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }
    .view-seg svg {
      width: 17px;
      height: 17px;
      display: block;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.25;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .view-seg:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .view-seg.is-active,
    .view-seg.is-active:hover {
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      color: var(--accent-fg, #087f8c);
      box-shadow: none;
    }

    .rail-bottom {
      position: relative;
      display: grid;
      place-items: center;
    }
    .prefs-pop {
      position: absolute;
      left: calc(100% + 10px);
      bottom: -4px;
      top: auto;
      width: 288px;
      padding: 8px;
      border: 1px solid var(--border-strong, #cfd4db);
      border-radius: 11px;
      background: var(--bg-raised, #ffffff);
      box-shadow: var(--shadow-pop, 0 14px 36px rgba(18, 22, 28, 0.14));
      color: var(--text, #1c2026);
      font-family: var(--font-sans);
      z-index: 300;
      box-sizing: border-box;
      animation: pop-in 0.13s cubic-bezier(0.16, 1, 0.3, 1);
    }
    @keyframes pop-in {
      from { opacity: 0; transform: translateY(-4px) scale(0.985); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .prefs-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 2px 8px 6px;
    }
    .prefs-title {
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--text, #1c2026);
    }
    .prefs-version {
      font-family: var(--font-mono);
      font-size: 9.5px;
      color: var(--text-3, #8a93a0);
    }
    .prefs-section {
      padding: 5px 8px 3px;
      font-size: 9px;
      font-weight: 750;
      letter-spacing: 0.085em;
      text-transform: uppercase;
      color: var(--text-3, #8a93a0);
    }
    .pref-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      height: 30px;
      padding: 0 8px;
      border: 0;
      border-radius: 6px;
      background: transparent;
      font-family: var(--font-sans);
      font-size: 11.5px;
      color: var(--text, #1c2026);
      text-align: left;
      box-sizing: border-box;
    }
    .pref-row-toggle {
      cursor: pointer;
    }
    .pref-row-toggle:hover {
      background: var(--bg-hover, #ebeef2);
    }
    .pref-row-toggle:focus-visible {
      outline: 2px solid var(--accent, #0ea5b4);
      outline-offset: -2px;
    }
    .pref-label {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      white-space: nowrap;
    }
    .pref-select {
      height: 24px;
      max-width: 132px;
      padding: 0 4px;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 6px;
      background: var(--bg-canvas-muted, #f5f6f8);
      color: var(--text, #1c2026);
      font-family: var(--font-sans);
      font-size: 11px;
    }
    .pref-stepper {
      display: inline-flex;
      align-items: center;
      height: 24px;
      padding: 0 2px;
      flex: 0 0 auto;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 6px;
      background: var(--bg-canvas-muted, #f5f6f8);
    }
    .pref-stepper button {
      width: 24px;
      height: 22px;
      padding: 0;
      border: 0;
      border-radius: 4px;
      background: transparent;
      color: var(--text-2, #5b6471);
      font-family: var(--font-sans);
      font-size: 10px;
      font-weight: 650;
      display: grid;
      place-items: center;
      cursor: pointer;
    }
    .pref-stepper button:hover {
      background: var(--bg-hover, #ebeef2);
      color: var(--text, #1c2026);
    }
    .pref-stepper span {
      min-width: 34px;
      text-align: center;
      font-size: 10.5px;
      color: var(--text-2, #5b6471);
      font-variant-numeric: tabular-nums;
    }
    .switch-btn {
      width: 24px;
      height: 22px;
      flex: 0 0 24px;
      display: flex;
      align-items: center;
      justify-content: flex-end;
    }
    .switch {
      width: 24px;
      height: 13px;
      flex: 0 0 24px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--text-3, #8a93a0) 35%, transparent);
      position: relative;
      transition: background 0.14s ease, box-shadow 0.14s ease;
    }
    .switch::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
      transition: transform 0.14s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .pref-row-toggle.is-on .switch {
      background: var(--accent, #0ea5b4);
    }
    .pref-row-toggle.is-on .switch::after {
      transform: translateX(11px);
    }
    .pref-row-toggle:hover .switch {
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent, #0ea5b4) 13%, transparent);
    }
    .rail-update-dot {
      position: absolute;
      top: 5px;
      right: 5px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--accent, #0ea5b4);
      box-shadow: 0 0 0 2px var(--bg-rail, #eef0f3);
      pointer-events: none;
    }
    .prefs-update-card {
      margin: 4px 6px 6px;
      padding: 8px 9px;
      border-radius: 8px;
      border: 1px solid color-mix(in srgb, var(--accent, #0ea5b4) 38%, var(--border, #e3e6ea));
      background: color-mix(in srgb, var(--accent, #0ea5b4) 9%, var(--bg-raised, #fff));
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .prefs-update-title {
      font-size: 11.5px;
      font-weight: 650;
      color: var(--text, #1c2026);
    }
    .prefs-update-actions {
      display: flex;
      gap: 6px;
    }
    .prefs-update-btn {
      flex: 1;
      height: 24px;
      padding: 0 8px;
      border: 1px solid var(--border, #e3e6ea);
      border-radius: 6px;
      background: var(--bg-raised, #fff);
      color: var(--text, #1c2026);
      font-family: var(--font-sans);
      font-size: 11px;
      font-weight: 550;
      cursor: pointer;
    }
    .prefs-update-btn:hover:not(:disabled) {
      background: var(--bg-hover, #ebeef2);
    }
    .prefs-update-btn:disabled {
      opacity: 0.55;
      cursor: default;
    }
    .prefs-update-btn.primary {
      border-color: var(--accent, #0ea5b4);
      background: var(--accent, #0ea5b4);
      color: #fff;
    }
    .prefs-update-btn.primary:hover:not(:disabled) {
      filter: brightness(0.95);
    }
    .prefs-update-meta {
      padding: 0 8px 4px;
      font-size: 10.5px;
      color: var(--text-3, #8a93a0);
    }
    .prefs-update-meta.is-error {
      color: var(--danger, #d14343);
    }

    @media (max-width: 720px) {
      :host {
        width: 100%;
        flex: 0 0 auto;
        height: auto;
        z-index: 80;
      }
      .rail {
        width: 100%;
        height: auto;
        min-height: 46px;
        flex-direction: row;
        align-items: center;
        gap: 1px;
        padding: calc(4px + env(safe-area-inset-top, 0px)) 4px 4px;
        background: var(--bg-chrome, #f7f8fa);
        border-right: 0;
        border-bottom: 1px solid var(--border, #e3e6ea);
      }
      .rail-logo {
        display: grid;
        width: 26px;
        height: 32px;
        flex: 0 0 26px;
      }
      .rail-logo img {
        width: 19px;
        height: 19px;
      }
      .rail-fullscreen {
        display: none;
      }
      .rail-views {
        flex-direction: row;
        align-items: center;
        gap: 0;
        margin-top: 0;
      }
      .rail-btn {
        width: 30px;
        height: 32px;
        border-radius: 8px;
      }
      .rail-btn .ic {
        width: 17px;
        height: 17px;
      }
      .rail-btn.is-active::before {
        display: none;
      }
      .rail-spacer {
        flex: 1 1 0;
        min-width: 0;
        min-height: 0;
      }
      .view-switch {
        flex-direction: row;
        gap: 1px;
      }
      .view-seg {
        width: 30px;
        height: 32px;
        border-radius: 8px;
      }
      .prefs-pop {
        position: absolute;
        top: calc(100% + 8px);
        right: -4px;
        left: auto;
        bottom: auto;
        width: 288px;
        max-width: calc(100vw - 16px);
        max-height: calc(100dvh - 72px);
        overflow-y: auto;
      }
      [data-tip]::after {
        display: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .prefs-pop {
        animation: none;
      }
    }
  `;

  constructor() {
    super();
    this.explorerOpen = true;
    this.explorerView = 'files';
    this.layout = 'split';
    this.phoneMode = false;
    this.theme = 'light';
    this.isFullscreen = false;
    this.prefsOpen = false;
    this.fontSize = 14;
    this.lineNumbers = true;
    this.spellcheck = true;
    this.scrollSync = true;
    this.codeFont = 'consolas';
    this.gitDirtyCount = 0;
    this.gitConflictCount = 0;
    this.gitInitialized = false;
    this.updateInfo = null;
    this.updateChecking = false;
    this.updateError = null;
    this.dismissedUpdateVersion = '';
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.subs.push(
      projectManager.theme$.subscribe((theme) => (this.theme = theme)),
      projectManager.lineNumbers$.subscribe((value) => (this.lineNumbers = value)),
      settingsService.fontSize$.subscribe((value) => (this.fontSize = value)),
      settingsService.spellcheck$.subscribe((value) => (this.spellcheck = value)),
      settingsService.scrollSync$.subscribe((value) => (this.scrollSync = value)),
      settingsService.codeFont$.subscribe((value) => (this.codeFont = value)),
      gitService.repoInitialized$.subscribe((v) => (this.gitInitialized = v)),
      gitService.status$.subscribe((st) => {
        this.gitDirtyCount = st.dirtyCount;
        this.gitConflictCount = st.conflictedCount;
      }),
      updateService.updateInfo$.subscribe((info) => (this.updateInfo = info)),
      updateService.checking$.subscribe((checking) => (this.updateChecking = checking)),
      updateService.lastError$.subscribe((err) => (this.updateError = err)),
      updateService.dismissedVersion$.subscribe((ver) => (this.dismissedUpdateVersion = ver))
    );
    this.isFullscreen = !!document.fullscreenElement;
    this._fullscreenChange = () => {
      this.isFullscreen = !!document.fullscreenElement;
    };
    document.addEventListener('fullscreenchange', this._fullscreenChange);

    this._clickOutside = (e: Event) => {
      if (!this.prefsOpen) return;
      const inside = e.composedPath().some(
        (el) => el instanceof Element && el.classList.contains('prefs-wrap')
      );
      if (!inside) this.prefsOpen = false;
    };
    window.addEventListener('click', this._clickOutside);

    this._keydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.prefsOpen) {
        e.preventDefault();
        this.prefsOpen = false;
        this.focusPrefsTrigger();
      }
    };
    window.addEventListener('keydown', this._keydown);
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.subs.forEach((s) => s.unsubscribe());
    this.subs = [];
    if (this._fullscreenChange) document.removeEventListener('fullscreenchange', this._fullscreenChange);
    if (this._clickOutside) window.removeEventListener('click', this._clickOutside);
    if (this._keydown) window.removeEventListener('keydown', this._keydown);
  }

  private emit(name: string, detail: Record<string, unknown> = {}): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private focusPrefsTrigger(): void {
    requestAnimationFrame(() => {
      this.shadowRoot?.querySelector<HTMLElement>('.rail-gear')?.focus();
    });
  }

  private togglePrefs(): void {
    this.prefsOpen = !this.prefsOpen;
  }

  private toggleTheme(): void {
    projectManager.setTheme(this.theme === 'dark' ? 'light' : 'dark');
  }

  private toggleFullscreen(): void {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch((err: Error) => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      void document.exitFullscreen();
    }
  }

  private toggleLineNumbers(): void {
    projectManager.setLineNumbers(!this.lineNumbers);
  }

  private renderExplorerButton(
    id: ExplorerView,
    label: string,
    tip: string,
    glyph: TemplateResult,
    badge?: number,
    conflict?: boolean
  ): TemplateResult {
    const active = this.explorerOpen && this.explorerView === id;
    return html`
      <button
        class="rail-btn ${active ? 'is-active' : ''}"
        data-explorer=${id}
        data-tip=${tip}
        aria-label=${label}
        aria-pressed=${active}
        @click=${() => this.emit('explorer-toggle', { view: id })}
      >
        ${glyph}
        ${badge && badge > 0
          ? html`<span class="rail-badge ${conflict ? 'is-conflict' : ''}">${badge > 99 ? '99+' : badge}</span>`
          : ''}
      </button>
    `;
  }

  render(): TemplateResult {
    const splitActive = this.layout === 'split';
    const writeActive = this.layout === 'editor';
    const readActive = this.layout === 'preview';
    return html`
      <nav class="rail" aria-label="Workspace navigation">
        <div class="rail-logo" title="Spectre · local-first workspace">
          <img src="${import.meta.env.BASE_URL}icon.png" alt="Spectre" />
        </div>

        <div class="rail-views">
          ${this.renderExplorerButton(
            'projects',
            'Project manager',
            'Project manager',
            icon('projects')
          )}
          ${this.renderExplorerButton(
            'files',
            'Explorer',
            'Explorer · ⌘⇧E',
            icon('files')
          )}
          ${this.renderExplorerButton(
            'search',
            'Search workspace',
            'Search · ⌘⇧F',
            icon('search')
          )}
          ${this.renderExplorerButton(
            'outline',
            'Document outline',
            'Outline · ⌘⇧O',
            icon('outline')
          )}
          ${this.renderExplorerButton(
            'git',
            'Source Control',
            'Source Control · ⌘⇧G',
            icon('git'),
            this.gitInitialized ? this.gitDirtyCount : 0,
            this.gitConflictCount > 0
          )}
        </div>

        <div class="rail-spacer"></div>

        <div class="view-switch" role="group" aria-label="Editor and preview layout">
          <button
            class="view-seg ${splitActive ? 'is-active' : ''}"
            data-layout="split"
            aria-pressed=${splitActive}
            aria-label="Split layout: Editor and Preview"
            data-tip="Split — Editor + Preview"
            @click=${() => this.emit('layout-change', { layout: 'split' })}
          >
            <svg viewBox="0 0 18 18" aria-hidden="true">
              <rect x="1.6" y="2.8" width="14.8" height="12.4" rx="2.6"></rect>
              <rect x="3.6" y="4.8" width="4.7" height="8.4" rx="1.1" fill="currentColor" opacity=".22"></rect>
              <rect x="9.7" y="4.8" width="4.7" height="8.4" rx="1.1" fill="currentColor" opacity=".22"></rect>
              <path d="M4.9 7h2.1M4.9 9.2h1.4M11 7h2.1M11 9.2h1.6"></path>
            </svg>
          </button>
          <button
            class="view-seg ${writeActive ? 'is-active' : ''}"
            data-layout="editor"
            aria-pressed=${writeActive}
            aria-label="Write layout: Editor only"
            data-tip="Write — Editor only"
            @click=${() => this.emit('layout-change', { layout: 'editor' })}
          >
            <svg viewBox="0 0 18 18" aria-hidden="true">
              <rect x="1.6" y="2.8" width="14.8" height="12.4" rx="2.6"></rect>
              <path d="M4.4 6.2h9.2M4.4 9h10.8M4.4 11.8h6.6"></path>
            </svg>
          </button>
          <button
            class="view-seg ${readActive ? 'is-active' : ''}"
            data-layout="preview"
            aria-pressed=${readActive}
            aria-label="Read layout: Preview only"
            data-tip="Read — Preview only"
            @click=${() => this.emit('layout-change', { layout: 'preview' })}
          >
            <svg viewBox="0 0 18 18" aria-hidden="true">
              <rect x="1.6" y="2.8" width="14.8" height="12.4" rx="2.6"></rect>
              <rect x="4.3" y="5.1" width="9.4" height="7.8" rx="1.4" fill="currentColor" opacity=".2"></rect>
              <path d="M6 7.3h4.3M6 9.4h5.8M6 11.3h4.1"></path>
            </svg>
          </button>
        </div>

        <button
          class="rail-btn rail-fullscreen ${this.isFullscreen ? 'is-active' : ''}"
          data-tip="Toggle full screen · F11"
          aria-label="Toggle full screen"
          aria-pressed=${this.isFullscreen}
          @click=${this.toggleFullscreen}
        >
          ${icon('fullscreen')}
        </button>

        <button
          class="rail-btn"
          data-tip=${this.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label=${this.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          @click=${this.toggleTheme}
        >
          ${icon(this.theme === 'dark' ? 'sun' : 'moon')}
        </button>

        <div class="rail-bottom prefs-wrap">
          <button
            class="rail-btn rail-gear"
            data-tip=${this.updateInfo?.hasUpdate && this.updateInfo.latestVersion !== this.dismissedUpdateVersion
              ? `Preferences · Update available (v${this.updateInfo.latestVersion})`
              : 'Preferences'}
            aria-label=${this.updateInfo?.hasUpdate && this.updateInfo.latestVersion !== this.dismissedUpdateVersion
              ? `Preferences, update v${this.updateInfo.latestVersion} available`
              : 'Preferences'}
            aria-haspopup="dialog"
            aria-expanded=${this.prefsOpen}
            @click=${this.togglePrefs}
          >
            ${icon('settings')}
            ${this.updateInfo?.hasUpdate && this.updateInfo.latestVersion !== this.dismissedUpdateVersion
              ? html`<span class="rail-update-dot" aria-hidden="true"></span>`
              : ''}
          </button>
          ${this.prefsOpen
            ? html`
                <div
                  class="prefs-pop"
                  role="dialog"
                  aria-label="Preferences"
                  @click=${(e: Event) => e.stopPropagation()}
                >
                  <div class="prefs-head">
                    <span class="prefs-title">Preferences</span>
                    <span class="prefs-version">v${packageJson.version}</span>
                  </div>
                  <div class="prefs-section">Editor</div>
                  <div class="pref-row">
                    <span class="pref-label">Font size</span>
                    <div class="pref-stepper" role="group" aria-label="Editor font size">
                      <button
                        type="button"
                        aria-label="Decrease editor font size"
                        title="Decrease editor font size"
                        @click=${() => settingsService.decreaseFontSize()}
                      >A−</button>
                      <span>${this.fontSize}px</span>
                      <button
                        type="button"
                        aria-label="Increase editor font size"
                        title="Increase editor font size"
                        @click=${() => settingsService.increaseFontSize()}
                      >A+</button>
                    </div>
                  </div>
                  <div class="pref-row">
                    <span class="pref-label">Code / diff font</span>
                    <select
                      class="pref-select"
                      aria-label="Code and diff font"
                      @change=${(e: Event) =>
                        settingsService.setCodeFont((e.target as HTMLSelectElement).value as CodeFontChoice)}
                    >
                      ${CODE_FONT_CHOICES.map(
                        (c) => html`<option value=${c.id} ?selected=${c.id === this.codeFont}>${c.label}</option>`
                      )}
                    </select>
                  </div>
                  <button
                    type="button"
                    class="pref-row pref-row-toggle ${this.lineNumbers ? 'is-on' : ''}"
                    role="switch"
                    aria-checked=${this.lineNumbers}
                    aria-label="Line numbers"
                    @click=${this.toggleLineNumbers}
                  >
                    <span class="pref-label">Line numbers</span>
                    <span class="switch-btn" aria-hidden="true"><span class="switch"></span></span>
                  </button>
                  <button
                    type="button"
                    class="pref-row pref-row-toggle ${this.spellcheck ? 'is-on' : ''}"
                    role="switch"
                    aria-checked=${this.spellcheck}
                    aria-label="Spellcheck"
                    @click=${() => settingsService.toggleSpellcheck()}
                  >
                    <span class="pref-label">Spellcheck</span>
                    <span class="switch-btn" aria-hidden="true"><span class="switch"></span></span>
                  </button>
                  <button
                    type="button"
                    class="pref-row pref-row-toggle ${this.scrollSync ? 'is-on' : ''}"
                    role="switch"
                    aria-checked=${this.scrollSync}
                    aria-label="Editor–preview scroll sync"
                    @click=${() => settingsService.toggleScrollSync()}
                  >
                    <span class="pref-label">Editor–preview scroll sync</span>
                    <span class="switch-btn" aria-hidden="true"><span class="switch"></span></span>
                  </button>
                  ${projectManager.isTauri
                    ? html`
                        <div class="prefs-section">Updates</div>
                        ${this.updateInfo?.hasUpdate &&
                        this.updateInfo.latestVersion !== this.dismissedUpdateVersion
                          ? html`
                              <div class="prefs-update-card">
                                <div class="prefs-update-title">
                                  v${this.updateInfo.latestVersion} available
                                </div>
                                <div class="prefs-update-actions">
                                  <button
                                    type="button"
                                    class="prefs-update-btn primary"
                                    @click=${() => void updateService.openReleasePage()}
                                  >Download Release</button>
                                  <button
                                    type="button"
                                    class="prefs-update-btn"
                                    @click=${() => updateService.dismissUpdate(this.updateInfo!.latestVersion)}
                                  >Dismiss</button>
                                </div>
                              </div>
                            `
                          : ''}
                        <div class="pref-row">
                          <button
                            type="button"
                            class="prefs-update-btn"
                            ?disabled=${this.updateChecking}
                            @click=${() => void updateService.checkForUpdates({ manual: true })}
                          >
                            ${this.updateChecking ? 'Checking…' : 'Check for Updates'}
                          </button>
                        </div>
                        ${this.updateError
                          ? html`<div class="prefs-update-meta is-error">${this.updateError}</div>`
                          : this.updateInfo && !this.updateInfo.hasUpdate
                            ? html`<div class="prefs-update-meta">Up to date (v${packageJson.version})</div>`
                            : ''}
                      `
                    : ''}
                </div>
              `
            : ''}
        </div>
      </nav>
    `;
  }
}

customElements.define('activity-rail', ActivityRail);
