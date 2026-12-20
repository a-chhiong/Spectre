/* ═══════════════════════════════════════════════════════════════
   Spectre · Quiet Rails prototype — interactions
   Vanilla JS, no dependencies. All data is static demo content.
   ═══════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const icon = (name, cls = '') => `<svg class="ic${cls ? ` ${cls}` : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  /* ── Format metadata ─────────────────────────────────────── */
  const FORMATS = {
    markdown: { label: 'MARKDOWN', use: 'markdown' },
    swagger: { label: 'OPENAPI', use: 'openapi' },
    yaml: { label: 'YAML', use: 'yaml' },
    dbml: { label: 'DBML', use: 'dbml' },
    mermaid: { label: 'MERMAID', use: 'mermaid' },
    plantuml: { label: 'PLANTUML', use: 'plantuml' },
    html: { label: 'HTML', use: 'html' }
  };
  const fmtIcon = (fmt, cls = '') => {
    const meta = FORMATS[fmt] || FORMATS.markdown;
    return `<svg class="ic fmt-ico ${cls}" style="color:var(--fmt-${meta.use})" aria-hidden="true"><use href="#i-fmt-${meta.use}"/></svg>`;
  };

  /* ── Demo files ──────────────────────────────────────────── */
  const FILES = {
    'markdown/description.md': {
      name: 'description.md',
      path: 'markdown/description.md',
      fmt: 'markdown',
      kind: 'markdown',
      variant: 'description',
      dirty: false,
      caretLine: 3,
      outline: [
        { level: 1, text: 'Spectre API', id: 'md-top' },
        { level: 2, text: 'Overview', id: 'md-overview' },
        { level: 2, text: 'Quick start', id: 'md-quick-start' },
        { level: 3, text: 'Local-first by default', id: 'md-local' }
      ],
      code: [
        '<span class="tok-h"># Spectre API</span>',
        '',
        'A focused example API for exploring multi-file',
        'OpenAPI specifications in Spectre.',
        '',
        '<span class="tok-q">&gt; [!NOTE]</span>',
        '<span class="tok-q">&gt; Everything runs locally. No account required.</span>',
        '',
        '<span class="tok-h">## Overview</span>',
        '',
        '<span class="tok-p">|</span> Endpoint <span class="tok-p">|</span> Method <span class="tok-p">|</span> Summary <span class="tok-p">|</span>',
        '<span class="tok-p">|</span> --- <span class="tok-p">|</span> --- <span class="tok-p">|</span> --- <span class="tok-p">|</span>',
        '<span class="tok-p">|</span> <span class="tok-code">/users</span> <span class="tok-p">|</span> <span class="tok-code">GET</span> <span class="tok-p">|</span> List workspace users <span class="tok-p">|</span>',
        '<span class="tok-p">|</span> <span class="tok-code">/projects</span> <span class="tok-p">|</span> <span class="tok-code">POST</span> <span class="tok-p">|</span> Create a project <span class="tok-p">|</span>',
        '',
        '<span class="tok-h">## Quick start</span>',
        '',
        '<span class="tok-fence">```bash</span>',
        '<span class="tok-cmd">curl</span> http://localhost:4000/users',
        '<span class="tok-fence">```</span>',
        '',
        '<span class="tok-h">### Local-first by default</span>',
        '',
        'In the desktop app, saves go straight to your folder.'
      ]
    },

    'markdown/guide.md': {
      name: 'guide.md',
      path: 'markdown/guide.md',
      fmt: 'markdown',
      kind: 'markdown',
      variant: 'guide',
      dirty: false,
      outline: [
        { level: 1, text: 'Writing guide', id: 'gd-top' },
        { level: 2, text: 'Snippets', id: 'gd-snippets' },
        { level: 2, text: 'Keep files small', id: 'gd-files' }
      ],
      code: [
        '<span class="tok-h"># Writing guide</span>',
        '',
        'Small habits that make long specs easier to maintain.',
        '',
        '<span class="tok-q">&gt; [!TIP]</span>',
        '<span class="tok-q">&gt; Type `::` to insert snippets without leaving the keyboard.</span>',
        '',
        '<span class="tok-h">## Snippets</span>',
        '',
        '<span class="tok-p">-</span> <span class="tok-code">::table</span> inserts a table',
        '<span class="tok-p">-</span> <span class="tok-code">::callout</span> inserts a callout',
        '<span class="tok-p">-</span> <span class="tok-code">::ref</span> inserts an OpenAPI reference',
        '',
        '<span class="tok-h">## Keep files small</span>',
        '',
        'Split large specs into focused files and compose them',
        'with <span class="tok-code">$ref</span> or DBML <span class="tok-code">use</span>.'
      ]
    },

    'openapi/openapi.yaml': {
      name: 'openapi.yaml',
      path: 'openapi/openapi.yaml',
      fmt: 'swagger',
      kind: 'swagger',
      dirty: true,
      outline: [],
      code: [
        '<span class="tok-k">openapi</span><span class="tok-p">:</span> <span class="tok-s">3.1.0</span>',
        '<span class="tok-k">info</span><span class="tok-p">:</span>',
        '  <span class="tok-k">title</span><span class="tok-p">:</span> <span class="tok-s">Spectre API</span>',
        '  <span class="tok-k">version</span><span class="tok-p">:</span> <span class="tok-s">1.0.0</span>',
        '  <span class="tok-k">description</span><span class="tok-p">:</span>',
        '    <span class="tok-ref">$ref: "../markdown/description.md"</span>',
        '<span class="tok-k">servers</span><span class="tok-p">:</span>',
        '  <span class="tok-p">-</span> <span class="tok-k">url</span><span class="tok-p">:</span> <span class="tok-s">https://api.example.com/v1</span>',
        '<span class="tok-k">paths</span><span class="tok-p">:</span>',
        '  <span class="tok-k">/users</span><span class="tok-p">:</span>',
        '    <span class="tok-ref">$ref: "./paths/users.yaml"</span>',
        '  <span class="tok-k">/projects</span><span class="tok-p">:</span>',
        '    <span class="tok-k">get</span><span class="tok-p">:</span>',
        '      <span class="tok-k">summary</span><span class="tok-p">:</span> <span class="tok-s">List projects</span>',
        '    <span class="tok-k">post</span><span class="tok-p">:</span>',
        '      <span class="tok-k">summary</span><span class="tok-p">:</span> <span class="tok-s">Create a project</span>'
      ]
    },

    'openapi/paths/users.yaml': {
      name: 'users.yaml',
      path: 'openapi/paths/users.yaml',
      fmt: 'yaml',
      kind: 'yaml',
      dirty: false,
      nodeCount: 14,
      outline: [],
      code: [
        '<span class="tok-k">paths</span><span class="tok-p">:</span>',
        '  <span class="tok-k">/users</span><span class="tok-p">:</span>',
        '    <span class="tok-k">get</span><span class="tok-p">:</span>',
        '      <span class="tok-k">summary</span><span class="tok-p">:</span> <span class="tok-s">List workspace users</span>',
        '      <span class="tok-k">operationId</span><span class="tok-p">:</span> <span class="tok-s">listUsers</span>',
        '      <span class="tok-k">responses</span><span class="tok-p">:</span>',
        '        <span class="tok-k">"200"</span><span class="tok-p">:</span>',
        '          <span class="tok-k">description</span><span class="tok-p">:</span> <span class="tok-s">OK</span>',
        '          <span class="tok-k">content</span><span class="tok-p">:</span>',
        '            <span class="tok-k">application/json</span><span class="tok-p">:</span>',
        '              <span class="tok-k">schema</span><span class="tok-p">:</span>',
        '                <span class="tok-k">type</span><span class="tok-p">:</span> <span class="tok-s">array</span>',
        '                <span class="tok-k">items</span><span class="tok-p">:</span>',
        '                  <span class="tok-ref">$ref: "#/components/schemas/User"</span>'
      ]
    },

    'dbml/ecommerce.dbml': {
      name: 'ecommerce.dbml',
      path: 'dbml/ecommerce.dbml',
      fmt: 'dbml',
      kind: 'dbml',
      dirty: false,
      outline: [],
      code: [
        '<span class="tok-kw">Project</span> ecommerce {',
        "  database_type: <span class=\"tok-s\">'PostgreSQL'</span>",
        "  Note: <span class=\"tok-s\">'Storefront schema'</span>",
        '}',
        '',
        '<span class="tok-kw">Table</span> users {',
        '  id integer [<span class="tok-ref">pk</span>, increment]',
        '  email varchar [<span class="tok-ref">unique</span>, not null]',
        '  name varchar',
        '  created_at timestamp',
        '}',
        '',
        '<span class="tok-kw">Table</span> projects {',
        '  id integer [<span class="tok-ref">pk</span>, increment]',
        '  owner_id integer',
        '  name varchar [not null]',
        '  archived boolean',
        '}',
        '',
        '<span class="tok-kw">Table</span> api_keys {',
        '  id integer [<span class="tok-ref">pk</span>, increment]',
        '  key_hash varchar [<span class="tok-ref">unique</span>, not null]',
        '  user_id integer',
        '  created_at timestamp',
        '}',
        '',
        '<span class="tok-kw">Ref</span><span class="tok-p">:</span> users.id <span class="tok-p">&lt;</span> projects.owner_id',
        '<span class="tok-kw">Ref</span><span class="tok-p">:</span> users.id <span class="tok-p">&lt;</span> api_keys.user_id'
      ]
    },

    'mermaid/sequence.mmd': {
      name: 'sequence.mmd',
      path: 'mermaid/sequence.mmd',
      fmt: 'mermaid',
      kind: 'mermaid',
      dirty: false,
      outline: [],
      code: [
        '<span class="tok-kw">sequenceDiagram</span>',
        '  <span class="tok-kw">actor</span> Writer',
        '  <span class="tok-kw">participant</span> Editor <span class="tok-kw">as</span> CodeMirror 6',
        '  <span class="tok-kw">participant</span> Preview <span class="tok-kw">as</span> Viewer',
        '  Writer<span class="tok-ref">-&gt;&gt;</span>Editor: Edit description.md',
        '  Editor<span class="tok-ref">-&gt;&gt;</span>Preview: Debounced render',
        '  Preview<span class="tok-ref">--&gt;&gt;</span>Writer: Live update',
        '  <span class="tok-kw">Note over</span> Editor,Preview: Scroll stays in sync'
      ]
    },

    'plantuml/architecture.puml': {
      name: 'architecture.puml',
      path: 'plantuml/architecture.puml',
      fmt: 'plantuml',
      kind: 'plantuml',
      dirty: false,
      outline: [],
      code: [
        '<span class="tok-fence">@startuml</span>',
        '<span class="tok-fence">!theme spectre</span>',
        '<span class="tok-kw">actor</span> Writer',
        '<span class="tok-kw">component</span> <span class="tok-s">"CodeMirror 6"</span> <span class="tok-kw">as</span> Editor',
        '<span class="tok-kw">component</span> <span class="tok-s">"Viewer"</span> <span class="tok-kw">as</span> Preview',
        '<span class="tok-kw">database</span> <span class="tok-s">"Local Folder"</span> <span class="tok-kw">as</span> Disk',
        'Writer <span class="tok-ref">--&gt;</span> Editor : type',
        'Editor <span class="tok-ref">--&gt;</span> Preview : render',
        'Preview <span class="tok-ref">--&gt;</span> Disk : export',
        '<span class="tok-fence">@enduml</span>'
      ]
    }
  };

  const TREE = [
    {
      type: 'folder', key: 'openapi', name: 'openapi', children: [
        { type: 'file', path: 'openapi/openapi.yaml' },
        {
          type: 'folder', key: 'openapi/paths', name: 'paths', children: [
            { type: 'file', path: 'openapi/paths/users.yaml' }
          ]
        }
      ]
    },
    {
      type: 'folder', key: 'markdown', name: 'markdown', children: [
        { type: 'file', path: 'markdown/description.md' },
        { type: 'file', path: 'markdown/guide.md' }
      ]
    },
    { type: 'folder', key: 'dbml', name: 'dbml', children: [{ type: 'file', path: 'dbml/ecommerce.dbml' }] },
    { type: 'folder', key: 'mermaid', name: 'mermaid', children: [{ type: 'file', path: 'mermaid/sequence.mmd' }] },
    { type: 'folder', key: 'plantuml', name: 'plantuml', children: [{ type: 'file', path: 'plantuml/architecture.puml' }] }
  ];

  // Demo project list: intentionally >10 entries so the switcher's many-project
  // behavior (filter, scroll cap, keyboard navigation) is exercised in the prototype.
  const PROJECTS = [
    'Spectre Sample',
    'Payments API',
    'Design System Docs',
    'Auth Service Spec',
    'Inventory & Orders DB',
    'Notifications Gateway',
    'Analytics Pipeline',
    'Billing & Invoices',
    'Mobile SDK Guide',
    'On-call Runbooks',
    'Enterprise Partner Integration Spec',
    'Legacy Migration Notes'
  ];

  const SEARCH_INDEX = [
    { path: 'openapi/openapi.yaml', line: 11, text: '$ref: "./paths/users.yaml"' },
    { path: 'markdown/description.md', line: 13, text: '| `/users` | `GET` | List workspace users |' },
    { path: 'markdown/guide.md', line: 9, text: '- `::table` inserts a table' },
    { path: 'dbml/ecommerce.dbml', line: 30, text: 'Ref: users.id < projects.owner_id' },
    { path: 'mermaid/sequence.mmd', line: 6, text: 'Editor->>Preview: Debounced render' }
  ];

  /* ── Derived stats ───────────────────────────────────────── */
  Object.values(FILES).forEach((file) => {
    const div = document.createElement('div');
    div.innerHTML = file.code.join('\n');
    const text = div.textContent.replace(/\s+/g, ' ').trim();
    file.stats = {
      words: text ? text.split(' ').filter(Boolean).length : 0,
      chars: text.length,
      lines: file.code.length
    };
  });

  /* ── State ───────────────────────────────────────────────── */
  const state = {
    project: 'Spectre Sample',
    locked: false,
    storageMode: 'sandbox',   // prototype-only preview: 'sandbox' (Web) | 'disk' (Tauri)
    explorerView: 'files',
    explorerOpen: true,
    layout: 'split',          // editor/preview arrangement only: 'split' | 'editor' | 'preview'
    explorerW: 236,
    ratio: 0.46,
    tabs: ['markdown/description.md', 'openapi/openapi.yaml', 'dbml/ecommerce.dbml'],
    active: 'markdown/description.md',
    formatPaletteOpen: false,
    formatPinned: false,
    rich: false,
    spellcheck: true,
    scrollSync: true,
    dbmlView: 'erd',
    zoom: 100,
    codeSize: 13,
    lineNumbers: true,
    collapsedFolders: new Set(),
    projectFilter: '',
    revealActiveTab: false,
    searchQuery: '',
    structuredFilter: '',
    structuredCollapsed: false
  };

  /* ── Element cache ───────────────────────────────────────── */
  const els = {
    app: $('#app'),
    appShell: $('#appShell'),
    mobileScrim: $('#mobileScrim'),
    workspace: $('#workspace'),
    explorerPane: $('#explorerPane'),
    editorPane: $('#editorPane'),
    previewPane: $('#previewPane'),
    splitterLeft: $('#splitterLeft'),
    splitterMain: $('#splitterMain'),
    projectBtn: $('.project-btn'),
    projectName: $('#projectName'),
    projectCount: $('#projectCount'),
    projectFilter: $('#projectFilter'),
    projectList: $('#projectList'),
    projectRemoveBtn: $('#projectRemoveBtn'),
    projectOpenBtn: $('#projectOpenBtn'),
    pmConfirm: $('#pmConfirm'),
    pmConfirmTitle: $('#pmConfirmTitle'),
    pmConfirmName: $('#pmConfirmName'),
    pmConfirmCopy: $('#pmConfirmCopy'),
    pmConfirmCancel: $('#pmConfirmCancel'),
    pmConfirmOk: $('#pmConfirmOk'),
    footMode: $('#footMode'),
    railFiles: $('#railFiles'),
    railSearch: $('#railSearch'),
    railOutline: $('#railOutline'),
    themeBtn: $('#themeBtn'),
    lockBtn: $('#lockBtn'),
    filesView: $('#filesView'),
    searchView: $('#searchView'),
    outlineView: $('#outlineView'),
    tree: $('#tree'),
    searchInput: $('#searchInput'),
    searchResults: $('#searchResults'),
    outlineCaption: $('#outlineCaption'),
    outlineList: $('#outlineList'),
    statusFoot: $('#statusFoot'),
    tabs: $('#tabs'),
    statChip: $('#statChip'),
    fmtToggle: $('#fmtToggle'),
    editorBody: $('#editorBody'),
    codeScroll: $('#codeScroll'),
    codeLines: $('#codeLines'),
    editorEmpty: $('#editorEmpty'),
    formatPalette: $('#formatPalette'),
    formatBar: $('#formatBar'),
    previewIcon: $('#previewIcon'),
    previewName: $('#previewName'),
    previewBody: $('#previewBody'),
    copyBtn: $('#copyBtn'),
    stylePop: $('#stylePop'),
    exportPop: $('#exportPop'),
    structFilter: $('#structFilter'),
    nodeCount: $('#nodeCount'),
    toast: $('#toast'),
    wpWords: $('#wpWords'),
    wpChars: $('#wpChars'),
    wpLines: $('#wpLines'),
    prefFont: $('#prefFont'),
    scopePanel: $('#scopePanel'),
    scopeMapBtn: $('#scopeMapBtn'),
    scopeDeviceBtn: $('#scopeDeviceBtn'),
    scopeModeBtn: $('#scopeModeBtn'),
    scopeTagsBtn: $('#scopeTagsBtn'),
    scopeCloseBtn: $('#scopeCloseBtn'),
    scopeGroups: $('#scopeGroups'),
    scopeFoot: $('#scopeFoot'),
    scopeCountE: $('#scopeCountE'),
    scopeCountT: $('#scopeCountT'),
    scopeCountN: $('#scopeCountN')
  };

  const activeFile = () => (state.active ? FILES[state.active] : null);
  const escapeHTML = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /* ── Responsive phone mode ───────────────────────────────── */
  let phoneActive = false;
  let desktopSnapshot = null;
  function detectPhone() {
    return (window.matchMedia && window.matchMedia('(max-width: 720px)').matches) ||
      document.body.classList.contains('phone-preview');
  }
  function isPhoneMode() { return phoneActive; }
  function setPhonePreview(on, sync = true) {
    document.body.classList.toggle('phone-preview', on);
    if (els.scopeDeviceBtn) {
      els.scopeDeviceBtn.textContent = on ? 'Device: Phone' : 'Device: Desktop';
      els.scopeDeviceBtn.setAttribute('aria-pressed', String(on));
    }
    if (sync) syncPhoneMode();
  }
  function syncPhoneMode() {
    const next = detectPhone();
    if (next !== phoneActive) {
      if (next) {
        desktopSnapshot = { layout: state.layout === 'split' ? 'split' : state.layout, explorerOpen: state.explorerOpen };
        state.layout = desktopSnapshot.layout === 'editor' ? 'editor' : 'preview';
        state.explorerOpen = false;
        state.formatPaletteOpen = false;
        state.formatPinned = false;
        closePopovers();
        closeConfirm(false);
      } else if (desktopSnapshot) {
        state.layout = desktopSnapshot.layout;
        state.explorerOpen = desktopSnapshot.explorerOpen;
        desktopSnapshot = null;
      }
      phoneActive = next;
      document.body.classList.toggle('phone-mode', phoneActive);
    }
    renderAll();
  }

  /* ── Toast ───────────────────────────────────────────────── */
  let toastTimer = 0;
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => els.toast.classList.remove('is-visible'), 2100);
  }

  /* ═══════════════════════════════════════════════════════════
     Preview renderers
     ═══════════════════════════════════════════════════════════ */
  function markdownDescriptionHTML() {
    return `
      <article class="doc">
        <h1 id="md-top">Spectre API
          <span class="badge-row"><span class="pill pill-slate">1.0.0</span><span class="pill pill-green">OAS 3.1</span></span>
        </h1>
        <p class="lead">A focused example API for exploring multi-file OpenAPI specifications in Spectre.</p>

        <div class="callout callout-note">
          ${icon('info')}
          <div><div class="callout-title">Note</div><p>Everything runs locally. No account or cloud connection is required.</p></div>
        </div>

        <h2 id="md-overview">Overview</h2>
        <p>Each resource lives in its own file and is composed through <code>$ref</code> at preview time. Edit any fragment and the preview updates in place.</p>

        <div class="table-wrap">
          <table class="md-table">
            <thead><tr><th>Endpoint</th><th>Method</th><th>Summary</th></tr></thead>
            <tbody>
              <tr><td><code>/users</code></td><td><span class="method-tag get">GET</span></td><td>List workspace users</td></tr>
              <tr><td><code>/projects</code></td><td><span class="method-tag post">POST</span></td><td>Create a project</td></tr>
            </tbody>
          </table>
        </div>

        <h2 id="md-quick-start">Quick start</h2>
        <p>Run the bundled mock server, then send your first request:</p>
        <div class="code-block">
          <div class="code-block-head">
            <span>bash</span>
            <button class="code-copy" data-action="copy-code">${icon('copy')} Copy</button>
          </div>
          <pre><code><span class="cb-cmd">curl</span> <span class="cb-flag">-s</span> <span class="cb-url">http://localhost:4000/users</span></code></pre>
        </div>

        <h3 id="md-local">Local-first by default</h3>
        <p>In the desktop app, every save goes straight to the folder you picked. In the browser sandbox, projects persist in <code>IndexedDB</code> and can be exported as a ZIP at any time.</p>
        <div class="callout callout-tip">
          ${icon('bulb')}
          <div><div class="callout-title">Tip</div><p>Type <code>::</code> in the editor to insert snippets without leaving the keyboard.</p></div>
        </div>
      </article>`;
  }

  function markdownGuideHTML() {
    return `
      <article class="doc">
        <h1 id="gd-top">Writing guide</h1>
        <p class="lead">Small habits that make long-form specs easier to maintain.</p>

        <div class="callout callout-tip">
          ${icon('bulb')}
          <div><div class="callout-title">Tip</div><p>Type <code>::</code> inside the editor to insert tables, callouts, Mermaid blocks and OpenAPI references.</p></div>
        </div>

        <h2 id="gd-snippets">Snippets</h2>
        <p>Keep your hands on the keyboard. Snippets expand at the cursor and understand the active file format.</p>
        <ul class="doc-list">
          <li><code>::table</code> inserts a Markdown table</li>
          <li><code>::callout</code> inserts a GitHub-style alert</li>
          <li><code>::mermaid</code> inserts a fenced diagram block</li>
          <li><code>::ref</code> inserts a cross-file OpenAPI reference</li>
        </ul>

        <h2 id="gd-files">Keep files small</h2>
        <p>Split large specifications into focused files and compose them with <code>$ref</code> or DBML <code>use</code>. The preview re-renders as you type, and diagram blocks stay in sync with the surrounding document.</p>
        <div class="table-wrap">
          <table class="md-table">
            <thead><tr><th>Snippet</th><th>What it inserts</th></tr></thead>
            <tbody>
              <tr><td><code>::table</code></td><td>A 3 × 3 Markdown table</td></tr>
              <tr><td><code>::callout</code></td><td>A GitHub-style alert block</td></tr>
              <tr><td><code>::ref</code></td><td>An OpenAPI <code>$ref</code> to a sibling file</td></tr>
            </tbody>
          </table>
        </div>
      </article>`;
  }

  function swaggerHTML() {
    return `
      <div class="swagger">
        <div class="swagger-hero">
          <div class="swagger-title-row">
            <h1>Spectre API</h1>
            <span class="pill pill-slate">1.0.0</span>
            <span class="pill pill-green">OAS 3.1</span>
          </div>
          <p>A focused example API for exploring multi-file OpenAPI specifications in Spectre.</p>
          <div class="server-row">
            <span class="server-label">Base URL</span>
            <code>https://api.example.com/v1</code>
            <button class="mini-btn" data-action="servers">Servers ${icon('chev-down', 'chev')}</button>
          </div>
        </div>

        <div class="endpoint is-open">
          <div class="endpoint-head">
            <span class="method get">GET</span>
            <span class="endpoint-path">/users</span>
            <span class="endpoint-summary">List workspace users</span>
            ${icon('chev-down', 'chev')}
          </div>
          <div class="endpoint-body">
            <p>Returns every user in the current workspace. The operation is resolved from <code>paths/users.yaml</code>.</p>
            <div class="endpoint-sub">Parameters</div>
            <div class="param-row">
              <code>limit <span class="param-required">required</span></code>
              <span class="param-type">integer · query</span>
              <span class="param-desc">Maximum number of users to return. Defaults to 25.</span>
            </div>
            <div class="endpoint-sub">Responses</div>
            <div class="response-row">
              <span class="status-pill">200</span>
              <span>OK · <code>application/json</code></span>
            </div>
          </div>
        </div>

        <div class="endpoint">
          <div class="endpoint-head">
            <span class="method post">POST</span>
            <span class="endpoint-path">/projects</span>
            <span class="endpoint-summary">Create a project</span>
            ${icon('chev-down', 'chev')}
          </div>
          <div class="endpoint-body">
            <p>Creates a new project in the workspace and returns the created record.</p>
            <div class="endpoint-sub">Responses</div>
            <div class="response-row"><span class="status-pill">201</span><span>Created · <code>application/json</code></span></div>
          </div>
        </div>
      </div>`;
  }

  function erdCardHTML(style, title, count, cols) {
    const rows = cols.map(([key, name, type]) => `
      <div class="erd-col">
        <span class="erd-key ${key ? key.toLowerCase() : 'none'}">${key}</span>
        <span class="col-name">${name}</span>
        <span class="col-type">${type}</span>
      </div>`).join('');
    return `
      <div class="erd-card" style="${style}">
        <div class="erd-card-head">${icon('fmt-dbml')}<span>${title}</span><span class="count">${count} cols</span></div>
        ${rows}
      </div>`;
  }

  function dbmlErdHTML() {
    return `
      <div class="erd-wrap">
        <div class="erd-inner">
          <svg class="erd-lines" viewBox="0 0 470 396" aria-hidden="true">
            <path class="erd-link" d="M278 98 C 240 98 228 152 190 152"/>
            <path class="erd-link" d="M278 342 C 226 342 176 304 99 240"/>
            <circle class="erd-port" cx="190" cy="152" r="3.4"/>
            <circle class="erd-port" cx="99" cy="240" r="3.4"/>
          </svg>
          ${erdCardHTML('left:8px;top:108px;width:182px', 'users', 4, [
            ['PK', 'id', 'integer'],
            ['UQ', 'email', 'varchar'],
            ['', 'name', 'varchar'],
            ['', 'created_at', 'timestamp']
          ])}
          ${erdCardHTML('left:278px;top:28px;width:184px', 'projects', 4, [
            ['PK', 'id', 'integer'],
            ['FK', 'owner_id', 'integer'],
            ['', 'name', 'varchar'],
            ['', 'archived', 'boolean']
          ])}
          ${erdCardHTML('left:278px;top:248px;width:184px', 'api_keys', 4, [
            ['PK', 'id', 'integer'],
            ['UQ', 'key_hash', 'varchar'],
            ['FK', 'user_id', 'integer'],
            ['', 'created_at', 'timestamp']
          ])}
        </div>
      </div>`;
  }

  function dbmlDocHTML() {
    const card = (title, count, rows) => `
      <div class="dbml-card">
        <div class="dbml-card-head">${icon('fmt-dbml')}<span>${title}</span><span class="dbml-count">${count} columns</span></div>
        <table>
          <thead><tr><th>Column</th><th>Type</th><th>Key</th><th>Note</th></tr></thead>
          <tbody>
            ${rows.map(([name, type, key, note]) => `
              <tr>
                <td>${name}</td>
                <td>${type}</td>
                <td><span class="dbml-keys">${key ? `<span class="erd-key ${key.toLowerCase()}">${key}</span>` : '—'}</span></td>
                <td>${note || '—'}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
    return `
      <div class="dbml-doc">
        <div class="dbml-hero">
          <div class="dbml-kicker">Project</div>
          <h1>ecommerce</h1>
          <p>Storefront schema · PostgreSQL · 3 tables</p>
        </div>
        ${card('users', 4, [
          ['id', 'integer', 'PK', 'auto-increment'],
          ['email', 'varchar', 'UQ', 'not null'],
          ['name', 'varchar', '', ''],
          ['created_at', 'timestamp', '', '']
        ])}
        ${card('projects', 4, [
          ['id', 'integer', 'PK', 'auto-increment'],
          ['owner_id', 'integer', 'FK', '→ users.id'],
          ['name', 'varchar', '', 'not null'],
          ['archived', 'boolean', '', 'default false']
        ])}
        ${card('api_keys', 4, [
          ['id', 'integer', 'PK', 'auto-increment'],
          ['key_hash', 'varchar', 'UQ', 'not null'],
          ['user_id', 'integer', 'FK', '→ users.id'],
          ['created_at', 'timestamp', '', '']
        ])}
      </div>`;
  }

  function mermaidHTML() {
    return `
      <div class="diagram-stage">
        <svg width="580" height="310" viewBox="0 0 580 310" role="img" aria-label="Mermaid sequence diagram">
          <defs>
            <marker id="seqArrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 10 5 0 10z" fill="var(--text-2)"/>
            </marker>
            <marker id="seqArrowAccent" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 10 5 0 10z" fill="var(--accent)"/>
            </marker>
          </defs>
          <line class="seq-life" x1="88" y1="46" x2="88" y2="290"/>
          <line class="seq-life" x1="290" y1="46" x2="290" y2="290"/>
          <line class="seq-life" x1="492" y1="46" x2="492" y2="290"/>

          <rect class="seq-box" x="20" y="8" width="136" height="38" rx="9"/>
          <text class="seq-title" x="88" y="25">Writer</text>
          <text class="seq-sub" x="88" y="38">actor</text>

          <rect class="seq-box is-accent" x="222" y="8" width="136" height="38" rx="9"/>
          <text class="seq-title" x="290" y="25">CodeMirror 6</text>
          <text class="seq-sub" x="290" y="38">editor</text>

          <rect class="seq-box is-accent" x="424" y="8" width="136" height="38" rx="9"/>
          <text class="seq-title" x="492" y="25">Viewer</text>
          <text class="seq-sub" x="492" y="38">live preview</text>

          <line class="seq-arrow" x1="88" y1="86" x2="282" y2="86"/>
          <text class="seq-msg" x="185" y="77">Edit description.md</text>

          <line class="seq-arrow is-accent" x1="290" y1="126" x2="484" y2="126"/>
          <text class="seq-msg" x="387" y="117">Debounced render</text>

          <line class="seq-arrow is-accent is-dashed" x1="492" y1="166" x2="96" y2="166"/>
          <text class="seq-msg" x="290" y="157">Live update</text>

          <rect class="seq-note" x="170" y="198" width="240" height="50" rx="10"/>
          <text class="seq-note-title" x="290" y="218">Scroll stays in sync</text>
          <text class="seq-note-sub" x="290" y="234">Editor ↔ Preview · 80 ms settle</text>
        </svg>
        <div class="diagram-caption">sequence.mmd · rendered by Mermaid</div>
      </div>`;
  }

  function plantumlHTML() {
    return `
      <div class="diagram-stage">
        <svg width="560" height="270" viewBox="0 0 560 270" role="img" aria-label="PlantUML component diagram">
          <defs>
            <marker id="puArrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 10 5 0 10z" fill="var(--text-2)"/>
            </marker>
            <marker id="puArrowAccent" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0 0 10 5 0 10z" fill="var(--accent)"/>
            </marker>
          </defs>

          <g class="pu-actor">
            <circle cx="54" cy="112" r="10"/>
            <path d="M54 122v28M36 134h36M54 150l-14 24M54 150l14 24"/>
          </g>
          <text class="pu-msg" x="54" y="198" text-anchor="middle" style="font-weight:650">Writer</text>

          <rect class="pu-box is-accent" x="148" y="110" width="148" height="50" rx="10"/>
          <text class="pu-title" x="222" y="130">CodeMirror 6</text>
          <text class="pu-sub" x="222" y="146">editor</text>

          <rect class="pu-box" x="372" y="44" width="148" height="50" rx="10"/>
          <text class="pu-title" x="446" y="64">Viewer</text>
          <text class="pu-sub" x="446" y="80">live preview</text>

          <rect class="pu-box" x="372" y="184" width="148" height="50" rx="10"/>
          <text class="pu-title" x="446" y="204">Local Folder</text>
          <text class="pu-sub" x="446" y="220">Tauri disk</text>

          <path class="pu-arrow" d="M72 136 C 102 136 118 135 144 135"/>
          <text class="pu-msg" x="106" y="126" text-anchor="middle">type</text>

          <path class="pu-arrow is-accent" d="M296 135 C 332 135 340 69 368 69"/>
          <text class="pu-msg" x="334" y="92" text-anchor="middle">render</text>

          <line class="pu-arrow" x1="446" y1="98" x2="446" y2="180"/>
          <text class="pu-msg" x="455" y="144">export</text>
        </svg>
        <div class="diagram-caption">architecture.puml · offline PlantUML</div>
      </div>`;
  }

  function structuredHTML() {
    const rows = [
      [0, 'paths', null, true],
      [1, '/users', null, true],
      [2, 'get', null, true],
      [3, 'summary', '"List workspace users"', false],
      [3, 'operationId', '"listUsers"', false],
      [3, 'responses', null, true],
      [4, '"200"', null, true],
      [5, 'description', '"OK"', false],
      [5, 'content', null, true],
      [6, 'application/json', null, true],
      [7, 'schema', null, true],
      [8, 'type', '"array"', false],
      [8, 'items', null, true],
      [9, '$ref', '"#/components/schemas/User"', false]
    ];
    const lines = rows.map(([depth, key, value, branch]) => {
      if (branch) {
        return `<div class="struct-line" data-depth="${depth}"><span class="struct-caret">${icon('chev-down')}</span><span class="struct-key">${escapeHTML(key)}</span><span class="struct-punc">:</span></div>`;
      }
      return `<div class="struct-line" data-depth="${depth}"><span class="struct-caret is-leaf"></span><span class="struct-key">${escapeHTML(key)}</span><span class="struct-punc">:</span> <span class="struct-str">${escapeHTML(value)}</span></div>`;
    }).join('');
    return `<div class="structured" id="structured">${lines}</div>`;
  }

  /* ═══════════════════════════════════════════════════════════
     Style / export popovers
     ═══════════════════════════════════════════════════════════ */
  function stylePopoverHTML(file) {
    if (!file) return '';
    const kind = file.kind;
    const isMd = kind === 'markdown';
    const showDiagram = isMd || kind === 'mermaid' || kind === 'plantuml' || kind === 'dbml';
    const showTable = isMd;
    const swatches = [
      ['#0ea5b4', 'Teal'], ['#3b82f6', 'Blue'], ['#8b5cf6', 'Violet'],
      ['#22c55e', 'Green'], ['#f59e0b', 'Amber'], ['#f43f5e', 'Rose']
    ].map(([color, name], i) => `<button class="swatch ${i === 0 ? 'is-active' : ''}" style="--sw:${color}" data-swatch="${name}" title="${name} tint" aria-label="${name} tint"></button>`).join('');

    let html = `
      <div class="style-title">Preview style</div>
      <div class="style-row"><span>Tint color</span><div class="swatches">${swatches}</div></div>`;
    if (showTable) {
      html += `
        <div class="style-divider"></div>
        <label class="style-row"><span>Table style</span>
          <select data-style-select="table"><option>Unified</option><option>GitHub</option><option>Striped</option><option>Bordered</option><option>Minimal</option></select>
        </label>`;
    }
    if (showDiagram) {
      if (showTable) {
        html += `<label class="style-row"><span>Diagram fit</span>
          <select data-style-select="fit"><option>Fit</option><option>Actual</option><option>Stretch</option></select>
        </label>`;
      }
      html += `<label class="style-row"><span>Diagram theme</span>
        <select data-style-select="theme"><option>Spectre (auto)</option><option>Neutral</option><option>Forest</option><option>Dark</option></select>
      </label>`;
    }
    if (!showTable && !showDiagram) {
      html += `<div class="style-divider"></div>
        <label class="style-row"><span>Syntax theme</span>
          <select data-style-select="syntax"><option>GitHub</option><option>Spectre</option></select>
        </label>`;
    }
    return html;
  }

  function exportMenuHTML(file) {
    if (!file) return '';
    const kind = file.kind;
    let items;
    if (kind === 'mermaid' || kind === 'plantuml') {
      items = ['Export SVG', 'Export PNG', 'Export PDF'];
    } else if (kind === 'dbml') {
      items = state.dbmlView === 'erd'
        ? ['Export SVG', 'Export PNG', 'Export PDF']
        : ['Export HTML (offline)', 'Export PDF', 'Export PDF (cover page)'];
    } else if (kind === 'html') {
      items = ['Export HTML', 'Export PDF', 'Export PDF (cover page)'];
    } else if (kind === 'yaml') {
      items = ['Export HTML (offline)', 'Export PDF', 'Export PDF (cover page)'];
    } else {
      items = ['Export HTML (offline)', 'Export HTML (CDN hosted)', 'Export PDF', 'Export PDF (cover page)'];
    }
    const iconFor = (label) => {
      if (label.includes('HTML')) return 'fmt-html';
      if (label.includes('SVG')) return 'fmt-mermaid';
      if (label.includes('PNG')) return 'image';
      return 'outline';
    };
    return `
      <div class="menu-label">Export preview</div>
      ${items.map((label) => `<button class="menu-item" data-export="${label}">${icon(iconFor(label))}<span>${label}</span></button>`).join('')}`;
  }

  function copyLabel(file) {
    if (!file) return 'Copy preview';
    if (file.kind === 'yaml' || file.kind === 'swagger') return 'Copy formatted document';
    if (file.kind === 'dbml') return 'Copy preview as Markdown';
    if (file.kind === 'mermaid' || file.kind === 'plantuml') return 'Copy diagram source';
    return 'Copy preview as rich text';
  }

  /* ═══════════════════════════════════════════════════════════
     Renderers
     ═══════════════════════════════════════════════════════════ */
  function updateTabsOverflow() {
    if (!els.tabs) return;
    const max = els.tabs.scrollWidth - els.tabs.clientWidth;
    const left = max > 1 && els.tabs.scrollLeft > 1;
    const right = max > 1 && els.tabs.scrollLeft < max - 1;
    els.tabs.classList.toggle('is-overflow-left', left);
    els.tabs.classList.toggle('is-overflow-right', right);
  }

  function scrollActiveTabIntoView(smooth = true) {
    if (!els.tabs) return;
    const active = $('.tab.is-active', els.tabs);
    if (!active) { updateTabsOverflow(); return; }
    const tabRect = active.getBoundingClientRect();
    const viewRect = els.tabs.getBoundingClientRect();
    const pad = 8;
    let next = els.tabs.scrollLeft;
    if (tabRect.left < viewRect.left + pad) next = els.tabs.scrollLeft + (tabRect.left - viewRect.left) - pad;
    else if (tabRect.right > viewRect.right - pad) next = els.tabs.scrollLeft + (tabRect.right - viewRect.right) + pad;
    next = clamp(next, 0, Math.max(0, els.tabs.scrollWidth - els.tabs.clientWidth));
    if (Math.abs(next - els.tabs.scrollLeft) > 1) {
      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      els.tabs.scrollTo({ left: next, behavior: smooth && !reduceMotion ? 'smooth' : 'auto' });
      requestAnimationFrame(updateTabsOverflow);
    } else {
      updateTabsOverflow();
    }
  }

  function renderTabs() {
    const previousScroll = els.tabs.scrollLeft;
    if (!state.tabs.length) {
      els.tabs.innerHTML = '<div class="tabs-empty">No open files</div>';
      state.revealActiveTab = false;
      els.tabs.scrollLeft = 0;
      updateTabsOverflow();
      return;
    }
    els.tabs.innerHTML = state.tabs.map((path) => {
      const file = FILES[path];
      const isActive = path === state.active;
      return `
        <div class="tab ${isActive ? 'is-active' : ''}" role="tab" tabindex="0" aria-selected="${isActive}" data-tab="${path}" title="${path}">
          ${fmtIcon(file.fmt)}
          <span class="tab-name">${file.name}</span>
          ${file.dirty ? '<span class="dirty-dot" title="Unsaved changes"></span>' : ''}
          <button class="tab-close" data-close="${path}" aria-label="Close ${file.name}" title="Close">${icon('close')}</button>
        </div>`;
    }).join('');
    els.tabs.scrollLeft = previousScroll;
    updateTabsOverflow();
    if (state.revealActiveTab) {
      state.revealActiveTab = false;
      requestAnimationFrame(() => scrollActiveTabIntoView(true));
    }
  }

  function treeHTML(nodes, depth = 0) {
    return nodes.map((node) => {
      if (node.type === 'folder') {
        const collapsed = state.collapsedFolders.has(node.key);
        return `
          <button class="tree-folder tree-row" data-folder="${node.key}" aria-expanded="${!collapsed}" style="--depth:${depth}">
            ${icon('chev-down', 'chev')}
            ${icon('folder', 'folder-ic')}
            <span class="file-label">${node.name}</span>
          </button>
          ${collapsed ? '' : treeHTML(node.children, depth + 1)}`;
      }
      const file = FILES[node.path];
      const isActive = node.path === state.active;
      return `
        <button class="tree-file tree-row ${isActive ? 'is-active' : ''}" data-file="${node.path}" style="--depth:${depth}" title="${node.path}">
          ${fmtIcon(file.fmt)}
          <span class="file-label">${file.name}</span>
          ${file.dirty ? '<span class="dirty-dot" title="Unsaved changes"></span>' : ''}
        </button>`;
    }).join('');
  }

  function renderTree() {
    els.tree.innerHTML = treeHTML(TREE, 0);
  }

  function renderSearch() {
    const q = state.searchQuery.trim();
    const ql = q.toLowerCase();
    const matches = SEARCH_INDEX.filter((item) => !ql || item.path.toLowerCase().includes(ql) || item.text.toLowerCase().includes(ql));
    const meta = `<div class="search-meta">${matches.length} ${matches.length === 1 ? 'result' : 'results'} in ${escapeHTML(state.project)}</div>`;
    if (!matches.length) {
      els.searchResults.innerHTML = `${meta}<div class="search-empty">No matches for “${escapeHTML(q)}”</div>`;
      return;
    }
    const rx = q ? new RegExp(`(${escapeRegExp(q)})`, 'ig') : null;
    els.searchResults.innerHTML = meta + matches.map((item) => {
      const file = FILES[item.path];
      const snippet = escapeHTML(item.text).replace(rx || /$^/, '<mark>$1</mark>');
      return `
        <button class="search-result" data-file="${item.path}">
          <span class="search-result-head">${fmtIcon(file.fmt)}<span>${file.name}:${item.line}</span><span class="sr-path">${item.path}</span></span>
          <span class="search-result-snippet">${snippet}</span>
        </button>`;
    }).join('');
  }

  function renderOutline() {
    const file = activeFile();
    els.outlineCaption.textContent = file ? `Outline · ${file.name}` : 'Outline';
    if (!file) {
      els.outlineList.innerHTML = '<div class="outline-empty">Open a file to see its document outline.</div>';
      return;
    }
    if (!file.outline || !file.outline.length) {
      els.outlineList.innerHTML = '<div class="outline-empty">No headings in this file. Outline is available for Markdown documents.</div>';
      return;
    }
    els.outlineList.innerHTML = file.outline.map((entry, i) => `
      <button class="outline-item ${i === 0 ? 'is-active' : ''}" data-outline-target="${entry.id}" data-level="${entry.level}" style="--lvl:${entry.level}">
        <span class="ol-hash">H${entry.level}</span><span>${entry.text}</span>
      </button>`).join('');
  }

  function renderExplorerView() {
    els.filesView.hidden = state.explorerView !== 'files';
    els.searchView.hidden = state.explorerView !== 'search';
    els.outlineView.hidden = state.explorerView !== 'outline';

    const showFileCrud = state.explorerView === 'files' && !state.locked;
    $$('[data-files-only]').forEach((btn) => { btn.hidden = !showFileCrud; });

    els.lockBtn.innerHTML = icon(state.locked ? 'lock' : 'unlock');
    els.lockBtn.title = state.locked ? 'View only — click to unlock editing' : 'Editing enabled — click to lock';
    els.lockBtn.setAttribute('aria-label', state.locked ? 'Unlock editing' : 'Lock project');

    const filesActive = state.explorerOpen && state.explorerView === 'files';
    const searchActive = state.explorerOpen && state.explorerView === 'search';
    const outlineActive = state.explorerOpen && state.explorerView === 'outline';
    els.railFiles.classList.toggle('is-active', filesActive);
    els.railSearch.classList.toggle('is-active', searchActive);
    els.railOutline.classList.toggle('is-active', outlineActive);
    els.railFiles.setAttribute('aria-pressed', String(filesActive));
    els.railSearch.setAttribute('aria-pressed', String(searchActive));
    els.railOutline.setAttribute('aria-pressed', String(outlineActive));
  }

  function formatControlsHTML(isMarkdown, includePin) {
    if (!isMarkdown) {
      return {
        row1: `
          <button class="fp-btn" data-cmd="Format document" title="Format document · ⇧⌥F">${icon('outline')}<span>Format document</span></button>
          <span class="fp-sep"></span>
          <button class="fp-btn" data-cmd="Insert snippet" title="Insert from :: snippets">${icon('plus')}<span>Insert snippet</span></button>
          <span class="fp-spacer"></span>
          <span class="fp-hint">Formatting tools adapt to the active file</span>`,
        row2: ''
      };
    }

    const b = (cmd, label, title) => `<button class="fp-btn" data-cmd="${cmd}" title="${title}">${label}</button>`;
    const row1 = [
      `<button class="fp-btn" data-cmd="Heading" title="Heading level"><span>H1</span>${icon('chev-down', 'chev')}</button>`,
      '<span class="fp-sep"></span>',
      b('Bold', '<b>B</b>', 'Bold · ⌘B'),
      b('Italic', '<i>I</i>', 'Italic · ⌘I'),
      b('Strikethrough', '<s>S</s>', 'Strikethrough'),
      b('Inline code', icon('inline-code'), 'Inline code'),
      b('Link', icon('link'), 'Link · ⌘K'),
      '<span class="fp-sep"></span>',
      b('Bullet list', icon('bullet'), 'Bullet list'),
      b('Numbered list', icon('numbered'), 'Numbered list'),
      b('Task list', icon('task'), 'Task list'),
      b('Quote', '&ldquo;', 'Blockquote'),
      b('Code block', icon('inline-code'), 'Code block'),
      b('Callout', icon('callout'), 'Callout')
    ].join('');
    const row2 = [
      `<button class="fp-btn" data-cmd="Table" title="Table actions">${icon('table')}<span>Table</span>${icon('chev-down', 'chev')}</button>`,
      b('Image', icon('image'), 'Insert image'),
      `<button class="fp-btn" data-cmd="Insert" title="Insert snippet"><span>Insert</span>${icon('chev-down', 'chev')}</button>`,
      b('TOC', `${icon('toc')}<span>TOC</span>`, 'Insert table of contents'),
      b('Horizontal rule', icon('hr'), 'Horizontal rule'),
      '<span class="fp-sep"></span>',
      `<button class="fp-btn ${state.rich ? 'is-on' : ''}" data-cmd="Rich" title="Toggle hybrid rich Markdown editing" aria-pressed="${state.rich}">Rich</button>`,
      `<button class="fp-btn" data-cmd="Format document" title="Format document · ⇧⌥F">${icon('outline')}<span>Format</span></button>`,
      ...(includePin ? [
        '<span class="fp-spacer"></span>',
        '<span class="fp-hint">:: snippets</span>',
        `<button class="fp-btn" data-action="pin-format" title="Pin bar above editor" aria-label="Pin formatting bar">${icon('pin')}</button>`
      ] : [])
    ].join('');
    return { row1, row2 };
  }

  function formatPaletteHTML(file) {
    const md = !!file && file.fmt === 'markdown';
    const { row1, row2 } = formatControlsHTML(md, true);
    return `<div class="fp-row">${row1}</div>${row2 ? `<div class="fp-row">${row2}</div>` : ''}`;
  }

  function formatBarHTML(file) {
    const md = !!file && file.fmt === 'markdown';
    const { row1, row2 } = formatControlsHTML(md, false);
    return `<div class="fp-row">${row1}${row2 ? `<span class="fp-sep"></span>${row2}` : ''}</div>
      <span class="fp-sep"></span>
      <button class="fp-btn" data-action="unpin-format" title="Unpin formatting bar" aria-label="Unpin formatting bar">${icon('pin')}<span>Unpin</span></button>`;
  }

  function renderFormatState() {
    const file = activeFile();
    if (!file || state.locked) {
      state.formatPaletteOpen = false;
      state.formatPinned = false;
    }
    const paletteOpen = state.formatPaletteOpen && !state.formatPinned;
    const pinned = state.formatPinned;

    els.fmtToggle.disabled = !file || state.locked;
    els.fmtToggle.classList.toggle('is-active', paletteOpen || pinned);
    els.fmtToggle.setAttribute('aria-expanded', String(paletteOpen));
    els.fmtToggle.setAttribute('aria-pressed', String(pinned));
    els.fmtToggle.title = pinned
      ? 'Formatting bar pinned — click to unpin'
      : paletteOpen
        ? 'Formatting palette open — Esc to close'
        : 'Formatting palette';
    els.fmtToggle.setAttribute('aria-label', pinned ? 'Unpin formatting bar' : 'Formatting palette');

    els.formatPalette.hidden = !paletteOpen || pinned;
    els.formatBar.hidden = !pinned;
    els.formatPalette.innerHTML = paletteOpen && !pinned ? formatPaletteHTML(file) : '';
    els.formatBar.innerHTML = pinned ? formatBarHTML(file) : '';
  }

  function renderEditor() {
    const file = activeFile();
    els.editorBody.style.setProperty('--code-size', `${state.codeSize}px`);
    els.editorBody.classList.toggle('no-lines', !state.lineNumbers);

    if (!file) {
      els.codeScroll.hidden = true;
      els.editorEmpty.hidden = false;
      renderFormatState();
      return;
    }
    els.codeScroll.hidden = false;
    els.editorEmpty.hidden = true;

    els.codeLines.innerHTML = file.code.map((line, index) => {
      const isCurrent = index === file.caretLine;
      return `<div class="code-line ${isCurrent ? 'is-current' : ''}"><span class="ln">${index + 1}</span><span class="lc">${line}${isCurrent ? '<span class="caret"></span>' : ''}</span></div>`;
    }).join('');
    renderFormatState();
  }

  function applyStructuredFilter() {
    const box = document.getElementById('structured');
    if (!box) return;
    const q = state.structuredFilter.trim().toLowerCase();
    box.classList.toggle('is-collapsed', state.structuredCollapsed && !q);
    box.querySelectorAll('.struct-line').forEach((line) => {
      line.hidden = Boolean(q) && !line.textContent.toLowerCase().includes(q);
    });
  }

  function renderPreview() {
    const file = activeFile();
    const body = els.previewBody;

    if (!file) {
      els.previewIcon.innerHTML = '';
      els.previewIcon.removeAttribute('title');
      els.previewIcon.setAttribute('aria-label', 'Document format');
      els.previewName.textContent = 'Preview';
      $$('.pv-group', els.previewPane).forEach((g) => { g.hidden = true; });
      els.copyBtn.disabled = true;
      els.stylePop.innerHTML = '';
      els.exportPop.innerHTML = '';
      body.className = 'preview-body';
      body.style.removeProperty('--zoom-scale');
      body.innerHTML = `<div class="preview-empty"><strong>Nothing to preview</strong><span>Open a file to render its preview here.</span></div>`;
      renderOutline();
      return;
    }

    els.copyBtn.disabled = false;
    const meta = FORMATS[file.fmt];
    els.previewIcon.innerHTML = fmtIcon(file.fmt);
    els.previewIcon.title = meta.label;
    els.previewIcon.setAttribute('aria-label', `Document format: ${meta.label}`);
    els.previewName.textContent = file.name;

    const groups = new Set();
    if (file.kind === 'yaml' || file.kind === 'json') groups.add('structured');
    if (file.kind === 'dbml') groups.add('dbml');
    if (file.kind === 'mermaid' || file.kind === 'plantuml') groups.add('diagram');
    $$('.pv-group', els.previewPane).forEach((g) => { g.hidden = !groups.has(g.dataset.group); });

    if (groups.has('structured')) {
      els.nodeCount.textContent = `${file.nodeCount || 14} nodes`;
      els.structFilter.value = state.structuredFilter;
    }
    $$('[data-dbml]', els.previewPane).forEach((b) => {
      const on = b.dataset.dbml === state.dbmlView;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    $$('.zoom-label', els.previewPane).forEach((el) => { el.textContent = `${Math.round(state.zoom)}%`; });

    const label = copyLabel(file);
    els.copyBtn.title = label;
    els.copyBtn.setAttribute('aria-label', label);
    els.stylePop.innerHTML = stylePopoverHTML(file);
    els.exportPop.innerHTML = exportMenuHTML(file);

    let html = '';
    let extraClass = '';
    switch (file.kind) {
      case 'markdown':
        html = file.variant === 'guide' ? markdownGuideHTML() : markdownDescriptionHTML();
        break;
      case 'swagger':
        html = swaggerHTML();
        break;
      case 'yaml':
        html = structuredHTML();
        break;
      case 'dbml':
        html = state.dbmlView === 'erd' ? dbmlErdHTML() : dbmlDocHTML();
        extraClass = ` is-${state.dbmlView}`;
        break;
      case 'mermaid':
        html = mermaidHTML();
        break;
      case 'plantuml':
        html = plantumlHTML();
        break;
      default:
        html = `<div class="preview-empty"><strong>No preview available</strong></div>`;
    }

    body.className = `preview-body kind-${file.kind}${extraClass}`;
    body.style.setProperty('--zoom-scale', String(state.zoom / 100));
    body.innerHTML = html;
    body.scrollTop = 0;

    if (groups.has('structured')) applyStructuredFilter();
    renderOutline();
  }

  function syncPreferenceControls() {
    $$('[data-toggle]').forEach((btn) => {
      const key = btn.dataset.toggle;
      let on = true;
      if (key === 'line-numbers') on = state.lineNumbers;
      else if (key === 'hybrid') on = state.rich;
      else if (key === 'spellcheck') on = state.spellcheck;
      else if (key === 'scroll-sync') on = state.scrollSync;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-checked', String(on));
    });
  }

  function renderWriting() {
    const file = activeFile();
    const stats = file ? file.stats : { words: 0, chars: 0, lines: 0 };
    els.statChip.textContent = `${stats.words} words`;
    els.statChip.disabled = !file;
    els.wpWords.textContent = stats.words;
    els.wpChars.textContent = stats.chars;
    els.wpLines.textContent = stats.lines;
    els.prefFont.textContent = `${state.codeSize}px`;
    els.editorBody.style.setProperty('--code-size', `${state.codeSize}px`);
    syncPreferenceControls();
  }

  function renderStatus() {
    const file = activeFile();
    const dirty = Boolean(file && file.dirty);
    const disk = state.storageMode === 'disk';
    const savedText = dirty ? 'Unsaved · ⌘S' : disk ? 'Saved to disk' : 'Saved in browser';
    $$('.js-status-dot').forEach((dot) => dot.classList.toggle('is-dirty', dirty));
    $$('.js-status-detail').forEach((el) => {
      el.textContent = savedText;
      el.classList.toggle('is-dirty', dirty);
    });
  }

  function applyStorageModeUI() {
    const disk = state.storageMode === 'disk';
    if (els.footMode) els.footMode.textContent = disk ? 'Disk' : 'Sandbox';
    if (els.projectOpenBtn) {
      const openLabel = disk ? 'Open folder' : 'Load folder';
      els.projectOpenBtn.dataset.tip = `${openLabel}…`;
      els.projectOpenBtn.setAttribute('aria-label', openLabel);
    }

    if (els.scopeModeBtn) {
      els.scopeModeBtn.textContent = disk ? 'Mode: Tauri' : 'Mode: Sandbox';
      els.scopeModeBtn.setAttribute('aria-pressed', String(disk));
      els.scopeModeBtn.title = disk
        ? 'Previewing Tauri disk mode — Close folder never deletes files on disk'
        : 'Previewing Web Sandbox mode — Delete project clears IndexedDB data';
    }
    if (els.pmConfirm && !els.pmConfirm.hidden) closeConfirm();
    if (els.projectRemoveBtn) {
      els.projectRemoveBtn.classList.toggle('project-danger', !disk);
      const use = els.projectRemoveBtn.querySelector('use');
      if (use) use.setAttribute('href', disk ? '#i-folder-close' : '#i-trash');
      els.projectRemoveBtn.dataset.tip = disk
        ? 'Close folder — files on disk stay untouched'
        : 'Delete project… — clears data in this browser sandbox';
      els.projectRemoveBtn.setAttribute('aria-label', disk ? 'Close folder' : 'Delete project');
    }
    renderStatus();
  }

  function visibility() {
    const layout = isPhoneMode() && state.layout === 'split' ? 'preview' : state.layout;
    return {
      explorer: state.explorerOpen,
      editor: layout !== 'preview',
      preview: layout !== 'editor'
    };
  }

  function applyGridOnly() {
    if (isPhoneMode()) {
      els.workspace.style.gridTemplateColumns = 'minmax(0, 1fr)';
      return;
    }
    const vis = visibility();
    const columns = [];
    if (vis.explorer) columns.push(`${Math.round(state.explorerW)}px`);
    if (vis.editor && vis.preview) {
      columns.push(`minmax(0, ${state.ratio.toFixed(4)}fr)`);
      columns.push(`minmax(0, ${(1 - state.ratio).toFixed(4)}fr)`);
    } else if (vis.editor || vis.preview) {
      columns.push('minmax(0, 1fr)');
    }
    if (!columns.length) columns.push('minmax(0, 1fr)');
    els.workspace.style.gridTemplateColumns = columns.join(' 1px ');
  }

  function applyLayout() {
    const phone = isPhoneMode();
    const layout = phone && state.layout === 'split' ? 'preview' : state.layout;
    const vis = visibility();
    els.app.dataset.mode = layout;
    els.explorerPane.hidden = !vis.explorer;
    els.editorPane.hidden = !vis.editor;
    els.previewPane.hidden = !vis.preview;
    els.splitterLeft.hidden = phone ? true : !(vis.explorer && (vis.editor || vis.preview));
    els.splitterMain.hidden = phone ? true : !(vis.editor && vis.preview);
    if (els.mobileScrim) els.mobileScrim.hidden = !(phone && vis.explorer);

    // The rail's three-segment switch describes only Editor/Preview arrangement.
    // Explorer is independent, so closing it never changes the active segment.
    $$('.view-seg').forEach((seg) => {
      const on = seg.dataset.layout === layout;
      seg.classList.toggle('is-active', on);
      seg.setAttribute('aria-pressed', String(on));
    });

    applyGridOnly();
    renderExplorerView();
  }

  function renderAll() {
    els.projectName.textContent = state.project;
    els.projectName.title = state.project;
    if (els.projectBtn) els.projectBtn.title = `Project actions · ${state.project}`;
    renderTabs();
    renderTree();
    renderSearch();
    renderExplorerView();
    renderEditor();
    renderPreview();
    renderWriting();
    applyStorageModeUI();
    applyLayout();
  }

  /* ═══════════════════════════════════════════════════════════
     Actions
     ═══════════════════════════════════════════════════════════ */
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    els.themeBtn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
    const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    els.themeBtn.title = label;
    els.themeBtn.setAttribute('aria-label', label);
  }

  function closePopovers() {
    $$('.popover').forEach((panel) => { panel.hidden = true; });
    $$('[data-pop]').forEach((btn) => btn.setAttribute('aria-expanded', 'false'));
  }

  function togglePopover(btn) {
    const wrap = btn.closest('.menu-wrap');
    const panel = wrap ? wrap.querySelector(':scope > .popover') : null;
    if (!panel) return;
    const wasOpen = !panel.hidden;
    closePopovers();
    if (state.formatPaletteOpen) {
      state.formatPaletteOpen = false;
      renderFormatState();
    }
    if (!wasOpen) {
      panel.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      if (panel.dataset.panel === 'project') {
        state.projectFilter = '';
        if (els.projectFilter) els.projectFilter.value = '';
        renderProjectList();
        requestAnimationFrame(() => {
          const selected = els.projectList ? $('.project-item.is-selected', els.projectList) : null;
          if (selected) selected.scrollIntoView({ block: 'nearest' });
          if (els.projectFilter) els.projectFilter.focus({ preventScroll: true });
        });
      }
    }
  }

  function selectFile(path) {
    if (!FILES[path]) return;
    if (!state.tabs.includes(path)) state.tabs.push(path);
    const changed = state.active !== path;
    state.active = path;
    state.revealActiveTab = true;
    if (changed) {
      state.zoom = 100;
      state.structuredFilter = '';
      state.structuredCollapsed = false;
    }
    state.formatPaletteOpen = false;
    if (isPhoneMode()) state.explorerOpen = false;
    closePopovers();
    renderAll();
    els.codeScroll.scrollTop = 0;
  }

  function closeTab(path) {
    const index = state.tabs.indexOf(path);
    if (index < 0) return;
    state.tabs.splice(index, 1);
    state.revealActiveTab = true;
    if (state.active === path) {
      state.active = state.tabs[Math.min(index, state.tabs.length - 1)] || null;
      state.zoom = 100;
      state.structuredFilter = '';
      state.structuredCollapsed = false;
      state.formatPaletteOpen = false;
    }
    closePopovers();
    renderAll();
  }

  function setLayout(layout) {
    if (!['split', 'editor', 'preview'].includes(layout)) return;
    if (isPhoneMode() && layout === 'split') layout = 'preview';
    state.layout = layout;
    if (layout === 'editor') state.formatPaletteOpen = false;
    applyLayout();
    renderFormatState();
  }

  function toggleExplorer(view) {
    if (state.explorerOpen && state.explorerView === view) {
      state.explorerOpen = false;
    } else {
      state.explorerOpen = true;
      state.explorerView = view;
    }
    applyLayout();
    renderExplorerView();
    if (view === 'search' && state.explorerOpen) {
      requestAnimationFrame(() => els.searchInput.focus());
    }
  }

  function saveActive() {
    const file = activeFile();
    if (!file) { toast('Nothing to save'); return; }
    if (!file.dirty) { toast('All changes are already saved'); return; }
    file.dirty = false;
    renderAll();
    toast(`Saved ${file.name} to Sandbox`);
  }

  function renderProjectList() {
    if (!els.projectList) return;
    const query = state.projectFilter.trim();
    const needle = query.toLowerCase();
    const visible = needle ? PROJECTS.filter((name) => name.toLowerCase().includes(needle)) : PROJECTS;
    if (els.projectCount) {
      els.projectCount.textContent = query ? `${visible.length} of ${PROJECTS.length}` : String(PROJECTS.length);
    }
    if (!visible.length) {
      els.projectList.innerHTML = `<div class="project-empty">No projects match <strong>${escapeHTML(query)}</strong></div>`;
      return;
    }
    els.projectList.innerHTML = visible.map((name) => {
      const selected = name === state.project;
      return `<button class="pop-item project-item${selected ? ' is-selected' : ''}" data-project="${escapeHTML(name)}" role="option" aria-selected="${selected}" title="${escapeHTML(name)}"><svg class="ic" aria-hidden="true"><use href="#i-folder"/></svg><span class="project-item-name">${escapeHTML(name)}</span>${selected ? '<svg class="ic pop-check" aria-hidden="true"><use href="#i-check"/></svg>' : ''}</button>`;
    }).join('');
  }

  function updateProjectUI() {
    renderProjectList();
  }

  /* ── Current-project remove confirmation ──────────────────── */
  let pendingRemove = null;
  let confirmReturnFocus = null;

  function openConfirm(project) {
    if (!els.pmConfirm) return;
    confirmReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pendingRemove = project;
    const disk = state.storageMode === 'disk';
    if (els.pmConfirmTitle) els.pmConfirmTitle.textContent = disk ? 'Close folder?' : 'Delete project?';
    if (els.pmConfirmName) els.pmConfirmName.textContent = project;
    if (els.pmConfirmCopy) {
      els.pmConfirmCopy.textContent = disk
        ? 'This removes the folder from Spectre’s project list. Files on disk are not deleted.'
        : 'This permanently deletes the project and all files stored in this browser sandbox. This cannot be undone.';
    }
    if (els.pmConfirmOk) {
      els.pmConfirmOk.textContent = disk ? 'Close folder' : 'Delete project';
      els.pmConfirmOk.classList.toggle('danger', !disk);
      els.pmConfirmOk.classList.toggle('primary', disk);
    }
    els.pmConfirm.hidden = false;
    requestAnimationFrame(() => { if (els.pmConfirmCancel) els.pmConfirmCancel.focus(); });
  }

  function closeConfirm(restoreFocus = true) {
    pendingRemove = null;
    if (els.pmConfirm) els.pmConfirm.hidden = true;
    if (restoreFocus) {
      const target = confirmReturnFocus;
      if (target && target.isConnected && target.getClientRects().length > 0) target.focus();
      else if (els.projectBtn) els.projectBtn.focus();
    }
    confirmReturnFocus = null;
  }

  function confirmRemoveProject() {
    const project = pendingRemove;
    if (!project) { closeConfirm(); return; }
    const disk = state.storageMode === 'disk';
    const index = PROJECTS.indexOf(project);
    if (index >= 0) PROJECTS.splice(index, 1);
    if (PROJECTS.length === 0) PROJECTS.push('Default Project');
    if (state.project === project) {
      state.project = PROJECTS[0];
      state.projectFilter = '';
      if (els.projectFilter) els.projectFilter.value = '';
      state.searchQuery = '';
      els.searchInput.value = '';
    }
    closeConfirm(false);
    updateProjectUI();
    renderAll();
    if (els.projectBtn) els.projectBtn.focus();
    toast(disk
      ? `Closed ${project} · removed from Spectre; files on disk stay untouched (prototype)`
      : `Deleted ${project} · files and data cleared from this browser sandbox (prototype)`);
  }

  function updateZoom(delta) {
    state.zoom = delta === null ? 100 : clamp(state.zoom + delta, 50, 160);
    $$('.zoom-label', els.previewPane).forEach((el) => { el.textContent = `${Math.round(state.zoom)}%`; });
    els.previewBody.style.setProperty('--zoom-scale', String(state.zoom / 100));
  }

  function jumpToOutline(id, btn) {
    if (!activeFile()) return;
    if (els.previewPane.hidden) {
      if (isPhoneMode()) {
        state.layout = 'preview';
        state.explorerOpen = false;
      } else {
        state.layout = 'split';
        state.explorerOpen = true;
      }
      applyLayout();
      renderFormatState();
    }
    $$('.outline-item', els.outlineList).forEach((el) => el.classList.toggle('is-active', el === btn));
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function performCopy() {
    const file = activeFile();
    if (!file) return;
    const label = copyLabel(file);
    const done = label
      .replace('Copy preview as rich text', 'Copied preview as rich text')
      .replace('Copy preview as Markdown', 'Copied preview as Markdown')
      .replace('Copy diagram source', 'Copied diagram source')
      .replace('Copy formatted document', 'Copied formatted document');
    toast(done);
  }

  function handleAction(e) {
    /* tabs first: close has priority over select */
    const closeTarget = e.target.closest('[data-close]');
    if (closeTarget) { closeTab(closeTarget.dataset.close); return true; }

    const tab = e.target.closest('[data-tab]');
    if (tab) { selectFile(tab.dataset.tab); return true; }

    const fileTarget = e.target.closest('[data-file]');
    if (fileTarget) { selectFile(fileTarget.dataset.file); return true; }

    const outlineTarget = e.target.closest('[data-outline-target]');
    if (outlineTarget) { jumpToOutline(outlineTarget.dataset.outlineTarget, outlineTarget); return true; }

    const folderTarget = e.target.closest('[data-folder]');
    if (folderTarget) {
      const key = folderTarget.dataset.folder;
      if (state.collapsedFolders.has(key)) state.collapsedFolders.delete(key);
      else state.collapsedFolders.add(key);
      renderTree();
      return false;
    }

    const explorerTarget = e.target.closest('[data-explorer]');
    if (explorerTarget) { toggleExplorer(explorerTarget.dataset.explorer); return true; }

    const layoutTarget = e.target.closest('.view-seg[data-layout]');
    if (layoutTarget) { setLayout(layoutTarget.dataset.layout); return true; }

    const dbmlTarget = e.target.closest('[data-dbml]');
    if (dbmlTarget) {
      if (state.dbmlView !== dbmlTarget.dataset.dbml) {
        state.dbmlView = dbmlTarget.dataset.dbml;
        renderPreview();
      }
      return false;
    }

    const projectTarget = e.target.closest('[data-project]');
    if (projectTarget && PROJECTS.includes(projectTarget.dataset.project)) {
      state.project = projectTarget.dataset.project;
      state.projectFilter = '';
      if (els.projectFilter) els.projectFilter.value = '';
      state.searchQuery = '';
      els.searchInput.value = '';
      updateProjectUI();
      renderAll();
      toast(`Switched to ${state.project} · prototype project switch`);
      return true;
    }

    if (e.target.closest('#pmConfirmCancel')) { closeConfirm(); return false; }
    if (e.target.closest('#pmConfirmOk')) { confirmRemoveProject(); return true; }

    const wsTarget = e.target.closest('[data-ws]');
    if (wsTarget) {
      const disk = state.storageMode === 'disk';
      const map = {
        'open-folder': disk
          ? 'Open folder… · native picker registers a local folder in Tauri'
          : 'Load folder… · browser folder upload into the IndexedDB sandbox',
        'new-project': 'New project… · template picker opens here',
        'import-zip': 'Import ZIP… · choose a project archive',
        'export-zip': 'Export ZIP… · packing project files',
        'delete-project': disk
          ? 'Close folder · removed from Spectre; files on disk stay untouched (prototype)'
          : 'Delete project · files and data cleared from this browser sandbox (prototype)',
        'shortcuts': '⌘P Quick Open · ⌘⇧P Commands · ⌘⇧F Search · ⌘S Save',
        'about': 'Spectre v0.0.7 · Quiet Rails UI prototype'
      };
      toast(map[wsTarget.dataset.ws] || 'Workspace action');
      return true;
    }

    const exportTarget = e.target.closest('[data-export]');
    if (exportTarget) {
      toast(`${exportTarget.dataset.export} · export pipeline works in Spectre`);
      return true;
    }

    const swatch = e.target.closest('[data-swatch]');
    if (swatch) {
      $$('.swatch', swatch.parentElement).forEach((s) => s.classList.toggle('is-active', s === swatch));
      toast(`${swatch.dataset.swatch} tint selected · applied in Spectre`);
      return false;
    }

    const toggle = e.target.closest('[data-toggle]');
    if (toggle) {
      const key = toggle.dataset.toggle;
      const stateKey = {
        'line-numbers': 'lineNumbers',
        'spellcheck': 'spellcheck',
        'scroll-sync': 'scrollSync',
        'hybrid': 'rich'
      }[key];
      const on = stateKey ? !state[stateKey] : !toggle.classList.contains('is-on');
      if (stateKey) state[stateKey] = on;
      if (key === 'line-numbers') els.editorBody.classList.toggle('no-lines', !on);
      if (key === 'hybrid') renderFormatState();
      syncPreferenceControls();
      const label = toggle.getAttribute('aria-label') || toggle.dataset.toggle;
      if (label) toast(`${label} ${on ? 'on' : 'off'}`);
      return false;
    }

    const cmd = e.target.closest('[data-cmd]');
    if (cmd) {
      if (cmd.dataset.cmd === 'Rich') {
        state.rich = !state.rich;
        syncPreferenceControls();
        renderFormatState();
        toast(`Hybrid rich editing ${state.rich ? 'on' : 'off'}`);
      } else {
        toast(`${cmd.dataset.cmd} · command sent to editor (prototype)`);
      }
      return false;
    }

    const actionTarget = e.target.closest('[data-action]');
    if (!actionTarget) {
      /* Swagger endpoint accordion */
      const endpointHead = e.target.closest('.endpoint-head');
      if (endpointHead) {
        endpointHead.closest('.endpoint').classList.toggle('is-open');
        return false;
      }
      return false;
    }

    const action = actionTarget.dataset.action;
    switch (action) {
      case 'theme':
        setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
        return false;
      case 'remove-current-project': {
        const project = state.project;
        closePopovers();
        if (els.projectBtn) els.projectBtn.focus();
        openConfirm(project);
        return false;
      }
      case 'save':
        saveActive();
        return !actionTarget.closest('.prefs-pop');
      case 'new-file':
        toast('New file… · inline name prompt opens here');
        return false;
      case 'new-folder':
        toast('New folder… · inline name prompt opens here');
        return false;
      case 'lock':
        state.locked = !state.locked;
        if (state.locked) {
          state.formatPaletteOpen = false;
          state.formatPinned = false;
        }
        renderAll();
        toast(state.locked ? 'Project locked · view only' : 'Editing enabled');
        return false;
      case 'format':
        if (state.locked || !activeFile()) return false;
        if (state.formatPinned) {
          state.formatPinned = false;
          state.formatPaletteOpen = false;
        } else {
          state.formatPaletteOpen = !state.formatPaletteOpen;
        }
        closePopovers();
        renderFormatState();
        return false;
      case 'pin-format':
        state.formatPinned = true;
        state.formatPaletteOpen = false;
        renderFormatState();
        toast('Formatting bar pinned above the editor');
        return false;
      case 'unpin-format':
        state.formatPinned = false;
        renderFormatState();
        return false;
      case 'font-dec':
        state.codeSize = clamp(state.codeSize - 1, 11, 18);
        renderWriting();
        return false;
      case 'font-inc':
        state.codeSize = clamp(state.codeSize + 1, 11, 18);
        renderWriting();
        return false;
      case 'fullscreen':
        toast('Full screen · F11 in the browser, native in Tauri');
        return true;
      case 'copy':
        performCopy();
        return true;
      case 'copy-code':
        toast('Copied code block to clipboard');
        return false;
      case 'zoom-in':
        updateZoom(10);
        return false;
      case 'zoom-out':
        updateZoom(-10);
        return false;
      case 'zoom-reset':
      case 'zoom-fit':
        updateZoom(null);
        return false;
      case 'expand-all':
        state.structuredCollapsed = false;
        applyStructuredFilter();
        return false;
      case 'collapse-all':
        state.structuredCollapsed = true;
        state.structuredFilter = '';
        if (els.structFilter) els.structFilter.value = '';
        applyStructuredFilter();
        return false;
      case 'servers':
        toast('Server: https://api.example.com/v1');
        return false;
      default:
        toast('Prototype action');
        return false;
    }
  }

  /* ═══════════════════════════════════════════════════════════
     PROTOTYPE-ONLY scope trace — data + UI (never part of app)
     E = existing in current codebase · T = minor tweak · N = nice to have
     ═══════════════════════════════════════════════════════════ */
  const SCOPE_GROUPS = [
    {
      key: 'E',
      title: 'Existing in current codebase',
      hint: 'Relocated or restyled only — the capability already ships in Spectre. Multi-project is already real: one active project at a time, many stored/registered.',
      items: [
        ['Explorer file tree, file CRUD, project lock', 'Project switcher, folders/files, create/delete and read-only lock are existing sidebar features; now fit into one 32px strip.'],
        ['Search & Outline views', 'Existing workspace search and document outline; selected from the rail instead of separate sidebar tabs/panel.'],
        ['Tabs & editing surface', 'Open/close/switch tabs, dirty dots, CodeMirror, line numbers, font size, spellcheck, hybrid Rich Markdown, scroll sync already exist. Code/preview content here is mock data.'],
        ['Formatting commands', 'Bold, italic, links, lists, tables, images, snippets, TOC, format document and Rich — existing toolbar commands and shortcuts.'],
        ['Preview engines & controls', 'Markdown, OpenAPI/Swagger, DBML Doc + ERD (icon-only segmented switch with document/linked-tables icons, aria-label + tooltip), Mermaid, PlantUML, YAML/JSON tree; filter, expand/collapse, zoom, style popover, copy and HTML/PDF/SVG/PNG export already exist.'],
        ['Multiple projects within the current storage mode', 'projectManager.projects$ + the IndexedDB projects store already support many virtual projects in Web (templates, imports) and many registered local folders in Tauri (open/new/import folder, plus sample). Only one project is active at a time; refreshProjectList() filters by runtime mode, so Web lists virtual projects and Tauri lists physical ones. The prototype lists 12 demo projects to exercise many-project behavior.'],
        ['Project actions — mode-aware (delete vs close)', 'Split by runtime in current code: Web Sandbox → Delete project (red trash icon) clears its metadata + files from IndexedDB; Tauri → Close folder (folder-with-X icon, neutral) removes the folder from the Spectre list and never deletes files on disk. Open/new/import/export exist in both. Use the prototype Mode toggle to preview both; Web also says Load folder instead of Open folder.'],
        ['Theme, fullscreen, split drag + double-click', 'Existing controls. Splitters only get a 1px skin with an 8px drag target; double-click still collapses.'],
        ['Storage status, Save, version', 'Existing footer data (Sandbox/Disk, saved/unsaved/conflict/missing-folder, word counts, v0.0.7) redistributed into status areas.']
      ]
    },
    {
      key: 'T',
      title: 'Minor tweak',
      hint: 'Existing capability with a small placement or behavior change.',
      items: [
        ['46px activity rail + 32px pane strips', 'Structural plastic surgery and design tokens — no new product capability.'],
        ['Rail views (Files / Search / Outline)', 'Existing views moved to rail icons; clicking the active icon now collapses the panel.'],
        ['Phone breakpoint view (<=720px)', 'Single-pane phone shell: rail becomes a compact top bar (Files/Search/Outline left; Write|Read switch, theme, plain gear right; no project chip), Explorer slides over as a sheet with scrim, formatting palette becomes a bottom sheet, Projects/Preferences fit the frame, touch targets grow to 32-40px, and toasts/dialogs stay inside the device. Prototype Device: Phone dock toggle previews it in a 390px frame; CSS container query also handles real narrow viewports.'],
        ['View switch (Split / Write / Read)', 'Existing pane visibility (Editor + Preview, Editor only, Preview only) re-expressed as three plain stacked icon buttons in the rail — no outer pill/track or inset ring; active segment = accent wash + accent icon, matching the rail view buttons. Active segment = current state, no popover or caption. Focus mode folds into Write + collapsed Explorer — no duplicate Focus entry.'],
        ['Consolidated Projects popover', 'Evolves the existing folder-header dropdown into a compact 248px structured popover: one contiguous top icon row — New, Load/Open folder, Import ZIP, Export ZIP, mode-aware Delete project/Close folder — then a divider, always-visible search and a scroll-capped project list. All five actions use hover/focus tooltips that auto-hide. One surface, no duplicated manager modal or bottom footer; long names truncate so new file / new folder / lock keep their 3-button width.'],
        ['Scalable project list (search + scroll cap)', 'Search is always available; the list caps at ~7 visible rows and scrolls inside a fixed vertical slot, keeps the active project checked and scrolled into view, and supports ↑/↓/Home/End plus Enter-to-switch. Only the list scrolls, so popover height stays constant whether there are 2, 12 or 100 projects. Prototype uses 12 demo projects.'],
        ['Confirmation dialog for Delete/Close', 'Deleting or closing the current project opens a compact alert dialog that states the mode-aware consequence; Sandbox uses danger styling for permanent IndexedDB deletion, Tauri uses neutral Close folder copy noting disk files stay untouched. No warning paragraph permanently clutters the popover.'],
        ['Preferences panel (gear)', 'Settings-only single-stage panel on one 30px row grammar: Editor rows — grouped font-size stepper + full-row switches (Line numbers, Spellcheck, Editor–preview scroll sync); the redundant Workspace status/Save row, Hybrid rich Markdown row (also in formatting palette Rich), Help action rows/About second stage and ABC chip are removed. Plain gear icon — no status badge. Label-left / control-right everywhere; no nested card or second popover. All remaining controls already exist.'],
        ['Word-count chip → Document stats popover', 'Existing footer word/char/line counts, relocated behind the chip.'],
        ['Preview strip drops the redundant format text badge', 'The colored MARKDOWN / OPENAPI pill duplicates the format glyph already sitting next to the filename, so it is removed rather than relocated. Glyph keeps title + aria-label.'],
        ['Explorer status foot', 'Existing footer save state moves under the tree; in Tauri, Resolve / Relocate attach here.'],
        ['1px splitters & flat icon buttons', 'Visual polish only; drag, double-click collapse and hit areas remain.']
      ]
    },
    {
      key: 'N',
      title: 'Nice to have — keep as proposals',
      hint: 'New entries/interactions. Existing features can ship without them at this stage.',
      items: [
        ['Formatting palette via Aa ▾ + Pin', 'New entry to existing format commands. Current format toolbar can stay unchanged for now; floating palette is an optional later interaction.'],
        ['Scope trace overlay & E/T/N tags', 'Prototype annotation only — this dock, panel and markers are never part of Spectre UI.']
      ]
    }
  ];
  const SCOPE_FOOT = '<b>Merged / dropped:</b> separate Focus mode — Write (Editor only) + collapsed Explorer already covers it. <b>Mode toggle:</b> previews Web Sandbox vs Tauri disk behaviour (project remove action, Load/Open folder naming, storage labels). <b>Device toggle:</b> previews the phone breakpoint inside a 390px frame (container-driven; real &lt;=720px viewports use the same shell). <b>Mock data:</b> CodeMirror, preview renderers, filesystem, IndexedDB and Tauri watching are not wired in this static HTML. <b>Prototype-only:</b> this scope dock, E/T/N tags, and the mode/device toggles.';

  function renderScopeUI() {
    const counts = { E: 0, T: 0, N: 0 };
    els.scopeGroups.innerHTML = SCOPE_GROUPS.map((group) => {
      counts[group.key] = group.items.length;
      const items = group.items.map(([title, note]) => `<div class="scope-item"><strong>${title}</strong><span>${note}</span></div>`).join('');
      return `<div class="scope-group"><div class="scope-group-title"><span class="scope-letter" data-k="${group.key}">${group.key}</span>${group.title}<em>${group.items.length}</em></div><div class="scope-group-hint">${group.hint}</div>${items}</div>`;
    }).join('');
    els.scopeCountE.textContent = counts.E;
    els.scopeCountT.textContent = counts.T;
    els.scopeCountN.textContent = counts.N;
    els.scopeFoot.innerHTML = SCOPE_FOOT;
  }

  function setScopePanel(open) {
    els.scopePanel.hidden = !open;
    els.scopeMapBtn.setAttribute('aria-expanded', String(open));
  }

  function setupScopeDock() {
    document.body.classList.add('scope-on');
    renderScopeUI();
    els.scopeMapBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setScopePanel(els.scopePanel.hidden);
    });
    els.scopeCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setScopePanel(false);
    });
    els.scopeTagsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const on = document.body.classList.toggle('scope-on');
      els.scopeTagsBtn.setAttribute('aria-pressed', String(on));
      els.scopeTagsBtn.textContent = `Tags: ${on ? 'on' : 'off'}`;
    });
    if (els.scopeDeviceBtn) {
      els.scopeDeviceBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setPhonePreview(!document.body.classList.contains('phone-preview'));
      });
    }
    els.scopeModeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.storageMode = state.storageMode === 'disk' ? 'sandbox' : 'disk';
      applyStorageModeUI();
    });
    document.addEventListener('click', (e) => {
      if (!els.scopePanel.hidden && !e.target.closest('#scopeDock')) setScopePanel(false);
    });
  }

  /* ═══════════════════════════════════════════════════════════
     Event wiring
     ═══════════════════════════════════════════════════════════ */
  document.addEventListener('click', (e) => {
    if (els.pmConfirm && e.target === els.pmConfirm) { closeConfirm(); return; }
    if (els.mobileScrim && e.target === els.mobileScrim) {
      state.explorerOpen = false;
      applyLayout();
      return;
    }

    const popTrigger = e.target.closest('[data-pop]');
    if (popTrigger) {
      e.preventDefault();
      togglePopover(popTrigger);
      return;
    }

    const wasInsidePopover = Boolean(e.target.closest('.popover'));
    const handled = handleAction(e);

    if (handled) {
      closePopovers();
    } else if (!wasInsidePopover && !e.target.closest('.menu-wrap')) {
      closePopovers();
    }

    if (state.formatPaletteOpen && !e.target.closest('#formatPalette') && !e.target.closest('#fmtToggle')) {
      state.formatPaletteOpen = false;
      renderFormatState();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target.id === 'structFilter') {
      state.structuredFilter = e.target.value;
      applyStructuredFilter();
    } else if (e.target.id === 'searchInput') {
      state.searchQuery = e.target.value;
      renderSearch();
    } else if (e.target.id === 'projectFilter') {
      state.projectFilter = e.target.value;
      renderProjectList();
    }
  });

  document.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-style-select]');
    if (!sel) return;
    const labels = { table: 'Table style', fit: 'Diagram fit', theme: 'Diagram theme', syntax: 'Syntax theme' };
    toast(`${labels[sel.dataset.styleSelect] || 'Style'}: ${sel.value}`);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (els.pmConfirm && !els.pmConfirm.hidden) { closeConfirm(); e.preventDefault(); return; }
      if (!els.scopePanel.hidden) { setScopePanel(false); e.preventDefault(); return; }
      if ($('.popover:not([hidden])')) { closePopovers(); e.preventDefault(); return; }
      if (state.formatPaletteOpen) { state.formatPaletteOpen = false; renderFormatState(); e.preventDefault(); return; }
      if (isPhoneMode() && state.explorerOpen) { state.explorerOpen = false; applyLayout(); e.preventDefault(); return; }
      return;
    }

    if (e.key === 'Tab' && els.pmConfirm && !els.pmConfirm.hidden) {
      const focusables = $$('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])', els.pmConfirm)
        .filter((el) => el.getClientRects().length > 0);
      if (focusables.length) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); return; }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); return; }
      }
    }

    const keyTarget = e.target instanceof Element ? e.target : null;
    if (keyTarget && keyTarget.id === 'projectFilter') {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        const first = els.projectList ? $('.project-item', els.projectList) : null;
        if (first) {
          e.preventDefault();
          if (e.key === 'Enter') first.click();
          else first.focus();
        }
      }
    } else if (keyTarget && keyTarget.classList.contains('project-item')) {
      const items = els.projectList ? $$('.project-item', els.projectList) : [];
      const i = items.indexOf(keyTarget);
      if (i >= 0 && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        e.preventDefault();
        let next = i;
        if (e.key === 'ArrowDown') next = Math.min(items.length - 1, i + 1);
        else if (e.key === 'ArrowUp') next = Math.max(0, i - 1);
        else if (e.key === 'Home') next = 0;
        else next = items.length - 1;
        items[next].focus();
      }
    }

    const mod = e.metaKey || e.ctrlKey;
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveActive();
      return;
    }
    if (mod && e.shiftKey && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 'e') { e.preventDefault(); toggleExplorer('files'); return; }
      if (key === 'f') { e.preventDefault(); toggleExplorer('search'); return; }
      if (key === 'o') { e.preventDefault(); toggleExplorer('outline'); return; }
    }

    if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof Element && e.target.matches('[data-tab]')) {
      e.preventDefault();
      selectFile(e.target.dataset.tab);
    }
  });

  /* Splitters */
  function setupSplitter(el, which) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const rect = els.workspace.getBoundingClientRect();
      el.classList.add('is-dragging');
      document.body.classList.add('is-resizing');

      const onMove = (ev) => {
        if (which === 'left') {
          state.explorerW = clamp(ev.clientX - rect.left, 200, 360);
        } else {
          const vis = visibility();
          const offset = vis.explorer ? state.explorerW + 1 : 0;
          const available = Math.max(120, rect.width - offset - 1);
          state.ratio = clamp((ev.clientX - rect.left - offset) / available, 0.25, 0.75);
        }
        applyGridOnly();
      };
      const onUp = () => {
        el.classList.remove('is-dragging');
        document.body.classList.remove('is-resizing');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    el.addEventListener('dblclick', () => {
      if (which === 'left') {
        state.explorerOpen = false;
        applyLayout();
        renderFormatState();
      } else if (state.layout === 'split') {
        setLayout('editor');
      }
    });
  }

  /* ── Boot ────────────────────────────────────────────────── */
  const params = new URLSearchParams(window.location.search);
  setTheme(params.get('theme') === 'dark' ? 'dark' : 'light');
  const requestedProject = params.get('project');
  if (requestedProject && PROJECTS.includes(requestedProject)) state.project = requestedProject;
  setPhonePreview(params.get('device') === 'phone', false);
  updateProjectUI();
  setupScopeDock();
  setupSplitter(els.splitterLeft, 'left');
  setupSplitter(els.splitterMain, 'main');
  if (els.tabs) {
    els.tabs.addEventListener('scroll', updateTabsOverflow, { passive: true });
    els.tabs.addEventListener('wheel', (e) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      if (els.tabs.scrollWidth <= els.tabs.clientWidth + 1) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? els.tabs.clientWidth : 1;
      els.tabs.scrollLeft += e.deltaY * unit;
      e.preventDefault();
      updateTabsOverflow();
    }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(updateTabsOverflow).observe(els.tabs);
  }
  window.addEventListener('resize', updateTabsOverflow);
  const phoneMQ = window.matchMedia ? window.matchMedia('(max-width: 720px)') : null;
  if (phoneMQ && phoneMQ.addEventListener) phoneMQ.addEventListener('change', syncPhoneMode);
  syncPhoneMode();
})();
