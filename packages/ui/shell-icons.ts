import { svg, type TemplateResult } from 'lit';

/**
 * Inline SVG icon set for the Quiet Rails shell.
 * Kept as literal templates (no <use> sprite dependency) so every host build —
 * web, Tauri and the VS Code webview — renders the same glyphs offline.
 */
const ICONS: Record<string, TemplateResult> = {
  files: svg`<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`,
  search: svg`<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>`,
  outline: svg`<path d="M9 6h11M9 12h11M9 18h8"/><circle cx="4" cy="6" r=".9" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r=".9" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r=".9" fill="currentColor" stroke="none"/>`,
  fullscreen: svg`<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>`,
  sun: svg`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>`,
  moon: svg`<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"/>`,
  settings: svg`<circle cx="12" cy="12" r="3.1"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>`,
  'chev-down': svg`<path d="m6 9 6 6 6-6"/>`,
  'chev-right': svg`<path d="m9 6 6 6-6 6"/>`,
  close: svg`<path d="M6 6l12 12M18 6 6 18"/>`,
  plus: svg`<path d="M12 5v14M5 12h14"/>`,
  'file-plus': svg`<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M12 12v6M9 15h6"/>`,
  'folder-plus': svg`<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 11v6M9 14h6"/>`,
  folder: svg`<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`,
  projects: svg`<path d="M12 3 3 7.5l9 4.5 9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>`,
  'folder-close': svg`<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="m9.5 12 5 5m0-5-5 5"/>`,
  lock: svg`<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>`,
  unlock: svg`<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 7.6-1.7"/>`,
  import: svg`<path d="M12 3v12M8 11l4 4 4-4"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>`,
  export: svg`<path d="M12 15V3M8 7l4-4 4 4"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>`,
  trash: svg`<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>`,
  check: svg`<path d="m5 12 4.5 4.5L19 7"/>`,
  pin: svg`<path d="M9 3h6l-1 6 4 4v2H6v-2l4-4z"/><path d="M12 15v6"/>`,
  sliders: svg`<path d="M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3"/><path d="M3.5 12h5M9.5 8h5M15.5 15h5"/>`,
  copy: svg`<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>`,
  'zoom-in': svg`<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5M8 10.5h5M10.5 8v5"/>`,
  'zoom-out': svg`<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5M8 10.5h5"/>`,
  fit: svg`<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>`,
  expand: svg`<path d="m7 7 5 5 5-5M7 13l5 5 5-5"/>`,
  collapse: svg`<path d="m7 11 5-5 5 5M7 17l5-5 5 5"/>`,
  image: svg`<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-5L5 20"/>`,
  link: svg`<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2"/>`,
  'inline-code': svg`<path d="m8 8-4 4 4 4M16 8l4 4-4 4"/>`,
  bullet: svg`<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none"/>`,
  numbered: svg`<path d="M10 6h10M10 12h10M10 18h10M4 5.5h1.5V10M3.5 13.2c0-.8.7-1.2 1.3-1.2.7 0 1.2.4 1.2 1.1 0 1.2-2.5 1.5-2.5 3.4h2.8"/>`,
  task: svg`<path d="m3.5 7 1.5 1.5L8 5.5M3.5 16l1.5 1.5L8 14.5M11 7h9M11 16h9"/>`,
  callout: svg`<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.5" r=".9" fill="currentColor" stroke="none"/>`,
  table: svg`<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>`,
  toc: svg`<path d="M4 6h16M4 12h10M4 18h13"/>`,
  hr: svg`<path d="M4 12h16"/>`,
  info: svg`<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r=".9" fill="currentColor" stroke="none"/>`,
  bulb: svg`<path d="M9 18h6M10 21h4M8.5 15A6 6 0 1 1 15.5 15c-.8.6-1.5 1.4-1.5 2.5h-4c0-1.1-.7-1.9-1.5-2.5Z"/>`,
  'fmt-markdown': svg`<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M6.5 15V9L9 11.8 11.5 9v6M15 9v6m0 0-1.6-1.8M15 15l1.6-1.8"/>`,
  'fmt-openapi': svg`<path d="M8.5 4C6.5 4 6 5 6 6.5V9c0 1.2-.6 2-1.6 2.4 1 .4 1.6 1.2 1.6 2.4v2.7c0 1.5.5 2.5 2.5 2.5M15.5 4c2 0 2.5 1 2.5 2.5V9c0 1.2.6 2 1.6 2.4-1 .4-1.6 1.2-1.6 2.4v2.7c0 1.5-.5 2.5-2.5 2.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>`,
  'fmt-yaml': svg`<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h10M7 12h6M7 15h8"/>`,
  'fmt-json': svg`<path d="M8.5 4C7.5 4 7 4.5 7 5.5V9c0 1.2-.6 2-1.6 2.4 1 .4 1.6 1.2 1.6 2.4v3.1c0 1 .5 1.6 1.5 1.6M15.5 4c1 0 1.5.6 1.5 1.6V9c0 1.2.6 2 1.6 2.4-1 .4-1.6 1.2-1.6 2.4v3.1c0 1-.5 1.5-1.5 1.5"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>`,
  'fmt-dbml': svg`<ellipse cx="12" cy="5.5" rx="7" ry="2.8"/><path d="M5 5.5v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6M5 11.5v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6"/>`,
  'dbml-doc': svg`<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>`,
  'dbml-erd': svg`<rect x="2.5" y="4" width="7.5" height="6" rx="1.5"/><rect x="14" y="14" width="7.5" height="6" rx="1.5"/><path d="M6.25 10v4a2 2 0 0 0 2 2h5.75"/>`,
  'fmt-mermaid': svg`<rect x="3" y="4" width="6" height="4.5" rx="1.2"/><rect x="15" y="4" width="6" height="4.5" rx="1.2"/><rect x="9" y="15.5" width="6" height="4.5" rx="1.2"/><path d="M6 8.5v3h12v-3M12 11.5v4"/>`,
  'fmt-plantuml': svg`<rect x="7" y="4" width="10" height="6" rx="1.5"/><rect x="3" y="15" width="7" height="5" rx="1.5"/><rect x="14" y="15" width="7" height="5" rx="1.5"/><path d="M12 10v2.5M6.5 15v-2.5h11V15"/>`,
  'fmt-html': svg`<path d="M8.5 7 4 12l4.5 5M15.5 7 20 12l-4.5 5M13.5 5l-3 14"/>`,
  git: svg`<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="9" r="2.5"/><path d="M6 8.5v7M18 11.5c0 4-6 3.5-10.5 5"/>`,
  branch: svg`<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="6" r="2"/><path d="M6 7v10M18 8c0 5-12 3-12 8"/>`,
  commit: svg`<circle cx="12" cy="12" r="3.5"/><path d="M3 12h5.5M15.5 12H21"/>`,
  'git-fetch': svg`<path d="M21 12a9 9 0 0 1-15.5 6.3M3 12a9 9 0 0 1 15.5-6.3M18.5 3v4h-4M5.5 21v-4h4"/>`,
  'git-pull': svg`<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>`,
  'git-push': svg`<path d="M12 16V4M7 9l5-5 5 5M5 20h14"/>`,
  stash: svg`<path d="M4 7h16v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zM3 4h18v3H3zM9 12h6"/>`,
  undo: svg`<path d="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-2"/>`,
  tag: svg`<path d="M20 13l-7 7-9-9V4h7l9 9z"/><circle cx="8" cy="8" r="1.2"/>`,
  terminal: svg`<path d="M5 7l5 5-5 5M12 17h7"/>`,
  alert: svg`<path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>`,
  rebase: svg`<circle cx="6" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 8v8M8 6h4a4 4 0 0 1 4 4M16 14a4 4 0 0 1-4 4H8"/>`,
  history: svg`<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>`,
  popout: svg`<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>`,
  maximize: svg`<rect x="5" y="5" width="14" height="14" rx="1.5"/>`,
  minus: svg`<path d="M5 12h14"/>`,
  cloud: svg`<path d="M18 10h-1.3A7 7 0 1 0 7 18h11a4 4 0 0 0 0-8z"/>`,
  more: svg`<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>`,
  'arrow-up': svg`<path d="M12 19V5M6 11l6-6 6 6"/>`,
  'arrow-down': svg`<path d="M12 5v14M6 13l6 6 6-6"/>`,
  eye: svg`<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>`,
  'eye-off': svg`<path d="M10.7 5.1A9.8 9.8 0 0 1 12 5c6 0 9.5 7 9.5 7a16.8 16.8 0 0 1-2.9 3.9M6.6 6.6C4.2 8.2 2.5 12 2.5 12s3.5 7 9.5 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>`,
  filter: svg`<path d="M4 5h16l-6.2 7.4v5.3l-3.6 1.8v-7.1z"/>`,
  'list-tree': svg`<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>`,
  'file': svg`<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>`,
  'space': svg`<path d="M5 9v6h14V9"/>`,
  'pilcrow': svg`<path d="M13 4v16M17 4v16M13 4H9a4 4 0 0 0 0 8h4"/>`,
  'ctx-minus': svg`<path d="M12 6h8M12 10h8M12 14h8M12 18h8M3 12h6"/>`,
  'ctx-plus': svg`<path d="M12 6h8M12 10h8M12 14h8M12 18h8M3 12h6M6 9v6"/>`,
  'whole-file': svg`<path d="M5 4v16M3 6l2-2 2 2M3 18l2 2 2-2M12 6h8M12 10h8M12 14h8M12 18h8"/>`,
  'entire-file': svg`<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M4 12h16"/>`,
  user: svg`<circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>`,
  'side-by-side': svg`<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>`,
  wrap: svg`<path d="M3 6h18"/><path d="M3 12h13a3 3 0 0 1 0 6h-4"/><path d="m14 15-3 3 3 3"/><path d="M3 18h4"/>`,
  sparkle: svg`<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"/>`
};

