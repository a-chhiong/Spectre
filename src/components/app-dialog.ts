import { LitElement, html, css } from 'lit';

export type DialogType =
  | 'confirm'
  | 'prompt'
  | 'yes-no-cancel'
  | 'select'
  | 'conflict'
  | 'unsaved-close'
  | 'alert';

export interface DialogChoice {
  value: string;
  label: string;
  description?: string;
}

export interface DialogOptions {
  title: string;
  message: string;
  type?: DialogType;
  defaultValue?: string;
  choices?: DialogChoice[];
}

export class AppDialog extends LitElement {
  static properties = {
    opened: { type: Boolean, reflect: true },
    titleText: { type: String },
    messageText: { type: String },
    dialogType: { type: String }, // 'confirm', 'prompt', or 'yes-no-cancel'
    inputValue: { type: String }
  };

  opened: boolean;
  titleText: string;
  messageText: string;
  dialogType: DialogType;
  inputValue: string;
  private _choices: DialogChoice[] = [];
  private _resolve: ((value: unknown) => void) | null;

  static styles = css`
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
      background: var(--bg-secondary, #ffffff);
      border: 1px solid var(--border-color, #ccc);
      border-radius: var(--border-radius-md, 8px);
      width: 440px;
      max-width: 90%;
      padding: 1.5rem;
      box-shadow: var(--glass-shadow, 0 10px 25px rgba(0,0,0,0.15));
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    h3 { margin: 0; color: var(--text-primary); font-size: 1.15rem; }
    p { margin: 0; color: var(--text-primary); opacity: 0.85; font-size: 0.95rem; line-height: 1.4; }
    
    input {
      padding: 8px 12px;
      border: 1px solid var(--border-color);
      border-radius: var(--border-radius-sm, 4px);
      background: var(--bg-primary);
      color: var(--text-primary);
    }
    
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 0.5rem;
    }
    
    button {
      padding: 6px 14px;
      border-radius: var(--border-radius-sm, 4px);
      cursor: pointer;
      font-weight: 500;
      font-size: 0.85rem;
      font-family: var(--font-sans, sans-serif);
    }
    .btn-secondary {
      background: var(--bg-primary, #f5f5f5);
      border: 1px solid var(--border-color, #ccc);
      color: var(--text-primary);
    }
    .btn-primary {
      background: var(--accent-color, #007acc);
      border: 1px solid var(--accent-color, #007acc);
      color: white;
    }
    .btn-danger {
      background: var(--color-error, #dc3545);
      border: 1px solid var(--color-error, #dc3545);
      color: white;
    }
    .choices {
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 46vh;
      overflow-y: auto;
    }
    .choice-btn {
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 9px 11px;
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      color: var(--text-primary);
      border-radius: 7px;
      cursor: pointer;
      font-family: var(--font-sans);
    }
    .choice-btn:hover {
      border-color: var(--accent-color);
      background: var(--bg-tertiary);
    }
    .choice-label {
      font-weight: 600;
      font-size: 0.86rem;
    }
    .choice-desc {
      font-size: 0.75rem;
      color: var(--text-secondary);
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
    this._resolve = null;
  }

  // The call setup accepts a 'type' property
  open({ title, message, type = 'confirm', defaultValue = '', choices = [] }: DialogOptions): Promise<unknown> {
    this.titleText = title;
    this.messageText = message;
    this.dialogType = type;
    this.inputValue = defaultValue;
    this._choices = choices;
    this.opened = true;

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

  render() {
    if (!this.opened) return html``;

    return html`
      <div class="dialog-box" @click=${(e: Event) => e.stopPropagation()}>
        <h3>${this.titleText}</h3>
        <p>${this.messageText}</p>
        
        ${this.dialogType === 'prompt' 
          ? html`<input type="text" .value=${this.inputValue} @input=${(e: Event) => this.inputValue = (e.target as HTMLInputElement).value} />` 
          : ''
        }
        ${this.dialogType === 'select'
          ? html`
              <div class="choices">
                ${this._choices.map(
                  (choice) => html`
                    <button class="choice-btn" @click=${() => this._close(choice.value)}>
                      <span class="choice-label">${choice.label}</span>
                      ${choice.description ? html`<span class="choice-desc">${choice.description}</span>` : ''}
                    </button>
                  `
                )}
              </div>
            `
          : ''
        }
        
        <div class="actions">
          ${this.dialogType === 'select' ? html`
            <button class="btn-secondary" @click=${() => this._close(null)}>Cancel</button>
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
            <button class="btn-primary" @click=${() => this._close(this.inputValue)}>Confirm</button>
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
