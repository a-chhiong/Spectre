import { LitElement, html, css } from 'lit';
import { quietScrollbarStyles } from './styles/scrollbars';
import { shellIcon } from './shell-icons';

export type DialogType =
  | 'confirm'
  | 'prompt'
  | 'yes-no-cancel'
  | 'select'
  | 'prompt-select'
  | 'conflict'
  | 'unsaved-close'
  | 'alert';

export interface DialogChoice {
  value: string;
  label: string;
  description?: string;
  icon?: string;
}

export interface DialogOptions {
  title: string;
  message: string;
  type?: DialogType;
  defaultValue?: string;
  choices?: DialogChoice[];
  confirmLabel?: string;
}

export interface PromptSelectResult {
  value: string;
  choice: string;
}

export class AppDialog extends LitElement {
  static properties = {
    opened: { type: Boolean, reflect: true },
    titleText: { type: String },
    messageText: { type: String },
    dialogType: { type: String }, // 'confirm', 'prompt', 'yes-no-cancel', etc.
    inputValue: { type: String },
    selectedChoice: { type: String }
  };

  opened: boolean;
  titleText: string;
  messageText: string;
  dialogType: DialogType;
  inputValue: string;
  selectedChoice: string;
  private _choices: DialogChoice[] = [];
  private _confirmLabel = 'Confirm';
  private _resolve: ((value: unknown) => void) | null;

