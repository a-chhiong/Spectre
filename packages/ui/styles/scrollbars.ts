import { css } from 'lit';

/**
 * Shared Quiet Rails scrollbars for shadow-DOM components.
 *
 * Mirrors the global rules in `main.css` so every scroll surface across the app
 * (editor, previews, Git diff/graph, dialogs, palettes) gets the same 10px
 * auto-hiding rounded thumb with hidden arrow buttons and transparent track.
 *
 * Note: the Firefox fallback uses a Firefox-only feature query. Using
 * `@supports not selector(::-webkit-scrollbar)` incorrectly matches Chromium,
 * where setting `scrollbar-width`/`scrollbar-color` disables the
 * `::-webkit-scrollbar` rules and falls back to classic OS scrollbars.
 */
export const quietScrollbarStyles = css`
  *::-webkit-scrollbar {
    width: 10px;
    height: 10px;
    background: transparent;
  }

  *::-webkit-scrollbar-track {
    background: transparent;
  }

  *::-webkit-scrollbar-button {
    display: none;
    width: 0;
    height: 0;
  }

  *::-webkit-scrollbar-corner {
    background: transparent;
  }

  *::-webkit-scrollbar-thumb {
    background-color: color-mix(in srgb, var(--text-secondary, #5b6471) 30%, transparent);
    border: 2px solid transparent;
    border-radius: 999px;
    background-clip: padding-box;
  }

  *:hover::-webkit-scrollbar-thumb,
  *:focus-within::-webkit-scrollbar-thumb,
  *.is-scrolling::-webkit-scrollbar-thumb {
    background-color: color-mix(in srgb, var(--text-secondary, #5b6471) 62%, transparent);
    background-clip: padding-box;
  }

  @supports (-moz-appearance: none) {
    * {
      scrollbar-width: thin;
      scrollbar-color: color-mix(in srgb, var(--text-secondary, #5b6471) 30%, transparent) transparent;
    }

    *:hover,
    *:focus-within,
    *.is-scrolling {
      scrollbar-color: color-mix(in srgb, var(--text-secondary, #5b6471) 62%, transparent) transparent;
    }
  }
`;
