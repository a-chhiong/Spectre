import { css } from 'lit';

/**
 * Shared Quiet Rails CSS for Spectre's integrated Git workspace,
 * aligned with `packages/ui/styles/variables.css` in both Light and Dark themes.
 */
export const gitSharedStyles = css`
  :host {
    --git-success: var(--green, #10b981);
    --git-success-soft: rgba(16, 185, 129, 0.12);
    --git-success-border: rgba(16, 185, 129, 0.35);
    --git-warn: var(--amber, #d97706);
    --git-warn-bg: rgba(245, 158, 11, 0.12);
    --git-warn-border: rgba(245, 158, 11, 0.38);
    --git-danger: var(--danger, #d14343);
    --git-danger-soft: rgba(209, 67, 67, 0.12);
    --git-danger-border: rgba(209, 67, 67, 0.34);
    --git-chart-1: #3b82f6;
    --git-chart-2: #8b5cf6;
    --git-chart-3: #f59e0b;
    --git-chart-4: #0d9488;
    --git-add-bg: rgba(16, 185, 129, 0.13);
    --git-add-fg: #0c7a52;
    --git-del-bg: rgba(209, 67, 67, 0.12);
    --git-del-fg: #c53030;
    --git-border-strong: var(--border-strong, #cfd4db);
    --git-accent-border: rgba(var(--accent-color-rgb, 14, 165, 180), 0.38);
    --git-row-hover: var(--bg-hover, #ebeef2);
    font-family: var(--font-sans);
    color: var(--text, #1c2026);
    box-sizing: border-box;
  }

  :host-context(html[data-theme="dark"]) {
    --git-add-fg: #34d399;
    --git-del-fg: #f87171;
    --git-warn: #fbbf24;
  }

  *, *::before, *::after {
    box-sizing: border-box;
  }

  .ic {
    display: block;
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }

  .empty-card > .ic {
    width: 28px;
    height: 28px;
    color: var(--accent-fg, #087f8c);
  }

  .dlg-badge .ic {
    width: 17px;
    height: 17px;
  }

  .mono {
    font-family: var(--font-mono);
  }

  .strip {
    flex: 0 0 var(--strip-h, 32px);
    height: var(--strip-h, 32px);
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 5px;
    border-bottom: 1px solid var(--border, #e3e6ea);
    background: var(--bg-chrome, #f7f8fa);
    min-width: 0;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 26px;
    padding: 0 10px;
    border: 1px solid var(--git-border-strong);
    border-radius: 6px;
    background: var(--bg-raised, #ffffff);
    color: var(--text, #1c2026);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
  }

  .btn:hover:not(:disabled) {
    background: var(--git-row-hover);
  }

  .btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .btn:focus-visible,
  .icon-btn:focus-visible,
  .git-tab:focus-visible {
    outline: 2px solid var(--accent, #0ea5b4);
    outline-offset: 1px;
  }

  .btn.xs {
    height: 22px;
    padding: 0 8px;
    font-size: 11px;
  }

  .btn.primary {
    border-color: var(--accent, #0ea5b4);
    background: var(--accent, #0ea5b4);
    color: #ffffff;
    font-weight: 600;
  }

  .btn.primary:hover:not(:disabled) {
    filter: brightness(1.06);
    background: var(--accent, #0ea5b4);
  }

  .btn.danger {
    border-color: var(--git-danger);
    background: var(--git-danger);
    color: #ffffff;
    font-weight: 600;
  }

  .btn.ghost-danger {
    border-color: transparent;
    background: transparent;
    color: var(--git-danger);
  }

  .btn.ghost-danger:hover:not(:disabled) {
    background: var(--git-danger-soft);
  }

  .icon-btn {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    flex: 0 0 auto;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--text-2, #5b6471);
    cursor: pointer;
    box-sizing: border-box;
    transition: background 0.12s ease, color 0.12s ease;
  }

  .icon-btn:hover:not(:disabled) {
    background: var(--git-row-hover);
    color: var(--text, #1c2026);
  }

  .icon-btn[aria-pressed="true"],
  .icon-btn.is-active {
    background: var(--accent-soft, rgba(14, 165, 180, 0.12));
    color: var(--accent-fg, #087f8c);
  }

  .icon-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .link-btn {
    border: 0;
    padding: 0;
    background: transparent;
    color: var(--accent-fg, #087f8c);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
  }

  .link-btn:hover {
    text-decoration: underline;
  }

  .file-status {
    flex: 0 0 auto;
    min-width: 17px;
    height: 16px;
    padding: 0 4px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 700;
    line-height: 1;
  }

  .st-M { background: var(--git-warn-bg); color: var(--git-warn); }
  .st-A, .st-U { background: var(--git-add-bg); color: var(--git-add-fg); }
  .st-D { background: var(--git-del-bg); color: var(--git-del-fg); }
  .st-R { background: rgba(139, 92, 246, 0.14); color: var(--git-chart-2); }
  .st-UU, .st-UD, .st-DU, .st-AA {
    background: var(--git-danger-soft);
    color: var(--git-danger);
    border: 1px solid var(--git-danger-border);
  }

  .pill {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 6px;
    border: 1px solid var(--border, #e3e6ea);
    border-radius: 999px;
    background: var(--bg-canvas-muted, #f5f6f8);
    color: var(--text-2, #5b6471);
    font-size: 10px;
    white-space: nowrap;
  }

  .pill.warn {
    border-color: var(--git-warn-border);
    background: var(--git-warn-bg);
    color: var(--git-warn);
  }

  .pill.danger {
    border-color: var(--git-danger-border);
    background: var(--git-danger-soft);
    color: var(--git-danger);
  }

  .pill.accent {
    border-color: var(--git-accent-border);
    background: var(--accent-soft, rgba(14, 165, 180, 0.12));
    color: var(--accent-fg, #087f8c);
  }

  .git-tabs {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .git-tab {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 9px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--text-2, #5b6471);
    font-family: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
  }

  .git-tab:hover {
    color: var(--text, #1c2026);
    background: var(--git-row-hover);
  }

  .git-tab[aria-selected="true"] {
    color: var(--accent-fg, #087f8c);
    font-weight: 600;
  }

  .git-tab[aria-selected="true"]::after {
    content: '';
    position: absolute;
    inset: auto 6px 0;
    border-block-end: 2px solid var(--accent, #0ea5b4);
  }

  dialog {
    margin: auto;
    padding: 0;
    border: 1px solid var(--git-border-strong);
    border-radius: 10px;
    background: var(--bg-raised, #ffffff);
    color: var(--text, #1c2026);
    box-shadow: var(--shadow-pop, 0 14px 36px rgba(0, 0, 0, 0.18));
    overflow: hidden;
  }

  dialog:modal {
    overscroll-behavior: contain;
  }

  dialog::backdrop {
    overflow: hidden;
    overscroll-behavior: contain;
    background: rgba(11, 13, 17, 0.36);
  }

  .form-input {
    width: 100%;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--border, #e3e6ea);
    border-radius: 6px;
    background: var(--bg-input, #ffffff);
    color: var(--text, #1c2026);
    font-family: inherit;
    font-size: 12px;
  }

  .form-input:focus {
    outline: none;
    border-color: var(--accent, #0ea5b4);
    box-shadow: 0 0 0 2px var(--accent-ring, rgba(14, 165, 180, 0.25));
  }

  .empty-card {
    max-width: 480px;
    margin: 36px auto;
    padding: 26px 24px;
    border: 1px solid var(--border, #e3e6ea);
    border-radius: 10px;
    background: var(--bg-raised, #ffffff);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    text-align: center;
  }

  .empty-title {
    margin: 0;
    font-size: 14px;
    font-weight: 650;
    color: var(--text, #1c2026);
  }

  .empty-desc {
    margin: 0;
    font-size: 12px;
    line-height: 1.55;
    color: var(--text-2, #5b6471);
  }

  /* Thin auto-hiding scrollbars (matches the markdown table scroller) */
  ::-webkit-scrollbar {
    width: 10px;
    height: 10px;
    background: transparent;
  }

  ::-webkit-scrollbar-track {
    background: transparent;
  }

  ::-webkit-scrollbar-button {
    display: none;
    width: 0;
    height: 0;
  }

  ::-webkit-scrollbar-corner {
    background: transparent;
  }

  ::-webkit-scrollbar-thumb {
    background: transparent;
    border: 2px solid transparent;
    border-radius: 999px;
    background-clip: padding-box;
  }

  :hover::-webkit-scrollbar-thumb,
  :focus-within::-webkit-scrollbar-thumb,
  .is-scrolling::-webkit-scrollbar-thumb {
    background-color: color-mix(in srgb, var(--text-secondary, #5b6471) 60%, transparent);
    background-clip: padding-box;
  }

  @supports not selector(::-webkit-scrollbar) {
    * {
      scrollbar-width: thin;
      scrollbar-color: transparent transparent;
    }

    *:hover,
    *:focus-within,
    *.is-scrolling {
      scrollbar-color: color-mix(in srgb, var(--text-secondary, #5b6471) 60%, transparent) transparent;
    }
  }
`;