  static styles = css`
    ${quietScrollbarStyles}
    :host {
      display: none;
    }
    :host([opened]) {
      display: flex;
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(0, 0, 0, 0.4);
      backdrop-filter: blur(4px);
      justify-content: center;
      align-items: center;
      z-index: 9999;
    }
    .dialog-box {
      background: var(--bg-raised, var(--bg-secondary, #ffffff));
      border: 1px solid var(--border-strong, var(--border-color, #ccc));
      border-radius: 12px;
      width: 380px;
      max-width: 92%;
      padding: 16px;
      box-shadow: var(--shadow-pop, var(--glass-shadow, 0 10px 25px rgba(0,0,0,0.15)));
      display: flex;
      flex-direction: column;
      gap: 10px;
      font-family: var(--font-sans, sans-serif);
      color: var(--text, var(--text-primary));
      box-sizing: border-box;
    }
    .dialog-box.is-rich {
      width: 420px;
    }
    h3 { margin: 0; color: var(--text, var(--text-primary)); font-size: 13px; font-weight: 700; letter-spacing: -0.01em; }
    p { margin: 0; color: var(--text-2, var(--text-primary)); font-size: 11.5px; line-height: 1.5; white-space: pre-line; }
    
    input {
      height: 30px;
      padding: 0 8px;
      border: 1px solid var(--border, var(--border-color));
      border-radius: 6px;
      background: var(--bg-input, var(--bg-primary));
      color: var(--text, var(--text-primary));
      font-family: var(--font-sans, sans-serif);
      font-size: 12px;
      outline: none;
      box-sizing: border-box;
    }
    input:focus {
      border-color: var(--accent, var(--accent-color));
      box-shadow: 0 0 0 2px var(--accent-ring, transparent);
    }
    
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 4px;
    }
    
    button {
      height: 28px;
      padding: 0 12px;
      border-radius: 7px;
      cursor: pointer;
      font-family: var(--font-sans, sans-serif);
      font-weight: 600;
      font-size: 11px;
      box-sizing: border-box;
    }
    .btn-secondary {
      background: transparent;
      border: 1px solid var(--border, var(--border-color, #ccc));
      color: var(--text-2, var(--text-primary));
    }
    .btn-secondary:hover {
      color: var(--text, var(--text-primary));
      border-color: var(--border-strong, var(--border-color, #ccc));
      background: var(--bg-hover, var(--bg-tertiary));
    }
    .btn-primary {
      background: var(--accent-soft, var(--accent-color, #007acc));
      border: 1px solid color-mix(in srgb, var(--accent, var(--accent-color, #007acc)) 35%, var(--border, var(--border-color, #ccc)));
      color: var(--accent-fg, var(--accent-color, #007acc));
    }
    .btn-primary:hover:not(:disabled) {
      border-color: color-mix(in srgb, var(--accent, var(--accent-color, #007acc)) 52%, var(--border, var(--border-color, #ccc)));
    }
    button:disabled {
      opacity: 0.45;
      cursor: default;
    }
    .btn-danger {
      background: var(--danger, var(--color-error, #dc3545));
      border: 1px solid transparent;
      color: white;
    }
    .btn-danger:hover {
      background: color-mix(in srgb, var(--danger, var(--color-error, #dc3545)) 88%, #000);
    }
    .choices {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 46vh;
      overflow-y: auto;
      padding-right: 4px;
      box-sizing: border-box;
    }
    .choice-btn {
      flex: 0 0 auto;
      width: 100%;
      height: auto;
      min-height: 0;
      box-sizing: border-box;
      text-align: left;
      display: flex;
      flex-direction: row;
      align-items: flex-start;
      justify-content: flex-start;
      gap: 10px;
      padding: 9px 11px;
      background: var(--bg-raised, var(--bg-primary, #ffffff));
      border: 1px solid var(--border, var(--border-color, #ccc));
      color: var(--text, var(--text-primary, #1c2026));
      border-radius: 7px;
      cursor: pointer;
      font-family: var(--font-sans, sans-serif);
      font-size: 11px;
      font-weight: 400;
      line-height: 1.3;
      white-space: normal;
    }
    .choice-icon {
      flex: 0 0 26px;
      width: 26px;
      height: 26px;
      display: grid;
      place-items: center;
      border: 1px solid var(--border, var(--border-color, #e3e6ea));
      border-radius: 7px;
      background: var(--bg-chrome, var(--bg-canvas-muted, #f5f6f8));
      color: var(--text-2, var(--text-secondary, #5b6471));
      margin-top: 1px;
    }
    .choice-icon .choice-ic {
      width: 15px;
      height: 15px;
      display: block;
    }
    .choice-btn.is-selected .choice-icon {
      border-color: color-mix(in srgb, var(--accent, #0ea5b4) 35%, var(--border, #e3e6ea));
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      color: var(--accent-fg, #087f8c);
    }
    .choice-text {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
      flex: 1;
    }
    .choice-btn:hover {
      border-color: var(--accent, var(--accent-color, #0ea5b4));
      background: var(--bg-hover, var(--bg-tertiary, #ebeef2));
    }
    .choice-btn.is-selected,
    .choice-btn.is-selected:hover {
      border-color: var(--accent, var(--accent-color, #0ea5b4));
      background: var(--accent-soft, rgba(14, 165, 180, 0.1));
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent, #0ea5b4) 30%, transparent);
    }
    .choice-btn.is-selected .choice-label {
      color: var(--accent-fg, var(--text, #087f8c));
    }
    .choice-btn:focus-visible {
      outline: 2px solid var(--accent, var(--accent-color, #0ea5b4));
      outline-offset: 1px;
    }
    .choice-label {
      display: block;
      font-weight: 600;
      font-size: 12px;
      line-height: 1.35;
    }
    .choice-desc {
      display: block;
      font-size: 10.5px;
      line-height: 1.35;
      color: var(--text-2, var(--text-secondary, #5b6471));
      font-weight: 400;
    }
  `;

  constructor() {
    super();
    this.opened = false;
    this.titleText = '';
    this.messageText = '';
    this.dialogType = 'confirm';
    this.inputValue = '';
    this.selectedChoice = '';
    this._resolve = null;
  }

  // The call setup accepts a 'type' property
  open({
    title,
    message,
    type = 'confirm',
    defaultValue = '',
    choices = [],
    confirmLabel
  }: DialogOptions): Promise<unknown> {
    this.titleText = title;
    this.messageText = message;
    this.dialogType = type;
    this.inputValue = defaultValue;
    this.selectedChoice = choices[0]?.value ?? '';
    this._choices = choices;
    this._confirmLabel = confirmLabel ?? (type === 'prompt-select' ? 'Create' : 'Confirm');
    this.opened = true;

    if (type === 'prompt' || type === 'prompt-select') {
      void this.updateComplete.then(() => {
        const input = this.shadowRoot?.querySelector<HTMLInputElement>('input');
        if (input) {
          input.focus();
          input.select();
        }
      });
    }

    return new Promise((resolve) => {
      this._resolve = resolve;
    });
  }

  _close(value: unknown): void {
    this.opened = false;
    if (this._resolve) {
      this._resolve(value);
      this._resolve = null;
    }
  }