export function shellIcon(name: string, className = 'ic'): TemplateResult {
  const content = ICONS[name] ?? ICONS.info;
  return svg`<svg
    class=${className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >${content}</svg>`;
}

export function formatKindForPath(path: string): string {
  const lower = (path || '').toLowerCase();
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'markdown';
  if (
    (lower.includes('openapi') || lower.includes('swagger')) &&
    (lower.endsWith('.yaml') || lower.endsWith('.yml') || lower.endsWith('.json'))
  ) {
    return 'openapi';
  }
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.dbml')) return 'dbml';
  if (lower.endsWith('.mmd') || lower.endsWith('.mermaid')) return 'mermaid';
  if (
    lower.endsWith('.puml') ||
    lower.endsWith('.plantuml') ||
    lower.endsWith('.wsd') ||
    lower.endsWith('.pu') ||
    lower.endsWith('.iuml')
  ) {
    return 'plantuml';
  }
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  return 'file';
}

export function formatIconForPath(path: string, className = 'ic fmt-ico'): TemplateResult {
  const kind = formatKindForPath(path);
  if (kind === 'file') return shellIcon('outline', className);
  return shellIcon(`fmt-${kind}`, className);
}

export function formatColorForPath(path: string): string {
  const kind = formatKindForPath(path);
  if (kind === 'file') return 'var(--text-3, #8a93a0)';
  return `var(--fmt-${kind})`;
}
