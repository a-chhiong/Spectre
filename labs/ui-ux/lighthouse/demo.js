(function () {
  const icons = {
    files:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h5l2 2.5h8A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18Z"/></svg>',
    search:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6"/><path d="m15.2 15.2 4.8 4.8"/></svg>',
    outline:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M8 12h12M8 18h12"/><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none"/></svg>',
    write:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
    read:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M6 8h12M6 12h12M6 16h8"/></svg>',
    moon:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"/></svg>',
    gear:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.64 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9c.2.61.75 1.03 1.39 1.03H21a2 2 0 1 1 0 4h-.09c-.64 0-1.19.42-1.51.97Z"/></svg>',
    markdown:
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="12" height="11" rx="2"/><path d="M5 10V6l2 2 2-2v4M11.2 6v4m0 0-1.3-1.4m1.3 1.4 1.3-1.4"/></svg>',
    dbml:
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v4c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8v4c0 1.1 2.2 2 5 2s5-.9 5-2V8"/></svg>',
    mermaid:
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="4" height="3" rx="1"/><rect x="10" y="10" width="4" height="3" rx="1"/><rect x="10" y="3" width="4" height="3" rx="1"/><path d="M6 4.5h4M4 6v5h6"/></svg>',
    plantuml:
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="4" cy="3.5" r="1.5"/><circle cx="4" cy="12.5" r="1.5"/><circle cx="12" cy="8" r="1.5"/><path d="M4 5v6M4 7l6.5 1M4 9l6.5-1"/></svg>',
    sliders:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>',
    copy:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="11" height="11" rx="2"/><path d="M5 7V5a2 2 0 0 1 2-2h2"/><rect x="3" y="9" width="11" height="11" rx="2"/></svg>',
    export:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>',
    zoomOut:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5.5 5.5M7.5 10.5h6"/></svg>',
    zoomIn:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5.5 5.5M7.5 10.5h6M10.5 7.5v6"/></svg>',
    fit:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
    close:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 6 12 12M18 6 6 18"/></svg>',
    doc:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
    erd:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="9" height="7" rx="1.6"/><path d="M3 7.2h9"/><rect x="12" y="13" width="9" height="7" rx="1.6"/><path d="M12 16.2h9M12 7.5h2a2 2 0 0 1 2 2v3.5"/></svg>',
    list:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M8 12h12M8 18h12"/><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none"/></svg>',
    back:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    tint:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.7S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.7 12 2.7Z"/></svg>',
    table:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/></svg>',
    info:
      '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 7.2v3.4M8 5.2v.2"/></svg>',
    energy:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/></svg>',
    backTop:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function icon(name, className) {
    return `<span class="${className || 'lh-icon'}" aria-hidden="true">${icons[name] || ''}</span>`;
  }

  function renderLighthouse(el, items, cols) {
    if (!el) return;
    const count = Math.min(4, Math.max(1, items.length || 1));
    el.style.setProperty('--cols', String(cols || count));
    el.innerHTML = items
      .filter((item) => !item.hidden)
      .map((item) => {
        const main = item.text
          ? `<span class="lh-main">${escapeHtml(item.text)}</span>`
          : item.icon
            ? icon(item.icon)
            : '';
        const label = item.label ? `<span class="lh-label">${escapeHtml(item.label)}</span>` : '';
        const pressed =
          item.pressed === undefined ? '' : ` aria-pressed="${item.pressed ? 'true' : 'false'}"`;
        const aria = escapeHtml(item.ariaLabel || [item.label, item.text].filter(Boolean).join(' ') || item.action);
        return `<button type="button" data-action="${escapeHtml(item.action)}" class="${item.active ? 'active' : ''}" aria-label="${aria}"${pressed}>${main}${label}</button>`;
      })
      .join('');
  }

  let toastTimer = null;
  function showToast(screenEl, message) {
    if (!screenEl) return;
    let toast = screenEl.querySelector('.demo-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'demo-toast';
      screenEl.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1800);
  }

  function mermaidFlowSvg(idPrefix, width) {
    const w = width || 640;
    const h = 270;
    const pid = idPrefix || 'm';
    return `<svg class="diagram" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mermaid flowchart example">
      <defs>
        <marker id="${pid}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"></path>
        </marker>
      </defs>
      <rect x="14" y="14" width="612" height="242" rx="12" fill="#ffffff"></rect>
      <g font-family="Segoe UI, system-ui, sans-serif" font-size="14" fill="#0f172a">
        <rect x="42" y="102" width="118" height="52" rx="9" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"></rect>
        <text x="101" y="133" text-anchor="middle" font-weight="600">Markdown</text>
        <rect x="206" y="102" width="118" height="52" rx="9" fill="#dcfce7" stroke="#16a34a" stroke-width="1.5"></rect>
        <text x="265" y="133" text-anchor="middle" font-weight="600">Parse fence</text>
        <rect x="370" y="102" width="118" height="52" rx="9" fill="#dcfce7" stroke="#16a34a" stroke-width="1.5"></rect>
        <text x="429" y="133" text-anchor="middle" font-weight="600">SVG engine</text>
        <rect x="532" y="102" width="76" height="52" rx="9" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"></rect>
        <text x="570" y="133" text-anchor="middle" font-weight="600">Preview</text>
        <path d="M160 128h38" stroke="#64748b" stroke-width="1.8" marker-end="url(#${pid}-arrow)"></path>
        <path d="M324 128h38" stroke="#64748b" stroke-width="1.8" marker-end="url(#${pid}-arrow)"></path>
        <path d="M488 128h36" stroke="#64748b" stroke-width="1.8" marker-end="url(#${pid}-arrow)"></path>
        <text x="320" y="58" text-anchor="middle" font-size="13" fill="#64748b">Offline render pipeline</text>
      </g>
    </svg>`;
  }

  function plantumlSequenceSvg(idPrefix) {
    const pid = idPrefix || 'p';
    return `<svg class="diagram" viewBox="0 0 640 340" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="PlantUML sequence example">
      <defs>
        <marker id="${pid}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#475569"></path>
        </marker>
      </defs>
      <rect x="14" y="14" width="612" height="312" rx="12" fill="#ffffff"></rect>
      <g font-family="Segoe UI, system-ui, sans-serif" font-size="13" fill="#0f172a">
        <rect x="60" y="42" width="96" height="38" rx="8" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.5"></rect>
        <text x="108" y="66" text-anchor="middle" font-weight="600">Author</text>
        <rect x="272" y="42" width="96" height="38" rx="8" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.5"></rect>
        <text x="320" y="66" text-anchor="middle" font-weight="600">Preview</text>
        <rect x="484" y="42" width="96" height="38" rx="8" fill="#ede9fe" stroke="#7c3aed" stroke-width="1.5"></rect>
        <text x="532" y="66" text-anchor="middle" font-weight="600">Renderer</text>
        <path d="M108 80v224M320 80v224M532 80v224" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="5 5"></path>
        <path d="M108 128h202" stroke="#475569" stroke-width="1.7" marker-end="url(#${pid}-arrow)"></path>
        <text x="160" y="120" text-anchor="middle" font-size="12" fill="#475569">Tap diagram</text>
        <path d="M320 180h202" stroke="#475569" stroke-width="1.7" marker-end="url(#${pid}-arrow)"></path>
        <text x="386" y="171" text-anchor="middle" font-size="12" fill="#475569">Render SVG</text>
        <path d="M532 232H330" stroke="#475569" stroke-width="1.7" marker-end="url(#${pid}-arrow)"></path>
        <text x="474" y="223" text-anchor="middle" font-size="12" fill="#475569">Controls panel</text>
        <path d="M320 282H118" stroke="#475569" stroke-width="1.7" marker-end="url(#${pid}-arrow)"></path>
        <text x="162" y="273" text-anchor="middle" font-size="12" fill="#475569">Zoom / fit / copy</text>
      </g>
    </svg>`;
  }

  function erdSvg(idPrefix) {
    const pid = idPrefix || 'e';
    const entity = (x, y, w, h, title, rows, fill, stroke) => {
      const lines = rows
        .map(
          (row, index) =>
            `<text x="${x + 10}" y="${y + 48 + index * 18}" font-size="11" fill="#334155">${row}</text>`
        )
        .join('');
      return `<g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="1.4"></rect>
        <rect x="${x}" y="${y}" width="${w}" height="28" rx="7" fill="${stroke}" fill-opacity="0.14"></rect>
        <text x="${x + w / 2}" y="${y + 19}" text-anchor="middle" font-weight="700" font-size="12" fill="#0f172a">${title}</text>
        <line x1="${x}" y1="${y + 28}" x2="${x + w}" y2="${y + 28}" stroke="${stroke}" stroke-width="1"></line>
        ${lines}
      </g>`;
    };
    return `<svg class="diagram" viewBox="0 0 640 500" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="DBML ERD example">
      <rect x="12" y="12" width="616" height="476" rx="12" fill="#ffffff"></rect>
      <g font-family="Segoe UI, system-ui, sans-serif">
        ${entity(42, 46, 172, 120, 'core.users', ['id : int &lt;PK&gt;', 'email : varchar', 'username : varchar', 'created_at : timestamp'], '#ecfeff', '#0e7490')}
        ${entity(398, 46, 186, 138, 'core.orders', ['id : int &lt;PK&gt;', 'user_id : int &lt;FK&gt;', 'status : varchar', 'total_price : decimal', 'created_at : varchar'], '#f5f3ff', '#6d28d9')}
        ${entity(206, 236, 196, 120, 'core.order_items', ['id : int &lt;PK&gt;', 'order_id : int &lt;FK&gt;', 'product_id : int &lt;FK&gt;', 'quantity : int'], '#f0fdf4', '#15803d')}
        ${entity(42, 366, 196, 100, 'core.products', ['id : int &lt;PK&gt;', 'name : varchar', 'price : decimal'], '#fff7ed', '#c2410c')}
        ${entity(408, 366, 172, 100, 'core.payments', ['id : int &lt;PK&gt;', 'order_id : int &lt;FK&gt;', 'method : varchar'], '#fef2f2', '#b91c1c')}
        <path d="M214 106h184" stroke="#64748b" stroke-width="1.6" fill="none" marker-end="url(#${pid}-arrow)" marker-start="url(#${pid}-arrow)"></path>
        <path d="M460 184v44h-62v8" stroke="#64748b" stroke-width="1.6" fill="none" marker-end="url(#${pid}-arrow)"></path>
        <path d="M304 356v-8h-84v18" stroke="#64748b" stroke-width="1.6" fill="none" marker-end="url(#${pid}-arrow)"></path>
        <path d="M500 356v-36" stroke="#64748b" stroke-width="1.6" fill="none" marker-end="url(#${pid}-arrow)"></path>
      </g>
      <defs>
        <marker id="${pid}-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b"></path>
        </marker>
      </defs>
    </svg>`;
  }

  window.SpectreDemo = {
    icons,
    icon,
    escapeHtml,
    renderLighthouse,
    showToast,
    mermaidFlowSvg,
    plantumlSequenceSvg,
    erdSvg
  };
})();