  private _confirmPromptSelect(): void {
    const value = this.inputValue.trim();
    if (!value) return;
    if (this._choices.length > 0 && !this.selectedChoice) return;
    this._close({ value, choice: this.selectedChoice } satisfies PromptSelectResult);
  }

  render() {
    if (!this.opened) return html``;
    const isPromptSelect = this.dialogType === 'prompt-select';
    const hasInput = this.dialogType === 'prompt' || isPromptSelect;
    const hasChoices = this.dialogType === 'select' || isPromptSelect;
    const canConfirmPromptSelect =
      this.inputValue.trim().length > 0 && (this._choices.length === 0 || !!this.selectedChoice);

    return html`
      <div class="dialog-box ${isPromptSelect ? 'is-rich' : ''}" @click=${(e: Event) => e.stopPropagation()}>
        <h3>${this.titleText}</h3>
        <p>${this.messageText}</p>
        
        ${hasInput
          ? html`<input
              type="text"
              .value=${this.inputValue}
              @input=${(e: Event) => (this.inputValue = (e.target as HTMLInputElement).value)}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (isPromptSelect) this._confirmPromptSelect();
                else if (this.inputValue.trim()) this._close(this.inputValue);
              }}
            />`
          : ''
        }
        ${hasChoices
          ? html`
              <div class="choices" role=${isPromptSelect ? 'radiogroup' : 'group'}>
                ${this._choices.map((choice) => {
                  const selected = isPromptSelect && this.selectedChoice === choice.value;
                  return html`
                    <button
                      class="choice-btn ${selected ? 'is-selected' : ''}"
                      role=${isPromptSelect ? 'radio' : 'button'}
                      aria-checked=${isPromptSelect ? selected : undefined}
                      @click=${() => {
                        if (isPromptSelect) this.selectedChoice = choice.value;
                        else this._close(choice.value);
                      }}
                    >
                      ${choice.icon ? html`<span class="choice-icon">${shellIcon(choice.icon, 'choice-ic')}</span>` : ''}
                      <span class="choice-text">
                        <span class="choice-label">${choice.label}</span>
                        ${choice.description ? html`<span class="choice-desc">${choice.description}</span>` : ''}
                      </span>
                    </button>
                  `;
                })}
              </div>
            `
          : ''
        }
        
        <div class="actions">
          ${this.dialogType === 'select' ? html`
            <button class="btn-secondary" @click=${() => this._close(null)}>Cancel</button>
          ` : isPromptSelect ? html`
            <button class="btn-secondary" @click=${() => this._close(null)}>Cancel</button>
            <button
              class="btn-primary"
              ?disabled=${!canConfirmPromptSelect}
              @click=${() => this._confirmPromptSelect()}
            >${this._confirmLabel}</button>
          ` : this.dialogType === 'yes-no-cancel' ? html`
            <button class="btn-secondary" @click=${() => this._close(null)}>Cancel</button>
            <button class="btn-secondary" @click=${() => this._close('no')}>No</button>
            <button class="btn-primary" @click=${() => this._close('yes')}>Yes</button>
          ` : this.dialogType === 'unsaved-close' ? html`
            <button class="btn-secondary" @click=${() => this._close('cancel')}>Cancel</button>
            <button class="btn-danger" @click=${() => this._close('discard')}>Don't Save</button>
            <button class="btn-primary" @click=${() => this._close('save')}>Save</button>
          ` : this.dialogType === 'conflict' ? html`
            <button class="btn-secondary" @click=${() => this._close(null)}>Cancel</button>
            <button class="btn-danger" @click=${() => this._close('overwrite')}>Overwrite Disk</button>
            <button class="btn-primary" @click=${() => this._close('reload')}>Reload from Disk</button>
          ` : this.dialogType === 'prompt' ? html`
            <button class="btn-secondary" @click=${() => this._close(null)}>Cancel</button>
            <button class="btn-primary" @click=${() => this._close(this.inputValue)}>${this._confirmLabel}</button>
          ` : this.dialogType === 'alert' ? html`
            <button class="btn-primary" @click=${() => this._close(true)}>OK</button>
          ` : html`
            <button class="btn-secondary" @click=${() => this._close(false)}>Cancel</button>
            <button class="btn-danger" @click=${() => this._close(true)}>Confirm</button>
          `}
        </div>
      </div>
    `;
  }
}

customElements.define('app-dialog', AppDialog);
