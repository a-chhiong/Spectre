import { html, type TemplateResult } from 'lit';

/**
 * Render a Material/Catppuccin-inspired 16x16 SVG icon for a folder or file entry.
 * All SVGs are inline and 100% offline-safe for both Web and Tauri desktop builds.
 */
export function renderEntryIcon(name: string, isDir: boolean, isOpen = false): TemplateResult {
  if (isDir) {
    return isOpen
      ? html`
          <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.1l1.4 1.5H13A1.5 1.5 0 0 1 14.5 5v1H3.2a1 1 0 0 0-.96.73L1.5 9.4V3.5Z" fill="#f59e0b"/>
            <path d="M2.4 6.75A.75.75 0 0 1 3.12 6.2h11.13a.75.75 0 0 1 .72.95l-1.42 5.1A1.25 1.25 0 0 1 12.35 13H2.25A1.25 1.25 0 0 1 1 11.75l1.4-5Z" fill="#fbbf24"/>
          </svg>
        `
      : html`
          <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M1.5 3.5A1.5 1.5 0 0 1 3 2h3.1l1.4 1.5H13A1.5 1.5 0 0 1 14.5 5v7.5A1.5 1.5 0 0 1 13 14H3a1.5 1.5 0 0 1-1.5-1.5v-9Z" fill="#f59e0b"/>
            <path d="M1.5 5.25h13v7.25A1.5 1.5 0 0 1 13 14H3a1.5 1.5 0 0 1-1.5-1.5V5.25Z" fill="#fbbf24"/>
          </svg>
        `;
  }

  const lower = (name || '').toLowerCase();
  const isSwaggerSpec =
    (lower.includes('openapi') || lower.includes('swagger')) &&
    (lower.endsWith('.yaml') || lower.endsWith('.yml') || lower.endsWith('.json'));

  if (isSwaggerSpec) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="#22c55e"/>
        <path d="M6.2 4.7c-.7 0-1 .4-1 1v1.2c0 .5-.3.8-.7.9v.4c.4.1.7.4.7.9v1.2c0 .6.3 1 1 1" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round"/>
        <path d="M9.8 4.7c.7 0 1 .4 1 1v1.2c0 .5.3.8.7.9v.4c-.4.1-.7.4-.7.9v1.2c0 .6-.3 1-1 1" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round"/>
      </svg>
    `;
  }

  if (lower.endsWith('.md') || lower.endsWith('.markdown')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="1" y="3" width="14" height="10" rx="2" fill="rgba(14, 165, 233, 0.14)" stroke="#0ea5e9" stroke-width="1.3"/>
        <path d="M3.5 10.5v-5l1.9 2.4 1.9-2.4v5" stroke="#0ea5e9" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M11.3 5.5v4.6m0 0-1.5-1.5m1.5 1.5 1.5-1.5" stroke="#0ea5e9" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }

  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="3" cy="4" r="1.3" fill="#ef4444"/>
        <rect x="5.5" y="3" width="8.5" height="2" rx="1" fill="#ef4444"/>
        <circle cx="5.5" cy="8" r="1.2" fill="#f87171"/>
        <rect x="8" y="7" width="6" height="2" rx="1" fill="#f87171"/>
        <circle cx="5.5" cy="12" r="1.2" fill="#ef4444"/>
        <rect x="8" y="11" width="5" height="2" rx="1" fill="#ef4444"/>
      </svg>
    `;
  }

  if (lower.endsWith('.json')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M5.7 2.8c-1.1 0-1.6.6-1.6 1.6v1.9c0 .7-.4 1.2-1.1 1.4v.6c.7.2 1.1.7 1.1 1.4v1.9c0 1 .5 1.6 1.6 1.6" stroke="#eab308" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M10.3 2.8c1.1 0 1.6.6 1.6 1.6v1.9c0 .7.4 1.2 1.1 1.4v.6c-.7.2-1.1.7-1.1 1.4v1.9c0 1-.5 1.6-1.6 1.6" stroke="#eab308" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="6.7" cy="8" r="0.9" fill="#eab308"/>
        <circle cx="9.3" cy="8" r="0.9" fill="#eab308"/>
      </svg>
    `;
  }

  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M2 2h12l-1.1 10.6L8 14.2l-4.9-1.6L2 2Z" fill="#f97316"/>
        <path d="M5.9 6 4 8l1.9 2M10.1 6 12 8l-1.9 2" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }

  if (lower.endsWith('.xml') || lower.endsWith('.svg') || lower.endsWith('.xsd') || lower.endsWith('.wsdl')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M5 4.5 1.8 8 5 11.5M11 4.5 14.2 8 11 11.5M9.1 3.2 6.9 12.8" stroke="#a855f7" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `;
  }

  if (lower.endsWith('.dbml')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <ellipse cx="8" cy="4" rx="5" ry="2" fill="rgba(59, 130, 246, 0.25)" stroke="#3b82f6" stroke-width="1.4"/>
        <path d="M3 4v8c0 1.1 2.24 2 5 2s5-.9 5-2V4" stroke="#3b82f6" stroke-width="1.4"/>
        <path d="M3 8c0 1.1 2.24 2 5 2s5-.9 5-2" stroke="#3b82f6" stroke-width="1.35"/>
      </svg>
    `;
  }

  if (lower.endsWith('.mmd') || lower.endsWith('.mermaid')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 5.2v2.4M8 7.6 4.2 10.6M8 7.6l3.8 3" stroke="#14b8a6" stroke-width="1.4" stroke-linecap="round"/>
        <rect x="5.5" y="1.8" width="5" height="3.4" rx="1" fill="#14b8a6"/>
        <rect x="1.8" y="10.6" width="4.8" height="3.4" rx="1" fill="#2dd4bf"/>
        <rect x="9.4" y="10.6" width="4.8" height="3.4" rx="1" fill="#2dd4bf"/>
      </svg>
    `;
  }

  if (
    lower.endsWith('.pu') ||
    lower.endsWith('.puml') ||
    lower.endsWith('.plantuml') ||
    lower.endsWith('.wsd') ||
    lower.endsWith('.iuml')
  ) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M5.5 4.2h4.2M4 6.2v4.3h5.5" stroke="#e11d48" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="2" y="2" width="4.4" height="4.2" rx="1" fill="#e11d48"/>
        <rect x="9.6" y="2" width="4.4" height="4.2" rx="1" fill="#fb7185"/>
        <rect x="9.5" y="8.6" width="4.5" height="4.5" rx="1" fill="#e11d48"/>
      </svg>
    `;
  }

  if (lower.endsWith('.css')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="rgba(6, 182, 212, 0.16)" stroke="#06b6d4" stroke-width="1.3"/>
        <path d="M6.2 4.5 5 11.5M10.8 4.5 9.6 11.5M4 6.5h8.2M3.5 9.5h8.2" stroke="#06b6d4" stroke-width="1.3" stroke-linecap="round"/>
      </svg>
    `;
  }

  if (lower.endsWith('.js') || lower.endsWith('.mjs')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="#eab308"/>
        <path d="M6.6 7v4.1c0 .9-.5 1.4-1.3 1.4-.5 0-.9-.2-1.2-.5M11.7 8.1c-.2-.5-.6-.7-1.2-.7-.7 0-1.2.3-1.2.9 0 .6.4.8 1.2 1.1.8.3 1.4.6 1.4 1.4 0 .9-.7 1.5-1.7 1.5-.8 0-1.4-.3-1.8-.9" stroke="#1e293b" stroke-width="1.35" stroke-linecap="round"/>
      </svg>
    `;
  }

  if (lower.endsWith('.ts') || lower.endsWith('.mts')) {
    return html`
      <svg class="file-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="2.5" fill="#3b82f6"/>
        <path d="M3.8 7.5h3.6M5.6 7.5v4.8M12 8.1c-.2-.4-.6-.6-1.2-.6-.7 0-1.2.3-1.2.9 0 .5.4.8 1.2 1 .8.3 1.3.6 1.3 1.4 0 .9-.7 1.4-1.6 1.4-.8 0-1.4-.3-1.7-.9" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round"/>
      </svg>
    `;
  }

  return html`
    <svg class="file-icon" viewBox="0 0 16 16" fill="none" stroke="var(--text-secondary)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M9.5 1.75H4A1.25 1.25 0 0 0 2.75 3v10A1.25 1.25 0 0 0 4 14.25h8A1.25 1.25 0 0 0 13.25 13V5.5L9.5 1.75Z"/>
      <path d="M9.5 1.75V5.5h3.75M5.5 8.5h5M5.5 11h3.5"/>
    </svg>
  `;
}
