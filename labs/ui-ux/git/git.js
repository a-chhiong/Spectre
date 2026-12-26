(() => {
  'use strict';

  // ════════════════════════════════════════════════════════════════════
  // 0. Safe DOM helpers (zero innerHTML)
  // ════════════════════════════════════════════════════════════════════
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function appendChildren(el, children) {
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
  }

  function h(tag, attrs = null, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'className') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = Boolean(v);
        else if (k === 'value') el.value = String(v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    appendChildren(el, children);
    return el;
  }

  function svgEl(tag, attrs = null, ...children) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === null || v === undefined || v === false) continue;
        el.setAttribute(k, String(v));
      }
    }
    appendChildren(el, children);
    return el;
  }

  // ════════════════════════════════════════════════════════════════════
  // 1. Icons
  // ════════════════════════════════════════════════════════════════════
  const ICONS = {
    projects: [
      ['rect', { x: 3, y: 3, width: 7, height: 7, rx: 1.5 }],
      ['rect', { x: 14, y: 3, width: 7, height: 7, rx: 1.5 }],
      ['rect', { x: 3, y: 14, width: 7, height: 7, rx: 1.5 }],
      ['rect', { x: 14, y: 14, width: 7, height: 7, rx: 1.5 }]
    ],
    files: [['path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]],
    search: [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'M20 20l-3.5-3.5' }]],
    filter: [['path', { d: 'M3 5h18l-7 8.4V19l-4-2v-5.6L3 5z' }]],
    eye: [['path', { d: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z' }], ['circle', { cx: 12, cy: 12, r: 3 }]],
    eyeOff: [['path', { d: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z' }], ['circle', { cx: 12, cy: 12, r: 3 }], ['path', { d: 'M4 4l16 16' }]],
    settings: [
      ['circle', { cx: 12, cy: 12, r: 3.1 }],
      ['path', { d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z' }]
    ],
    outline: [['path', { d: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01' }]],
    git: [
      ['circle', { cx: 6, cy: 6, r: 2.5 }],
      ['circle', { cx: 6, cy: 18, r: 2.5 }],
      ['circle', { cx: 18, cy: 9, r: 2.5 }],
      ['path', { d: 'M6 8.5v7M18 11.5c0 4-6 3.5-10.5 5' }]
    ],
    user: [['circle', { cx: 12, cy: 8, r: 3.5 }], ['path', { d: 'M4.5 20a7.5 7.5 0 0 1 15 0' }]],
    branch: [
      ['circle', { cx: 6, cy: 5, r: 2 }],
      ['circle', { cx: 6, cy: 19, r: 2 }],
      ['circle', { cx: 18, cy: 6, r: 2 }],
      ['path', { d: 'M6 7v10M18 8c0 5-12 3-12 8' }]
    ],
    split: [['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }], ['path', { d: 'M12 4v16' }]],
    write: [['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }], ['path', { d: 'M7 9h10M7 13h10M7 17h6' }]],
    read: [
      ['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }],
      ['path', { d: 'M7 9h4M7 13h10M7 17h7' }],
      ['rect', { x: 13, y: 7, width: 4, height: 4, rx: 0.6 }]
    ],
    sun: [
      ['circle', { cx: 12, cy: 12, r: 4 }],
      ['path', { d: 'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41' }]
    ],
    moon: [['path', { d: 'M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z' }]],
    fetch: [['path', { d: 'M21 12a9 9 0 0 1-15.5 6.3M3 12a9 9 0 0 1 15.5-6.3M18.5 3v4h-4M5.5 21v-4h4' }]],
    pull: [['path', { d: 'M12 4v12M7 11l5 5 5-5M5 20h14' }]],
    push: [['path', { d: 'M12 16V4M7 9l5-5 5 5M5 20h14' }]],
    stash: [['path', { d: 'M4 7h16v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7zM3 4h18v3H3zM9 12h6' }]],
    undo: [['path', { d: 'M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-2' }]],
    tag: [['path', { d: 'M20 13l-7 7-9-9V4h7l9 9z' }], ['circle', { cx: 8, cy: 8, r: 1.2 }]],
    commit: [['circle', { cx: 12, cy: 12, r: 3.5 }], ['path', { d: 'M3 12h5.5M15.5 12H21' }]],
    cloud: [['path', { d: 'M18 10h-1.3A7 7 0 1 0 7 18h11a4 4 0 0 0 0-8z' }]],
    layers: [['path', { d: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5' }]],
    file: [['path', { d: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z' }], ['path', { d: 'M14 3v5h5' }]],
    folder: [['path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]],
    chevronDown: [['path', { d: 'M6 9l6 6 6-6' }]],
    chevronRight: [['path', { d: 'M9 6l6 6-6 6' }]],
    lock: [['rect', { x: 5, y: 11, width: 14, height: 10, rx: 2 }], ['path', { d: 'M8 11V7a4 4 0 0 1 8 0v4' }]],
    unlock: [['rect', { x: 5, y: 11, width: 14, height: 10, rx: 2 }], ['path', { d: 'M8 11V7a4 4 0 0 1 7.6-1.5' }]],
    plus: [['path', { d: 'M12 5v14M5 12h14' }]],
    minus: [['path', { d: 'M5 12h14' }]],
    check: [['path', { d: 'M5 13l4 4L19 7' }]],
    alert: [['path', { d: 'M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z' }]],
    terminal: [['path', { d: 'M5 7l5 5-5 5M12 17h7' }]],
    copy: [
      ['rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }],
      ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }]
    ],
    menu: [['path', { d: 'M4 6h16M4 12h16M4 18h16' }]],
    more: [
      ['circle', { cx: 5, cy: 12, r: 1.4 }],
      ['circle', { cx: 12, cy: 12, r: 1.4 }],
      ['circle', { cx: 19, cy: 12, r: 1.4 }]
    ],
    x: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
    rebase: [
      ['circle', { cx: 6, cy: 6, r: 2 }],
      ['circle', { cx: 6, cy: 18, r: 2 }],
      ['circle', { cx: 18, cy: 12, r: 2 }],
      ['path', { d: 'M6 8v8M8 6h4a4 4 0 0 1 4 4M16 14a4 4 0 0 1-4 4H8' }]
    ],
    arrowUp: [['path', { d: 'M12 19V5M6 11l6-6 6 6' }]],
    arrowDown: [['path', { d: 'M12 5v14M6 13l6 6 6-6' }]],
    trash: [['path', { d: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5' }]],
    sparkle: [['path', { d: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z' }]],
    dbml: [
      ['ellipse', { cx: 12, cy: 5.5, rx: 7, ry: 2.8 }],
      ['path', { d: 'M5 5.5v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6M5 11.5v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6' }]
    ],
    mermaid: [
      ['rect', { x: 3, y: 4, width: 6, height: 4.5, rx: 1.2 }],
      ['rect', { x: 15, y: 4, width: 6, height: 4.5, rx: 1.2 }],
      ['rect', { x: 9, y: 15.5, width: 6, height: 4.5, rx: 1.2 }],
      ['path', { d: 'M6 8.5v3h12v-3M12 11.5v4' }]
    ],
    openapi: [['rect', { x: 3, y: 4, width: 18, height: 16, rx: 3 }], ['path', { d: 'M7 9h10M7 12h6M7 15h8' }]],
    markdown: [
      ['rect', { x: 3, y: 4, width: 18, height: 16, rx: 3 }],
      ['path', { d: 'M6.5 15V9L9 11.8 11.5 9v6M15 9v6m0 0-1.6-1.8M15 15l1.6-1.8' }]
    ],
    appearance: [
      ['path', { d: 'M4 6h7M15 6h5M4 12h3M11 12h9M4 18h9M17 18h3' }],
      ['circle', { cx: 13, cy: 6, r: 2 }],
      ['circle', { cx: 9, cy: 12, r: 2 }],
      ['circle', { cx: 15, cy: 18, r: 2 }]
    ],
    popout: [
      ['path', { d: 'M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4' }]
    ],
    space: [['path', { d: 'M5 9v6h14V9' }]],
    pilcrow: [['path', { d: 'M13 4v16M17 4v16M13 4H9a4 4 0 0 0 0 8h4' }]],
    wrap: [
      ['path', { d: 'M4 6h16M4 12h13a3 3 0 0 1 0 6h-3' }],
      ['path', { d: 'M4 18h4M12 16l-2 2 2 2' }]
    ],
    ctxMinus: [
      ['path', { d: 'M12 6h8M12 10h8M12 14h8M12 18h8M3 12h6' }]
    ],
    ctxPlus: [
      ['path', { d: 'M12 6h8M12 10h8M12 14h8M12 18h8M3 12h6M6 9v6' }]
    ],
    wholeFile: [
      ['path', { d: 'M5 4v16M3 6l2-2 2 2M3 18l2 2 2-2M12 6h8M12 10h8M12 14h8M12 18h8' }]
    ],
    sideBySide: [
      ['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }],
      ['path', { d: 'M12 4v16' }]
    ],
    treeList: [
      ['path', { d: 'M4 6h2M4 12h2M4 18h2M10 6h10M10 12h7M10 18h7' }]
    ],
    chevronsUp: [['path', { d: 'M6 15l6-6 6 6M6 9l6-6 6 6' }]],
    chevronsDown: [['path', { d: 'M6 9l6 6 6-6M6 15l6 6 6-6' }]],
    maximize: [['rect', { x: 5, y: 5, width: 14, height: 14, rx: 1.5 }]],
    submodule: [
      ['rect', { x: 4, y: 4, width: 12, height: 12, rx: 2 }],
      ['path', { d: 'M8 20h10a2 2 0 0 0 2-2V8' }]
    ],
    history: [
      ['path', { d: 'M3 12a9 9 0 1 0 3-6.7L3 8' }],
      ['path', { d: 'M3 3v5h5' }],
      ['path', { d: 'M12 7v5l3 2' }]
    ]
  };

  function icon(name, size = 16) {
    const shapes = ICONS[name] || ICONS.file;
    const svg = svgEl('svg', {
      class: 'ic',
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.8',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    });
    for (const [tag, attrs] of shapes) svg.appendChild(svgEl(tag, attrs));
    return svg;
  }

  // ════════════════════════════════════════════════════════════════════
  // 2. Demo data
  // ════════════════════════════════════════════════════════════════════
  // ── Diff engine (line-level LCS; drives context, whole-file, side-by-side) ──
  function splitTextLines(text) {
    if (text === null || text === undefined) return [];
    const str = String(text).replace(/\r\n?/g, '\n');
    const arr = str.split('\n');
    if (arr.length && arr[arr.length - 1] === '') arr.pop();
    return arr;
  }

  function normalizeWsLine(s) {
    return String(s).replace(/[ \t]+/g, ' ').trim();
  }

  function formatHunkRange(start, count) {
    return count === 1 ? String(start) : `${start},${count}`;
  }

  function formatHunkHeader(oldStart, oldCount, newStart, newCount, label = '') {
    const head = `@@ -${formatHunkRange(oldStart, oldCount)} +${formatHunkRange(newStart, newCount)} @@`;
    return label ? `${head} ${label}` : head;
  }

  function computeDiffOps(oldLines, newLines, ignoreWs = false) {
    const a = oldLines || [];
    const b = newLines || [];
    const n = a.length;
    const m = b.length;
    const normA = a.map((s) => (ignoreWs ? normalizeWsLine(s) : s));
    const normB = b.map((s) => (ignoreWs ? normalizeWsLine(s) : s));
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = normA[i] === normB[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const raw = [];
    let i = 0;
    let j = 0;
    let oldNo = 1;
    let newNo = 1;
    while (i < n && j < m) {
      if (normA[i] === normB[j]) {
        raw.push({ t: 'ctx', old: oldNo++, nw: newNo++, c: a[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        raw.push({ t: 'del', old: oldNo++, nw: null, c: a[i] });
        i++;
      } else {
        raw.push({ t: 'add', old: null, nw: newNo++, c: b[j] });
        j++;
      }
    }
    while (i < n) raw.push({ t: 'del', old: oldNo++, nw: null, c: a[i++] });
    while (j < m) raw.push({ t: 'add', old: null, nw: newNo++, c: b[j++] });
    // Group each change run so deletions always come before additions.
    const ops = [];
    let k = 0;
    while (k < raw.length) {
      if (raw[k].t === 'ctx') { ops.push(raw[k++]); continue; }
      const run = [];
      while (k < raw.length && raw[k].t !== 'ctx') run.push(raw[k++]);
      for (const op of run) if (op.t === 'del') ops.push(op);
      for (const op of run) if (op.t === 'add') ops.push(op);
    }
    return ops;
  }

  function computeDiffHunks(ops, context = 3) {
    const changeIdx = [];
    ops.forEach((op, i) => { if (op.t !== 'ctx') changeIdx.push(i); });
    if (!changeIdx.length) return [];
    const groups = [];
    let gStart = changeIdx[0];
    let gEnd = changeIdx[0];
    for (let k = 1; k < changeIdx.length; k++) {
      const idx = changeIdx[k];
      if (idx - gEnd - 1 <= context * 2) {
        gEnd = idx;
      } else {
        groups.push([gStart, gEnd]);
        gStart = idx;
        gEnd = idx;
      }
    }
    groups.push([gStart, gEnd]);
    return groups.map(([s, e], idx) => {
      const start = Math.max(0, s - context);
      const end = Math.min(ops.length - 1, e + context);
      const slice = ops.slice(start, end + 1);
      let oldStart = 0;
      let newStart = 0;
      let oldCount = 0;
      let newCount = 0;
      let firstChange = s;
      for (const op of slice) {
        if (op.old != null) {
          if (!oldCount) oldStart = op.old;
          oldCount++;
        }
        if (op.nw != null) {
          if (!newCount) newStart = op.nw;
          newCount++;
        }
      }
      if (!oldCount) oldStart = ops.slice(0, start).filter((o) => o.old != null).length;
      if (!newCount) newStart = ops.slice(0, start).filter((o) => o.nw != null).length;
      return {
        id: `h${idx + 1}`,
        start,
        end,
        firstChange,
        lastChange: e,
        oldStart,
        oldCount,
        newStart,
        newCount,
        additions: slice.filter((o) => o.t === 'add').length,
        deletions: slice.filter((o) => o.t === 'del').length,
        header: formatHunkHeader(oldStart, oldCount, newStart, newCount)
      };
    });
  }

  function extractHunkLabel(header) {
    const m = String(header || '').match(/@@[^@]*@@\s*(.*)$/);
    return m ? m[1].trim() : '';
  }

  function makeLocalFile(path, status, oldLines, newLines, stagedFlags = [], labels = []) {
    const oldArr = oldLines;
    const newArr = newLines;
    const ops = computeDiffOps(oldArr, newArr, false);
    // Staging hunks store only the change lines (context is added at render time so
    // context +/- and "show entire file" work against the full old/new file).
    const baseHunks = computeDiffHunks(ops, 0);
    const hunks = baseHunks.map((h, idx) => ({
      id: `${path}-h${idx + 1}`,
      changeIndex: idx,
      header: formatHunkHeader(h.oldStart, h.oldCount, h.newStart, h.newCount, labels[idx] || ''),
      stageHeader: h.header,
      staged: Boolean(stagedFlags[idx]),
      lines: ops.slice(h.start, h.end + 1).map((op) => ({ ...op }))
    }));
    return {
      path,
      status,
      old: oldArr,
      new: newArr,
      hunks,
      additions: ops.filter((o) => o.t === 'add').length,
      deletions: ops.filter((o) => o.t === 'del').length
    };
  }

  const LOCAL_SCHEMA_OLD = [
    '// Spectre sample schema',
    '// Local-first workspace — DBML source of truth.',
    '',
    'Project spectre_db {',
    "  database_type: 'PostgreSQL'",
    '}',
    '',
    'enum user_role {',
    '  member',
    '}',
    'Table users {',
    '  id uuid [pk]',
    '  email varchar [unique, not null]',
    "  role varchar [default: 'member']",
    '  created_at timestamp [not null]',
    '  updated_at timestamp',
    '}',
    '',
    'Table roles {',
    '  id uuid [pk]',
    '  name varchar [not null]',
    '}',
    '',
    'Table sessions {',
    '  id uuid [pk]',
    '  user_id uuid [ref: > users.id]',
    '  -- sessions expire automatically',
    '  expires_at timestamp [not null]',
    '}'
  ];

  const LOCAL_SCHEMA_NEW = [
    '// Spectre sample schema',
    '// Local-first workspace — DBML source of truth.',
    '',
    'Project spectre_db {',
    "  database_type: 'PostgreSQL'",
    '}',
    '',
    'enum user_role {',
    '  member',
    '}',
    'Table users {',
    '  id uuid [pk]',
    '  email varchar [unique, not null]',
    '  role_id uuid [ref: > roles.id]',
    '  last_active_at timestamp',
    '  created_at timestamp [not null]',
    '  updated_at timestamp',
    '}',
    '',
    'Table roles {',
    '  id uuid [pk]',
    '  name varchar [not null]',
    '}',
    '',
    'Table sessions {',
    '  id uuid [pk]',
    '  user_id uuid [ref: > users.id]',
    '  -- sessions expire automatically',
    '  expires_at timestamp [not null]',
    '}',
    '',
    'Table audit_logs {',
    '  id uuid [pk]',
    '  actor_id uuid [ref: > users.id]',
    '  action varchar [not null]',
    '  occurred_at timestamp [not null]',
    '}'
  ];

  const LOCAL_MMD_OLD = [
    'flowchart LR',
    '  Shell["Quiet Rails Shell"]',
    '  State["projectManager"]',
    '  Shell --> State',
    'State --> FS["StorageProvider"]',
    '  FS --> IndexedDB[(IndexedDB)]',
    '  FS --> Disk[(Tauri v2 Disk)]'
  ];

  const LOCAL_MMD_NEW = [
    'flowchart LR',
    '  Shell["Quiet Rails Shell"]',
    '  State["projectManager"]',
    '  Shell --> State',
    '  State --> FS["StorageProvider"]',
    '  State --> Git["GitProvider"]',
    '  Git -->|Tauri| Rust["Rust git CLI"]',
    '  Git -->|VSIX| Node["Node host git CLI"]',
    '  Git -->|Web| Local["isomorphic-git (local)"]',
    '  FS --> IndexedDB[(IndexedDB)]',
    '  FS --> Disk[(Tauri v2 Disk)]'
  ];

  const LOCAL_README_NEW = [
    '> [!NOTE]',
    '> **Spectre Git** blends Fork-style hunk staging with',
    '> rendered before/after previews for specs and ERDs.',
    '',
    '| Target | Engine | Remote Push/Pull |',
    '| :--- | :--- | :---: |',
    '| Tauri Desktop | Rust + git CLI | Yes |',
    '| VS Code VSIX | Node + git CLI | Yes |',
    '| Static Web | isomorphic-git | Local only |'
  ];

  const initialFiles = [
    makeLocalFile('schema.dbml', 'M', LOCAL_SCHEMA_OLD, LOCAL_SCHEMA_NEW, [false, true], ['Table users {', 'Table sessions {']),
    makeLocalFile('architecture.mmd', 'M', LOCAL_MMD_OLD, LOCAL_MMD_NEW, [false], ['flowchart LR']),
    makeLocalFile('README.md', 'U', [], LOCAL_README_NEW, [false], ['']),
    makeLocalFile(
      'apps/web/src/git/git-diff-view.ts',
      'M',
      [
        'export class GitDiffView {',
        '  render() {',
        '    return this.renderUnified();',
        '  }',
        '}'
      ],
      [
        'export class GitDiffView {',
        '  render() {',
        '    return this.options.sideBySide',
        '      ? this.renderSideBySide()',
        '      : this.renderUnified();',
        '  }',
        '}'
      ],
      [false],
      ['git-diff-view.ts']
    ),
    makeLocalFile(
      'packages/state/git/git-provider.ts',
      'A',
      [],
      [
        'export interface GitProvider {',
        '  status(): Promise<GitStatus>;',
        '  stage(path: string): Promise<void>;',
        '  unstage(path: string): Promise<void>;',
        '  commit(message: string): Promise<void>;',
        '}'
      ],
      [false],
      ['']
    )
  ];

  const EDGE_CASE_PATHS = [
    'assets/brand-mark.png',
    'scripts/release-check.sh',
    'assets/bundle-stats.min.json'
  ];

  function makeEdgeCaseFiles() {
    const binFile = makeLocalFile(
      'assets/brand-mark.png',
      'M',
      ['[binary PNG 256x256]'],
      ['[binary PNG 512x512]'],
      [false],
      ['binary']
    );
    binFile.binary = {
      kind: 'image',
      mime: 'PNG image',
      oldSize: '18.4 KB',
      newSize: '21.7 KB',
      oldDims: '256×256',
      newDims: '512×512'
    };

    const renameFile = makeLocalFile(
      'scripts/release-check.sh',
      'R',
      ['#!/usr/bin/env bash', 'set -euo pipefail', 'npm run test'],
      ['#!/usr/bin/env bash', 'set -euo pipefail', 'npm run check', 'npm run test'],
      [false],
      ['release-check.sh']
    );
    renameFile.renamedFrom = 'scripts/check-release.sh';
    renameFile.similarity = 100;
    renameFile.modeChange = '100644 → 100755';
    renameFile.eolWarning = 'CRLF → LF';

    const largeFile = makeLocalFile(
      'assets/bundle-stats.min.json',
      'M',
      ['{"chunks":[{"id":"app","size":482190},{"id":"vendor","size":1912440}]}'],
      ['{"chunks":[{"id":"app","size":479812},{"id":"vendor","size":1920110},{"id":"git","size":61440}]}'],
      [false],
      ['minified json']
    );
    largeFile.largeFile = {
      sizeLabel: '2.4 MB',
      lineCount: 18420,
      revealed: false
    };

    return [binFile, renameFile, largeFile];
  }

  const initialCommits = [
    {
      id: 'c9',
      sha: '8f4c21a',
      fullSha: '8f4c21ab90e3d11487a1c5f9b32e0d41a2b3c4d5',
      msg: 'feat(git): add hunk staging and visual ERD diff toggle',
      author: 'T.C. Lee',
      initials: 'TL',
      time: '22m ago',
      date: '26 Dec 2026 09:27',
      parents: ['c8'],
      lane: 0,
      refs: [{ label: 'feat/git-ui', kind: 'branch' }],
      branch: 'feat/git-ui',
      files: [
        { path: 'packages/core/git/diff-parser.ts', st: 'A', add: 142, del: 0 },
        { path: 'apps/web/src/git/git-diff-view.ts', st: 'M', add: 68, del: 12 },
        { path: 'schema.dbml', st: 'M', add: 11, del: 3 }
      ]
    },
    {
      id: 'c8',
      sha: '3d91e04',
      fullSha: '3d91e04fe882c31279b44501a2887cb3e1f2a3b4',
      msg: 'feat(git): wire GitProvider interface in packages/state',
      author: 'T.C. Lee',
      initials: 'TL',
      time: '3h ago',
      date: '26 Dec 2026 08:58',
      parents: ['c6'],
      lane: 0,
      refs: [],
      branch: 'feat/git-ui',
      files: [
        { path: 'packages/state/git/git-provider.ts', st: 'A', add: 86, del: 0 },
        { path: 'packages/state/git/tauri-git-provider.ts', st: 'A', add: 119, del: 0 }
      ]
    },
    {
      id: 'c7',
      sha: 'b22a7f9',
      fullSha: 'b22a7f9c113d0f9438ab21d7e81234567890abcd',
      msg: 'fix(csp): block eval in desktop preview bundle scan',
      author: 'Alex Rivera',
      initials: 'AR',
      time: '5h ago',
      date: '25 Dec 2026 22:40',
      parents: ['c6'],
      lane: 1,
      refs: [{ label: 'fix/csp-gate', kind: 'branch' }],
      branch: 'fix/csp-gate',
      files: [
        { path: 'scripts/check-bundle.mjs', st: 'M', add: 18, del: 4 },
        { path: 'tests/csp-gate.test.ts', st: 'A', add: 42, del: 0 }
      ]
    },
    {
      id: 'c6',
      sha: '5df350f',
      fullSha: '5df350f891234bcdeff00123456789abcdef1234',
      msg: 'release: v0.2.1 upgrade GitHub Actions to Node 24',
      author: 'T.C. Lee',
      initials: 'TL',
      time: '1d ago',
      date: '25 Dec 2026 22:47',
      parents: ['c5', 'c4'],
      lane: 0,
      refs: [
        { label: 'main', kind: 'main' },
        { label: 'origin/main', kind: 'remote' },
        { label: 'v0.2.1', kind: 'tag' }
      ],
      branch: 'main',
      files: [
        { path: '.github/workflows/ci.yml', st: 'M', add: 14, del: 14 },
        { path: 'package.json', st: 'M', add: 1, del: 1 },
        { path: 'apps/desktop/tauri.conf.json', st: 'M', add: 1, del: 1 }
      ]
    },
    {
      id: 'c5',
      sha: 'd4cad4a',
      fullSha: 'd4cad4a7728199aa11bcde0987654321fedcba98',
      msg: 'ci: unify macOS release target to macos-15 universal',
      author: 'T.C. Lee',
      initials: 'TL',
      time: '2d ago',
      date: '25 Dec 2026 21:18',
      parents: ['c3'],
      lane: 0,
      refs: [],
      branch: 'main',
      files: [{ path: '.github/workflows/release.yml', st: 'M', add: 9, del: 18 }]
    },
    {
      id: 'c4',
      sha: 'e01c88b',
      fullSha: 'e01c88b01928374655abcd1234ef567890123456',
      msg: 'feat(dbml): sticky table header colors in ERD viewer',
      author: 'Maya Lin',
      initials: 'ML',
      time: '2d ago',
      date: '25 Dec 2026 21:06',
      parents: ['c3'],
      lane: 2,
      refs: [{ label: 'feat/dbml-erd', kind: 'branch' }],
      branch: 'feat/dbml-erd',
      files: [
        { path: 'packages/preview/viewers/dbml-viewer.ts', st: 'M', add: 39, del: 7 },
        { path: 'schema.dbml', st: 'M', add: 6, del: 2 }
      ]
    },
    {
      id: 'c3',
      sha: 'c33df94',
      fullSha: 'c33df94321abcdef0987654321fedcba01234567',
      msg: 'release: v0.2.0 TypeScript UI shell & 3-layer packages',
      author: 'T.C. Lee',
      initials: 'TL',
      time: '4d ago',
      date: '25 Dec 2026 17:49',
      parents: ['c2'],
      lane: 0,
      refs: [{ label: 'v0.2.0', kind: 'tag' }],
      branch: 'main',
      files: [
        { path: 'scripts/check-architecture.mjs', st: 'A', add: 158, del: 0 },
        { path: 'apps/web/src/app-root.ts', st: 'M', add: 94, del: 60 }
      ]
    },
    {
      id: 'c2',
      sha: '3ca4043',
      fullSha: '3ca404300112233445566778899aabbccddeeff0',
      msg: 'refactor: flatten desktop Tauri layout and update docs',
      author: 'T.C. Lee',
      initials: 'TL',
      time: '5d ago',
      date: '25 Dec 2026 16:31',
      parents: ['c1'],
      lane: 0,
      refs: [],
      branch: 'main',
      files: [
        { path: 'README.md', st: 'M', add: 2, del: 2 },
        { path: 'apps/desktop/Cargo.lock', st: 'M', add: 2, del: 2 },
        { path: 'apps/desktop/Cargo.toml', st: 'M', add: 1, del: 1 },
        { path: 'apps/desktop/tauri.conf.json', st: 'M', add: 1, del: 1 },
        { path: 'apps/vscode/package.json', st: 'M', add: 1, del: 1 },
        { path: 'examples/data/sample.json', st: 'M', add: 6, del: 2 },
        { path: 'examples/data/settings.yaml', st: 'M', add: 4, del: 1 },
        { path: 'examples/dbml/ecommerce.dbml', st: 'A', add: 42, del: 0 },
        { path: 'examples/dbml/index.dbml', st: 'D', add: 0, del: 12 },
        { path: 'examples/dbml/ticketing/bookings.dbml', st: 'M', add: 8, del: 3 },
        { path: 'examples/dbml/ticketing/events.dbml', st: 'A', add: 24, del: 0 },
        { path: 'examples/diagrams/shared/actors.puml', st: 'A', add: 18, del: 0 },
        { path: 'examples/docs/api-guide.md', st: 'M', add: 5, del: 5 }
      ]
    },
    {
      id: 'c1',
      sha: '64efdea',
      fullSha: '64efdea887766554433221100ffeeddccbbaa998',
      msg: 'refactor: make desktop wrap web build cleanly',
      author: 'Alex Rivera',
      initials: 'AR',
      time: '6d ago',
      date: '24 Dec 2026 08:38',
      parents: [],
      lane: 0,
      refs: [],
      branch: 'main',
      files: [{ path: 'apps/web/vite.config.ts', st: 'M', add: 12, del: 5 }]
    }
  ];

  const authorContent = {
    'schema.dbml': {
      lines: [
        { t: 'ctx', c: 'Table users {' },
        { t: 'ctx', c: '  id uuid [pk]' },
        { t: 'ctx', c: '  email varchar [unique, not null]' },
        { t: 'add', c: '  role_id uuid [ref: > roles.id]' },
        { t: 'add', c: '  last_active_at timestamp' },
        { t: 'ctx', c: '  created_at timestamp [not null]' },
        { t: 'ctx', c: '}' },
        { t: 'ctx', c: '' },
        { t: 'ctx', c: 'Table sessions {' },
        { t: 'ctx', c: '  id uuid [pk]' },
        { t: 'ctx', c: '  user_id uuid [ref: > users.id]' },
        { t: 'ctx', c: '  expires_at timestamp [not null]' },
        { t: 'ctx', c: '}' },
        { t: 'ctx', c: '' },
        { t: 'add', c: 'Table audit_logs {' },
        { t: 'add', c: '  id uuid [pk]' },
        { t: 'add', c: '  actor_id uuid [ref: > users.id]' },
        { t: 'add', c: '  action varchar [not null]' },
        { t: 'add', c: '  occurred_at timestamp [not null]' },
        { t: 'add', c: '}' }
      ]
    },
    'architecture.mmd': {
      lines: [
        { t: 'ctx', c: 'flowchart LR' },
        { t: 'ctx', c: '  Shell["Quiet Rails Shell"] --> State["projectManager"]' },
        { t: 'ctx', c: '  State --> FS["StorageProvider"]' },
        { t: 'add', c: '  State --> Git["GitProvider"]' },
        { t: 'add', c: '  Git -->|Tauri| Rust["Rust git CLI"]' },
        { t: 'add', c: '  Git -->|VSIX| Node["Node host git CLI"]' },
        { t: 'add', c: '  Git -->|Web| Local["isomorphic-git (local)"]' }
      ]
    },
    'api.yaml': {
      lines: [
        { t: 'ctx', c: 'openapi: 3.1.0' },
        { t: 'ctx', c: 'info:' },
        { t: 'ctx', c: '  title: Spectre Notes API' },
        { t: 'ctx', c: '  version: 1.0.0' },
        { t: 'ctx', c: 'paths:' },
        { t: 'ctx', c: '  /notes:' },
        { t: 'ctx', c: '    get:' },
        { t: 'ctx', c: '      summary: List notes' },
        { t: 'ctx', c: '    post:' },
        { t: 'ctx', c: '      summary: Create note' },
        { t: 'ctx', c: '  /notes/{id}:' },
        { t: 'ctx', c: '    get:' },
        { t: 'ctx', c: '      summary: Get note by id' },
        { t: 'ctx', c: '    delete:' },
        { t: 'ctx', c: '      summary: Archive note' }
      ]
    },
    'README.md': {
      lines: [
        { t: 'add', c: '> [!NOTE]' },
        { t: 'add', c: '> **Spectre Git** blends Fork-style hunk staging with' },
        { t: 'add', c: '> rendered before/after previews for specs and ERDs.' },
        { t: 'add', c: '' },
        { t: 'add', c: '| Target | Engine | Remote Push/Pull |' },
        { t: 'add', c: '| :--- | :--- | :---: |' },
        { t: 'add', c: '| Tauri Desktop | Rust + git CLI | Yes |' },
        { t: 'add', c: '| VS Code VSIX | Node + git CLI | Yes |' },
        { t: 'add', c: '| Static Web | isomorphic-git | Local only |' }
      ]
    },
    'notes.md': {
      lines: [
        { t: 'ctx', c: '# Scratch notes' },
        { t: 'ctx', c: '' },
        { t: 'ctx', c: '- Compare hunk-level staging density with Fork.' },
        { t: 'ctx', c: '- Check visual diff for DBML + Mermaid + Markdown.' },
        { t: 'ctx', c: '- Dark theme contrast on add/del rows.' }
      ]
    },
    'apps/web/src/git/git-diff-view.ts': {
      lines: [
        { t: 'ctx', c: 'export class GitDiffView {' },
        { t: 'ctx', c: '  render() {' },
        { t: 'add', c: '    return this.options.sideBySide' },
        { t: 'add', c: '      ? this.renderSideBySide()' },
        { t: 'add', c: '      : this.renderUnified();' },
        { t: 'ctx', c: '  }' },
        { t: 'ctx', c: '}' }
      ]
    },
    'packages/state/git/git-provider.ts': {
      lines: [
        { t: 'add', c: 'export interface GitProvider {' },
        { t: 'add', c: '  status(): Promise<GitStatus>;' },
        { t: 'add', c: '  stage(path: string): Promise<void>;' },
        { t: 'add', c: '  unstage(path: string): Promise<void>;' },
        { t: 'add', c: '  commit(message: string): Promise<void>;' },
        { t: 'add', c: '}' }
      ]
    }
  };

  const EXPLORER_FILES = [
    { path: 'api.yaml', fmt: 'openapi', color: 'var(--fmt-openapi)' },
    { path: 'architecture.mmd', fmt: 'mermaid', color: 'var(--fmt-mermaid)' },
    { path: 'schema.dbml', fmt: 'dbml', color: 'var(--fmt-dbml)' },
    { path: 'README.md', fmt: 'markdown', color: 'var(--fmt-markdown)' },
    { path: 'notes.md', fmt: 'markdown', color: 'var(--fmt-markdown)' },
    { path: '.env.local', ignored: true }
  ];

  const DEMO_PROJECTS = [
    { name: 'Spectre · Docs', branch: 'feat/git-ui', dirty: true, active: true },
    { name: 'Payments API', branch: 'main', dirty: false },
    { name: 'Ticketing DBML', branch: 'feat/dbml-erd', dirty: true }
  ];

  const initialAccounts = [
    {
      id: 'acc-1',
      server: 'GitHub',
      host: 'github.com',
      username: 'a-chhiong',
      authType: 'Access Token',
      status: 'online',
      notifications: true,
      color: '#3b82f6',
      repos: [
        { name: 'a-chhiong/Spectre', visibility: 'Private', access: 'Admin' },
        { name: 'a-chhiong/Spectre-Docs', visibility: 'Private', access: 'Write' },
        { name: 'a-chhiong/dotfiles', visibility: 'Public', access: 'Read' }
      ]
    },
    {
      id: 'acc-2',
      server: 'GitHub',
      host: 'github.com',
      username: 'joshlee-sfotmobile',
      authType: 'Access Token',
      status: 'offline',
      notifications: false,
      color: '#8b5cf6',
      repos: [
        { name: 'joshlee-sfotmobile/notes-app', visibility: 'Private', access: 'Admin' },
        { name: 'joshlee-sfotmobile/site', visibility: 'Public', access: 'Read' }
      ]
    }
  ];

  function serverHost(server) {
    if (server === 'GitLab') return 'gitlab.com';
    if (server === 'Bitbucket') return 'bitbucket.org';
    return 'github.com';
  }

  const INITIAL_BRANCHES = ['main', 'feat/git-ui', 'feat/dbml-erd', 'fix/csp-gate'];
  const INITIAL_TAGS = [
    { label: 'v0.2.1', pushed: true, commitId: 'c6' },
    { label: 'v0.2.0', pushed: true, commitId: 'c3' }
  ];
  const REBASE_ACTIONS = [
    ['pick', 'Pick', 'Keep this commit as-is'],
    ['reword', 'Reword', 'Keep the changes, edit the commit message'],
    ['edit', 'Edit', 'Pause after applying so you can amend'],
    ['squash', 'Squash', 'Fold into the previous commit and combine messages'],
    ['fixup', 'Fixup', 'Fold into the previous commit and discard this message'],
    ['drop', 'Drop', 'Remove this commit from history']
  ];
  const GIT_DIALOGS = ['rebase', 'push', 'pull', 'fetch', 'stash', 'tag', 'branch', 'reset', 'rename', 'clone'];
  const hasUpstream = (branch) => branch === 'feat/git-ui' || branch === 'fix/csp-gate';
  const LANE_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)'];
  const SEARCH_FIELDS = [
    ['message', 'Commit message'],
    ['author', 'Author'],
    ['path', 'Path'],
    ['content', 'Diff content']
  ];
  const SEARCH_SCOPES = [
    ['repo', 'Repository'],
    ['branch', 'Current branch']
  ];
  const searchFieldLabel = (field = state.searchField) =>
    (SEARCH_FIELDS.find(([id]) => id === field) || SEARCH_FIELDS[0])[1];
  const searchScopeLabel = (scope = state.searchScope) =>
    (SEARCH_SCOPES.find(([id]) => id === scope) || SEARCH_SCOPES[0])[1];

  // Mock diffs for the commit inspector (illustrative only).
  const MOCK_DIFFS = {
    'schema.dbml': [
      { t: 'ctx', c: 'Table users {' },
      { t: 'del', c: "  role varchar [default: 'member']" },
      { t: 'add', c: '  role_id uuid [ref: > roles.id]' },
      { t: 'add', c: '  last_active_at timestamp' },
      { t: 'ctx', c: '}' },
      { t: 'ctx', c: '' },
      { t: 'add', c: 'Table audit_logs {' },
      { t: 'add', c: '  id uuid [pk]' },
      { t: 'add', c: '  actor_id uuid [ref: > users.id]' },
      { t: 'add', c: '  action varchar [not null]' },
      { t: 'add', c: '  occurred_at timestamp [not null]' },
      { t: 'add', c: '}' }
    ],
    'packages/core/git/diff-parser.ts': [
      { t: 'add', c: "export type DiffLineKind = 'ctx' | 'add' | 'del';" },
      { t: 'add', c: 'export interface DiffHunk { header: string; lines: DiffLine[] }' },
      { t: 'add', c: '' },
      { t: 'add', c: 'export function parseUnifiedDiff(raw: string): DiffHunk[] {' },
      { t: 'add', c: '  // split on @@ headers, keep old/new line numbers' },
      { t: 'add', c: '  return hunks;' },
      { t: 'add', c: '}' }
    ],
    'apps/web/src/git/git-diff-view.ts': [
      { t: 'ctx', c: "import { LitElement, html } from 'lit';" },
      { t: 'del', c: '  // TODO: render raw diff only' },
      { t: 'add', c: '  // hunk-level staging + rendered visual diff' },
      { t: 'add', c: '  private toggleVisualPane() {' },
      { t: 'add', c: "    this.previewMode = this.previewMode === 'diff' ? 'after' : 'diff';" },
      { t: 'add', c: '  }' }
    ],
    'packages/state/git/git-provider.ts': [
      { t: 'add', c: 'export interface GitProvider {' },
      { t: 'add', c: '  status(): Promise<GitStatus>;' },
      { t: 'add', c: '  diff(path: string): Promise<string>;' },
      { t: 'add', c: '  stageHunk(file: string, hunk: DiffHunk): Promise<void>;' },
      { t: 'add', c: '  commit(input: CommitInput): Promise<void>;' },
      { t: 'add', c: '}' }
    ],
    'packages/state/git/tauri-git-provider.ts': [
      { t: 'add', c: "import { Command } from '@tauri-apps/plugin-shell';" },
      { t: 'add', c: 'export class TauriGitProvider implements GitProvider {' },
      { t: 'add', c: "  async status() { return run(['status', '--porcelain=v2', '--branch', '-z']); }" },
      { t: 'add', c: "  async push(branch: string) { await run(['push', 'origin', branch]); }" },
      { t: 'add', c: '}' }
    ],
    'scripts/check-bundle.mjs': [
      { t: 'ctx', c: 'const FORBIDDEN = [/' },
      { t: 'add', c: '  /\\beval\\s*\\(/g,' },
      { t: 'add', c: '  /new\\s+Function\\s*\\(/g,' },
      { t: 'ctx', c: '  /WebAssembly\\.(instantiate|compile)/g' },
      { t: 'ctx', c: '];' }
    ],
    'tests/csp-gate.test.ts': [
      { t: 'add', c: "import { describe, it, expect } from 'vitest';" },
      { t: 'add', c: "import { scanBundle } from '../scripts/check-bundle.mjs';" },
      { t: 'add', c: '' },
      { t: 'add', c: "it('flags eval in desktop preview bundle', () => {" },
      { t: 'add', c: "  expect(scanBundle('const x = eval(\"1\")').violations).toHaveLength(1);" },
      { t: 'add', c: '});' }
    ],
    '.github/workflows/ci.yml': [
      { t: 'del', c: '    node-version: 20' },
      { t: 'add', c: '    node-version: 24' },
      { t: 'ctx', c: '    steps:' },
      { t: 'ctx', c: '      - run: npm ci' },
      { t: 'ctx', c: '      - run: npm run check' }
    ],
    'package.json': [
      { t: 'del', c: '"version": "0.2.0",' },
      { t: 'add', c: '"version": "0.2.1",' }
    ],
    'apps/desktop/tauri.conf.json': [
      { t: 'del', c: '"version": "0.2.0",' },
      { t: 'add', c: '"version": "0.2.1",' }
    ],
    '.github/workflows/release.yml': [
      { t: 'del', c: '          - target: aarch64-apple-darwin' },
      { t: 'del', c: '          - target: x86_64-apple-darwin' },
      { t: 'add', c: '          - target: universal-apple-darwin' },
      { t: 'ctx', c: '    runs-on: macos-15' }
    ],
    'packages/preview/viewers/dbml-viewer.ts': [
      { t: 'ctx', c: 'const palette = [' },
      { t: 'del', c: "  { bg: 'var(--viewer-surface)' }," },
      { t: 'add', c: "  { bg: 'color-mix(in srgb, var(--chart-1) 16%, var(--card))' }," },
      { t: 'ctx', c: '];' }
    ],
    'scripts/check-architecture.mjs': [
      { t: 'add', c: '// Enforce 3-layer DAG: core -> state -> ui/preview' },
      { t: 'add', c: "const ALLOWED = { core: [], state: ['core'], ui: ['core', 'state'], preview: ['core', 'state', 'ui'] };" },
      { t: 'add', c: 'for (const [layer, deps] of Object.entries(ALLOWED)) assertNoUpwardImports(layer, deps);' }
    ],
    'apps/web/src/app-root.ts': [
      { t: 'ctx', c: '  render() {' },
      { t: 'del', c: '    return html`<app-header></app-header><workspace-sidebar></workspace-sidebar>`;' },
      { t: 'add', c: '    return html`<activity-rail></activity-rail><workspace-sidebar></workspace-sidebar>`;' },
      { t: 'ctx', c: '  }' }
    ],
    'apps/desktop/Cargo.toml': [
      { t: 'del', c: 'tauri = { version = "2.12.0", features = ["fs", "dialog"] }' },
      { t: 'add', c: 'tauri = { version = "2.13.0", features = ["fs", "dialog", "trash"] }' }
    ],
    'README.md': [
      { t: 'ctx', c: '# 💠 Spectre' },
      { t: 'add', c: '' },
      { t: 'add', c: '## Git workspace (design preview)' },
      { t: 'add', c: '- Built-in Source Control rail view with hunk staging and rendered visual diffs.' }
    ],
    'apps/web/vite.config.ts': [
      { t: 'ctx', c: 'export default defineConfig({' },
      { t: 'del', c: "  root: 'src'," },
      { t: 'add', c: "  root: '.'," },
      { t: 'ctx', c: '});' }
    ]
  };

  const CODE_SNAPSHOTS = {
    'packages/core/git/diff-parser.ts': [
      "export type DiffLineKind = 'ctx' | 'add' | 'del';",
      '',
      'export interface DiffLine { t: DiffLineKind; old: number | null; nw: number | null; c: string }',
      'export interface DiffHunk { id: string; header: string; staged: boolean; lines: DiffLine[] }',
      '',
      'export function parseUnifiedDiff(raw: string): DiffHunk[] {',
      '  // split on @@ headers, keep old/new line numbers per line',
      '  return hunks;',
      '}'
    ],
    'apps/web/src/git/git-diff-view.ts': [
      "import { LitElement, html } from 'lit';",
      '',
      'export class GitDiffView extends LitElement {',
      "  private previewMode: 'before' | 'diff' | 'after' = 'diff';",
      '',
      '  private toggleVisualPane() {',
      "    this.previewMode = this.previewMode === 'diff' ? 'after' : 'diff';",
      '    this.requestUpdate();',
      '  }',
      '}'
    ],
    'packages/state/git/git-provider.ts': [
      'export interface GitProvider {',
      '  status(): Promise<GitStatus>;',
      '  diff(path: string): Promise<string>;',
      '  stageHunk(file: string, hunk: DiffHunk): Promise<void>;',
      '  commit(input: CommitInput): Promise<void>;',
      '  push(branch: string): Promise<void>;',
      '}'
    ],
    'packages/state/git/tauri-git-provider.ts': [
      "import { Command } from '@tauri-apps/plugin-shell';",
      '',
      'export class TauriGitProvider implements GitProvider {',
      "  async status() { return run(['status', '--porcelain=v2', '--branch', '-z']); }",
      "  async push(branch: string) { await run(['push', 'origin', branch]); }",
      '}'
    ],
    'scripts/check-bundle.mjs': [
      'const FORBIDDEN = [',
      '  /\\beval\\s*\\(/g,',
      '  /new\\s+Function\\s*\\(/g,',
      '  /WebAssembly\\.(instantiate|compile)/g',
      '];'
    ],
    'tests/csp-gate.test.ts': [
      "import { describe, it, expect } from 'vitest';",
      "import { scanBundle } from '../scripts/check-bundle.mjs';",
      '',
      "it('flags eval in desktop preview bundle', () => {",
      "  expect(scanBundle('const x = eval(\"1\")').violations).toHaveLength(1);",
      '});'
    ],
    '.github/workflows/ci.yml': [
      'jobs:',
      '  verify:',
      '    strategy:',
      '      matrix:',
      '        node-version: [24]',
      '    steps:',
      '      - run: npm ci',
      '      - run: npm run check'
    ],
    'package.json': [
      '{',
      '  "name": "spectre",',
      '  "version": "0.2.1",',
      '  "private": true',
      '}'
    ],
    'apps/desktop/tauri.conf.json': [
      '{',
      '  "productName": "Spectre",',
      '  "version": "0.2.1"',
      '}'
    ],
    '.github/workflows/release.yml': [
      'matrix:',
      '  include:',
      '    - target: universal-apple-darwin',
      '      os: macos-15'
    ],
    'packages/preview/viewers/dbml-viewer.ts': [
      'const headerTints = [',
      "  'color-mix(in srgb, var(--chart-1) 16%, var(--card))',",
      "  'color-mix(in srgb, var(--chart-2) 16%, var(--card))',",
      "  'color-mix(in srgb, var(--chart-4) 16%, var(--card))',",
      '];'
    ],
    'scripts/check-architecture.mjs': [
      '// Enforce 3-layer DAG: core -> state -> ui/preview',
      "const ALLOWED = { core: [], state: ['core'], ui: ['core', 'state'], preview: ['core', 'state', 'ui'] };",
      'for (const [layer, deps] of Object.entries(ALLOWED)) {',
      '  assertNoUpwardImports(layer, deps);',
      '}'
    ],
    'apps/web/src/app-root.ts': [
      '@customElement(\'spectre-app-root\')',
      'export class AppRoot extends LitElement {',
      '  render() {',
      '    return html`',
      '      <activity-rail></activity-rail>',
      '      <workspace-sidebar></workspace-sidebar>',
      '      <workspace-layout></workspace-layout>',
      '    `;',
      '  }',
      '}'
    ],
    'apps/desktop/Cargo.toml': [
      '[dependencies]',
      'tauri = { version = "2.13.0", features = ["fs", "dialog", "trash"] }',
      'serde = { version = "1", features = ["derive"] }'
    ],
    'apps/web/vite.config.ts': [
      "import { defineConfig } from 'vite';",
      'export default defineConfig({',
      "  root: '.',",
      '  build: { outDir: "dist" }',
      '});'
    ]
  };

  // Structured old/new file pairs for the commit diff views (Fork-style).
  function unifiedToOldNew(lines) {
    const oldArr = [];
    const newArr = [];
    for (const ln of lines) {
      if (ln.t !== 'add') oldArr.push(ln.c);
      if (ln.t !== 'del') newArr.push(ln.c);
    }
    return { old: oldArr, new: newArr };
  }

  const COMMIT_DIFF_DATA = (() => {
    const map = {};
    for (const [path, lines] of Object.entries(MOCK_DIFFS)) {
      if (Array.isArray(lines)) map[path] = unifiedToOldNew(lines);
    }
    map['apps/desktop/Cargo.toml'] = {
      old: [
        '[package]',
        'name = "app"',
        'version = "0.2.1"',
        'description = "Spectre — local-first workspace for APIs, schemas, diagrams, and documentation"',
        'authors = ["T.C. Lee (a-chhiong)"]',
        'license = "MIT"',
        'repository = "https://github.com/a-chhiong/Spectre"',
        'edition = "2024"',
        'rust-version = "1.92"',
        '',
        '[lib]',
        'name = "app_lib"',
        'crate-type = ["staticlib", "cdylib", "rlib"]',
        '',
        '[build-dependencies]',
        'tauri-build = { version = "2.8.0", features = [] }',
        '',
        '[dependencies]',
        'serde_json = "1.0"',
        'serde = { version = "1.0", features = ["derive"] }',
        'log = "0.4"',
        'tauri = { version = "2.13.0", features = [] }',
        'tauri-plugin-log = "2"',
        'tauri-plugin-fs = { version = "2", features = ["watch"] }',
        'tauri-plugin-dialog = "2"',
        'trash = "5"'
      ],
      new: [
        '[package]',
        'name = "app"',
        'version = "0.2.2"',
        'description = "Spectre — local-first workspace for APIs, schemas, diagrams, and documentation"',
        'authors = ["T.C. Lee (a-chhiong)"]',
        'license = "MIT"',
        'repository = "https://github.com/a-chhiong/Spectre"',
        'edition = "2024"',
        'rust-version = "1.92"',
        '',
        '[lib]',
        'name = "app_lib"',
        'crate-type = ["staticlib", "cdylib", "rlib"]',
        '',
        '[build-dependencies]',
        'tauri-build = { version = "2.8.0", features = [] }',
        '',
        '[dependencies]',
        'serde_json = "1.0"',
        'serde = { version = "1.0", features = ["derive"] }',
        'log = "0.4"',
        'tauri = { version = "2.13.0", features = [] }',
        'tauri-plugin-log = "2"',
        'tauri-plugin-fs = { version = "2", features = ["watch"] }',
        'tauri-plugin-dialog = "2"',
        'trash = "5"'
      ]
    };
    map['README.md'] = {
      old: [
        '# 💠 Spectre',
        '',
        '> **Dual-Mode Persistence (Browser IndexedDB Sandbox + Tauri v2 Disk) • CodeMirror 6 IDE • OpenAPI / DBML / Markdown / Diagrams**',
        '',
        '[![Deploy to GitHub Pages](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml/badge.svg)](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml)',
        '[![Version: v0.2.1](https://img.shields.io/badge/version-v0.2.1-emerald.svg)](./package.json)',
        '[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)',
        '',
        '---'
      ],
      new: [
        '# 💠 Spectre',
        '',
        '> **Dual-Mode Persistence (Browser IndexedDB Sandbox + Tauri v2 Disk) • CodeMirror 6 IDE • OpenAPI / DBML / Markdown / Diagrams**',
        '',
        '[![Deploy to GitHub Pages](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml/badge.svg)](https://github.com/a-chhiong/Spectre/actions/workflows/deploy.yml)',
        '[![Version: v0.2.2](https://img.shields.io/badge/version-v0.2.2-emerald.svg)](./package.json)',
        '[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)',
        '',
        '---'
      ]
    };
    map['apps/desktop/Cargo.lock'] = {
      old: [
        'checksum = "2cb931c189b85683d69a5cfad41d4d418671e1ac413dd209f3f2fc31e3cfd902"',
        '',
        '[[package]]',
        'name = "app"',
        'version = "0.2.1"',
        'dependencies = [',
        ' "log",',
        ' "serde",',
        ']'
      ],
      new: [
        'checksum = "2cb931c189b85683d69a5cfad41d4d418671e1ac413dd209f3f2fc31e3cfd902"',
        '',
        '[[package]]',
        'name = "app"',
        'version = "0.2.2"',
        'dependencies = [',
        ' "log",',
        ' "serde",',
        ']'
      ],
      label: 'checksum = "2cb931c189b85683d69a5cfad41d4d418671e1ac413dd209f3f2fc31e3cfd902"'
    };
    return map;
  })();

  const REPO_FILE_PATHS = Array.from(new Set([
    ...Object.keys(CODE_SNAPSHOTS),
    ...Object.keys(COMMIT_DIFF_DATA),
    'apps/desktop/Cargo.lock',
    'apps/vscode/package.json',
    'apps/vscode/package-lock.json',
    'examples/data/sample.json',
    'examples/data/settings.yaml',
    'examples/dbml/ecommerce.dbml',
    'examples/dbml/index.dbml',
    'examples/dbml/ticketing/bookings.dbml',
    'examples/dbml/ticketing/events.dbml',
    'examples/diagrams/shared/actors.puml',
    'examples/docs/api-guide.md',
    'schema.dbml',
    'architecture.mmd',
    'api.yaml',
    'notes.md'
  ]));

  // ════════════════════════════════════════════════════════════════════
  // 3. State
  // ════════════════════════════════════════════════════════════════════
  const params = new URLSearchParams(window.location.search);
  const clone = (v) => JSON.parse(JSON.stringify(v));

  let storedTheme = null;
  try { storedTheme = localStorage.getItem('spectre_git_proto_theme'); } catch { /* file:// privacy mode */ }
  let storedChangesSplit = null;
  try {
    const raw = parseFloat(localStorage.getItem('spectre_git_changes_split') || '');
    if (Number.isFinite(raw)) storedChangesSplit = Math.min(0.85, Math.max(0.15, raw));
  } catch { /* file:// privacy mode */ }
  const initialTheme = params.get('theme') === 'dark' || params.get('theme') === 'light'
    ? params.get('theme')
    : (storedTheme === 'dark' ? 'dark' : 'light');

  const initialFile = params.get('file') && authorContent[params.get('file')] ? params.get('file') : 'schema.dbml';
  const initialTabs = ['schema.dbml', 'architecture.mmd', 'api.yaml'];
  if (!initialTabs.includes(initialFile)) initialTabs.push(initialFile);

  const initialFilters = (params.get('filter') || '')
    .split(',')
    .map((s) => s.trim())
    .filter((k) => /^(branch|folder|remote|tag):.+/.test(k));

  let logSeq = 10;

  const state = {
    theme: initialTheme,
    runtime: params.get('runtime') === 'sandbox' ? 'sandbox' : 'disk',
    repoInitialized: params.get('init') !== '0',
    initGitignorePreset: 'spectre',
    cloneDraft: null,
    detachedHead: params.get('detached') === '1' ? { sha: '3d91e04', commitId: 'c8', prevBranch: 'feat/git-ui' } : null,
    edgeFilesEnabled: params.get('edgefiles') === '1',
    branches: [...INITIAL_BRANCHES],
    railView: ['git', 'files', 'search', 'outline', 'projects'].includes(params.get('rail')) ? params.get('rail') : 'git',
    gitView: ['changes', 'graph', 'stash', 'history'].includes(params.get('view')) ? params.get('view') : 'changes',
    layout: ['split', 'editor', 'preview'].includes(params.get('layout')) ? params.get('layout') : 'split',
    locked: false,
    mobileSidebarOpen: false,
    currentBranch: INITIAL_BRANCHES.includes(params.get('branch')) ? params.get('branch') : 'feat/git-ui',
    aheadBehind: {
      main: { ahead: 0, behind: 0, diverged: false },
      'feat/git-ui': { ahead: 2, behind: 0, diverged: false },
      'feat/dbml-erd': { ahead: 0, behind: 0, diverged: false },
      'fix/csp-gate': { ahead: 0, behind: 1, diverged: false }
    },
    remotes: [{ name: 'origin', host: 'github.com', repo: 'a-chhiong/Spectre' }],
    tags: clone(INITIAL_TAGS),
    branchPopoverOpen: false,
    prefsOpen: params.get('prefs') === '1',
    prefs: { fontSize: 14, lineNumbers: true, spellcheck: true, scrollSync: true },
    refFilter: params.get('q') || '',
    changesFilter: '',
    changesSplitRatio: storedChangesSplit,
    branchFilters: initialFilters,
    hiddenRefs: [],
    repoMenuOpen: params.get('menu') === 'repo',
    accountsOpen: params.get('accounts') === '1',
    activeAccountIdx: 0,
    selectedAccountIdx: 0,
    accountsTab: 'account',
    addingAccount: false,
    newAccount: { server: 'GitHub', username: '', token: '' },
    tokenEditing: false,
    tokenDraft: '',
    accounts: clone(initialAccounts),
    explorerSelectedFile: initialFile,
    openTabs: initialTabs,
    selectedDiffFile: 'schema.dbml',
    diffOptions: {
      ignoreWs: params.get('ws') === 'ignore',
      showWs: params.get('ws') === 'show',
      wordWrap: params.get('wrap') === '1',
      context: 3,
      entireFile: params.get('entire') === '1',
      sideBySide: params.get('diff') === 'side'
    },
    appearanceOpen: false,
    commitListLayout: params.get('list') === 'vertical' ? 'vertical' : 'horizontal',
    previewMode: params.get('preview') === 'before' ? 'before' : params.get('preview') === 'after' ? 'after' : 'side',
    conflictMode: params.get('conflict') === '1',
    conflictChoice: null,
    conflictAutoMerged: [
      { path: 'package.json', st: 'M' },
      { path: '.github/workflows/ci.yml', st: 'M' }
    ],
    conflictFiles: [
      { path: 'schema.dbml', code: 'UU', resolved: false },
      { path: 'legacy-auth.yaml', code: 'UD', resolved: false, choice: null }
    ],
    consoleOpen: params.get('log') === '1' || params.get('console') === '1',
    consoleTab: params.get('consoleTab') === 'console' ? 'console' : 'activity',
    consoleMaximized: false,
    consoleMinimized: false,
    consoleFilter: 'all',
    consoleInput: '',
    consoleCmdHistory: ['git status', 'git branch -vv', 'git log --oneline -5'],
    consoleHistoryIdx: -1,
    consoleOutput: [],
    hasUnreadLogError: false,
    logEntries: [
      { id: 3, ts: '10:02:15', cmd: 'git diff --no-color -U3 -- schema.dbml', out: '2 hunks (+14 / -2)', exitCode: 0, durationMs: 22, kind: 'git', expanded: false },
      { id: 2, ts: '10:02:14', cmd: 'git status --porcelain=v2 --branch -z', out: '# branch.head feat/git-ui  # branch.ab +2 -0  (3 entries)', exitCode: 0, durationMs: 18, kind: 'git', expanded: false },
      { id: 1, ts: '10:02:14', cmd: 'git rev-parse --show-toplevel --git-dir', out: 'D:/GitHub/Spectre  .git (files backend)', exitCode: 0, durationMs: 12, kind: 'git', expanded: false }
    ],
    sidebarExpanded: { branches: true, feat: true, fix: true, remotes: true, tags: false, stashes: true, submodules: false, hidden: true },
    files: params.get('edgefiles') === '1' ? [...clone(initialFiles), ...makeEdgeCaseFiles()] : clone(initialFiles),
    commits: clone(initialCommits),
    selectedCommitId: params.get('commit') || 'c9',
    compareCommitId: params.get('compare') || null,
    commitDetailTab: ['commit', 'changes'].includes(params.get('tab')) ? params.get('tab') : 'commit',
    expandedCommitFiles: {},
    changesSelectedFile: null,
    changesTreeFilter: '',
    changesTreeFlat: false,
    changesTreeShowAll: false,
    treeCollapsedFolders: {},
    commitWindowOpen: false,
    commitWindowCommitId: null,
    commitWindowMaximized: false,
    commitWindowMinimized: false,
    graphSearch: params.get('search') || '',
    searchField: ['message', 'author', 'path', 'content'].includes(params.get('searchField')) ? params.get('searchField') : 'message',
    searchScope: params.get('searchScope') === 'branch' ? 'branch' : 'repo',
    searchMenuOpen: params.get('menu') === 'search',
    commitSubject: '',
    commitBody: '',
    amendMode: false,
    commitMenuOpen: false,
    pendingDiscardHunk: null,
    // Git dialogs (Fork-style flows blended into Quiet Rails modals)
    gitDialog: null,
    stashMenuOpen: false,
    pushDraft: null,
    pullDraft: null,
    fetchDraft: null,
    stashDraft: null,
    tagDraft: null,
    branchDraft: null,
    resetDraft: null,
    renameDraft: null,
    contextMenu: null,
    hunkNavIdx: -1,
    // v9: Line-level staging, .gitignore, per-block conflict resolver, file history & reflog
    selectedLines: {},
    lastSelectedLine: null,
    ignoredPatterns: ['.env.local', 'node_modules/', 'dist/'],
    activeConflictIdx: 0,
    conflictBlocks: [
      {
        id: 'cb-users',
        title: 'Table users (columns)',
        ours: ['  role_id uuid [ref: > roles.id]', '  last_active_at timestamp'],
        theirs: ['  role_tier varchar [default: "standard"]', '  verified_at timestamp'],
        pickOrder: [],
        keepCurrent: false,
        keepIncoming: false,
        choice: null,
        mergedText: ''
      },
      {
        id: 'cb-audit',
        title: 'Table audit_logs (actor)',
        ours: ['  actor_id uuid [ref: > users.id]', '  action varchar [not null]'],
        theirs: ['  performed_by uuid [ref: > users.id]', '  event_type varchar [not null]'],
        pickOrder: [],
        keepCurrent: false,
        keepIncoming: false,
        choice: null,
        mergedText: ''
      }
    ],
    fileHistoryPath: params.get('historyFile') || 'schema.dbml',
    fileHistoryTab: params.get('historyTab') === 'blame' ? 'blame' : 'history',
    fileHistoryView: 'diff',
    fileHistoryCommitId: null,
    fileHistoryReturnView: 'changes',
    undoMenuOpen: false,
    reflog: [
      { sha: '8f4c21a', commitId: 'c9', action: 'commit', msg: 'feat(git): add hunk staging and visual ERD diff toggle', time: '22m ago' },
      { sha: '3d91e04', commitId: 'c8', action: 'commit', msg: 'feat(git): wire GitProvider interface in packages/state', time: '3h ago' },
      { sha: '5df350f', commitId: 'c6', action: 'checkout', msg: 'moving from main to feat/git-ui', time: '1d ago' },
      { sha: 'd4cad4a', commitId: 'c5', action: 'merge', msg: 'ci: unify macOS release target to macos-15 universal', time: '2d ago' },
      { sha: 'c33df94', commitId: 'c3', action: 'reset', msg: 'moving to v0.2.0', time: '4d ago' }
    ],
    // Interactive rebase
    rebaseDraft: null,
    rebasePaused: null,
    rebaseUndo: null,
    stashes: [
      {
        id: 'stash@{0}',
        msg: 'wip mermaid dark theme tokens',
        branch: 'feat/git-ui',
        time: '4h ago',
        files: ['architecture.mmd', 'packages/ui/styles/variables.css']
      }
    ],
    selectedStashIdx: 0,
    author: { name: 'T.C. Lee', initials: 'TL' }
  };

  // ════════════════════════════════════════════════════════════════════
  // 4. Derived helpers
  // ════════════════════════════════════════════════════════════════════
  const isActiveHunk = (hk) => !hk.discarded && !hk.committed && !hk.stashed;

  function getFileCounts(file) {
    const active = file.hunks.filter(isActiveHunk);
    const staged = active.filter((hk) => hk.staged).length;
    const unstaged = active.filter((hk) => !hk.staged).length;
    return { total: active.length, staged, unstaged };
  }

  function getFileLineCounts(file) {
    let additions = 0;
    let deletions = 0;
    for (const hk of file.hunks.filter(isActiveHunk)) {
      for (const ln of hk.lines) {
        if (ln.t === 'add') additions++;
        else if (ln.t === 'del') deletions++;
      }
    }
    return { additions, deletions };
  }

  const AVATAR_COLORS = ['#3b82f6', '#8b5cf6', '#0d9488', '#d97706', '#ec4899', '#0ea5b7'];

  function authorColor(name) {
    let hash = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i++) hash = ((hash * 31) + s.charCodeAt(i)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  function formatCommitDate(d = new Date()) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const dd = String(d.getDate()).padStart(2, '0');
    const mon = months[d.getMonth()];
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${dd} ${mon} ${yyyy} ${hh}:${mm}`;
  }

  function highlightAll(text, query) {
    const src = String(text ?? '');
    if (!query) return src;
    const lower = src.toLowerCase();
    const q = query.toLowerCase();
    const out = [];
    let pos = 0;
    while (pos < src.length) {
      const idx = lower.indexOf(q, pos);
      if (idx < 0) { out.push(src.slice(pos)); break; }
      if (idx > pos) out.push(src.slice(pos, idx));
      out.push(h('mark', { className: 'hl' }, src.slice(idx, idx + q.length)));
      pos = idx + q.length;
    }
    return out.length ? out : src;
  }

  function getUnresolvedConflicts() {
    return state.conflictMode ? state.conflictFiles.filter((f) => !f.resolved) : [];
  }

  function getMergeStagedEntries() {
    if (!state.conflictMode) return [];
    const entries = state.conflictAutoMerged.map((f) => ({ path: f.path, st: f.st, autoMerged: true }));
    for (const cf of state.conflictFiles) {
      if (!cf.resolved) continue;
      if (!entries.some((e) => e.path === cf.path)) {
        entries.push({ path: cf.path, st: cf.choice === 'delete' ? 'D' : 'M', fromConflict: true });
      }
    }
    return entries;
  }

  function getDirtySummary() {
    if (state.conflictMode) {
      const unresolved = getUnresolvedConflicts();
      const mergeStaged = getMergeStagedEntries();
      return {
        unstagedFiles: [],
        stagedFiles: mergeStaged,
        totalChanged: unresolved.length + mergeStaged.length
      };
    }
    const unstagedFiles = [];
    const stagedFiles = [];
    for (const f of state.files) {
      const c = getFileCounts(f);
      if (c.unstaged > 0) unstagedFiles.push(f);
      if (c.staged > 0) stagedFiles.push(f);
    }
    const totalChanged = state.files.filter((f) => getFileCounts(f).total > 0).length;
    return { unstagedFiles, stagedFiles, totalChanged };
  }

  function statusClass(st) {
    return `st-${st || 'M'}`;
  }

  function aheadBehind(branch = state.currentBranch) {
    return state.aheadBehind[branch] || { ahead: 0, behind: 0 };
  }

  function isSandbox() {
    return state.runtime === 'sandbox';
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMsg, 'success'),
        () => showToast(successMsg, 'success')
      );
    } else {
      showToast(successMsg, 'success');
    }
  }

  function pushReflog(sha, commitId, action, msg) {
    state.reflog.unshift({ sha, commitId, action, msg, time: 'just now' });
    if (state.reflog.length > 10) state.reflog.pop();
  }

  function saveHistoryUndo(label, branch = state.currentBranch) {
    state.rebaseUndo = {
      commits: clone(state.commits),
      branches: clone(state.branches),
      aheadBehind: clone(state.aheadBehind),
      files: clone(state.files),
      tags: clone(state.tags),
      currentBranch: state.currentBranch,
      selectedCommitId: state.selectedCommitId,
      compareCommitId: state.compareCommitId,
      branch,
      label
    };
  }

  function toggleRuntime() {
    state.runtime = isSandbox() ? 'disk' : 'sandbox';
    state.contextMenu = null;
    if (isSandbox()) {
      state.branchFilters = state.branchFilters.filter((k) => !k.startsWith('remote:'));
      addLog('runtime -> sandbox', 'Browser Sandbox mode (isomorphic-git over IndexedDB — local-only Git)');
      showToast('Switched to Browser Sandbox (local Git only)', 'info');
    } else {
      addLog('runtime -> disk', 'Desktop / VS Code mode (system git CLI — full remotes & hooks)');
      showToast('Switched to Disk mode (full Git)', 'success');
    }
    render();
  }

  function exportSandboxZip() {
    addLog('zip export (with .git/)', 'Packaged Spectre workspace + local .git history into spectre-docs.zip (demo)');
    showToast('Exported spectre-docs.zip including local .git/', 'success');
    render();
  }

  function adjustAhead(delta) {
    if (!state.aheadBehind[state.currentBranch]) state.aheadBehind[state.currentBranch] = { ahead: 0, behind: 0 };
    const ab = state.aheadBehind[state.currentBranch];
    ab.ahead = Math.max(0, ab.ahead + delta);
  }

  function tipCommit(branchName) {
    return state.commits.find((c) => c.refs.some((r) => r.label === branchName && (r.kind === 'branch' || r.kind === 'main')));
  }

  function headCommit() {
    return tipCommit(state.currentBranch) || state.commits[0];
  }

  // ── Remote / tag / rebase helpers ──────────────────────────────────
  function remoteRefNames() {
    const names = [];
    for (const c of state.commits) {
      for (const r of c.refs) {
        if (r.kind === 'remote' && !names.includes(r.label)) names.push(r.label);
      }
    }
    return names.length ? names : ['origin/main'];
  }

  function unpushedTags() {
    return state.tags.filter((t) => !t.pushed);
  }

  function randomFullSha() {
    let out = '';
    while (out.length < 40) out += randomSha();
    return out.slice(0, 40);
  }

  function findCommitByRefKey(key) {
    if (!key) return null;
    const i = key.indexOf(':');
    if (i < 0) return null;
    const type = key.slice(0, i);
    const value = key.slice(i + 1);
    if (type === 'branch') return tipCommit(value) || null;
    if (type === 'remote') {
      return state.commits.find((c) => c.refs.some((r) => r.label === value && r.kind === 'remote')) || null;
    }
    if (type === 'tag') {
      return state.commits.find((c) => c.refs.some((r) => r.label === value && r.kind === 'tag')) || null;
    }
    if (key.startsWith('commit:')) {
      const id = key.slice(7);
      return state.commits.find((c) => c.id === id) || null;
    }
    return null;
  }

  function rebaseBaseOptions(branch, extraCommitKey = null) {
    const opts = [];
    for (const b of state.branches) {
      if (b === branch) continue;
      const c = tipCommit(b);
      if (c) opts.push({ key: `branch:${b}`, label: b, commit: c });
    }
    for (const rb of remoteRefNames()) {
      const c = state.commits.find((x) => x.refs.some((r) => r.label === rb && r.kind === 'remote'));
      if (c) opts.push({ key: `remote:${rb}`, label: rb, commit: c });
    }
    for (const t of state.tags) {
      const c = findCommitByRefKey(`tag:${t.label}`);
      if (c) opts.push({ key: `tag:${t.label}`, label: t.label, commit: c });
    }
    if (extraCommitKey && extraCommitKey.startsWith('commit:')) {
      const ec = findCommitByRefKey(extraCommitKey);
      if (ec && !opts.some((o) => o.key === extraCommitKey)) {
        opts.push({ key: extraCommitKey, label: `${ec.sha} (commit)`, commit: ec });
      }
    }
    return opts;
  }

  function defaultRebaseBase(branch, baseOpts) {
    if (branch !== 'main' && baseOpts.some((o) => o.key === 'branch:main')) return 'branch:main';
    const remoteMain = baseOpts.find((o) => o.key === 'remote:origin/main');
    if (remoteMain) return remoteMain.key;
    return baseOpts[0] ? baseOpts[0].key : null;
  }

  function replayCommitsFor(branch, baseCommit) {
    const tip = tipCommit(branch);
    if (!tip || !baseCommit) return [];
    const baseIds = reachableIdsFrom([baseCommit]);
    const tipIds = reachableIdsFrom([tip]);
    // state.commits is newest-first; the rebase todo list is oldest-first.
    return state.commits.filter((c) => tipIds.has(c.id) && !baseIds.has(c.id)).reverse();
  }

  function rebaseRowsFor(branch, ontoKey, preserveRows = null) {
    const opts = rebaseBaseOptions(branch, ontoKey);
    const baseOpt = opts.find((o) => o.key === ontoKey)
      || opts.find((o) => o.key === defaultRebaseBase(branch, opts))
      || null;
    const baseCommit = baseOpt ? baseOpt.commit : null;
    const commits = baseCommit ? replayCommitsFor(branch, baseCommit) : [];
    const byId = new Map((preserveRows || []).map((r) => [r.id, r]));
    const rows = commits.map((c) => {
      const old = byId.get(c.id);
      return {
        id: c.id,
        sha: c.sha,
        msg: c.msg,
        origMsg: c.msg,
        action: old ? old.action : 'pick',
        reword: old && old.reword !== undefined ? old.reword : c.msg
      };
    });
    return { baseOpt, baseCommit, rows, options: opts };
  }

  function createRebaseDraft(branch = state.currentBranch, ontoKey = null, keep = null) {
    const targetBranch = state.branches.includes(branch) ? branch : state.currentBranch;
    const opts = rebaseBaseOptions(targetBranch, ontoKey || (keep && keep.ontoKey));
    const keepKey = keep && keep.ontoKey && opts.some((o) => o.key === keep.ontoKey) ? keep.ontoKey : null;
    const resolvedKey = ontoKey && opts.some((o) => o.key === ontoKey)
      ? ontoKey
      : (keepKey || defaultRebaseBase(targetBranch, opts));
    const built = rebaseRowsFor(targetBranch, resolvedKey, keep ? keep.rows : null);
    return {
      branch: targetBranch,
      ontoKey: resolvedKey,
      rows: built.rows,
      originalOrder: built.rows.map((r) => r.id),
      autosquash: keep ? Boolean(keep.autosquash) : false,
      simulateConflict: keep ? Boolean(keep.simulateConflict) : false,
      attempted: false
    };
  }

  function mergeFiles(a, b) {
    const out = (a || []).map((f) => ({ ...f }));
    for (const f of b || []) {
      if (!out.some((x) => x.path === f.path)) out.push({ ...f });
    }
    return out;
  }

  function computeRebaseResult(draft) {
    const opts = rebaseBaseOptions(draft.branch, draft.ontoKey);
    const baseOpt = opts.find((o) => o.key === draft.ontoKey) || null;
    const byId = new Map(state.commits.map((c) => [c.id, c]));
    const errors = [];
    const warnings = [];
    const results = [];
    const rows = draft.rows || [];
    rows.forEach((row) => {
      const commit = byId.get(row.id);
      if (!commit) {
        errors.push(`Commit ${row.sha} is no longer available.`);
        return;
      }
      const action = row.action;
      if (action === 'drop') return;
      const reworded = action === 'reword' ? String(row.reword || '').trim() : '';
      if (action === 'reword' && !reworded) {
        errors.push(`Commit ${row.sha} needs a message when its action is Reword.`);
      }
      if ((action === 'squash' || action === 'fixup') && results.length === 0) {
        errors.push(`${row.sha} can't be ${action === 'squash' ? 'squashed' : 'fixed up'} — there is no earlier kept commit. Use Pick or Reword.`);
        return;
      }
      if (action === 'squash' && results.length > 0) {
        const prev = results[results.length - 1];
        prev.sources.push(row.id);
        prev.kinds.push('squash');
        prev.files = mergeFiles(prev.files, commit.files);
        const extra = String(row.reword || row.msg || '').trim();
        if (extra) prev.msg = `${prev.msg}\n\n${extra}`;
        return;
      }
      if (action === 'fixup' && results.length > 0) {
        const prev = results[results.length - 1];
        prev.sources.push(row.id);
        prev.kinds.push('fixup');
        prev.files = mergeFiles(prev.files, commit.files);
        return;
      }
      results.push({
        id: commit.id,
        sha: commit.sha,
        msg: action === 'reword' ? reworded : commit.msg,
        author: commit.author,
        initials: commit.initials,
        files: commit.files.map((f) => ({ ...f })),
        sources: [row.id],
        kinds: [action],
        editAfter: action === 'edit'
      });
    });
    const droppedCount = rows.filter((r) => r.action === 'drop').length;
    const reordered = rows.map((r) => r.id).join('|') !== (draft.originalOrder || []).join('|');
    const rewritten = rows.some((r) => r.action !== 'pick') || reordered;
    if (rows.length === 0) {
      warnings.push(baseOpt
        ? `No commits to replay — ${draft.branch} is already based on ${baseOpt.label}.`
        : 'Choose a base commit to replay onto.');
    } else if (results.length === 0 && errors.length === 0) {
      warnings.push(`All ${rows.length} commit(s) will be dropped — ${draft.branch} will point at ${baseOpt ? baseOpt.label : 'the base'}.`);
    }
    if (rewritten && hasUpstream(draft.branch) && results.length > 0) {
      warnings.push(`History will be rewritten — Force push (--force-with-lease) will be needed to update origin/${draft.branch}.`);
    }
    const baseLabel = baseOpt ? baseOpt.label : 'base';
    const commandParts = ['git', 'rebase', '-i'];
    if (draft.autosquash) commandParts.push('--autosquash');
    commandParts.push(baseLabel);
    return {
      baseOpt,
      baseCommit: baseOpt ? baseOpt.commit : null,
      baseLabel,
      results,
      errors,
      warnings,
      rows,
      droppedCount,
      rewritten: rewritten && results.length > 0,
      command: commandParts.join(' '),
      empty: rows.length === 0,
      allDropped: rows.length > 0 && results.length === 0 && errors.length === 0,
      conflictIndex: draft.simulateConflict && results.length > 0 ? Math.min(1, results.length - 1) : null,
      editIndex: results.findIndex((r) => r.editAfter)
    };
  }

  // ── Repository ref filtering (Fork-style) ──────────────────────────
  function parseRefFilterKey(key) {
    const i = key.indexOf(':');
    return { type: key.slice(0, i), value: key.slice(i + 1) };
  }

  function refFilterLabel(key) {
    const { type, value } = parseRefFilterKey(key);
    return type === 'folder' ? `${value}/*` : value;
  }

  function refFilterIcon(key) {
    const { type } = parseRefFilterKey(key);
    if (type === 'folder') return 'folder';
    if (type === 'remote') return 'cloud';
    if (type === 'tag') return 'tag';
    return 'branch';
  }

  function refFilterTip(key) {
    const { type, value } = parseRefFilterKey(key);
    const noun = type === 'folder'
      ? `folder ${value}/`
      : type === 'tag'
        ? `tag ${value}`
        : type === 'remote'
          ? `remote ${value}`
          : `branch ${value}`;
    return `Filter commits by ${noun} · Ctrl/⌘-click to add to the filter`;
  }

  function highlightText(text, query) {
    if (!query) return text;
    const idx = text.toLowerCase().indexOf(query.toLowerCase());
    if (idx < 0) return text;
    return [
      text.slice(0, idx),
      h('mark', { className: 'hl' }, text.slice(idx, idx + query.length)),
      text.slice(idx + query.length)
    ];
  }

  function reachableIdsFrom(roots) {
    const ids = new Set();
    const byId = new Map(state.commits.map((c) => [c.id, c]));
    const stack = roots.filter(Boolean).map((c) => c.id);
    while (stack.length) {
      const id = stack.pop();
      if (ids.has(id)) continue;
      const c = byId.get(id);
      if (!c) continue;
      ids.add(id);
      for (const p of c.parents) stack.push(p);
    }
    return ids;
  }

  function getBranchFilteredCommits() {
    if (state.branchFilters.length === 0) return state.commits;
    const roots = [];
    for (const key of state.branchFilters) {
      const { type, value } = parseRefFilterKey(key);
      if (type === 'branch') {
        roots.push(tipCommit(value));
      } else if (type === 'folder') {
        for (const b of state.branches) {
          if (b.startsWith(value + '/') && !state.hiddenRefs.includes(`branch:${b}`)) roots.push(tipCommit(b));
        }
      } else if (type === 'remote') {
        roots.push(state.commits.find((c) => c.refs.some((r) => r.label === value && r.kind === 'remote')));
      } else if (type === 'tag') {
        roots.push(state.commits.find((c) => c.refs.some((r) => r.label === value && r.kind === 'tag')));
      }
    }
    const ids = reachableIdsFrom(roots);
    return state.commits.filter((c) => ids.has(c.id));
  }

  function isRefFilterActive(key) {
    return state.branchFilters.includes(key);
  }

  function isRefHidden(r) {
    const hid = state.hiddenRefs;
    if (hid.includes(`branch:${r.label}`) || hid.includes(`remote:${r.label}`) || hid.includes(`tag:${r.label}`)) return true;
    if ((r.kind === 'branch' || r.kind === 'main') && r.label.includes('/')) {
      if (hid.includes(`folder:${r.label.split('/')[0]}`)) return true;
    }
    return false;
  }

  function isActiveBranchFilter() {
    return state.branchFilters.length === 1 && state.branchFilters[0] === `branch:${state.currentBranch}`;
  }

  // ── Commit search (Fork-style: field + scope, single search surface) ──
  function commitMatchesSearch(commit, q) {
    if (!q) return true;
    switch (state.searchField) {
      case 'author':
        return `${commit.author} ${commit.initials || ''}`.toLowerCase().includes(q);
      case 'path':
        return commit.files.some((f) => f.path.toLowerCase().includes(q));
      case 'content': {
        for (const f of commit.files) {
          const data = getCommitDiffData(commit, f);
          const lines = [...(data.old || []), ...(data.new || [])];
          if (lines.some((line) => String(line).toLowerCase().includes(q))) return true;
        }
        return false;
      }
      case 'message':
      default:
        return `${commit.msg} ${commit.body || ''}`.toLowerCase().includes(q);
    }
  }

  function getGraphCommits() {
    const branchFiltered = getBranchFilteredCommits();
    const q = state.graphSearch.trim().toLowerCase();
    if (!q) return branchFiltered;
    let scopeIds = null;
    if (state.searchScope === 'branch') {
      const tip = tipCommit(state.currentBranch);
      if (tip) scopeIds = reachableIdsFrom([tip]);
    }
    return branchFiltered.filter((c) => {
      if (scopeIds && !scopeIds.has(c.id)) return false;
      return commitMatchesSearch(c, q);
    });
  }

  function syncSelectionToFilters() {
    const visible = getBranchFilteredCommits();
    const visibleIds = new Set(visible.map((c) => c.id));
    if (state.compareCommitId && !visibleIds.has(state.compareCommitId)) state.compareCommitId = null;
    if (!visibleIds.has(state.selectedCommitId)) {
      const next = visible[0] || state.commits[0];
      if (next) state.selectedCommitId = next.id;
      state.changesSelectedFile = null;
    }
  }

  function nowTime() {
    const d = new Date();
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  }

  function randomSha() {
    return Math.floor(Math.random() * 0xfffffff).toString(16).padStart(7, '0');
  }

  function addLog(cmd, out, opts = {}) {
    const exitCode = opts.exitCode !== undefined ? opts.exitCode : 0;
    const durationMs = opts.durationMs !== undefined ? opts.durationMs : Math.floor(14 + Math.random() * 44);
    const kind = opts.kind || (exitCode !== 0 ? 'error' : 'git');
    const expanded = Boolean(opts.expanded || exitCode !== 0);
    state.logEntries.unshift({ id: ++logSeq, ts: nowTime(), cmd, out, exitCode, durationMs, kind, expanded });
    if (state.logEntries.length > 50) state.logEntries.pop();
    if (exitCode !== 0 && (!state.consoleOpen || state.consoleMinimized || state.consoleTab !== 'activity')) {
      state.hasUnreadLogError = true;
    }
  }

  function showToast(msg, kind = 'info', action = null) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      setTimeout(() => el.remove(), 230);
    };
    const hasAction = Boolean(action && action.label && typeof action.onClick === 'function');
    const el = h('div', { className: `toast toast-${kind}${hasAction ? ' has-action' : ''}`, role: 'status' },
      h('span', { className: 'toast-msg' }, msg),
      hasAction
        ? h('button', {
            type: 'button',
            className: 'toast-action',
            onClick: () => {
              dismiss();
              action.onClick();
            }
          }, action.label)
        : null
    );
    root.appendChild(el);
    setTimeout(dismiss, hasAction ? 4200 : 2600);
  }

  function setTheme(theme) {
    state.theme = theme;
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('spectre_git_proto_theme', theme); } catch { /* ignore */ }
    render();
  }

  // ════════════════════════════════════════════════════════════════════
  // 5. Actions
  // ════════════════════════════════════════════════════════════════════
  function stageFile(path) {
    const f = state.files.find((x) => x.path === path);
    if (!f) return;
    f.hunks.forEach((hk) => { if (isActiveHunk(hk)) hk.staged = true; });
    addLog(`git add -- ${path}`, `staged ${getFileCounts(f).staged} hunk(s)`);
    showToast(`Staged ${path}`, 'success');
    render();
  }

  function unstageFile(path) {
    const f = state.files.find((x) => x.path === path);
    if (!f) return;
    f.hunks.forEach((hk) => { if (isActiveHunk(hk)) hk.staged = false; });
    addLog(`git restore --staged -- ${path}`, 'unstaged file');
    render();
  }

  function stageAll() {
    state.files.forEach((f) => f.hunks.forEach((hk) => { if (isActiveHunk(hk)) hk.staged = true; }));
    addLog('git add -A', 'staged all working tree changes');
    showToast('Staged all changes', 'success');
    render();
  }

  function unstageAll() {
    state.files.forEach((f) => f.hunks.forEach((hk) => { if (isActiveHunk(hk)) hk.staged = false; }));
    addLog('git restore --staged .', 'unstaged all changes');
    render();
  }

  function stageFolder(folderPath, files) {
    let count = 0;
    for (const f of files) {
      f.hunks.forEach((hk) => { if (isActiveHunk(hk) && !hk.staged) { hk.staged = true; count += 1; } });
    }
    if (count > 0) {
      addLog(`git add -- ${folderPath}/`, `staged ${count} hunk(s) across ${files.length} file(s)`);
      showToast(`Staged ${folderPath}/ (${files.length} file${files.length === 1 ? '' : 's'})`, 'success');
    }
    render();
  }

  function unstageFolder(folderPath, files) {
    let count = 0;
    for (const f of files) {
      f.hunks.forEach((hk) => { if (isActiveHunk(hk) && hk.staged) { hk.staged = false; count += 1; } });
    }
    if (count > 0) {
      addLog(`git restore --staged -- ${folderPath}/`, `unstaged ${count} hunk(s) across ${files.length} file(s)`);
      showToast(`Unstaged ${folderPath}/ (${files.length} file${files.length === 1 ? '' : 's'})`, 'info');
    }
    render();
  }

  function clearLineSelection() {
    state.selectedLines = {};
    state.lastSelectedLine = null;
  }

  function hunkSelectionKey(filePath, hunkId) {
    return `${filePath}::${hunkId}`;
  }

  function getSelectedLineSet(filePath, hunkId) {
    const key = hunkSelectionKey(filePath, hunkId);
    const arr = state.selectedLines[key];
    return Array.isArray(arr) ? new Set(arr) : new Set();
  }

  function toggleLineSelect(filePath, hunkId, lineIdx, shiftKey, lines) {
    const key = hunkSelectionKey(filePath, hunkId);
    const prev = getSelectedLineSet(filePath, hunkId);
    // Keep selection scoped to one hunk so actions stay unambiguous.
    const next = state.lastSelectedLine && state.lastSelectedLine.hunkKey === key ? prev : new Set();
    if (shiftKey && state.lastSelectedLine && state.lastSelectedLine.hunkKey === key) {
      const a = Math.min(state.lastSelectedLine.idx, lineIdx);
      const b = Math.max(state.lastSelectedLine.idx, lineIdx);
      for (let i = a; i <= b; i++) {
        if (lines[i] && (lines[i].t === 'add' || lines[i].t === 'del')) next.add(i);
      }
    } else {
      if (next.has(lineIdx)) next.delete(lineIdx);
      else next.add(lineIdx);
    }
    state.selectedLines = next.size > 0 ? { [key]: [...next].sort((x, y) => x - y) } : {};
    state.lastSelectedLine = next.size > 0 ? { hunkKey: key, idx: lineIdx } : null;
    render();
  }

  function stageSelectedLines(filePath, hunkId, toStaged) {
    const f = state.files.find((x) => x.path === filePath);
    if (!f) return;
    const idx = f.hunks.findIndex((x) => x.id === hunkId);
    if (idx < 0) return;
    const hk = f.hunks[idx];
    const fullDiff = getLocalFileDiff(f);
    const activeHunks = f.hunks.filter(isActiveHunk);
    const viewIdx = activeHunks.indexOf(hk);
    const view = buildLocalHunkView(f, hk, activeHunks, viewIdx, fullDiff);
    const sel = getSelectedLineSet(filePath, hunkId);
    const changedIndices = view.lines
      .map((l, i) => (l.t === 'add' || l.t === 'del' ? i : -1))
      .filter((i) => i >= 0);
    const chosen = changedIndices.filter((i) => sel.has(i));
    if (chosen.length === 0) return;
    if (chosen.length === changedIndices.length) {
      clearLineSelection();
      toggleHunkStage(filePath, hunkId, toStaged);
      return;
    }

    const label = extractHunkLabel(view.header);
    const mkSubHeader = (lines) => {
      const oldA = lineNums(lines, 'old');
      const newA = lineNums(lines, 'nw');
      return formatHunkHeader(oldA.length ? Math.min(...oldA) : 1, oldA.length, newA.length ? Math.min(...newA) : 1, newA.length, label);
    };

    const splitLines = [];
    const remainLines = [];
    view.lines.forEach((ln, i) => {
      if (ln.t === 'ctx') {
        splitLines.push({ ...ln });
        remainLines.push({ ...ln });
      } else if (sel.has(i)) {
        splitLines.push({ ...ln });
        if (ln.t === 'add') remainLines.push({ t: 'ctx', old: ln.nw, nw: ln.nw, c: ln.c });
        // selected del omitted from remaining (already removed in split)
      } else {
        remainLines.push({ ...ln });
        if (ln.t === 'del') splitLines.push({ t: 'ctx', old: ln.old, nw: ln.old, c: ln.c });
      }
    });

    const remainHk = {
      ...hk,
      lines: remainLines,
      header: mkSubHeader(remainLines),
      detached: true,
      staged: !toStaged
    };
    const splitHk = {
      id: `${hk.id}-l${Date.now()}`,
      lines: splitLines,
      header: mkSubHeader(splitLines),
      detached: true,
      staged: toStaged,
      discarded: false,
      committed: false,
      stashed: false
    };
    f.hunks.splice(idx, 1, remainHk, splitHk);
    clearLineSelection();
    addLog(
      toStaged ? 'git apply --cached --unidiff-zero -' : 'git apply --cached -R --unidiff-zero -',
      `${toStaged ? 'staged' : 'unstaged'} ${chosen.length} line(s) in ${filePath}`
    );
    showToast(`${toStaged ? 'Staged' : 'Unstaged'} ${chosen.length} line${chosen.length === 1 ? '' : 's'} in ${filePath}`, 'success');
    render();
  }

  function discardSelectedLines(filePath, hunkId) {
    const f = state.files.find((x) => x.path === filePath);
    if (!f) return;
    const idx = f.hunks.findIndex((x) => x.id === hunkId);
    if (idx < 0) return;
    const hk = f.hunks[idx];
    const fullDiff = getLocalFileDiff(f);
    const activeHunks = f.hunks.filter(isActiveHunk);
    const view = buildLocalHunkView(f, hk, activeHunks, activeHunks.indexOf(hk), fullDiff);
    const sel = getSelectedLineSet(filePath, hunkId);
    if (sel.size === 0) return;

    saveHistoryUndo(`discard lines in ${filePath}`);
    const nextLines = [];
    let removed = 0;
    view.lines.forEach((ln, i) => {
      if (sel.has(i) && (ln.t === 'add' || ln.t === 'del')) {
        removed += 1;
        if (ln.t === 'del') nextLines.push({ t: 'ctx', old: ln.old, nw: ln.old, c: ln.c });
      } else {
        nextLines.push({ ...ln });
      }
    });
    const hasRemainingChanges = nextLines.some((l) => l.t === 'add' || l.t === 'del');
    if (!hasRemainingChanges) {
      hk.discarded = true;
      hk.staged = false;
    } else {
      const label = extractHunkLabel(view.header);
      const oldA = lineNums(nextLines, 'old');
      const newA = lineNums(nextLines, 'nw');
      hk.lines = nextLines;
      hk.header = formatHunkHeader(oldA.length ? Math.min(...oldA) : 1, oldA.length, newA.length ? Math.min(...newA) : 1, newA.length, label);
      hk.detached = true;
    }
    clearLineSelection();
    addLog('git apply -R --unidiff-zero -', `discarded ${removed} line(s) in ${filePath}`);
    showToast(`Discarded ${removed} line${removed === 1 ? '' : 's'} — Undo available`, 'warn');
    render();
  }

  function discardFileChanges(filePath) {
    const f = state.files.find((x) => x.path === filePath);
    if (!f) return;
    saveHistoryUndo(`discard ${filePath}`);
    f.hunks.forEach((hk) => { if (isActiveHunk(hk)) { hk.staged = false; hk.discarded = true; } });
    clearLineSelection();
    const isUntracked = f.status === 'U';
    addLog(isUntracked ? `rm -- ${filePath}` : `git checkout -- ${filePath}`, isUntracked ? 'removed untracked file' : 'discarded working tree changes');
    showToast(`${isUntracked ? 'Removed' : 'Discarded'} ${filePath} — Undo available`, 'warn');
    render();
  }

  function stashSingleFile(filePath) {
    const f = state.files.find((x) => x.path === filePath);
    if (!f) return;
    const active = f.hunks.filter(isActiveHunk);
    if (active.length === 0) return;
    const snapHunks = active.map((hk) => ({ id: hk.id, staged: Boolean(hk.staged) }));
    active.forEach((hk) => { hk.stashed = true; hk.staged = false; });
    const leaf = filePath.split('/').pop();
    const st = {
      id: 'stash@{0}',
      msg: `wip ${leaf}`,
      branch: state.currentBranch,
      time: 'just now',
      files: [filePath],
      snapshot: [{ path: filePath, hunks: snapHunks }]
    };
    state.stashes.unshift(st);
    reindexStashes();
    state.selectedStashIdx = 0;
    clearLineSelection();
    addLog(`git stash push -m "wip ${leaf}" -- ${filePath}`, `Saved ${filePath} to ${st.id}`);
    showToast(`Stashed ${filePath} as ${st.id}`, 'success');
    render();
  }

  function ignorePattern(pattern, targetPath) {
    if (!state.ignoredPatterns.includes(pattern)) state.ignoredPatterns.push(pattern);
    let hiddenCount = 0;
    for (const f of state.files) {
      if (f.status !== 'U') continue;
      const base = f.path.split('/').pop();
      const matched = pattern === base
        || (pattern.startsWith('*.') && base.endsWith(pattern.slice(1)))
        || (pattern.endsWith('/') && f.path.startsWith(pattern));
      if (matched) {
        f.hunks.forEach((hk) => { if (isActiveHunk(hk)) hk.discarded = true; });
        hiddenCount += 1;
      }
    }
    addLog(`echo "${pattern}" >> .gitignore`, `Added "${pattern}" to .gitignore${hiddenCount ? ` (hid ${hiddenCount} untracked file)` : ''}`);
    showToast(`Added "${pattern}" to .gitignore`, 'success');
    render();
  }

  function openFileHistory(filePath, tab = 'history') {
    if (state.gitView !== 'history') state.fileHistoryReturnView = state.gitView;
    state.railView = 'git';
    state.gitView = 'history';
    state.fileHistoryPath = filePath;
    state.fileHistoryTab = tab;
    const commits = getCommitsForFile(filePath);
    state.fileHistoryCommitId = commits[0] ? commits[0].id : (state.commits[0] && state.commits[0].id);
    state.mobileSidebarOpen = false;
    render();
  }

  function getCommitsForFile(filePath) {
    const exact = state.commits.filter((c) => c.files.some((f) => f.path === filePath));
    if (exact.length >= 2) return exact;
    // Ensure every demo file shows meaningful history in the prototype
    const extras = state.commits.filter((c) => !exact.includes(c)).slice(0, Math.max(0, 3 - exact.length));
    return [...exact, ...extras];
  }

  function navigateHunk(delta) {
    const hunks = Array.from(document.querySelectorAll('.hunk-scroll .local-hunk'));
    if (hunks.length === 0) return;
    let next = state.hunkNavIdx;
    if (next < 0 || next >= hunks.length) next = delta > 0 ? 0 : hunks.length - 1;
    else next = (next + delta + hunks.length) % hunks.length;
    state.hunkNavIdx = next;
    const el = hunks[next];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('hunk-flash');
      void el.offsetWidth;
      el.classList.add('hunk-flash');
      setTimeout(() => el.classList.remove('hunk-flash'), 900);
    }
  }

  function toggleHunkStage(filePath, hunkId, toStaged) {
    const f = state.files.find((x) => x.path === filePath);
    if (!f) return;
    const hk = f.hunks.find((x) => x.id === hunkId);
    if (!hk) return;
    state.pendingDiscardHunk = null;
    hk.staged = toStaged;
    addLog(
      toStaged ? 'git apply --cached --unidiff-zero -' : 'git apply --cached -R --unidiff-zero -',
      `${toStaged ? 'staged' : 'unstaged'} hunk ${hunkId} in ${filePath}`
    );
    render();
  }

  function discardHunk(filePath, hunkId) {
    const f = state.files.find((x) => x.path === filePath);
    if (!f) return;
    const hk = f.hunks.find((x) => x.id === hunkId);
    if (!hk) return;
    state.pendingDiscardHunk = null;
    hk.discarded = true;
    hk.staged = false;
    addLog('git apply -R --unidiff-zero -', `discarded hunk ${hunkId} in ${filePath}`);
    showToast(`Discarded hunk in ${filePath}`, 'warn');
    render();
  }

  function performCommit() {
    state.commitMenuOpen = false;
    const { stagedFiles } = getDirtySummary();
    const head = headCommit();

    if (!state.amendMode && stagedFiles.length === 0) {
      showToast('Stage at least one hunk or file first', 'warn');
      return false;
    }
    const subject = state.commitSubject.trim() || (state.amendMode ? head.msg : '');
    if (!subject) {
      showToast('Enter a commit subject line', 'warn');
      return false;
    }
    const body = state.commitBody.trim();

    if (state.amendMode) {
      head.msg = subject;
      if (body) head.body = body;
      for (const f of stagedFiles) {
        const lc = getFileLineCounts(f);
        const existing = head.files.find((x) => x.path === f.path);
        if (existing) {
          existing.add += lc.additions;
          existing.del += lc.deletions;
          existing.st = f.status;
        } else {
          head.files.push({ path: f.path, st: f.status, add: lc.additions, del: lc.deletions });
        }
      }
      addLog(`git commit --amend -m "${subject}"`, `amended ${head.sha}`);
      showToast(`Amended ${head.sha}`, 'success');
    } else {
      const newSha = randomSha();
      const commitFiles = stagedFiles.map((f) => {
        const lc = getFileLineCounts(f);
        return { path: f.path, st: f.status, add: lc.additions, del: lc.deletions };
      });
      for (const c of state.commits) {
        c.refs = c.refs.filter((r) => !(r.label === state.currentBranch && (r.kind === 'branch' || r.kind === 'main')));
      }
      const newCommit = {
        id: 'c-' + Date.now(),
        sha: newSha,
        fullSha: newSha + '9e024a11b5cc7890123456789abcdef012',
        msg: subject,
        body,
        author: state.author.name,
        initials: state.author.initials,
        time: 'just now',
        date: formatCommitDate(new Date()),
        parents: [head.id],
        lane: 0,
        refs: [{ label: state.currentBranch, kind: state.currentBranch === 'main' ? 'main' : 'branch' }],
        branch: state.currentBranch,
        files: commitFiles
      };
      state.commits.unshift(newCommit);
      state.selectedCommitId = newCommit.id;
      state.compareCommitId = null;
      state.changesSelectedFile = null;
      adjustAhead(1);
      pushReflog(newSha, newCommit.id, 'commit', subject);
      addLog(`git commit -m "${subject}"`, `[${state.currentBranch} ${newSha}] ${stagedFiles.length} file(s) changed`);
      showToast(`Committed ${newSha} — added to Commit Graph`, 'success');
    }

    // Remove committed hunks from the working tree
    for (const f of state.files) {
      f.hunks.forEach((hk) => {
        if (hk.staged) {
          hk.staged = false;
          hk.committed = true;
        }
      });
    }
    state.commitSubject = '';
    state.commitBody = '';
    state.amendMode = false;
    render();
    return true;
  }

  function commitAndPush() {
    state.commitMenuOpen = false;
    const ok = performCommit();
    if (!ok) {
      render();
      return;
    }
    if (aheadBehind().ahead > 0) pushBranch();
    else render();
  }

  function amendFromMenu() {
    state.commitMenuOpen = false;
    state.amendMode = true;
    if (!state.commitSubject.trim()) state.commitSubject = headCommit().msg;
    render();
  }

  function switchBranch(name) {
    if (name === state.currentBranch && !state.detachedHead) {
      state.branchPopoverOpen = false;
      render();
      return;
    }
    // Fork-style: keep "Filter by active branch" tracking the new branch.
    const trackedActiveFilter = isActiveBranchFilter();
    state.currentBranch = name;
    state.detachedHead = null;
    if (trackedActiveFilter) state.branchFilters = [`branch:${name}`];
    state.branchPopoverOpen = false;
    state.mobileSidebarOpen = false;
    const tip = headCommit();
    if (tip) pushReflog(tip.sha, tip.id, 'checkout', `moving to ${name}`);
    addLog(`git switch ${name}`, `Switched to branch '${name}'`);
    showToast(`Checked out ${name}`, 'success');
    render();
  }

  function checkoutDetachedCommit(commitId) {
    const c = state.commits.find((x) => x.id === commitId);
    if (!c) return;
    const prevBranch = state.detachedHead ? state.detachedHead.prevBranch : state.currentBranch;
    state.detachedHead = { sha: c.sha, commitId: c.id, prevBranch };
    state.selectedCommitId = c.id;
    state.branchPopoverOpen = false;
    pushReflog(c.sha, c.id, 'checkout', `moving to ${c.sha} (detached)`);
    addLog(`git checkout --detach ${c.sha}`, `Note: switching to '${c.sha}'. You are in 'detached HEAD' state.`);
    showToast(`HEAD detached at ${c.sha}`, 'warn');
    render();
  }

  function returnFromDetachedHead() {
    if (!state.detachedHead) return;
    const target = state.detachedHead.prevBranch || state.currentBranch;
    switchBranch(target);
  }

  function simulateNonGitRepo() {
    state.repoInitialized = false;
    state.conflictMode = false;
    state.detachedHead = null;
    state.railView = 'git';
    addLog('git rev-parse --is-inside-work-tree', 'fatal: not a git repository (or any of the parent directories): .git', {
      exitCode: 128,
      durationMs: 9,
      kind: 'error',
      expanded: true
    });
    showToast('Switched to non-Git folder state', 'info');
    render();
  }

  function initializeRepository() {
    state.repoInitialized = true;
    state.detachedHead = null;
    addLog('git init -b main', 'Initialized empty Git repository in D:/GitHub/Spectre/.git/');
    if (state.initGitignorePreset !== 'none') {
      addLog(`write .gitignore (${state.initGitignorePreset})`, `Created .gitignore using ${state.initGitignorePreset} template`);
    }
    showToast('Initialized Git repository on branch main', 'success');
    render();
  }

  function restoreDemoRepository() {
    state.repoInitialized = true;
    addLog('workspace -> restore demo', 'Loaded Spectre demo repository');
    showToast('Restored Spectre demo repository', 'info');
    render();
  }

  function openCloneDialog() {
    if (isSandbox()) {
      showToast('Browser Sandbox cannot clone remote repositories — switch to Disk mode.', 'warn');
      return;
    }
    state.gitDialog = 'clone';
    state.stashMenuOpen = false;
    state.undoMenuOpen = false;
    state.contextMenu = null;
    state.repoMenuOpen = false;
    state.cloneDraft = {
      url: 'https://github.com/a-chhiong/Spectre.git',
      dir: 'D:/GitHub/Spectre',
      customDir: false,
      branch: '',
      shallow: false,
      submodules: true,
      error: null
    };
    state.railView = 'git';
    render();
  }

  function submitCloneDialog() {
    const d = state.cloneDraft;
    if (!d) return;
    const url = d.url.trim();
    const dir = d.dir.trim();
    if (!url || !/^(https?:\/\/|git@|ssh:\/\/|\/|[A-Za-z]:[\\/])/.test(url)) {
      d.error = 'Enter a valid repository URL (https://, ssh://, git@, or local path).';
      render();
      return;
    }
    if (!dir) {
      d.error = 'Enter a target folder path.';
      render();
      return;
    }
    const flags = [];
    if (d.shallow) flags.push('--depth 1');
    if (d.submodules) flags.push('--recurse-submodules');
    if (d.branch.trim()) flags.push(`-b ${d.branch.trim()}`);
    const cmd = `git clone ${flags.length ? flags.join(' ') + ' ' : ''}${url} ${dir}`;
    addLog(cmd, `Cloning into '${dir}'...\nReceiving objects: 100% (1428/1428), done.`);
    state.repoInitialized = true;
    state.detachedHead = null;
    state.gitDialog = null;
    state.cloneDraft = null;
    showToast(`Cloned into ${dir} (demo)`, 'success');
    render();
  }

  function toggleEdgeCaseFiles() {
    state.edgeFilesEnabled = !state.edgeFilesEnabled;
    if (state.edgeFilesEnabled) {
      const existing = new Set(state.files.map((f) => f.path));
      for (const ef of makeEdgeCaseFiles()) {
        if (!existing.has(ef.path)) state.files.push(ef);
      }
      state.railView = 'git';
      state.gitView = 'changes';
      state.selectedDiffFile = 'assets/brand-mark.png';
      addLog('demo -> edge-case files', 'Loaded binary PNG, rename/mode/EOL shell script & large JSON guard');
      showToast('Loaded binary, rename/mode & large-file examples', 'info');
    } else {
      state.files = state.files.filter((f) => !EDGE_CASE_PATHS.includes(f.path));
      if (EDGE_CASE_PATHS.includes(state.selectedDiffFile)) {
        state.selectedDiffFile = state.files[0] ? state.files[0].path : 'schema.dbml';
      }
      showToast('Removed edge-case demo files', 'info');
    }
    render();
  }

  function toggleRefFilter(key, additive) {
    const cur = state.branchFilters;
    const has = cur.includes(key);
    if (additive) {
      state.branchFilters = has ? cur.filter((k) => k !== key) : [...cur, key];
    } else {
      state.branchFilters = has && cur.length === 1 ? [] : [key];
    }
    if (state.branchFilters.length > 0) {
      state.railView = 'git';
      state.gitView = 'graph';
      state.mobileSidebarOpen = false;
    }
    syncSelectionToFilters();
    render();
  }

  function removeBranchFilter(key) {
    state.branchFilters = state.branchFilters.filter((k) => k !== key);
    syncSelectionToFilters();
    render();
  }

  function clearBranchFilters() {
    if (state.branchFilters.length === 0) return;
    state.branchFilters = [];
    render();
  }

  // ── Repository menu actions (Fork-style) ───────────────────────────
  function refreshRepository() {
    addLog('git status --porcelain=v2 --branch -z', `Repository refreshed (# branch.head ${state.currentBranch})`);
    showToast('Repository refreshed', 'success');
    render();
  }

  function notWired(label) {
    showToast(`${label} — not wired in this prototype yet`, 'info');
    render();
  }

  function copyRepoPath() {
    addLog('pwd', 'D:/GitHub/Spectre');
    copyText('D:/GitHub/Spectre', 'Copied repository path: D:/GitHub/Spectre');
    render();
  }

  function openRebaseFromMenu() {
    openRebaseDialog();
  }

  // ── Git dialogs (Push / Pull / Fetch / Save stash / New tag / Branch / Reset / Rename) ──
  function openGitDialog(type) {
    if (type === 'rebase') openRebaseDialog();
    else if (type === 'push') openPushDialog();
    else if (type === 'pull') openPullDialog();
    else if (type === 'fetch') openFetchDialog();
    else if (type === 'stash') openStashDialog();
    else if (type === 'tag') openTagDialog();
    else if (type === 'branch') openBranchDialog();
    else if (type === 'reset') openResetDialog(state.selectedCommitId);
    else if (type === 'rename') openRenameBranchDialog(state.currentBranch);
    else if (type === 'clone') openCloneDialog();
  }

  function closeGitDialog() {
    state.gitDialog = null;
    state.pushDraft = null;
    state.pullDraft = null;
    state.fetchDraft = null;
    state.stashDraft = null;
    state.tagDraft = null;
    state.branchDraft = null;
    state.resetDraft = null;
    state.renameDraft = null;
    state.rebaseDraft = null;
    state.cloneDraft = null;
    render();
  }

  function openRenameBranchDialog(oldName) {
    if (!oldName || oldName === 'main') return;
    state.gitDialog = 'rename';
    state.stashMenuOpen = false;
    state.undoMenuOpen = false;
    state.contextMenu = null;
    state.renameDraft = { oldName, newName: oldName, error: null };
    state.railView = 'git';
    render();
  }

  function submitRenameBranch() {
    const d = state.renameDraft;
    if (!d) return;
    const next = d.newName.trim();
    if (next === d.oldName) { closeGitDialog(); return; }
    const err = validateBranchName(next);
    if (err) {
      d.error = err;
      render();
      const el = document.getElementById('rename-branch-input');
      if (el) el.focus();
      return;
    }
    saveHistoryUndo(`rename branch ${d.oldName}`);
    const idx = state.branches.indexOf(d.oldName);
    if (idx >= 0) state.branches[idx] = next;
    if (next.includes('/')) state.sidebarExpanded[next.split('/')[0]] = true;
    for (const c of state.commits) {
      for (const r of c.refs) {
        if (r.label === d.oldName && (r.kind === 'branch' || r.kind === 'main')) r.label = next;
      }
    }
    if (state.aheadBehind[d.oldName]) {
      state.aheadBehind[next] = state.aheadBehind[d.oldName];
      delete state.aheadBehind[d.oldName];
    }
    if (state.currentBranch === d.oldName) state.currentBranch = next;
    state.branchFilters = state.branchFilters.map((k) => (k === `branch:${d.oldName}` ? `branch:${next}` : k));
    const head = headCommit();
    if (head) pushReflog(head.sha, head.id, 'branch', `renamed ${d.oldName} → ${next}`);
    state.gitDialog = null;
    state.renameDraft = null;
    addLog(`git branch -m ${d.oldName} ${next}`, `Renamed branch '${d.oldName}' to '${next}'`);
    showToast(`Renamed ${d.oldName} → ${next}`, 'success');
    render();
  }

  function openPushDialog(branch = state.currentBranch) {
    const b = state.branches.includes(branch) ? branch : state.currentBranch;
    state.gitDialog = 'push';
    state.stashMenuOpen = false;
    state.pushDraft = { branch: b, target: 'default', pushTags: false, forcePush: false, error: null };
    state.railView = 'git';
    render();
  }

  function openPullDialog() {
    const rbs = remoteRefNames();
    state.gitDialog = 'pull';
    state.stashMenuOpen = false;
    state.pullDraft = {
      remote: state.remotes[0]?.name || 'origin',
      remoteBranch: rbs[0],
      into: state.currentBranch,
      rebase: false,
      stash: false,
      error: null
    };
    state.railView = 'git';
    render();
  }

  function openFetchDialog() {
    state.gitDialog = 'fetch';
    state.stashMenuOpen = false;
    state.fetchDraft = { remote: state.remotes[0]?.name || 'origin', all: false };
    state.railView = 'git';
    render();
  }

  function openStashDialog() {
    const { totalChanged } = getDirtySummary();
    if (totalChanged === 0) {
      showToast('No local changes to stash', 'info');
      return;
    }
    state.gitDialog = 'stash';
    state.stashMenuOpen = false;
    state.stashDraft = { message: '', includeUntracked: false, error: null };
    state.railView = 'git';
    render();
  }

  function openTagDialog(targetId = null) {
    const head = headCommit();
    const resolvedTarget = targetId && state.commits.some((c) => c.id === targetId) ? targetId : (head ? head.id : null);
    state.gitDialog = 'tag';
    state.stashMenuOpen = false;
    state.contextMenu = null;
    state.tagDraft = { name: '', targetId: resolvedTarget, message: '', error: null };
    state.railView = 'git';
    render();
  }

  function openBranchDialog(targetId = null) {
    const head = headCommit();
    const resolvedTarget = targetId && state.commits.some((c) => c.id === targetId) ? targetId : (head ? head.id : null);
    state.gitDialog = 'branch';
    state.stashMenuOpen = false;
    state.contextMenu = null;
    state.branchDraft = { name: '', targetId: resolvedTarget, checkout: true, error: null };
    state.railView = 'git';
    render();
  }

  function openResetDialog(targetId = null) {
    const target = state.commits.find((c) => c.id === targetId) || headCommit();
    if (!target) return;
    state.gitDialog = 'reset';
    state.stashMenuOpen = false;
    state.contextMenu = null;
    state.resetDraft = { targetId: target.id, mode: 'mixed' };
    state.railView = 'git';
    render();
  }

  function validateBranchName(name) {
    if (!name) return 'Enter a branch name.';
    if (/\s|\.\.|[~^:?*\[\\]/.test(name) || name.startsWith('/') || name.endsWith('/') || name.endsWith('.lock') || name.includes('//')) {
      return 'Use a valid Git branch name (no spaces, "..", or leading/trailing slashes).';
    }
    if (state.branches.includes(name)) return `Branch "${name}" already exists.`;
    return null;
  }

  function submitNewBranch() {
    const d = state.branchDraft;
    if (!d) return;
    const name = d.name.trim();
    const err = validateBranchName(name);
    if (err) {
      d.error = err;
      render();
      const el = document.getElementById('branch-name-input');
      if (el) el.focus();
      return;
    }
    const target = state.commits.find((c) => c.id === d.targetId) || headCommit();
    if (!target) return;
    state.branches.push(name);
    if (name.includes('/')) state.sidebarExpanded[name.split('/')[0]] = true;
    state.sidebarExpanded.branches = true;
    target.refs.push({ label: name, kind: name === 'main' ? 'main' : 'branch' });
    state.aheadBehind[name] = { ahead: 0, behind: 0, diverged: false };
    if (d.checkout) {
      state.currentBranch = name;
      state.detachedHead = null;
      state.selectedCommitId = target.id;
      addLog(`git switch -c ${name} ${target.sha}`, `Switched to a new branch '${name}'`);
      showToast(`Created and switched to ${name}`, 'success');
    } else {
      addLog(`git branch ${name} ${target.sha}`, `Created branch '${name}' at ${target.sha}`);
      showToast(`Created branch ${name}`, 'success');
    }
    state.gitDialog = null;
    state.branchDraft = null;
    render();
  }

  function submitReset() {
    const d = state.resetDraft;
    if (!d) return;
    const target = state.commits.find((c) => c.id === d.targetId);
    if (!target) return;
    const branch = state.currentBranch;
    const mode = d.mode || 'mixed';
    saveHistoryUndo(`reset --${mode} to ${target.sha}`, branch);

    // Move branch pointer to target commit
    for (const c of state.commits) {
      c.refs = c.refs.filter((r) => !(r.label === branch && (r.kind === 'branch' || r.kind === 'main')));
    }
    target.refs.push({ label: branch, kind: branch === 'main' ? 'main' : 'branch' });

    // Prune unreachable commits
    const refTips = state.commits.filter((c) => c.refs.length > 0);
    const keepIds = reachableIdsFrom(refTips);
    state.commits = state.commits.filter((c) => keepIds.has(c.id));

    if (mode === 'hard') {
      for (const f of state.files) {
        f.hunks.forEach((hk) => { if (isActiveHunk(hk)) { hk.staged = false; hk.discarded = true; } });
      }
      state.pendingDiscardHunk = null;
    } else if (mode === 'mixed') {
      for (const f of state.files) {
        f.hunks.forEach((hk) => { if (isActiveHunk(hk)) hk.staged = false; });
      }
    }

    if (hasUpstream(branch)) {
      const originTip = state.commits.find((c) => c.refs.some((r) => r.label === `origin/${branch}` || r.label === 'origin/main'));
      if (!state.aheadBehind[branch]) state.aheadBehind[branch] = { ahead: 0, behind: 0, diverged: false };
      state.aheadBehind[branch].diverged = Boolean(originTip && originTip.id !== target.id && target.id !== state.commits[0]?.id);
      if (target.id === originTip?.id) {
        state.aheadBehind[branch].ahead = 0;
        state.aheadBehind[branch].behind = 0;
      }
    }

    state.selectedCommitId = target.id;
    state.compareCommitId = null;
    state.gitDialog = null;
    state.resetDraft = null;
    pushReflog(target.sha, target.id, `reset --${mode}`, `moving to ${target.sha}`);
    addLog(`git reset --${mode} ${target.sha}`, `HEAD is now at ${target.sha} ${target.msg}`);
    showToast(`Reset ${branch} (--${mode}) to ${target.sha} — Undo available`, mode === 'hard' ? 'warn' : 'success');
    render();
  }

  function openContextMenu(e, kind, target) {
    e.preventDefault();
    e.stopPropagation();
    state.repoMenuOpen = false;
    state.prefsOpen = false;
    state.branchPopoverOpen = false;
    state.commitMenuOpen = false;
    state.stashMenuOpen = false;
    state.appearanceOpen = false;
    state.searchMenuOpen = false;
    state.contextMenu = { kind, target, x: e.clientX, y: e.clientY };
    render();
  }

  function closeContextMenu() {
    if (!state.contextMenu) return;
    state.contextMenu = null;
    render();
  }

  function mergeBranchIntoCurrent(branchName) {
    if (branchName === state.currentBranch) return;
    const srcTip = tipCommit(branchName);
    const curTip = headCommit();
    if (!srcTip || !curTip) return;
    saveHistoryUndo(`merge ${branchName}`, state.currentBranch);
    for (const c of state.commits) {
      c.refs = c.refs.filter((r) => !(r.label === state.currentBranch && (r.kind === 'branch' || r.kind === 'main')));
    }
    const newSha = randomSha();
    const mergeCommit = {
      id: 'c-' + Date.now(),
      sha: newSha,
      fullSha: newSha + 'b4a0219c887766554433221100aabbccdd',
      msg: `Merge branch '${branchName}' into ${state.currentBranch}`,
      author: state.author.name,
      initials: state.author.initials,
      time: 'just now',
      date: formatCommitDate(new Date()),
      parents: [curTip.id, srcTip.id],
      lane: 0,
      refs: [{ label: state.currentBranch, kind: state.currentBranch === 'main' ? 'main' : 'branch' }],
      branch: state.currentBranch,
      files: srcTip.files ? srcTip.files.map((f) => ({ ...f })) : []
    };
    state.commits.unshift(mergeCommit);
    state.selectedCommitId = mergeCommit.id;
    state.compareCommitId = null;
    adjustAhead(1);
    addLog(`git merge ${branchName}`, `Merge made by the 'ort' strategy (${newSha}).`);
    showToast(`Merged ${branchName} into ${state.currentBranch}`, 'success');
    render();
  }

  function deleteBranch(branchName) {
    if (branchName === state.currentBranch || branchName === 'main') return;
    saveHistoryUndo(`delete branch ${branchName}`, state.currentBranch);
    state.branches = state.branches.filter((b) => b !== branchName);
    for (const c of state.commits) {
      c.refs = c.refs.filter((r) => !(r.label === branchName && (r.kind === 'branch' || r.kind === 'main')));
    }
    state.branchFilters = state.branchFilters.filter((k) => k !== `branch:${branchName}`);
    addLog(`git branch -d ${branchName}`, `Deleted branch ${branchName}.`);
    showToast(`Deleted branch ${branchName} — Undo available`, 'warn');
    render();
  }

  function cherryPickCommit(commitId) {
    const src = state.commits.find((c) => c.id === commitId);
    const curTip = headCommit();
    if (!src || !curTip) return;
    saveHistoryUndo(`cherry-pick ${src.sha}`, state.currentBranch);
    for (const c of state.commits) {
      c.refs = c.refs.filter((r) => !(r.label === state.currentBranch && (r.kind === 'branch' || r.kind === 'main')));
    }
    const newSha = randomSha();
    const picked = {
      id: 'c-' + Date.now(),
      sha: newSha,
      fullSha: newSha + '7c1e9a4b2d8f0123456789abcdef012345',
      msg: src.msg,
      author: state.author.name,
      initials: state.author.initials,
      time: 'just now',
      date: formatCommitDate(new Date()),
      parents: [curTip.id],
      lane: 0,
      refs: [{ label: state.currentBranch, kind: state.currentBranch === 'main' ? 'main' : 'branch' }],
      branch: state.currentBranch,
      files: src.files ? src.files.map((f) => ({ ...f })) : []
    };
    state.commits.unshift(picked);
    state.selectedCommitId = picked.id;
    state.compareCommitId = null;
    adjustAhead(1);
    addLog(`git cherry-pick ${src.sha}`, `[${state.currentBranch} ${newSha}] ${src.msg}`);
    showToast(`Cherry-picked ${src.sha} onto ${state.currentBranch}`, 'success');
    render();
  }

  function revertCommit(commitId) {
    const src = state.commits.find((c) => c.id === commitId);
    const curTip = headCommit();
    if (!src || !curTip) return;
    saveHistoryUndo(`revert ${src.sha}`, state.currentBranch);
    for (const c of state.commits) {
      c.refs = c.refs.filter((r) => !(r.label === state.currentBranch && (r.kind === 'branch' || r.kind === 'main')));
    }
    const newSha = randomSha();
    const reverted = {
      id: 'c-' + Date.now(),
      sha: newSha,
      fullSha: newSha + '4f91d2e8c0a76543210fedcba987654321',
      msg: `Revert "${src.msg}"`,
      author: state.author.name,
      initials: state.author.initials,
      time: 'just now',
      date: formatCommitDate(new Date()),
      parents: [curTip.id],
      lane: 0,
      refs: [{ label: state.currentBranch, kind: state.currentBranch === 'main' ? 'main' : 'branch' }],
      branch: state.currentBranch,
      files: src.files ? src.files.map((f) => ({ ...f, add: f.del, del: f.add })) : []
    };
    state.commits.unshift(reverted);
    state.selectedCommitId = reverted.id;
    state.compareCommitId = null;
    adjustAhead(1);
    addLog(`git revert --no-edit ${src.sha}`, `[${state.currentBranch} ${newSha}] Revert "${src.msg}"`);
    showToast(`Reverted ${src.sha} on ${state.currentBranch}`, 'success');
    render();
  }

  function openRebaseDialog(branch = state.currentBranch, ontoKey = null, keep = null) {
    state.gitDialog = 'rebase';
    state.stashMenuOpen = false;
    state.rebaseDraft = createRebaseDraft(branch, ontoKey, keep);
    state.railView = 'git';
    render();
  }

  function openInExplorer() {
    addLog('explorer .', 'Opened D:/GitHub/Spectre in File Explorer');
    showToast('Opened repository in File Explorer (demo)', 'info');
    render();
  }

  function openInConsole() {
    addLog('wt -d D:/GitHub/Spectre', 'Opened console in repository folder');
    showToast('Opened console in repository (demo)', 'info');
    render();
  }

  function openRepoPrefs() {
    state.prefsOpen = true;
    render();
  }

  // ── Accounts / authentication (Fork-style Accounts dialog) ─────────
  function openAccounts() {
    state.accountsOpen = true;
    state.activeAccountIdx = Math.max(0, Math.min(state.activeAccountIdx, state.accounts.length - 1));
    state.selectedAccountIdx = state.activeAccountIdx;
    state.accountsTab = 'account';
    state.addingAccount = false;
    state.tokenEditing = false;
    state.tokenDraft = '';
    state.branchPopoverOpen = false;
    state.prefsOpen = false;
    state.repoMenuOpen = false;
    state.commitMenuOpen = false;
    render();
  }

  function closeAccounts() {
    state.accountsOpen = false;
    state.tokenEditing = false;
    state.tokenDraft = '';
    state.addingAccount = false;
    render();
  }

  function selectAccountRow(idx) {
    state.selectedAccountIdx = idx;
    state.activeAccountIdx = idx;
    state.addingAccount = false;
    state.tokenEditing = false;
    state.tokenDraft = '';
    render();
  }

  function saveAccountToken(acc) {
    if (!state.tokenDraft.trim()) {
      showToast('Paste a token first', 'warn');
      return;
    }
    acc.status = 'online';
    state.tokenEditing = false;
    state.tokenDraft = '';
    showToast(`${acc.username} is online`, 'success');
    render();
  }

  function addAccount() {
    const username = state.newAccount.username.trim();
    const token = state.newAccount.token.trim();
    if (!username) {
      showToast('Enter a username', 'warn');
      const el = document.getElementById('new-account-username');
      if (el) el.focus();
      return;
    }
    const server = state.newAccount.server;
    const colors = ['#0ea5b4', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec4899'];
    const slug = username.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'workspace';
    state.accounts.push({
      id: 'acc-' + Date.now(),
      server,
      host: serverHost(server),
      username,
      authType: 'Access Token',
      status: token ? 'online' : 'offline',
      notifications: false,
      color: colors[state.accounts.length % colors.length],
      repos: [{ name: `${username}/${slug}`, visibility: 'Private', access: 'Admin' }]
    });
    state.selectedAccountIdx = state.accounts.length - 1;
    state.activeAccountIdx = state.selectedAccountIdx;
    state.addingAccount = false;
    state.newAccount = { server: 'GitHub', username: '', token: '' };
    showToast(`Added ${server} account ${username}`, 'success');
    render();
  }

  function removeSelectedAccount() {
    if (state.accounts.length <= 1) {
      showToast('Keep at least one account', 'warn');
      return;
    }
    const idx = Math.max(0, Math.min(state.selectedAccountIdx, state.accounts.length - 1));
    const removed = state.accounts.splice(idx, 1)[0];
    state.selectedAccountIdx = Math.min(idx, state.accounts.length - 1);
    if (state.activeAccountIdx >= state.accounts.length || state.activeAccountIdx === idx) {
      state.activeAccountIdx = state.selectedAccountIdx;
    }
    state.tokenEditing = false;
    state.tokenDraft = '';
    showToast(`Removed ${removed.username}`, 'warn');
    render();
  }

  function submitFetch() {
    const d = state.fetchDraft;
    if (!d) return;
    const remote = state.remotes.find((r) => r.name === d.remote) || state.remotes[0];
    if (d.all) {
      addLog('git fetch --all --prune', `From ${state.remotes.map((r) => r.name).join(', ')}: already up to date.`);
      showToast('Fetched all remotes', 'success');
    } else {
      addLog(`git fetch ${remote.name} --prune`, `From ${remote.host}:${remote.repo}\n * branch main -> FETCH_HEAD (already up to date)`);
      showToast(`Fetched ${remote.name}`, 'success');
    }
    state.gitDialog = null;
    state.fetchDraft = null;
    render();
  }

  function submitPull() {
    const d = state.pullDraft;
    if (!d) return;
    const ab = aheadBehind();
    const { totalChanged } = getDirtySummary();
    const remoteBranchName = d.remoteBranch.replace(/^[^/]+\//, '');
    const srcRemote = d.remoteBranch.startsWith(`${d.remote}/`) ? d.remote : (d.remoteBranch.split('/')[0] || d.remote);
    const willStash = Boolean(d.stash && totalChanged > 0);
    if (willStash) {
      addLog('git stash push --include-untracked -m "spectre: pre-pull"', `Saved working directory state (${totalChanged} file(s))`);
    }
    const strategy = d.rebase ? '--rebase' : '--no-rebase';
    const cmd = `git pull ${strategy} ${srcRemote} ${remoteBranchName}`;
    const restoredSuffix = willStash ? ' · local changes restored' : '';
    if (ab.behind > 0) {
      const n = ab.behind;
      const hadAhead = ab.ahead;
      ab.behind = 0;
      if (d.rebase && hadAhead > 0) {
        addLog(cmd, `Successfully rebased and updated refs/heads/${state.currentBranch}. (${hadAhead} local commit(s) replayed)`);
        showToast(`Rebased ${hadAhead} local commit(s) onto ${d.remoteBranch}${restoredSuffix}`, 'success');
      } else if (d.rebase) {
        addLog(cmd, `Fast-forwarded ${n} commit(s) from ${d.remoteBranch} (rebase requested; fast-forward possible)`);
        showToast(`Fast-forwarded ${n} commit(s) from ${d.remoteBranch}${restoredSuffix}`, 'success');
      } else {
        addLog(cmd, hadAhead > 0
          ? `Merge made by the 'ort' strategy (${n} commit(s) from ${d.remoteBranch})`
          : `Fast-forwarded ${n} commit(s) from ${d.remoteBranch}`);
        showToast(`${hadAhead > 0 ? `Merged ${d.remoteBranch} into ${state.currentBranch}` : `Fast-forwarded ${n} commit(s)`}${restoredSuffix}`, 'success');
      }
    } else {
      addLog(cmd, 'Already up to date.');
      showToast(`Already up to date${restoredSuffix}`, 'info');
    }
    if (willStash) {
      addLog('git stash pop', 'Dropped refs/stash@{0} (local changes reapplied)');
    }
    state.gitDialog = null;
    state.pullDraft = null;
    render();
  }

  function submitPush() {
    const d = state.pushDraft;
    if (!d) return;
    const ab = aheadBehind(d.branch);
    const targetRemote = 'origin';
    const targetBranch = d.target === 'default' ? d.branch : d.target.replace(/^[^/]+\//, '');
    const sameTarget = targetBranch === d.branch;
    const tagsToPush = d.pushTags ? state.tags.filter((t) => !t.pushed) : [];
    if (ab.diverged && sameTarget && !d.forcePush) {
      addLog(
        `git push ${targetRemote} ${d.branch}`,
        `! [rejected] ${d.branch} -> ${targetBranch} (non-fast-forward)\nhint: enable Force push (--force-with-lease) after rewriting history`,
        { exitCode: 1, durationMs: 318, kind: 'error', expanded: true }
      );
      d.error = `Push rejected — origin/${targetBranch} has commits that are not in your local history. Enable Force push to update it with --force-with-lease.`;
      render();
      return;
    }
    if (!ab.diverged && !d.forcePush && ab.ahead === 0 && sameTarget && tagsToPush.length === 0) {
      showToast('Everything up-to-date', 'info');
      return;
    }
    const refspec = sameTarget ? d.branch : `${d.branch}:${targetBranch}`;
    const forceFlag = d.forcePush ? ' --force-with-lease' : '';
    const n = ab.ahead;
    const cmd = `git push${forceFlag} ${targetRemote} ${refspec}`;
    const repo = state.remotes[0] ? `${state.remotes[0].host}:${state.remotes[0].repo}` : 'origin';
    let out;
    if (sameTarget) {
      out = n > 0 || !d.forcePush
        ? `To ${repo}\n   ${d.branch} -> ${targetBranch} (${n} commit(s))`
        : `To ${repo}\n + ${d.branch} -> ${targetBranch} (forced update, --force-with-lease)`;
      ab.ahead = 0;
      ab.diverged = false;
    } else {
      out = `To ${repo}\n * ${d.branch} -> ${targetBranch} (${n} commit(s))`;
    }
    addLog(cmd, out);
    const pushedTags = [];
    if (tagsToPush.length > 0) {
      pushedTags.push(...tagsToPush.map((t) => t.label));
      addLog(`git push ${targetRemote} --tags`, pushedTags.map((t) => ` * [new tag] ${t} -> ${t}`).join('\n'));
      tagsToPush.forEach((t) => { t.pushed = true; });
    } else if (d.pushTags && state.tags.length > 0) {
      addLog(`git push ${targetRemote} --tags`, 'Everything up-to-date (all tags already on origin)');
    }
    const parts = [];
    if (sameTarget && n > 0) parts.push(`Pushed ${n} commit${n === 1 ? '' : 's'} to ${targetRemote}/${targetBranch}${d.forcePush ? ' (force-with-lease)' : ''}`);
    else if (!sameTarget) parts.push(`Pushed ${d.branch} to ${targetRemote}/${targetBranch}${d.forcePush ? ' (force-with-lease)' : ''}`);
    if (pushedTags.length > 0) parts.push(`pushed ${pushedTags.length} tag${pushedTags.length === 1 ? '' : 's'} (${pushedTags.join(', ')})`);
    if (parts.length === 0) parts.push(d.forcePush ? 'Force-pushed with lease' : 'Push completed');
    state.gitDialog = null;
    state.pushDraft = null;
    showToast(parts.join(' · '), 'success');
    render();
  }

  function pushBranch() {
    const ab = aheadBehind();
    if (ab.ahead === 0) {
      showToast('Nothing to push', 'info');
      return;
    }
    const n = ab.ahead;
    ab.ahead = 0;
    ab.diverged = false;
    addLog(`git push origin ${state.currentBranch}`, `pushed ${n} commit(s) to origin/${state.currentBranch}`);
    showToast(`Pushed ${n} commit(s) to origin`, 'success');
    render();
  }

  // ── Stash helpers (actually remove/restore working tree hunks) ─────
  const isUntrackedFile = (f) => f.status === 'U';

  function stashableFiles(includeUntracked) {
    return state.files.filter((f) => {
      if (getFileCounts(f).total === 0) return false;
      if (!includeUntracked && isUntrackedFile(f)) return false;
      return true;
    });
  }

  function reindexStashes() {
    state.stashes.forEach((s, i) => { s.id = `stash@{${i}}`; });
  }

  function createStashFromWorkingTree(message, includeUntracked) {
    const filesToStash = stashableFiles(includeUntracked);
    if (filesToStash.length === 0) return null;
    const snapshot = clone(state.files);
    for (const f of filesToStash) {
      f.hunks.forEach((hk) => { if (isActiveHunk(hk)) hk.stashed = true; });
    }
    const paths = filesToStash.map((f) => f.path);
    const cleanMsg = String(message || '').trim();
    const st = {
      id: 'stash@{0}',
      msg: cleanMsg || `WIP on ${state.currentBranch}: ${paths[0]}${paths.length > 1 ? ` +${paths.length - 1}` : ''}`,
      branch: state.currentBranch,
      time: 'just now',
      files: paths,
      includeUntracked,
      snapshot
    };
    state.stashes.unshift(st);
    reindexStashes();
    state.selectedStashIdx = 0;
    return st;
  }

  function restoreStashChanges(s) {
    if (!s || !s.snapshot) return;
    for (const snapFile of s.snapshot) {
      const live = state.files.find((f) => f.path === snapFile.path);
      if (!live) continue;
      for (const snapHunk of snapFile.hunks) {
        const liveHunk = live.hunks.find((hk) => hk.id === snapHunk.id);
        if (liveHunk && liveHunk.stashed) {
          liveHunk.stashed = false;
          liveHunk.staged = snapHunk.staged;
        }
      }
    }
  }

  function submitStash() {
    const d = state.stashDraft;
    if (!d) return;
    const include = Boolean(d.includeUntracked);
    const msg = String(d.message || '').trim();
    const st = createStashFromWorkingTree(msg, include);
    if (!st) {
      d.error = 'Nothing left to stash — only untracked files remain. Enable “Include untracked files” or stage them first.';
      render();
      return;
    }
    const escaped = msg ? ` -m "${msg.replace(/"/g, '\\"')}"` : '';
    addLog(`git stash push${include ? ' --include-untracked' : ''}${escaped}`, `Saved working directory and index state On ${state.currentBranch}: ${st.msg}`);
    state.gitDialog = null;
    state.stashDraft = null;
    showToast(`Saved ${st.id} (${st.files.length} file${st.files.length === 1 ? '' : 's'})`, 'success');
    render();
  }

  function submitTag() {
    const d = state.tagDraft;
    if (!d) return;
    const name = String(d.name || '').trim();
    if (!name) {
      d.error = 'Enter a tag name (for example v0.2.2).';
      render();
      return;
    }
    if (name.startsWith('-') || /[\s~^:?*\[\]\\]/.test(name) || name.includes('..') || name.endsWith('.lock') || name.endsWith('/')) {
      d.error = "Tag names can't contain spaces, ~ ^ : ? * [ ] \\ or '..', or start with '-'.";
      render();
      return;
    }
    if (state.tags.some((t) => t.label === name)) {
      d.error = `Tag ${name} already exists.`;
      render();
      return;
    }
    const target = state.commits.find((c) => c.id === d.targetId) || headCommit();
    if (!target) {
      d.error = 'Choose a commit to tag.';
      render();
      return;
    }
    const message = String(d.message || '').trim();
    state.tags.push({ label: name, pushed: false, commitId: target.id, message: message || null });
    target.refs.push({ label: name, kind: 'tag' });
    state.sidebarExpanded.tags = true;
    if (message) {
      addLog(`git tag -a ${name} -m "${message.replace(/"/g, '\\"')}" ${target.sha}`, `Created annotated tag ${name} at ${target.sha} (local only)`);
    } else {
      addLog(`git tag ${name} ${target.sha}`, `Created lightweight tag ${name} at ${target.sha} (local only)`);
    }
    state.gitDialog = null;
    state.tagDraft = null;
    showToast(`Created tag ${name} — push it from Push… → Push all tags`, 'success');
    render();
  }

  function undoLast() {
    if (state.rebaseUndo) {
      const u = state.rebaseUndo;
      state.commits = clone(u.commits);
      if (u.branches) state.branches = clone(u.branches);
      state.aheadBehind = clone(u.aheadBehind);
      if (u.files) state.files = clone(u.files);
      if (u.tags) state.tags = clone(u.tags);
      state.currentBranch = u.currentBranch;
      state.selectedCommitId = u.selectedCommitId;
      state.compareCommitId = u.compareCommitId || null;
      state.rebaseUndo = null;
      addLog('git reset --hard ORIG_HEAD', `Restored ${u.branch} after ${u.label}.`);
      showToast(`Undid ${u.label} — ${u.branch} restored`, 'success');
      render();
      return;
    }
    addLog('git reflog -n 5', 'Ready to undo last HEAD move');
    showToast('Reflog undo keeps resets & checkouts recoverable', 'info');
    render();
  }

  const CONFLICT_SCHEMA_SEGMENTS = [
    { kind: 'ctx', lines: [
      'Table users {',
      '  id uuid [pk]',
      '  email varchar [unique, not null]'
    ] },
    { kind: 'conflict', blockId: 'cb-users' },
    { kind: 'ctx', lines: [
      '  created_at timestamp [not null]',
      '}',
      '',
      'Table sessions {',
      '  id uuid [pk]',
      '  user_id uuid [ref: > users.id]',
      '  expires_at timestamp [not null]',
      '}',
      '',
      'Table audit_logs {',
      '  id uuid [pk]'
    ] },
    { kind: 'conflict', blockId: 'cb-audit' },
    { kind: 'ctx', lines: [
      '  occurred_at timestamp [not null]',
      '}'
    ] }
  ];

  function syncBlockFromPickOrder(blk) {
    const order = Array.isArray(blk.pickOrder) ? blk.pickOrder : [];
    blk.keepCurrent = order.includes('A');
    blk.keepIncoming = order.includes('B');
    blk.choice = blockChoice(blk);
    const out = [];
    for (const s of order) {
      if (s === 'A') out.push(...blk.ours);
      else if (s === 'B') out.push(...blk.theirs);
    }
    blk.mergedText = out.join('\n');
  }

  function blockChoice(blk) {
    if (blk.keepCurrent && blk.keepIncoming) return 'both';
    if (blk.keepCurrent) return 'ours';
    if (blk.keepIncoming) return 'theirs';
    return null;
  }

  function blockMergedLines(blk) {
    if (Array.isArray(blk.pickOrder) && blk.pickOrder.length > 0) {
      return blk.pickOrder.flatMap((s) => (s === 'A' ? blk.ours : blk.theirs));
    }
    return [
      ...(blk.keepCurrent ? blk.ours : []),
      ...(blk.keepIncoming ? blk.theirs : [])
    ];
  }

  function isBlockResolved(blk) {
    return Boolean(blk.keepCurrent || blk.keepIncoming);
  }

  function toggleConflictMode() {
    state.conflictMode = !state.conflictMode;
    state.conflictChoice = null;
    if (state.conflictMode) {
      state.activeConflictIdx = 0;
      state.conflictBlocks.forEach((b) => {
        b.pickOrder = [];
        b.keepCurrent = false;
        b.keepIncoming = false;
        b.choice = null;
        b.mergedText = '';
      });
      state.conflictFiles = [
        { path: 'schema.dbml', code: 'UU', resolved: false },
        { path: 'legacy-auth.yaml', code: 'UD', resolved: false, choice: null }
      ];
      state.selectedDiffFile = 'schema.dbml';
      state.gitView = 'changes';
      addLog(
        'git merge main',
        'Auto-merging package.json\nAuto-merging .github/workflows/ci.yml\nCONFLICT (content): Merge conflict in schema.dbml\nCONFLICT (modify/delete): legacy-auth.yaml deleted in main',
        { exitCode: 1, durationMs: 64, kind: 'error', expanded: true }
      );
      showToast('Merge paused — 2 conflicts, 2 files auto-merged', 'warn');
    } else if (state.commitSubject.startsWith("Merge branch 'main' into ")) {
      state.commitSubject = '';
    }
    render();
  }

  function toggleConflictSide(blockId, side) {
    const blk = state.conflictBlocks.find((b) => b.id === blockId);
    if (!blk) return;
    const key = side === 'B' || side === 'incoming' ? 'B' : 'A';
    if (!Array.isArray(blk.pickOrder)) blk.pickOrder = [];
    const idx = blk.pickOrder.indexOf(key);
    if (idx >= 0) blk.pickOrder.splice(idx, 1);
    else blk.pickOrder.push(key);
    syncBlockFromPickOrder(blk);
    const allDone = state.conflictBlocks.every(isBlockResolved);
    state.conflictChoice = allDone ? 'All resolved' : null;
    addLog('conflict-pick', `${blk.title} → [${blk.pickOrder.join(' + ') || 'none'}]`);
    render();
  }

  function toggleAllConflictSide(side) {
    const key = side === 'B' ? 'B' : 'A';
    const allChecked = state.conflictBlocks.every((b) => (b.pickOrder || []).includes(key));
    for (const blk of state.conflictBlocks) {
      if (!Array.isArray(blk.pickOrder)) blk.pickOrder = [];
      const idx = blk.pickOrder.indexOf(key);
      if (allChecked && idx >= 0) blk.pickOrder.splice(idx, 1);
      else if (!allChecked && idx < 0) blk.pickOrder.push(key);
      syncBlockFromPickOrder(blk);
    }
    state.conflictChoice = state.conflictBlocks.every(isBlockResolved) ? 'All resolved' : null;
    addLog('conflict-pick-all', `${key} (${key === 'A' ? state.currentBranch : 'main'}) → ${allChecked ? 'cleared' : 'selected all'}`);
    render();
  }

  function stepConflict(delta) {
    const total = state.conflictBlocks.length;
    if (total === 0) return;
    state.activeConflictIdx = (state.activeConflictIdx + delta + total) % total;
    render();
    requestAnimationFrame(() => {
      document.querySelectorAll(`[data-conflict-idx="${state.activeConflictIdx}"]`).forEach((el) => {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  function markConflictFileResolved(filePath, choiceLabel = null) {
    const cf = state.conflictFiles.find((x) => x.path === filePath);
    if (!cf) return;
    cf.resolved = true;
    if (choiceLabel) cf.choice = choiceLabel;
    if (cf.code === 'UD') {
      addLog(choiceLabel === 'delete' ? `git rm -- ${filePath}` : `git add -- ${filePath}`, `Resolved modify/delete conflict (${choiceLabel})`);
      showToast(choiceLabel === 'delete' ? `Deleted ${filePath} (staged)` : `Kept ${filePath} (staged)`, 'success');
    } else {
      addLog(`git add -- ${filePath}`, `Marked ${filePath} resolved and staged`);
      showToast(`Marked ${filePath} resolved (staged)`, 'success');
    }
    const nextUnresolved = state.conflictFiles.find((x) => !x.resolved);
    if (nextUnresolved) {
      state.selectedDiffFile = nextUnresolved.path;
    } else {
      state.commitSubject = `Merge branch 'main' into ${state.currentBranch}`;
      addLog('merge-msg', `Pre-filled .git/MERGE_MSG: "${state.commitSubject}"`);
    }
    render();
  }

  function resolveConflict(choice) {
    const key = choice.toLowerCase();
    state.conflictBlocks.forEach((b) => {
      b.pickOrder = key === 'ours' ? ['A'] : key === 'theirs' ? ['B'] : ['A', 'B'];
      syncBlockFromPickOrder(b);
    });
    state.conflictFiles.forEach((cf) => {
      cf.resolved = true;
      if (cf.code === 'UD') cf.choice = key === 'theirs' ? 'delete' : 'keep';
    });
    state.conflictChoice = choice;
    state.commitSubject = `Merge branch 'main' into ${state.currentBranch}`;
    const cmd = choice === 'Ours'
      ? 'git checkout --ours -- schema.dbml && git add -- legacy-auth.yaml'
      : choice === 'Theirs'
        ? 'git checkout --theirs -- schema.dbml && git rm -- legacy-auth.yaml'
        : 'git merge-file --union schema.dbml';
    addLog(cmd, `resolved all conflicted files (${key})`);
    showToast(`All conflicts resolved — review Staged and click Commit Merge`, 'success');
    render();
  }

  function continueMerge() {
    const mainTip = tipCommit('main');
    const curTip = headCommit();
    const msg = state.commitSubject.trim() || `Merge branch 'main' into ${state.currentBranch}`;
    const mergedFiles = getMergeStagedEntries().map((e) => ({ path: e.path, st: e.st, add: 4, del: 2 }));
    if (mainTip && curTip && mainTip.id !== curTip.id) {
      saveHistoryUndo('merge main', state.currentBranch);
      for (const c of state.commits) {
        c.refs = c.refs.filter((r) => !(r.label === state.currentBranch && (r.kind === 'branch' || r.kind === 'main')));
      }
      const newSha = randomSha();
      const mergeCommit = {
        id: 'c-' + Date.now(),
        sha: newSha,
        fullSha: newSha + 'c1a9f02e887766554433221100aabbccdd',
        msg,
        body: state.commitBody.trim(),
        author: state.author.name,
        initials: state.author.initials,
        time: 'just now',
        date: formatCommitDate(new Date()),
        parents: [curTip.id, mainTip.id],
        lane: 0,
        refs: [{ label: state.currentBranch, kind: state.currentBranch === 'main' ? 'main' : 'branch' }],
        branch: state.currentBranch,
        files: mergedFiles
      };
      state.commits.unshift(mergeCommit);
      state.selectedCommitId = mergeCommit.id;
      adjustAhead(1);
      pushReflog(newSha, mergeCommit.id, 'merge', msg);
    }
    state.conflictMode = false;
    state.conflictChoice = null;
    state.commitSubject = '';
    state.commitBody = '';
    state.conflictBlocks.forEach((b) => { b.pickOrder = []; b.keepCurrent = false; b.keepIncoming = false; b.choice = null; b.mergedText = ''; });
    state.conflictFiles.forEach((cf) => { cf.resolved = false; cf.choice = null; });
    addLog('git commit --no-edit', `Merge completed (${mergedFiles.length} file(s))`);
    showToast('Merge commit created', 'success');
    render();
  }

  function abortMerge() {
    state.conflictMode = false;
    state.conflictChoice = null;
    if (state.commitSubject.startsWith("Merge branch 'main' into ")) state.commitSubject = '';
    state.commitBody = '';
    state.conflictBlocks.forEach((b) => { b.pickOrder = []; b.keepCurrent = false; b.keepIncoming = false; b.choice = null; b.mergedText = ''; });
    state.conflictFiles.forEach((cf) => { cf.resolved = false; cf.choice = null; });
    addLog('git merge --abort', 'Working tree restored');
    showToast('Merge aborted', 'warn');
    render();
  }

  function popStash(s) {
    if (!s) return;
    restoreStashChanges(s);
    const idx = state.stashes.indexOf(s);
    if (idx >= 0) state.stashes.splice(idx, 1);
    reindexStashes();
    state.selectedStashIdx = Math.min(state.selectedStashIdx, Math.max(0, state.stashes.length - 1));
    state.gitView = 'changes';
    addLog(`git stash pop ${s.id}`, 'Applied and dropped stash (local changes restored)');
    showToast(`Popped ${s.id}`, 'success');
    render();
  }

  function applyStash(s) {
    if (!s) return;
    restoreStashChanges(s);
    addLog(`git stash apply ${s.id}`, 'Applied stash (local changes restored)');
    showToast(`Applied ${s.id} — stash kept`, 'info');
    render();
  }

  function dropStashAt(idx) {
    const s = state.stashes[idx];
    if (!s) return;
    state.stashes.splice(idx, 1);
    reindexStashes();
    state.selectedStashIdx = Math.min(idx, Math.max(0, state.stashes.length - 1));
    addLog(`git stash drop ${s.id}`, 'Dropped stash');
    showToast(`Dropped ${s.id}`, 'warn');
    render();
  }

  // ── Interactive rebase actions ─────────────────────────────────────
  function moveRebaseRow(idx, dir) {
    const d = state.rebaseDraft;
    if (!d) return;
    const target = idx + dir;
    if (target < 0 || target >= d.rows.length) return;
    const tmp = d.rows[idx];
    d.rows[idx] = d.rows[target];
    d.rows[target] = tmp;
    render();
  }

  function startRebase() {
    const draft = state.rebaseDraft;
    if (!draft) return;
    const computed = computeRebaseResult(draft);
    draft.attempted = true;
    if (computed.empty || !computed.baseOpt) {
      render();
      return;
    }
    if (computed.errors.length > 0) {
      render();
      const firstBad = draft.rows.find((r) => r.action === 'reword' && !String(r.reword || '').trim());
      if (firstBad) {
        const el = document.getElementById(`rebase-reword-${firstBad.id}`);
        if (el) el.focus();
      }
      return;
    }
    const rebaseCmd = `GIT_SEQUENCE_EDITOR=spectre git rebase -i ${draft.autosquash ? '--autosquash ' : ''}${computed.baseLabel}`;
    if (computed.conflictIndex !== null) {
      const step = computed.results[computed.conflictIndex];
      const conflictFile = (step.files && step.files[0] && step.files[0].path) || 'schema.dbml';
      state.rebasePaused = {
        kind: 'conflict',
        draft: clone(draft),
        branch: draft.branch,
        ontoKey: draft.ontoKey,
        baseLabel: computed.baseLabel,
        baseCommitId: computed.baseCommit.id,
        steps: clone(computed.results),
        stepIndex: computed.conflictIndex,
        conflictFile,
        choice: null,
        command: rebaseCmd,
        rewritten: computed.rewritten
      };
      addLog(rebaseCmd, `CONFLICT (content): Merge conflict in ${conflictFile}\nerror: could not apply ${step.sha}... ${step.msg}`);
      state.gitDialog = null;
      state.rebaseDraft = null;
      state.gitView = 'changes';
      showToast(`Rebase paused — resolve conflict in ${conflictFile}`, 'warn');
      render();
      return;
    }
    if (computed.editIndex >= 0) {
      const step = computed.results[computed.editIndex];
      state.rebasePaused = {
        kind: 'edit',
        draft: clone(draft),
        branch: draft.branch,
        ontoKey: draft.ontoKey,
        baseLabel: computed.baseLabel,
        baseCommitId: computed.baseCommit.id,
        steps: clone(computed.results),
        stepIndex: computed.editIndex,
        command: rebaseCmd,
        rewritten: computed.rewritten
      };
      addLog(rebaseCmd, `Stopped at ${step.sha}... ${step.msg} (edit)\nhint: amend the commit in Local Changes, then continue the rebase`);
      state.gitDialog = null;
      state.rebaseDraft = null;
      state.gitView = 'changes';
      showToast(`Rebase paused at ${step.sha} for editing`, 'warn');
      render();
      return;
    }
    state.gitDialog = null;
    state.rebaseDraft = null;
    applyRebasePlan(draft, computed, { resumed: false });
  }

  function applyRebasePlan(draft, computed, opts = {}) {
    const baseCommit = computed.baseCommit || findCommitByRefKey(draft.ontoKey);
    if (!baseCommit) return;
    const oldBranchTip = tipCommit(draft.branch);
    const snapshot = {
      commits: clone(state.commits),
      aheadBehind: clone(state.aheadBehind),
      currentBranch: state.currentBranch,
      selectedCommitId: state.selectedCommitId,
      compareCommitId: state.compareCommitId
    };
    const steps = computed.results || [];
    const reordered = draft.rows.map((r) => r.id).join('|') !== (draft.originalOrder || []).join('|');
    const rewriteOccurred = Boolean(opts.skipped) || draft.rows.some((r) => r.action !== 'pick') || reordered;
    // Detach the branch ref from its old tip (other refs on that commit stay).
    if (oldBranchTip) {
      oldBranchTip.refs = oldBranchTip.refs.filter((r) => !(r.label === draft.branch && (r.kind === 'branch' || r.kind === 'main')));
    }
    const branchRefKind = draft.branch === 'main' ? 'main' : 'branch';
    const newCommitsOldFirst = [];
    let parentId = baseCommit.id;
    steps.forEach((st, i) => {
      const sha = randomSha();
      const commit = {
        id: `r${Date.now().toString(36)}${i}`,
        sha,
        fullSha: randomFullSha(),
        msg: st.msg,
        author: st.author || state.author.name,
        initials: st.initials || state.author.initials,
        time: 'just now',
        date: formatCommitDate(),
        parents: [parentId],
        lane: 0,
        refs: [],
        branch: draft.branch,
        files: (st.files || []).map((f) => ({ ...f }))
      };
      newCommitsOldFirst.push(commit);
      parentId = commit.id;
    });
    const newTip = newCommitsOldFirst[newCommitsOldFirst.length - 1] || null;
    if (newTip) {
      newTip.refs.push({ label: draft.branch, kind: branchRefKind });
    } else {
      baseCommit.refs.push({ label: draft.branch, kind: branchRefKind });
    }
    if (newCommitsOldFirst.length > 0) {
      state.commits = [...newCommitsOldFirst.slice().reverse(), ...state.commits];
    }
    // Drop rewritten commits that are no longer reachable from any ref.
    const refTips = state.commits.filter((c) => c.refs.length > 0);
    const keepIds = reachableIdsFrom(refTips);
    state.commits = state.commits.filter((c) => keepIds.has(c.id));
    // Update ahead/behind for branches with upstream tracking.
    if (hasUpstream(draft.branch)) {
      if (!state.aheadBehind[draft.branch]) state.aheadBehind[draft.branch] = { ahead: 0, behind: 0, diverged: false };
      const ab = state.aheadBehind[draft.branch];
      ab.ahead = steps.length;
      ab.behind = 0;
      ab.diverged = rewriteOccurred && (steps.length > 0 || (draft.rows && draft.rows.length > 0));
    }
    state.compareCommitId = null;
    if (draft.branch === state.currentBranch) {
      state.selectedCommitId = newTip ? newTip.id : baseCommit.id;
    } else if (!state.commits.some((c) => c.id === state.selectedCommitId)) {
      state.selectedCommitId = (headCommit() || state.commits[0] || {}).id || null;
    }
    state.rebaseUndo = {
      commits: snapshot.commits,
      branches: clone(state.branches),
      aheadBehind: snapshot.aheadBehind,
      files: clone(state.files),
      tags: clone(state.tags),
      currentBranch: snapshot.currentBranch,
      selectedCommitId: snapshot.selectedCommitId,
      compareCommitId: snapshot.compareCommitId,
      branch: draft.branch,
      label: 'interactive rebase'
    };
    state.rebasePaused = null;
    const droppedTotal = draft.rows.filter((r) => r.action === 'drop').length + (opts.skipped ? 1 : 0);
    const summary = steps.length > 0
      ? `Successfully rebased and updated refs/heads/${draft.branch}. (${steps.length} commit(s) replayed${droppedTotal ? `, ${droppedTotal} dropped` : ''})`
      : `Successfully rebased and updated refs/heads/${draft.branch}. (all commits dropped — now at ${computed.baseLabel})`;
    if (opts.skipped) {
      addLog('git rebase --skip', `Skipped ${opts.skippedSha || 'conflicted commit'}\n${summary}`);
    } else if (opts.resumed) {
      addLog('git rebase --continue', summary);
    } else {
      const planCmd = computed.command || `git rebase -i ${computed.baseLabel}`;
      addLog(`GIT_SEQUENCE_EDITOR=spectre ${planCmd}`, summary);
    }
    const forceNote = abNeedsForcePush(draft.branch, rewriteOccurred) ? ' — force push with lease needed' : '';
    if (steps.length === 0) {
      showToast(`Dropped all commits — ${draft.branch} now points at ${computed.baseLabel}`, 'warn');
    } else {
      showToast(`Rebased ${steps.length} commit(s) onto ${computed.baseLabel}${forceNote}`, 'success');
    }
    state.gitView = 'graph';
    render();
  }

  function abNeedsForcePush(branch, rewriteOccurred) {
    return Boolean(rewriteOccurred && hasUpstream(branch));
  }

  function continueRebase() {
    const p = state.rebasePaused;
    if (!p) return;
    if (p.kind === 'conflict' && !p.choice) {
      showToast('Resolve the conflict first — Accept Ours, Theirs or Both', 'warn');
      return;
    }
    const baseCommit = state.commits.find((c) => c.id === p.baseCommitId) || findCommitByRefKey(p.ontoKey);
    const draft = clone(p.draft);
    draft.branch = p.branch;
    draft.ontoKey = p.ontoKey;
    const computed = {
      baseOpt: null,
      baseCommit,
      baseLabel: p.baseLabel,
      results: clone(p.steps),
      rewritten: p.rewritten,
      command: p.command
    };
    applyRebasePlan(draft, computed, { resumed: true, fromConflict: p.kind === 'conflict', skipped: false });
  }

  function skipRebaseStep() {
    const p = state.rebasePaused;
    if (!p || p.kind !== 'conflict') return;
    const remaining = clone(p.steps);
    const skipped = remaining.splice(p.stepIndex, 1)[0];
    const baseCommit = state.commits.find((c) => c.id === p.baseCommitId) || findCommitByRefKey(p.ontoKey);
    const draft = clone(p.draft);
    draft.branch = p.branch;
    draft.ontoKey = p.ontoKey;
    const computed = {
      baseOpt: null,
      baseCommit,
      baseLabel: p.baseLabel,
      results: remaining,
      rewritten: p.rewritten,
      command: p.command
    };
    applyRebasePlan(draft, computed, { resumed: true, fromConflict: true, skipped: true, skippedSha: skipped ? skipped.sha : null });
  }

  function abortRebase() {
    const p = state.rebasePaused;
    if (!p) return;
    addLog('git rebase --abort', `Rebase aborted — ${p.branch} restored (working tree clean)`);
    state.rebasePaused = null;
    showToast('Rebase aborted', 'warn');
    render();
  }

  function resolveRebaseConflict(choice) {
    const p = state.rebasePaused;
    if (!p || p.kind !== 'conflict') return;
    p.choice = choice;
    const file = p.conflictFile;
    const cmd = choice === 'Ours'
      ? `git checkout --ours -- ${file}`
      : choice === 'Theirs'
        ? `git checkout --theirs -- ${file}`
        : `git merge-file --union ${file}`;
    addLog(cmd, `resolved rebase conflict (${choice.toLowerCase()})`);
    render();
  }

  // ════════════════════════════════════════════════════════════════════
  // 6. Renderers — activity rail, sidebar, status foot
  // ════════════════════════════════════════════════════════════════════
  function renderActivityRail() {
    const { totalChanged } = getDirtySummary();
    const gitMode = state.railView === 'git';
    const railItem = (id, label, glyph, badge = 0) =>
      h('button', {
        className: `rail-btn ${state.railView === id ? 'is-active' : ''}`,
        title: label,
        'aria-label': label,
        'aria-pressed': state.railView === id ? 'true' : 'false',
        onClick: () => {
          state.railView = id;
          state.mobileSidebarOpen = false;
          render();
        }
      }, icon(glyph, 17), badge > 0 ? h('span', { className: 'rail-badge' }, badge) : null);

    const layoutBtn = (id, label, glyph) =>
      h('button', {
        className: `rail-btn ${state.layout === id ? 'is-active' : ''}`,
        title: label,
        'aria-label': label,
        'aria-pressed': state.layout === id ? 'true' : 'false',
        onClick: () => { state.layout = id; render(); }
      }, icon(glyph, 16));

    return h('nav', { className: 'rail', 'aria-label': 'Workspace navigation' },
      h('div', { className: 'rail-logo', title: 'Spectre · local-first workspace' },
        h('img', { src: 'icon.png', alt: 'Spectre' })
      ),
      h('div', { className: 'rail-rule' }),
      h('div', { className: 'rail-views' },
        railItem('projects', 'Projects', 'projects'),
        railItem('files', 'Explorer (Files)', 'files'),
        railItem('search', 'Search workspace', 'search'),
        railItem('outline', 'Document outline', 'outline'),
        railItem('git', 'Source Control (Git)', 'git', totalChanged)
      ),
      h('div', { className: 'rail-spacer' }),
      h('div', { className: 'view-switch', role: 'group', 'aria-label': 'Workspace layout' },
        layoutBtn('split', gitMode ? 'Split — Changed files + Diff' : 'Split — Editor + Preview', 'split'),
        layoutBtn('editor', gitMode ? 'Write — Diff only (focus)' : 'Write — Editor only', 'write'),
        layoutBtn('preview', gitMode ? 'Read — Visual preview only' : 'Read — Preview only', 'read')
      ),
      h('button', {
        className: 'rail-btn',
        title: state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        'aria-label': 'Toggle light or dark theme',
        onClick: () => setTheme(state.theme === 'dark' ? 'light' : 'dark')
      }, icon(state.theme === 'dark' ? 'sun' : 'moon', 17)),
      h('button', {
        className: 'rail-btn',
        title: 'Preferences',
        'aria-label': 'Preferences',
        'aria-haspopup': 'dialog',
        'aria-expanded': state.prefsOpen ? 'true' : 'false',
        onClick: (e) => {
          e.stopPropagation();
          state.prefsOpen = !state.prefsOpen;
          if (state.prefsOpen) {
            state.branchPopoverOpen = false;
            state.repoMenuOpen = false;
            state.commitMenuOpen = false;
            state.stashMenuOpen = false;
          }
          render();
        }
      }, icon('settings', 17)),
      state.prefsOpen ? renderPrefsPopover() : null
    );
  }

  function renderPrefsPopover() {
    const p = state.prefs;
    const switchRow = (key, label) =>
      h('div', { className: 'pref-row' },
        h('span', null, label),
        h('button', {
          className: 'switch',
          type: 'button',
          role: 'switch',
          'aria-checked': p[key] ? 'true' : 'false',
          'aria-label': label,
          onClick: () => { p[key] = !p[key]; render(); }
        })
      );
    return h('div', {
      className: 'prefs-popover',
      role: 'dialog',
      'aria-label': 'Preferences',
      onClick: (e) => e.stopPropagation()
    },
      h('div', { className: 'prefs-head' },
        h('span', null, 'Preferences'),
        h('span', { className: 'prefs-version' }, 'v0.2.2')
      ),
      h('div', { className: 'prefs-section' }, 'Editor'),
      h('div', { className: 'pref-row' },
        h('span', null, 'Font size'),
        h('div', { className: 'stepper' },
          h('button', {
            type: 'button',
            title: 'Decrease font size',
            'aria-label': 'Decrease font size',
            disabled: p.fontSize <= 11,
            onClick: () => { p.fontSize = Math.max(11, p.fontSize - 1); render(); }
          }, 'A−'),
          h('span', { className: 'stepper-val' }, `${p.fontSize}px`),
          h('button', {
            type: 'button',
            title: 'Increase font size',
            'aria-label': 'Increase font size',
            disabled: p.fontSize >= 22,
            onClick: () => { p.fontSize = Math.min(22, p.fontSize + 1); render(); }
          }, 'A+')
        )
      ),
      switchRow('lineNumbers', 'Line numbers'),
      switchRow('spellcheck', 'Spellcheck'),
      switchRow('scrollSync', 'Editor–preview scroll sync')
    );
  }

  function renderStatusFoot() {
    const { totalChanged } = getDirtySummary();
    const ab = aheadBehind();
    const sandbox = isSandbox();
    const unresolvedCount = getUnresolvedConflicts().length;
    const statusText = !state.repoInitialized
      ? 'No repo'
      : state.conflictMode
        ? (unresolvedCount > 0 ? `Merging (${unresolvedCount} conflict${unresolvedCount === 1 ? '' : 's'})` : 'Merging (ready)')
        : (totalChanged > 0 ? `${totalChanged} dirty` : 'Clean');
    const detached = state.repoInitialized && state.detachedHead;
    return h('div', { className: 'status-foot' },
      h('div', {
        className: 'foot-status',
        title: sandbox
          ? 'Browser Sandbox (IndexedDB · local Git only)'
          : (!state.repoInitialized
              ? 'No Git repository initialized in this folder'
              : (state.conflictMode ? 'Merge in progress (MERGE_HEAD active)' : (totalChanged > 0 ? 'Working tree has uncommitted changes' : 'Working tree clean')))
      },
        h('span', { className: `status-dot ${sandbox ? 'virtual' : ''} ${(state.repoInitialized && (totalChanged > 0 || state.conflictMode)) ? 'dirty' : ''}`.trim() }),
        h('span', { className: 'strong' }, sandbox ? 'Sandbox' : 'Disk'),
        h('span', null, '·'),
        h('span', null, statusText)
      ),
      state.repoInitialized
        ? h('button', {
            className: `branch-btn${detached ? ' is-detached' : ''}`,
            type: 'button',
            title: detached
              ? `HEAD detached at ${detached.sha} — click to switch branch`
              : (sandbox ? 'Local browser Git (IndexedDB) · Switch branch' : 'Switch branch'),
            'aria-haspopup': 'menu',
            'aria-expanded': state.branchPopoverOpen ? 'true' : 'false',
            onClick: (e) => {
              e.stopPropagation();
              state.branchPopoverOpen = !state.branchPopoverOpen;
              if (state.branchPopoverOpen) {
                state.prefsOpen = false;
                state.repoMenuOpen = false;
                state.commitMenuOpen = false;
                state.stashMenuOpen = false;
                state.contextMenu = null;
              }
              render();
            }
          },
            icon(detached ? 'commit' : 'branch', 12),
            h('span', { className: 'branch-name' }, detached ? `HEAD · ${detached.sha}` : state.currentBranch),
            !sandbox && !detached && ab.ahead > 0 ? h('span', { className: 'branch-ahead', title: `${ab.ahead} commit(s) ahead of upstream` }, `↑${ab.ahead}`) : null,
            !sandbox && !detached && ab.behind > 0 ? h('span', { className: 'branch-behind', title: `${ab.behind} commit(s) behind upstream` }, `↓${ab.behind}`) : null
          )
        : null,
      state.repoInitialized && state.branchPopoverOpen ? renderBranchPopover() : null
    );
  }

  function renderBranchPopover() {
    const sandbox = isSandbox();
    return h('div', {
      className: 'branch-popover',
      role: 'menu',
      'aria-label': 'Switch branch',
      onClick: (e) => e.stopPropagation()
    },
      h('div', { className: 'branch-pop-head' },
        h('span', null, 'Switch branch'),
        h('button', {
          className: 'link-btn',
          onClick: () => {
            state.railView = 'git';
            state.gitView = 'graph';
            state.branchPopoverOpen = false;
            render();
          }
        }, 'Open graph')
      ),
      ...state.branches.map((b) => {
        const ab = aheadBehind(b);
        return h('button', {
          className: `nav-item ${b === state.currentBranch ? 'active' : ''}`,
          role: 'menuitemradio',
          'aria-checked': b === state.currentBranch ? 'true' : 'false',
          onClick: () => switchBranch(b)
        },
          icon(b === state.currentBranch ? 'check' : 'branch', 13),
          h('span', { className: 'label' }, b),
          !sandbox && ab.ahead > 0 ? h('span', { className: 'meta accent' }, `↑${ab.ahead}`) : null,
          !sandbox && ab.behind > 0 ? h('span', { className: 'meta warn' }, `↓${ab.behind}`) : null
        );
      })
    );
  }

  // Compact options menu shared by the All Commits search box (field + scope).
  function renderCommitSearchMenu() {
    const optionBtn = (kind, id, label) => {
      const selected = kind === 'field' ? state.searchField === id : state.searchScope === id;
      return h('button', {
        type: 'button',
        className: `appearance-item ${selected ? 'checked' : ''}`,
        role: 'menuitemradio',
        'aria-checked': selected ? 'true' : 'false',
        onClick: (e) => {
          e.stopPropagation();
          if (kind === 'field') state.searchField = id;
          else state.searchScope = id;
          state.searchMenuOpen = false;
          render();
          const el = document.getElementById('sidebar-search');
          if (el) el.focus();
        }
      },
        h('span', { className: 'appearance-check' }, selected ? icon('check', 12) : null),
        h('span', null, label)
      );
    };
    return h('div', {
      className: 'search-options-menu',
      role: 'menu',
      'aria-label': 'Commit search options',
      onClick: (e) => e.stopPropagation()
    },
      h('div', { className: 'appearance-section' }, 'Search in'),
      ...SEARCH_FIELDS.map(([id, label]) => optionBtn('field', id, label)),
      h('div', { className: 'appearance-sep' }),
      h('div', { className: 'appearance-section' }, 'Scope'),
      ...SEARCH_SCOPES.map(([id, label]) => optionBtn('scope', id, label === 'Current branch' ? `Current branch (${state.currentBranch})` : label))
    );
  }

  // Reflog dropdown (chevron next to Undo): recent HEAD moves + rescue/reset actions.
  function renderUndoMenu() {
    const entries = state.reflog.slice(0, 8);
    return h('div', {
      className: 'undo-menu',
      role: 'menu',
      'aria-label': 'Reflog and undo history',
      onClick: (e) => e.stopPropagation()
    },
      h('div', { className: 'undo-menu-head' },
        h('span', null, 'Reflog · Recent HEAD moves'),
        h('span', { className: 'mono', style: { color: 'var(--text-3)' } }, `${entries.length}`)
      ),
      state.rebaseUndo
        ? h('div', { className: 'undo-menu-row is-top' },
            h('div', { className: 'undo-menu-top' },
              h('span', { className: 'undo-menu-sha' }, 'ORIG_HEAD'),
              h('span', { className: 'undo-menu-msg' }, `Before ${state.rebaseUndo.label}`),
              h('button', {
                type: 'button',
                className: 'btn xs primary',
                onClick: () => { state.undoMenuOpen = false; undoLast(); }
              }, 'Undo now')
            )
          )
        : null,
      ...entries.map((entry, idx) =>
        h('div', { className: 'undo-menu-row' },
          h('div', { className: 'undo-menu-top' },
            h('span', { className: 'undo-menu-sha' }, entry.sha),
            h('span', { className: 'undo-menu-msg', title: entry.msg }, `${entry.action}: ${entry.msg}`),
            h('span', { className: 'undo-menu-time' }, entry.time)
          ),
          h('div', { className: 'undo-menu-actions' },
            h('span', { className: 'undo-menu-ref' }, `HEAD@{${idx}}`),
            h('button', {
              type: 'button',
              className: 'btn xs',
              onClick: () => {
                state.undoMenuOpen = false;
                openBranchDialog(entry.commitId);
              }
            }, 'Rescue branch'),
            h('button', {
              type: 'button',
              className: 'btn xs',
              onClick: () => {
                state.undoMenuOpen = false;
                openResetDialog(entry.commitId);
              }
            }, 'Reset…')
          )
        )
      )
    );
  }

  // Stash dropdown (chevron next to the Stash action): Recent Stashes + Save Snapshot…
  function renderStashMenu() {
    const recent = state.stashes.slice(0, 5);
    return h('div', {
      className: 'stash-menu',
      role: 'menu',
      'aria-label': 'Stash options',
      onClick: (e) => e.stopPropagation()
    },
      recent.length === 0
        ? h('div', { className: 'stash-menu-empty' }, 'Recent Stashes')
        : [
            h('div', { className: 'stash-menu-head' }, `Recent Stashes · ${state.stashes.length}`),
            ...recent.map((s, idx) =>
              h('button', {
                type: 'button',
                className: 'stash-menu-item',
                role: 'menuitem',
                onClick: () => {
                  state.stashMenuOpen = false;
                  state.railView = 'git';
                  state.gitView = 'stash';
                  state.selectedStashIdx = idx;
                  render();
                }
              },
                icon('stash', 13),
                h('span', { className: 'stash-menu-text' },
                  h('span', { className: 'stash-menu-msg' }, s.msg),
                  h('span', { className: 'stash-menu-meta' }, `${s.id} · ${s.branch} · ${s.time}`)
                )
              )
            )
          ],
      h('div', { className: 'stash-menu-sep' }),
      h('button', {
        type: 'button',
        className: 'stash-menu-item save',
        role: 'menuitem',
        onClick: () => {
          state.stashMenuOpen = false;
          openStashDialog();
        }
      }, icon('plus', 13), h('span', { className: 'stash-menu-text' }, h('span', { className: 'stash-menu-msg' }, 'Save Snapshot…')))
    );
  }

  function renderGitSidebar() {
    const { totalChanged, unstagedFiles, stagedFiles } = getDirtySummary();
    const localMode = state.gitView === 'changes';
    const graphMode = state.gitView === 'graph';
    const q = localMode || graphMode ? '' : state.refFilter.trim().toLowerCase();
    const changesQ = state.changesFilter.trim().toLowerCase();
    const matches = (text) => !q || String(text).toLowerCase().includes(q);
    const hl = (text) => highlightText(String(text), q);
    const filteredCommits = getBranchFilteredCommits();

    const sectionOpen = (key) => (q ? true : Boolean(state.sidebarExpanded[key]));
    const sectionHead = (key, title, count) =>
      h('button', {
        className: 'section-head',
        'aria-expanded': sectionOpen(key) ? 'true' : 'false',
        onClick: () => { state.sidebarExpanded[key] = !sectionOpen(key); render(); }
      },
        icon(sectionOpen(key) ? 'chevronDown' : 'chevronRight', 12),
        h('span', null, title),
        count !== null && count !== undefined ? h('span', { className: 'count' }, count) : null
      );

    const isHiddenKey = (key) => state.hiddenRefs.includes(key);
    const hideKey = (key) => {
      if (!isHiddenKey(key)) state.hiddenRefs.push(key);
      // Drop active filters that point at the hidden ref (and its children for folders).
      state.branchFilters = state.branchFilters.filter((k) => {
        if (k === key) return false;
        if (key.startsWith('folder:') && k.startsWith(`branch:${key.slice(7)}/`)) return false;
        return true;
      });
      syncSelectionToFilters();
      render();
    };
    const showKey = (key) => {
      state.hiddenRefs = state.hiddenRefs.filter((k) => k !== key);
      render();
    };

    const funnelBtn = (key) => h('button', {
      className: `ref-action-btn ${isRefFilterActive(key) ? 'is-on' : ''}`,
      title: refFilterTip(key),
      'aria-label': `Filter commits by ${refFilterLabel(key)}`,
      'aria-pressed': isRefFilterActive(key) ? 'true' : 'false',
      onClick: (e) => { e.stopPropagation(); toggleRefFilter(key, e.ctrlKey || e.metaKey); }
    }, icon('filter', 12));

    const eyeBtn = (key, disabled = false) => h('button', {
      className: 'ref-action-btn',
      title: disabled ? 'Checked-out branch stays visible' : `Hide ${refFilterLabel(key)} from the sidebar and ref pills`,
      'aria-label': `Hide ${refFilterLabel(key)}`,
      disabled,
      onClick: (e) => { e.stopPropagation(); hideKey(key); }
    }, icon('eyeOff', 12));

    const branchRow = (name, opts = {}) => {
      const ab = aheadBehind(name);
      const tracked = !isSandbox() && hasUpstream(name);
      const label = opts.short || name;
      const current = state.currentBranch === name;
      return h('div', {
        className: `ref-row ${current ? 'active' : ''}`,
        onContextMenu: (e) => openContextMenu(e, 'branch', name)
      },
        h('button', {
          className: `nav-item ${opts.indent ? 'indent' : ''}`,
          title: current
            ? `${name} · Current branch · Click to inspect · Right-click for actions`
            : `${name} · Double-click to checkout · Right-click for actions`,
          onClick: () => {
            state.railView = 'git';
            state.gitView = 'graph';
            const tip = tipCommit(name);
            if (tip) {
              state.selectedCommitId = tip.id;
              state.compareCommitId = null;
              state.changesSelectedFile = null;
            }
            state.mobileSidebarOpen = false;
            render();
          },
          onDblClick: () => switchBranch(name)
        },
          icon('branch', 13),
          h('span', { className: 'label', title: name }, hl(label)),
          tracked && ab.ahead > 0 ? h('span', { className: 'meta accent' }, `↑${ab.ahead}`) : null,
          tracked && ab.behind > 0 ? h('span', { className: 'meta warn' }, `↓${ab.behind}`) : null
        ),
        funnelBtn(`branch:${name}`),
        eyeBtn(`branch:${name}`, current)
      );
    };

    // Dynamic root branches + "/" folder grouping from state.branches
    const rootBranches = state.branches.filter((b) => !b.includes('/'));
    const folderMap = new Map();
    for (const b of state.branches) {
      if (!b.includes('/')) continue;
      const folder = b.split('/')[0];
      if (!folderMap.has(folder)) folderMap.set(folder, []);
      folderMap.get(folder).push(b);
    }
    const folderDefs = [...folderMap.entries()].map(([folder, branches]) => ({
      key: folder,
      folder,
      branches
    }));

    // Text filter applies to branches / folders (auto-expands sections while filtering).
    const visibleRootBranches = rootBranches.filter((b) => matches(b) && !isHiddenKey(`branch:${b}`));
    const visibleFolders = folderDefs
      .filter((def) => !isHiddenKey(`folder:${def.folder}`))
      .map((def) => {
        const folderMatches = matches(def.folder);
        const allBranches = def.branches
          .filter((name) => !isHiddenKey(`branch:${name}`))
          .map((name) => ({ name, short: name.slice(def.folder.length + 1) }));
        const shown = q && !folderMatches ? allBranches.filter((b) => matches(b.name)) : allBranches;
        const showFolder = !q || folderMatches || shown.length > 0;
        return { ...def, folderMatches, shown, showFolder };
      })
      .filter((def) => def.showFolder);
    const shownBranchCount = visibleRootBranches.length + visibleFolders.reduce((n, def) => n + def.shown.length, 0);

    const remotes = isSandbox()
      ? []
      : [{ label: 'origin/main', key: 'remote:origin/main' }].filter((r) => !isHiddenKey(r.key) && matches(r.label));
    const tags = state.tags
      .map((t) => ({ ...t, key: `tag:${t.label}` }))
      .filter((t) => !isHiddenKey(t.key) && matches(t.label));
    const stashes = state.stashes
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => matches(s.msg) || matches(s.branch) || matches(s.id));

    const hiddenRows = state.hiddenRefs.map((key) => ({ key, label: refFilterLabel(key), icon: refFilterIcon(key) }));

    const noMatches = Boolean(q) && shownBranchCount === 0 && remotes.length === 0 && tags.length === 0 && stashes.length === 0;

    const refsSections = [];

    if (shownBranchCount > 0 || !q) {
      refsSections.push(
        h('div', { className: 'side-group' },
          sectionHead('branches', 'Branches', q ? `${shownBranchCount}/${state.branches.length}` : shownBranchCount),
          sectionOpen('branches') ? h('div', { className: 'side-group' },
            ...visibleRootBranches.map((b) => branchRow(b)),
            ...visibleFolders.map((def) => {
              const expanded = q ? true : Boolean(state.sidebarExpanded[def.key]);
              return [
                h('div', { className: 'ref-row' },
                  h('button', {
                    className: 'nav-item indent-2',
                    'aria-expanded': expanded ? 'true' : 'false',
                    onClick: () => { state.sidebarExpanded[def.key] = !state.sidebarExpanded[def.key]; render(); }
                  },
                    icon(expanded ? 'chevronDown' : 'chevronRight', 12),
                    icon('folder', 13),
                    h('span', { className: 'label' }, hl(def.folder))
                  ),
                  funnelBtn(`folder:${def.folder}`),
                  eyeBtn(`folder:${def.folder}`, def.branches.includes(state.currentBranch))
                ),
                expanded ? def.shown.map((b) => branchRow(b.name, { indent: true, short: b.short })) : null
              ];
            })
          ) : null
        )
      );
    }

    if (!isSandbox() && (remotes.length > 0 || !q)) {
      refsSections.push(
        h('div', { className: 'side-group' },
          sectionHead('remotes', 'Remotes', q ? `${remotes.length}/1` : remotes.length),
          sectionOpen('remotes') ? h('div', { className: 'side-group' },
            ...remotes.map((r) =>
              h('div', { className: 'ref-row' },
                h('button', {
                  className: 'nav-item muted',
                  title: `${r.label} · Remote branch`,
                  onClick: () => toggleRefFilter(r.key, false)
                },
                  icon('cloud', 13),
                  h('span', { className: 'label' }, hl(r.label))
                ),
                funnelBtn(r.key),
                eyeBtn(r.key)
              )
            )
          ) : null
        )
      );
    }

    if (tags.length > 0 || !q) {
      refsSections.push(
        h('div', { className: 'side-group' },
          sectionHead('tags', 'Tags', q ? `${tags.length}/${state.tags.length}` : tags.length),
          sectionOpen('tags') ? h('div', { className: 'side-group' },
            ...tags.map((t) =>
              h('div', { className: 'ref-row' },
                h('button', {
                  className: 'nav-item muted',
                  title: `${t.label} · Tag${t.pushed ? '' : ' · local only (not on origin yet)'}`,
                  onClick: () => toggleRefFilter(t.key, false)
                },
                  icon('tag', 13),
                  h('span', { className: 'label' }, hl(t.label)),
                  !isSandbox() && !t.pushed ? h('span', { className: 'meta warn', title: 'Not pushed to origin yet' }, 'local') : null
                ),
                funnelBtn(t.key),
                eyeBtn(t.key)
              )
            )
          ) : null
        )
      );
    }

    if (stashes.length > 0 || (!q && state.stashes.length === 0)) {
      refsSections.push(
        h('div', { className: 'side-group' },
          sectionHead('stashes', 'Stashes', q ? `${stashes.length}/${state.stashes.length}` : state.stashes.length),
          sectionOpen('stashes')
            ? (stashes.length
                ? h('div', { className: 'side-group' }, ...stashes.map(({ s, idx }) =>
                    h('button', {
                      className: `nav-item stash-row ${state.gitView === 'stash' && state.selectedStashIdx === idx ? 'active' : ''}`,
                      title: `${s.id} · ${s.branch}`,
                      onClick: () => {
                        state.railView = 'git';
                        state.gitView = 'stash';
                        state.selectedStashIdx = idx;
                        state.mobileSidebarOpen = false;
                        render();
                      }
                    },
                      icon('stash', 13),
                      h('span', { className: 'label' }, hl(s.msg))
                    )
                  ))
                : h('div', { className: 'stage-empty' }, 'No stashes'))
            : null
        )
      );
    }

    if (!q) {
      refsSections.push(
        h('div', { className: 'side-group' },
          sectionHead('submodules', 'Submodules', 0),
          sectionOpen('submodules')
            ? h('div', { className: 'stage-empty' }, 'No submodules in this repository')
            : null
        )
      );
    }

    if (hiddenRows.length > 0 && !q) {
      refsSections.push(
        h('div', { className: 'side-group' },
          sectionHead('hidden', `Hidden (${hiddenRows.length})`, null),
          sectionOpen('hidden')
            ? h('div', { className: 'side-group' }, ...hiddenRows.map((row) =>
                h('div', { className: 'ref-row hidden-row' },
                  h('div', { className: 'nav-item muted', title: 'Hidden ref — restore with the eye button' },
                    icon(row.icon, 13),
                    h('span', { className: 'label' }, row.label)
                  ),
                  h('button', {
                    className: 'ref-action-btn always-on',
                    title: `Show ${row.label} again`,
                    'aria-label': `Show ${row.label}`,
                    onClick: () => showKey(row.key)
                  }, icon('eye', 12))
                )
              ))
            : null
        )
      );
    }

    const ab = aheadBehind();
    const sandbox = isSandbox();
    const sandboxRemoteTip = 'Browser Sandbox — local Git only. Open in Desktop or VS Code for remotes.';
    const repoAction = (opts) => h('button', {
      className: `repo-action-btn ${opts.active ? 'is-active' : ''} ${opts.primary ? 'is-primary' : ''}`,
      title: opts.title,
      'aria-label': opts.label,
      'aria-pressed': opts.pressed !== undefined ? (opts.pressed ? 'true' : 'false') : null,
      disabled: Boolean(opts.disabled),
      onClick: opts.onClick
    },
      icon(opts.icon, 14),
      opts.badge ? h('span', { className: 'repo-action-badge' }, opts.badge) : null,
      opts.dot ? h('span', { className: 'repo-action-dot', 'aria-hidden': 'true' }) : null
    );

    // Unified sidebar search row: Local Changes filters changed files, All Commits searches commits
    // (field + scope menu), Stash filters refs — same box, same position, same styling.
    const fieldLabel = searchFieldLabel();
    const scopeLabel = searchScopeLabel();
    const searchValue = graphMode ? state.graphSearch : localMode ? state.changesFilter : state.refFilter;
    const searchPlaceholder = graphMode ? fieldLabel : localMode ? 'Filter changed files' : 'Filter';
    const searchAria = graphMode
      ? `Search commits by ${fieldLabel} in ${scopeLabel}`
      : localMode ? 'Filter changed files' : 'Filter branches, remotes, tags and stashes';
    const searchTitle = graphMode
      ? `Search commits by ${fieldLabel} (${scopeLabel}) — Esc clears`
      : localMode ? 'Filter changed files (Esc clears)' : 'Filter branches, remotes, tags and stashes (Esc clears)';

    const notRepo = !state.repoInitialized;
    if (notRepo) {
      return h('div', { className: 'sidebar-content' },
        h('div', { className: 'strip sidebar-strip repo-strip', 'aria-label': 'No Git repository' },
          h('div', { className: 'repo-strip-actions', role: 'toolbar', 'aria-label': 'Repository actions' },
            repoAction({ icon: 'fetch', title: 'Initialize or clone a repository first', label: 'Fetch', disabled: true, onClick: () => {} }),
            repoAction({ icon: 'pull', title: 'Initialize or clone a repository first', label: 'Pull', disabled: true, onClick: () => {} }),
            repoAction({ icon: 'push', title: 'Initialize or clone a repository first', label: 'Push', disabled: true, onClick: () => {} }),
            repoAction({ icon: 'stash', title: 'Initialize or clone a repository first', label: 'Stash', disabled: true, onClick: () => {} }),
            repoAction({ icon: 'undo', title: 'Initialize or clone a repository first', label: 'Undo', disabled: true, onClick: () => {} }),
            h('span', { className: 'repo-actions-sep' }),
            repoAction({
              icon: 'terminal',
              title: 'Git Console & Activity',
              label: 'Git Console & Activity',
              active: state.consoleOpen,
              pressed: state.consoleOpen,
              dot: state.hasUnreadLogError,
              onClick: () => {
                if (state.consoleOpen && !state.consoleMinimized) closeConsoleWindow();
                else openConsoleWindow();
              }
            })
          ),
          h('button', {
            className: 'icon-btn-plain strip-menu-btn',
            title: 'Repository actions',
            'aria-label': 'Repository actions',
            'aria-haspopup': 'menu',
            'aria-expanded': state.repoMenuOpen ? 'true' : 'false',
            onClick: (e) => {
              e.stopPropagation();
              state.repoMenuOpen = !state.repoMenuOpen;
              render();
            }
          }, icon('more', 15))
        ),
        h('div', { className: 'sidebar-scroll', 'data-scroll-key': 'sidebar' },
          h('div', { className: 'repo-empty-card' },
            h('div', { className: 'repo-empty-title' }, icon('git', 14), 'Not a Git repository'),
            h('p', { className: 'repo-empty-desc' }, 'Initialize this workspace to track changes locally, or clone an existing repository.'),
            h('label', { className: 'repo-empty-label', for: 'init-gitignore-preset' }, '.gitignore template'),
            h('select', {
              id: 'init-gitignore-preset',
              className: 'form-input',
              value: state.initGitignorePreset,
              onChange: (e) => { state.initGitignorePreset = e.target.value; render(); }
            },
              h('option', { value: 'spectre' }, 'Spectre Docs'),
              h('option', { value: 'node' }, 'Node / TypeScript'),
              h('option', { value: 'none' }, 'None')
            ),
            h('button', { type: 'button', className: 'btn primary', onClick: initializeRepository }, icon('git', 13), 'Initialize Git Repository'),
            h('button', {
              type: 'button',
              className: 'btn',
              disabled: sandbox,
              title: sandbox ? 'Cloning remote repositories is disabled in Browser Sandbox' : 'Clone a remote repository into a local folder',
              onClick: openCloneDialog
            }, icon('pull', 13), 'Clone Repository…')
          )
        ),
        state.repoMenuOpen ? renderRepositoryMenu() : null
      );
    }

    return h('div', { className: 'sidebar-content' },
      h('div', { className: 'strip sidebar-strip repo-strip', 'aria-label': `Repository · origin/${state.currentBranch}` },
        h('div', { className: 'repo-strip-actions', role: 'toolbar', 'aria-label': 'Repository actions' },
          repoAction({
            icon: 'fetch',
            title: sandbox ? sandboxRemoteTip : 'Fetch latest changes from remote repository…',
            label: 'Fetch',
            disabled: sandbox,
            onClick: openFetchDialog
          }),
          repoAction({
            icon: 'pull',
            title: sandbox ? sandboxRemoteTip : 'Pull remote branches into your local branch…',
            label: 'Pull',
            disabled: sandbox,
            onClick: openPullDialog
          }),
          repoAction({
            icon: 'push',
            title: sandbox
              ? sandboxRemoteTip
              : (state.detachedHead
                  ? 'Detached HEAD — create or switch to a branch before pushing'
                  : (ab.ahead > 0 ? `Push ${ab.ahead} commit(s) to origin/${state.currentBranch}…` : `Push local changes / tags… (${ab.diverged ? 'force push needed' : 'up to date'})`)),
            label: 'Push',
            disabled: sandbox || Boolean(state.detachedHead),
            primary: !sandbox && !state.detachedHead && (ab.ahead > 0 || ab.diverged),
            badge: !sandbox && !state.detachedHead && ab.ahead > 0 ? String(ab.ahead) : null,
            onClick: () => openPushDialog()
          }),
          h('div', { className: 'repo-action-split' },
            repoAction({ icon: 'stash', title: 'Save local changes to a new stash…', label: 'Stash', active: state.stashMenuOpen, onClick: openStashDialog }),
            h('button', {
              type: 'button',
              className: `repo-action-chev ${state.stashMenuOpen ? 'is-active' : ''}`,
              title: 'Recent stashes & Save Snapshot…',
              'aria-label': 'Stash options',
              'aria-haspopup': 'menu',
              'aria-expanded': state.stashMenuOpen ? 'true' : 'false',
              onClick: (e) => {
                e.stopPropagation();
                state.stashMenuOpen = !state.stashMenuOpen;
                if (state.stashMenuOpen) {
                  state.repoMenuOpen = false;
                  state.branchPopoverOpen = false;
                  state.prefsOpen = false;
                  state.commitMenuOpen = false;
                  state.searchMenuOpen = false;
                }
                render();
              }
            }, icon('chevronDown', 10))
          ),
          h('div', { className: 'repo-action-split' },
            repoAction({
              icon: 'undo',
              title: state.rebaseUndo ? `Undo last ${state.rebaseUndo.label} (reset --hard ORIG_HEAD)` : 'Recover the last HEAD move (reflog)',
              label: 'Undo',
              active: state.undoMenuOpen,
              onClick: undoLast
            }),
            h('button', {
              type: 'button',
              className: `repo-action-chev ${state.undoMenuOpen ? 'is-active' : ''}`,
              title: 'Reflog & undo history',
              'aria-label': 'Undo and reflog history',
              'aria-haspopup': 'menu',
              'aria-expanded': state.undoMenuOpen ? 'true' : 'false',
              onClick: (e) => {
                e.stopPropagation();
                state.undoMenuOpen = !state.undoMenuOpen;
                if (state.undoMenuOpen) {
                  state.repoMenuOpen = false;
                  state.stashMenuOpen = false;
                  state.branchPopoverOpen = false;
                  state.prefsOpen = false;
                  state.commitMenuOpen = false;
                  state.searchMenuOpen = false;
                }
                render();
              }
            }, icon('chevronDown', 10))
          ),
          h('span', { className: 'repo-actions-sep' }),
          repoAction({
            icon: 'terminal',
            title: state.hasUnreadLogError
              ? 'Git Console & Activity — error logged'
              : 'Git Console & Activity (log, hooks & CLI)',
            label: 'Git Console & Activity',
            active: state.consoleOpen,
            pressed: state.consoleOpen,
            dot: state.hasUnreadLogError,
            onClick: () => {
              if (state.consoleOpen && !state.consoleMinimized) closeConsoleWindow();
              else openConsoleWindow();
            }
          }),
          repoAction({
            icon: 'alert',
            title: state.conflictMode ? 'Exit conflict demo' : 'Simulate merge conflict',
            label: 'Simulate merge conflict',
            active: state.conflictMode,
            pressed: state.conflictMode,
            onClick: toggleConflictMode
          })
        ),
        h('button', {
          className: 'icon-btn-plain strip-menu-btn',
          title: 'Repository actions',
          'aria-label': 'Repository actions',
          'aria-haspopup': 'menu',
          'aria-expanded': state.repoMenuOpen ? 'true' : 'false',
          onClick: (e) => {
            e.stopPropagation();
            state.repoMenuOpen = !state.repoMenuOpen;
            if (state.repoMenuOpen) {
              state.prefsOpen = false;
              state.branchPopoverOpen = false;
              state.commitMenuOpen = false;
              state.stashMenuOpen = false;
            }
            render();
          }
        }, icon('more', 15))
      ),
      state.stashMenuOpen ? renderStashMenu() : null,
      state.undoMenuOpen ? renderUndoMenu() : null,
      sandbox
        ? h('div', { className: 'sandbox-banner', role: 'status' },
            h('span', { className: 'sandbox-banner-text', title: 'Local-only Git in browser IndexedDB via isomorphic-git (no remote push/pull).' },
              icon('sparkle', 12),
              'Local Git · Browser Sandbox'
            ),
            h('button', { type: 'button', className: 'link-btn', onClick: toggleRuntime }, 'Disk')
          )
        : null,
      h('div', { className: 'sidebar-pinned' },
        h('div', { className: 'side-group' },
          h('button', {
            className: `nav-item ${state.gitView === 'changes' ? 'active' : ''}`,
            onClick: () => { state.railView = 'git'; state.gitView = 'changes'; state.mobileSidebarOpen = false; render(); }
          },
            icon('layers', 14),
            h('span', { className: 'label' }, 'Local Changes'),
            h('span', { className: `count-pill ${totalChanged > 0 ? 'dirty' : ''}` }, totalChanged)
          ),
          h('button', {
            className: `nav-item ${state.gitView === 'graph' ? 'active' : ''}`,
            onClick: () => { state.railView = 'git'; state.gitView = 'graph'; state.mobileSidebarOpen = false; render(); }
          },
            icon('commit', 14),
            h('span', { className: 'label' }, 'All Commits'),
            h('span', {
              className: `meta ${state.branchFilters.length > 0 ? 'accent' : ''}`,
              title: state.branchFilters.length > 0 ? 'Filtered by refs — open All Commits to adjust' : undefined
            }, state.branchFilters.length > 0 ? `${filteredCommits.length}/${state.commits.length}` : state.commits.length)
          )
        )
      ),
      h('div', { className: 'sidebar-filter' },
        h('div', { className: `filter-input-wrap ${graphMode && state.searchMenuOpen ? 'menu-open' : ''}` },
          icon('search', 13),
          graphMode
            ? h('button', {
                type: 'button',
                className: 'search-field-btn',
                title: `Search options — ${fieldLabel} · ${scopeLabel}`,
                'aria-label': `Commit search options: ${fieldLabel} in ${scopeLabel}`,
                'aria-haspopup': 'menu',
                'aria-expanded': state.searchMenuOpen ? 'true' : 'false',
                onClick: (e) => {
                  e.stopPropagation();
                  state.searchMenuOpen = !state.searchMenuOpen;
                  if (state.searchMenuOpen) state.stashMenuOpen = false;
                  render();
                }
              }, icon('chevronDown', 11))
            : null,
          h('input', {
            id: 'sidebar-search',
            className: 'filter-input',
            type: 'search',
            placeholder: searchPlaceholder,
            value: searchValue,
            autocomplete: 'off',
            spellcheck: 'false',
            'aria-label': searchAria,
            title: searchTitle,
            onInput: (e) => {
              if (graphMode) state.graphSearch = e.target.value;
              else if (localMode) state.changesFilter = e.target.value;
              else state.refFilter = e.target.value;
              render();
            }
          }),
          searchValue
            ? h('button', {
                className: 'filter-clear-btn',
                title: graphMode ? 'Clear search' : 'Clear filter',
                'aria-label': graphMode ? 'Clear commit search' : localMode ? 'Clear changed-file filter' : 'Clear ref filter',
                onClick: (e) => {
                  e.stopPropagation();
                  if (graphMode) state.graphSearch = '';
                  else if (localMode) state.changesFilter = '';
                  else state.refFilter = '';
                  render();
                  const el = document.getElementById('sidebar-search');
                  if (el) el.focus();
                }
              }, icon('x', 11))
            : null
        ),
        graphMode && state.searchMenuOpen ? renderCommitSearchMenu() : null
      ),
      h('div', {
        className: `sidebar-scroll ${localMode ? 'changes-scroll' : ''}`,
        'data-scroll-key': localMode ? 'changes-sidebar' : 'sidebar'
      },
        localMode
          ? renderSidebarChanges(unstagedFiles, stagedFiles, changesQ)
          : (noMatches
              ? h('div', { className: 'filter-empty' },
                  h('span', null, `No branches, remotes, tags, or stashes match “${state.refFilter.trim()}”.`),
                  h('button', {
                    className: 'link-btn',
                    onClick: () => { state.refFilter = ''; render(); }
                  }, 'Clear filter')
                )
              : refsSections)
      ),
      state.repoMenuOpen ? renderRepositoryMenu() : null
    );
  }

  function fmtGlyph(path) {
    if (path.endsWith('.dbml')) return { icon: 'dbml', color: 'var(--fmt-dbml)' };
    if (path.endsWith('.mmd') || path.endsWith('.mermaid')) return { icon: 'mermaid', color: 'var(--fmt-mermaid)' };
    if (path.endsWith('.yaml') || path.endsWith('.yml') || path.endsWith('.json')) return { icon: 'openapi', color: 'var(--fmt-openapi)' };
    if (path.endsWith('.md')) return { icon: 'markdown', color: 'var(--fmt-markdown)' };
    return { icon: 'file', color: 'var(--text-3)' };
  }

  function renderExplorerSidebar() {
    return h('div', { className: 'sidebar-content' },
      h('div', { className: 'strip sidebar-strip' },
        h('span', { className: 'strip-title' }, 'Spectre · Docs'),
        h('button', {
          className: 'icon-btn-plain',
          title: state.locked ? 'Unlock project editing' : 'Lock project read-only',
          'aria-label': state.locked ? 'Unlock project editing' : 'Lock project read-only',
          onClick: () => {
            state.locked = !state.locked;
            showToast(state.locked ? 'Project locked (read-only)' : 'Project unlocked', 'info');
            render();
          }
        }, icon(state.locked ? 'lock' : 'unlock', 13))
      ),
      h('div', { className: 'sidebar-scroll', 'data-scroll-key': 'sidebar' },
        h('div', { className: 'side-group' },
          h('div', { className: 'section-head', style: { cursor: 'default' } }, h('span', { style: { paddingLeft: '4px' } }, 'Files')),
          ...EXPLORER_FILES.map((tf) => {
            const f = state.files.find((x) => x.path === tf.path);
            const st = f && getFileCounts(f).total > 0 ? f.status : null;
            const fmt = fmtGlyph(tf.path);
            return h('button', {
              className: `nav-item ${state.explorerSelectedFile === tf.path ? 'active' : ''}`,
              style: tf.ignored ? { opacity: 0.55 } : null,
              onContextMenu: (e) => openContextMenu(e, 'explorerFile', tf.path),
              onClick: () => {
                state.railView = 'files';
                state.explorerSelectedFile = tf.path;
                if (!tf.ignored && !state.openTabs.includes(tf.path) && authorContent[tf.path]) state.openTabs.push(tf.path);
                state.mobileSidebarOpen = false;
                render();
              }
            },
              h('span', { style: { color: tf.ignored ? 'var(--text-3)' : fmt.color, display: 'inline-flex' } }, icon(tf.ignored ? 'file' : fmt.icon, 13)),
              h('span', { className: 'label' }, tf.path),
              tf.ignored
                ? h('span', { className: 'meta' }, 'ignored')
                : st ? h('span', { className: `st ${statusClass(st)}`, style: { fontSize: '11px' } }, st) : null
            );
          })
        ),
        h('div', { className: 'hint-card' },
          h('div', { className: 'hint-title' }, icon('git', 13), 'Zero-clutter authoring'),
          h('p', null, 'While writing, Git stays out of the way: subtle M/U badges and the branch pill in the footer. Open Source Control from the rail for staging or the commit graph.')
        )
      )
    );
  }

  function renderProjectsSidebar() {
    return h('div', { className: 'sidebar-content' },
      h('div', { className: 'strip sidebar-strip' },
        h('span', { className: 'strip-title' }, 'Projects'),
        h('span', { className: 'strip-meta' }, DEMO_PROJECTS.length)
      ),
      h('div', { className: 'sidebar-scroll', 'data-scroll-key': 'sidebar' },
        h('div', { className: 'side-group' },
          ...DEMO_PROJECTS.map((p) =>
            h('button', {
              className: `nav-item ${p.active ? 'active' : ''}`,
              title: p.active ? 'Current workspace' : 'Switch project (demo keeps Spectre · Docs loaded)',
              onClick: () => {
                if (!p.active) showToast(`Prototype: staying on “${DEMO_PROJECTS[0].name}”`, 'info');
              }
            },
              icon(p.active ? 'check' : 'folder', 13),
              h('span', { className: 'label' }, p.name),
              h('span', { className: 'meta' }, p.branch),
              h('span', { className: `proj-dot ${p.dirty ? 'dirty' : ''}`, title: p.dirty ? 'Uncommitted changes' : 'Clean' })
            )
          )
        ),
        h('div', { className: 'hint-card' },
          h('div', { className: 'hint-title' }, icon('git', 13), 'Quick repo switcher'),
          h('p', null, 'Projects already owns local-folder switching. The Git layer only adds branch + dirty state per project so you can see repository health at a glance.')
        )
      )
    );
  }

  function renderSimpleSidebar(title, note) {
    return h('div', { className: 'sidebar-content' },
      h('div', { className: 'strip sidebar-strip' },
        h('span', { className: 'strip-title' }, title)
      ),
      h('div', { className: 'sidebar-scroll', 'data-scroll-key': 'sidebar' },
        h('div', { className: 'hint-card' },
          h('p', null, note),
          h('button', {
            className: 'btn',
            style: { alignSelf: 'flex-start' },
            onClick: () => { state.railView = 'git'; render(); }
          }, icon('git', 13), 'Back to Git')
        )
      )
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // 7. Renderers — Git main (toolbar, conflict banner, changes, graph, stash, log)
  // ════════════════════════════════════════════════════════════════════
  function renderDetachedHeadBanner() {
    if (!state.repoInitialized || !state.detachedHead || state.conflictMode || state.rebasePaused) return null;
    const d = state.detachedHead;
    return h('div', { className: 'conflict-banner detached-banner', role: 'status' },
      h('div', { className: 'conflict-info' },
        icon('commit', 14),
        h('span', { style: { fontWeight: 600 } }, `HEAD detached at ${d.sha}`),
        h('span', { className: 'muted' }, "· Commits made here won't belong to any branch.")
      ),
      h('div', { className: 'conflict-actions' },
        h('button', {
          type: 'button',
          className: 'btn xs primary',
          onClick: () => openBranchDialog(d.commitId)
        }, icon('branch', 12), 'Create branch here…'),
        h('button', {
          type: 'button',
          className: 'btn xs',
          onClick: returnFromDetachedHead
        }, `Return to ${d.prevBranch || state.currentBranch}`)
      )
    );
  }

  function renderGitMain() {
    if (!state.repoInitialized) {
      const sandbox = isSandbox();
      return h('div', { className: 'main' },
        h('div', { className: 'main-inner' },
          h('div', { className: 'strip mobile-git-bar' },
            h('button', {
              className: 'btn mobile-only',
              title: 'Show sidebar',
              'aria-label': 'Show sidebar',
              onClick: () => { state.mobileSidebarOpen = true; render(); }
            }, icon('menu', 14)),
            h('span', { className: 'strip-title' }, 'Source Control'),
            h('span', { className: 'strip-meta' }, 'No repo')
          ),
          h('div', { className: 'repo-zero-state' },
            h('div', { className: 'repo-zero-icon' }, icon('git', 28)),
            h('h2', { className: 'repo-zero-title' }, 'Initialize or Clone a Repository'),
            h('p', { className: 'repo-zero-desc' },
              sandbox
                ? 'Browser Sandbox stores Git history locally in IndexedDB via isomorphic-git. Initialize a local repo here or open Desktop / VS Code to clone from a remote.'
                : 'This folder is not a Git repository yet. Initialize a new repository with an optional .gitignore template or clone from a remote URL.'
            ),
            h('div', { className: 'repo-zero-actions' },
              h('button', { type: 'button', className: 'btn primary', onClick: initializeRepository }, icon('git', 14), 'Initialize Repository'),
              h('button', {
                type: 'button',
                className: 'btn',
                disabled: sandbox,
                title: sandbox ? 'Unavailable in Browser Sandbox' : 'Clone a remote repository',
                onClick: openCloneDialog
              }, icon('pull', 14), 'Clone Repository…')
            ),
            h('button', { type: 'button', className: 'link-btn', onClick: restoreDemoRepository }, 'Restore demo repository')
          )
        )
      );
    }
    const viewTitle = state.gitView === 'changes'
      ? 'Local Changes'
      : state.gitView === 'graph'
        ? 'All Commits'
        : state.gitView === 'history'
          ? 'File History'
          : 'Stashes';
    return h('div', { className: 'main' },
      h('div', { className: 'main-inner' },
        h('div', { className: 'strip mobile-git-bar' },
          h('button', {
            className: 'btn mobile-only',
            title: 'Show sidebar',
            'aria-label': 'Show sidebar',
            onClick: () => { state.mobileSidebarOpen = true; render(); }
          }, icon('menu', 14)),
          h('span', { className: 'strip-title' }, viewTitle),
          h('span', { className: 'strip-meta' }, state.detachedHead ? `HEAD · ${state.detachedHead.sha}` : state.currentBranch)
        ),
        state.gitView === 'changes'
          ? renderGitChangesView()
          : state.gitView === 'graph'
            ? renderCommitGraphView()
            : state.gitView === 'history'
              ? renderFileHistoryView()
              : renderStashView(),
        renderDetachedHeadBanner(),
        renderRebaseBanner(),
        renderConflictBanner()
      )
    );
  }

  // Spectre-native Repository menu (popover card, grouped sections, Quiet Rails tokens).
  function renderRepositoryMenu() {
    const ab = aheadBehind();
    const sandbox = isSandbox();
    const activeAcc = state.accounts[state.activeAccountIdx] || state.accounts[0];
    const { totalChanged } = getDirtySummary();

    const groups = [
      {
        title: 'Repository',
        items: sandbox
          ? [
              { icon: 'fetch', label: 'Refresh status', hint: 'F5', run: refreshRepository },
              { icon: 'stash', label: 'Export repository ZIP (.git)…', run: exportSandboxZip }
            ]
          : [
              { icon: 'fetch', label: 'Refresh status', hint: 'F5', run: refreshRepository },
              { icon: 'pull', label: 'Clone repository…', run: openCloneDialog },
              { icon: 'folder', label: 'Reveal in File Explorer', run: openInExplorer },
              { icon: 'terminal', label: 'Open console here', run: openInConsole },
              { icon: 'copy', label: 'Copy repository path', run: copyRepoPath }
            ]
      },
      {
        title: 'Branch & history',
        items: [
          { icon: 'branch', label: 'New branch…', run: () => openBranchDialog() },
          { icon: 'tag', label: 'New tag…', run: () => openTagDialog() },
          { icon: 'rebase', label: 'Interactive rebase…', run: openRebaseFromMenu },
          {
            icon: 'commit',
            label: state.detachedHead ? 'Exit detached HEAD' : 'Simulate detached HEAD',
            hint: state.detachedHead ? state.detachedHead.sha : 'c8',
            run: () => (state.detachedHead ? returnFromDetachedHead() : checkoutDetachedCommit('c8'))
          }
        ]
      },
      {
        title: 'Workspace',
        items: [
          {
            icon: 'layers',
            label: sandbox ? 'Switch to Disk mode' : 'Switch to Browser Sandbox',
            hint: sandbox ? 'Full' : 'Local',
            run: toggleRuntime
          },
          {
            icon: 'file',
            label: 'Edge-case files (binary / rename / large)',
            hint: state.edgeFilesEnabled ? 'On' : 'Off',
            run: toggleEdgeCaseFiles
          },
          {
            icon: 'folder',
            label: state.repoInitialized ? 'Simulate non-Git folder' : 'Restore demo repository',
            run: () => (state.repoInitialized ? simulateNonGitRepo() : restoreDemoRepository())
          },
          { icon: 'settings', label: 'Repository & editor preferences…', run: openRepoPrefs }
        ]
      }
    ];

    return h('div', {
      className: 'repo-menu',
      role: 'menu',
      'aria-label': 'Repository actions',
      onClick: (e) => e.stopPropagation()
    },
      h('div', { className: 'repo-menu-head' },
        h('div', { className: 'repo-menu-title' },
          icon('folder', 13),
          h('span', { style: { flex: '1', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, 'Spectre · Docs'),
          h('span', { className: `repo-runtime-pill ${sandbox ? 'is-sandbox' : ''}` }, sandbox ? 'Sandbox' : 'Disk')
        ),
        h('div', { className: 'repo-menu-meta' },
          h('span', { className: 'repo-menu-branch' }, icon('branch', 11), state.currentBranch,
            !sandbox && ab.ahead > 0 ? h('span', { className: 'ahead' }, `↑${ab.ahead}`) : null,
            !sandbox && ab.behind > 0 ? h('span', { className: 'behind' }, `↓${ab.behind}`) : null
          ),
          h('span', { className: 'repo-menu-dot' }),
          h('span', null, `${totalChanged} dirty`)
        )
      ),
      ...groups.flatMap((group) => [
        h('div', { className: 'repo-menu-section' }, group.title),
        ...group.items.map((it) =>
          h('button', {
            className: 'repo-menu-item',
            role: 'menuitem',
            onClick: () => {
              state.repoMenuOpen = false;
              it.run();
              render();
            }
          },
            icon(it.icon, 14),
            h('span', { className: 'repo-menu-item-label' }, it.label),
            it.hint ? h('span', { className: 'repo-menu-hint' }, it.hint) : null
          )
        )
      ]),
      sandbox
        ? h('div', { className: 'repo-menu-foot' },
            h('span', null, 'Browser Sandbox'),
            h('span', { className: 'repo-menu-foot-path', title: 'IndexedDB · isomorphic-git (local-only)' }, 'IndexedDB · local Git')
          )
        : [
            h('div', { className: 'repo-menu-section' }, 'Accounts'),
            h('button', {
              className: 'repo-account-row',
              type: 'button',
              role: 'menuitem',
              title: `Accounts — ${activeAcc.server} · ${activeAcc.username} · ${activeAcc.status === 'online' ? 'Online' : 'Offline'}`,
              onClick: () => {
                state.repoMenuOpen = false;
                openAccounts();
              }
            },
              h('span', { className: 'account-avatar', style: { background: activeAcc.color } },
                activeAcc.username.slice(0, 1),
                h('span', { className: `account-dot ${activeAcc.status === 'online' ? '' : 'offline'}` })
              ),
              h('span', { className: 'repo-account-text' },
                h('span', { className: 'repo-account-name' }, activeAcc.username),
                h('span', { className: 'repo-account-meta' },
                  `${activeAcc.server} · ${activeAcc.status === 'online' ? 'Online' : 'Offline'}${state.accounts.length > 1 ? ` · ${state.accounts.length} accounts` : ''}`
                )
              ),
              h('span', { className: 'repo-account-action' }, 'Accounts…')
            ),
            h('div', { className: 'repo-menu-foot' },
              h('span', null, 'Local repository'),
              h('span', { className: 'repo-menu-foot-path', title: 'D:/GitHub/Spectre' }, 'D:/GitHub/Spectre')
            )
          ]
    );
  }

  // Paused interactive rebase (conflict resolution or edit stop) — same quiet banner grammar as merge.
  function renderRebaseBanner() {
    const p = state.rebasePaused;
    if (!p) return null;
    const total = p.steps.length;
    const step = p.steps[p.stepIndex];
    const isConflict = p.kind === 'conflict';
    const stepLabel = `Step ${Math.min(p.stepIndex + 1, total)} of ${total}`;
    const info = h('div', { className: 'conflict-info' },
      icon('rebase', 15),
      h('span', { style: { fontWeight: 600 } }, 'Rebasing'),
      h('span', { className: 'mono' }, p.branch),
      h('span', { style: { fontWeight: 600 } }, 'onto'),
      h('span', { className: 'mono' }, p.baseLabel),
      isConflict
        ? h('span', { className: `rebase-banner-state ${p.choice ? 'resolved' : 'conflict'}` },
            p.choice ? `· conflict resolved (${p.choice})` : `· CONFLICT in ${p.conflictFile}`)
        : h('span', { className: 'muted rebase-edit-note', title: step ? `${step.sha} ${step.msg}` : '' },
            `· stopped at ${step ? step.sha : ''} to edit`),
      h('span', { className: 'muted' }, `· ${stepLabel}`)
    );
    const actions = isConflict
      ? (p.choice
          ? [
              h('button', { type: 'button', className: 'btn xs primary', onClick: continueRebase }, icon('check', 12), 'Continue Rebase'),
              h('button', { type: 'button', className: 'btn xs ghost-danger', onClick: skipRebaseStep }, 'Skip Commit'),
              h('button', { type: 'button', className: 'btn xs ghost-danger', onClick: abortRebase }, 'Abort Rebase')
            ]
          : [
              h('button', { type: 'button', className: 'btn xs', onClick: () => resolveRebaseConflict('Ours') }, `Keep ${p.baseLabel}`),
              h('button', { type: 'button', className: 'btn xs', onClick: () => resolveRebaseConflict('Theirs') }, `Keep ${p.branch}`),
              h('button', { type: 'button', className: 'btn xs', onClick: () => resolveRebaseConflict('Both') }, 'Keep Both'),
              h('button', { type: 'button', className: 'btn xs ghost-danger', onClick: abortRebase }, 'Abort Rebase')
            ])
      : [
          h('button', { type: 'button', className: 'btn xs primary', onClick: continueRebase }, icon('check', 12), 'Continue Rebase'),
          h('button', { type: 'button', className: 'btn xs ghost-danger', onClick: abortRebase }, 'Abort Rebase')
        ];
    return h('div', { className: `conflict-banner rebase-banner ${isConflict ? '' : 'edit-stop'}`, role: 'status' },
      info,
      h('div', { className: 'conflict-actions' }, ...actions)
    );
  }

  function renderConflictBanner() {
    if (!state.conflictMode) return null;
    const unresolved = getUnresolvedConflicts();
    // Once all conflicts are resolved, the banner hides and hands over to the pre-filled Commit Composer (.git/MERGE_MSG).
    if (unresolved.length === 0) return null;
    const activeTarget = unresolved[0];
    const viewingConflict = activeTarget && state.gitView === 'changes' && state.selectedDiffFile === activeTarget.path;
    return h('div', { className: 'conflict-banner', role: 'status' },
      h('div', { className: 'conflict-info' },
        icon('alert', 14),
        h('span', { style: { fontWeight: 600 } }, 'Merging'),
        h('span', { className: 'mono' }, 'main'),
        h('span', { style: { fontWeight: 600 } }, 'into'),
        h('span', { className: 'mono' }, state.currentBranch),
        h('span', { className: 'muted' }, `· ${unresolved.length} conflicted file${unresolved.length === 1 ? '' : 's'} remaining`)
      ),
      h('div', { className: 'conflict-actions' },
        !viewingConflict && activeTarget
          ? h('button', {
              className: 'btn xs',
              onClick: () => { state.gitView = 'changes'; state.selectedDiffFile = activeTarget.path; render(); }
            }, `Resolve ${activeTarget.path.split('/').pop()}`)
          : null,
        h('button', { className: 'btn xs', onClick: () => resolveConflict('Ours') }, `Keep all ${state.currentBranch}`),
        h('button', { className: 'btn xs', onClick: () => resolveConflict('Theirs') }, 'Keep all main'),
        h('button', { className: 'btn xs ghost-danger', onClick: abortMerge }, 'Abort')
      )
    );
  }

  function renderUdConflictResolver(cf) {
    return h('div', { className: 'empty-state' },
      h('div', { className: 'empty-title' }, `Modify / Delete conflict — ${cf.path}`),
      h('div', null, `${cf.path} was modified on ${state.currentBranch}, but deleted on main.`),
      h('div', { className: 'ud-actions' },
        h('button', {
          type: 'button',
          className: 'btn primary',
          onClick: () => markConflictFileResolved(cf.path, 'keep')
        }, `Keep Modified (${state.currentBranch})`),
        h('button', {
          type: 'button',
          className: 'btn danger',
          onClick: () => markConflictFileResolved(cf.path, 'delete')
        }, 'Accept Delete (main)')
      )
    );
  }

  // Fork (mergeConflictWin2.jpg) & GitKraken (image-51-1.png) 3-pane full-file merge conflict resolver.
  function renderConflictResolver() {
    const blocks = state.conflictBlocks;
    const blockById = new Map(blocks.map((b, idx) => [b.id, { blk: b, idx }]));
    const allAChecked = blocks.every((b) => (b.pickOrder || []).includes('A'));
    const allBChecked = blocks.every((b) => (b.pickOrder || []).includes('B'));
    const headA = headCommit();
    const shaA = headA ? headA.sha : '8f4c21a';
    const mainTip = tipCommit('main');
    const shaB = mainTip ? mainTip.sha : '5df350f';

    const buildSidePane = (side) => {
      const isA = side === 'A';
      const sideCls = isA ? 'side-a' : 'side-b';
      const branchName = isA ? state.currentBranch : 'main';
      const sha = isA ? shaA : shaB;
      const allChecked = isA ? allAChecked : allBChecked;
      let ln = 1;
      const bodyNodes = [];

      for (const seg of CONFLICT_SCHEMA_SEGMENTS) {
        if (seg.kind === 'ctx') {
          for (const line of seg.lines) {
            bodyNodes.push(
              h('div', { className: 'merge-line with-gutter' },
                h('span', { className: 'merge-band-gutter', 'aria-hidden': 'true' }),
                h('span', { className: 'merge-ln' }, ln++),
                h('span', { className: 'merge-code' }, ...renderCodeTokens(line))
              )
            );
          }
        } else {
          const entry = blockById.get(seg.blockId);
          if (!entry) continue;
          const { blk, idx } = entry;
          const lines = isA ? blk.ours : blk.theirs;
          const checked = (blk.pickOrder || []).includes(side);
          const isActive = idx === state.activeConflictIdx;
          bodyNodes.push(
            h('div', {
              className: `merge-band ${sideCls}${checked ? ' is-picked' : ''}${isActive ? ' is-active' : ''}`,
              'data-conflict-idx': idx
            },
              h('label', {
                className: 'merge-band-gutter',
                title: `Include ${side} (${branchName}) for ${blk.title}`
              },
                h('input', {
                  type: 'checkbox',
                  checked,
                  'aria-label': `Include ${side} (${branchName}) for ${blk.title}`,
                  onChange: () => {
                    state.activeConflictIdx = idx;
                    toggleConflictSide(blk.id, side);
                  }
                })
              ),
              h('div', { className: 'merge-band-lines' },
                ...lines.map((line) =>
                  h('div', { className: 'merge-line' },
                    h('span', { className: 'merge-ln' }, ln++),
                    h('span', { className: 'merge-code' }, ...renderCodeTokens(line))
                  )
                )
              )
            )
          );
        }
      }

      return h('div', { className: `merge-pane ${sideCls}` },
        h('label', { className: 'merge-pane-head', title: `Select all ${side} (${branchName}) hunks` },
          h('input', {
            type: 'checkbox',
            checked: allChecked,
            'aria-label': `Select all ${side} (${branchName}) changes`,
            onChange: () => toggleAllConflictSide(side)
          }),
          h('span', { className: `merge-badge ${sideCls}` }, side),
          h('span', { className: 'merge-head-label' },
            `Commit ${sha} on `,
            h('span', { className: `merge-head-branch ${sideCls}` }, branchName)
          )
        ),
        h('div', { className: 'merge-pane-scroll', 'data-scroll-key': `merge-pane-${side}` }, ...bodyNodes)
      );
    };

    // Bottom live Output file
    let outLn = 1;
    const outNodes = [];
    for (const seg of CONFLICT_SCHEMA_SEGMENTS) {
      if (seg.kind === 'ctx') {
        for (const line of seg.lines) {
          outNodes.push(
            h('div', { className: 'merge-out-line' },
              h('span', { className: 'merge-ln' }, outLn++),
              h('span', { className: 'merge-code' }, ...renderCodeTokens(line))
            )
          );
        }
      } else {
        const entry = blockById.get(seg.blockId);
        if (!entry) continue;
        const { blk, idx } = entry;
        const order = blk.pickOrder || [];
        if (order.length === 0) {
          outNodes.push(
            h('div', { className: 'merge-conflict-marker', 'data-conflict-idx': idx },
              `--- Merge Conflict (${idx + 1} of ${blocks.length}) · ${blk.title} ---`
            )
          );
        } else {
          for (const s of order) {
            const srcLines = s === 'A' ? blk.ours : blk.theirs;
            const originCls = s === 'A' ? 'from-a' : 'from-b';
            for (const line of srcLines) {
              outNodes.push(
                h('div', { className: `merge-out-line ${originCls}`, 'data-conflict-idx': idx },
                  h('span', { className: 'merge-ln' }, outLn++),
                  h('span', { className: 'merge-code' }, ...renderCodeTokens(line))
                )
              );
            }
          }
        }
      }
    }

    const total = blocks.length;
    const current = Math.min(state.activeConflictIdx + 1, total);

    return h('div', { className: 'merge-3pane' },
      h('div', { className: 'merge-top-split' },
        buildSidePane('A'),
        buildSidePane('B')
      ),
      h('div', { className: 'merge-output-bar' },
        h('span', null, 'Output'),
        h('div', { className: 'merge-stepper', role: 'group', 'aria-label': 'Navigate conflicts' },
          h('span', { className: 'merge-stepper-count' }, `${current} / ${total}`),
          h('button', {
            type: 'button',
            className: 'dtool-btn',
            title: 'Previous conflict',
            'aria-label': 'Previous conflict',
            onClick: () => stepConflict(-1)
          }, icon('arrowUp', 13)),
          h('button', {
            type: 'button',
            className: 'dtool-btn',
            title: 'Next conflict',
            'aria-label': 'Next conflict',
            onClick: () => stepConflict(1)
          }, icon('arrowDown', 13))
        )
      ),
      h('div', { className: 'merge-output-pane' },
        h('div', { className: 'merge-output-scroll', 'data-scroll-key': 'merge-output' }, ...outNodes)
      )
    );
  }

  // ── Git Changes view ───────────────────────────────────────────────
  // ── Git Changes view (diff-first, Fork-inspired; Spectre-native chrome) ──
  const TOKEN_KEYWORDS = new Set([
    'table', 'ref', 'project', 'enum', 'tablegroup', 'note', 'indexes', 'note',
    'openapi', 'info', 'paths', 'summary', 'get', 'post', 'put', 'delete', 'patch',
    'flowchart', 'graph', 'subgraph', 'direction', 'class', 'section'
  ]);
  const TOKEN_TYPES = new Set([
    'uuid', 'varchar', 'timestamp', 'integer', 'boolean', 'text', 'json', 'number', 'string', 'pk', 'fk', 'nn', 'uq',
    'not null', 'unique', 'default', 'increment', 'ref'
  ]);

  function renderCodeTokens(text) {
    if (!text) return [' '];
    const showWs = state.diffOptions && state.diffOptions.showWs;
    const wsParts = (str) => {
      if (!showWs) return [str];
      const out = [];
      let buf = '';
      for (const ch of String(str)) {
        if (ch === ' ') {
          if (buf) { out.push(buf); buf = ''; }
          out.push(h('span', { className: 'ws-mark' }, '·'));
        } else if (ch === '\t') {
          if (buf) { out.push(buf); buf = ''; }
          out.push(h('span', { className: 'ws-mark' }, '→'));
        } else {
          buf += ch;
        }
      }
      if (buf) out.push(buf);
      return out.length ? out : [' '];
    };
    const parts = [];
    const re = /(\/\/[^\n]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) parts.push(...wsParts(text.slice(last, m.index)));
      const tok = m[0];
      if (m[1]) parts.push(h('span', { className: 'tok-comment' }, ...wsParts(tok)));
      else if (m[2]) parts.push(h('span', { className: 'tok-string' }, ...wsParts(tok)));
      else if (m[3]) parts.push(h('span', { className: 'tok-number' }, ...wsParts(tok)));
      else {
        const lower = tok.toLowerCase();
        if (TOKEN_KEYWORDS.has(lower)) parts.push(h('span', { className: 'tok-key' }, tok));
        else if (TOKEN_TYPES.has(lower)) parts.push(h('span', { className: 'tok-type' }, tok));
        else parts.push(...wsParts(tok));
      }
      last = m.index + tok.length;
    }
    if (last < text.length) parts.push(...wsParts(text.slice(last)));
    return parts.length ? parts : [' '];
  }

  // ── Diff toolbar options (Fork-style controls above the diff viewer) ──
  function toggleDiffOption(key) {
    state.diffOptions[key] = !state.diffOptions[key];
    render();
  }

  function changeDiffContext(delta) {
    const o = state.diffOptions;
    o.entireFile = false;
    o.context = Math.max(0, Math.min(20, o.context + delta));
    render();
  }

  function showEntireFile() {
    state.diffOptions.entireFile = true;
    render();
  }

  function renderDiffTools(opts = {}) {
    const o = state.diffOptions;
    const btn = (iconName, title, active, onClick, disabled = false) =>
      h('button', {
        type: 'button',
        className: `dtool-btn ${active ? 'active' : ''}`,
        title,
        'aria-label': title,
        'aria-pressed': active ? 'true' : 'false',
        disabled,
        onClick: (e) => { e.stopPropagation(); onClick(); }
      }, icon(iconName, 14));
    const navDisabled = (opts.hunkCount || 0) <= 1;
    return h('div', { className: 'diff-tools', role: 'group', 'aria-label': 'Diff view options' },
      opts.showHunkNav
        ? [
            btn('arrowUp', 'Previous hunk (Alt+↑)', false, () => navigateHunk(-1), navDisabled),
            btn('arrowDown', 'Next hunk (Alt+↓)', false, () => navigateHunk(1), navDisabled),
            h('span', { className: 'diff-tools-sep', 'aria-hidden': 'true' })
          ]
        : null,
      btn('space', `Ignore whitespace${o.ignoreWs ? ' (on)' : ''}`, o.ignoreWs, () => toggleDiffOption('ignoreWs')),
      btn('pilcrow', `Show whitespace characters${o.showWs ? ' (on)' : ''}`, o.showWs, () => toggleDiffOption('showWs')),
      btn('wrap', `Word wrap${o.wordWrap ? ' (on)' : ''}`, o.wordWrap, () => toggleDiffOption('wordWrap')),
      btn('ctxMinus', `Decrease context lines (currently ${o.context})`, false, () => changeDiffContext(-1), o.context <= 0),
      btn('ctxPlus', `Increase context lines (currently ${o.context})`, false, () => changeDiffContext(1), o.context >= 20),
      btn('wholeFile', `Show entire file${o.entireFile ? ' (on)' : ''}`, o.entireFile, () => toggleDiffOption('entireFile')),
      btn('sideBySide', 'Split diff', o.sideBySide, () => toggleDiffOption('sideBySide'))
    );
  }

  // ── Shared diff renderers (unified/inline + side-by-side) ──────────
  function renderUnifiedRow(op, other = null, lineSel = null, lineIdx = -1) {
    const useIntra = other && op.t !== 'ctx' && other.t !== 'ctx' && op.t !== other.t && op.c !== other.c;
    const code = useIntra
      ? (op.t === 'del'
          ? renderIntraCode(op.c, other.c, 'left')
          : renderIntraCode(other.c, op.c, 'right'))
      : renderCodeTokens(op.c);
    const selectable = Boolean(lineSel && (op.t === 'add' || op.t === 'del') && lineIdx >= 0);
    const selected = selectable && lineSel.set.has(lineIdx);
    const onPick = selectable
      ? (e) => { e.stopPropagation(); lineSel.toggle(lineIdx, e.shiftKey); }
      : null;
    return h('div', { className: `dl ${op.t}${selectable ? ' is-selectable' : ''}${selected ? ' is-line-selected' : ''}` },
      h('span', { className: 'ln', title: selectable ? 'Click to select line · Shift+Click for range' : null, onClick: onPick }, op.old ?? ''),
      h('span', { className: 'ln', title: selectable ? 'Click to select line · Shift+Click for range' : null, onClick: onPick }, op.nw ?? ''),
      h('span', { className: 'code' }, ...code)
    );
  }

  // Builds unified rows for a range, pairing consecutive del/add lines so
  // changed words get intra-line highlights in BOTH unified and side-by-side views.
  function unifiedRowsRange(ops, start, end, lineSel = null) {
    const rows = [];
    let i = start;
    while (i <= end) {
      const op = ops[i];
      if (!op) { i++; continue; }
      if (op.t === 'ctx') {
        rows.push(renderUnifiedRow(op, null, lineSel, i));
        i++;
        continue;
      }
      const dels = [];
      const adds = [];
      while (i <= end && ops[i] && ops[i].t !== 'ctx') {
        if (ops[i].t === 'del') dels.push({ op: ops[i], idx: i });
        else if (ops[i].t === 'add') adds.push({ op: ops[i], idx: i });
        i++;
      }
      const n = Math.max(dels.length, adds.length);
      for (let k = 0; k < n; k++) {
        const d = dels[k] || null;
        const a = adds[k] || null;
        if (d) rows.push(renderUnifiedRow(d.op, a ? a.op : null, lineSel, d.idx));
        if (a) rows.push(renderUnifiedRow(a.op, d ? d.op : null, lineSel, a.idx));
      }
    }
    return rows;
  }

  function renderGapRow(count) {
    return h('button', {
      type: 'button',
      className: 'diff-gap',
      title: 'Show entire file',
      onClick: showEntireFile
    }, `⋯ ${count} unchanged line${count === 1 ? '' : 's'}`);
  }

  // Token (word) level intra-line diff: returns changed/unchanged text runs
  // for both the old (left) and new (right) line.
  function tokenizeIntraLine(text) {
    return String(text).match(/\s+|[A-Za-z0-9_]+|[^\sA-Za-z0-9_]+/g) || [];
  }

  function computeIntraSegments(aText, bText) {
    const a = tokenizeIntraLine(aText);
    const b = tokenizeIntraLine(bText);
    const n = a.length;
    const m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const left = [];
    const right = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) {
        left.push({ text: a[i], changed: false });
        right.push({ text: b[j], changed: false });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        left.push({ text: a[i], changed: true });
        i++;
      } else {
        right.push({ text: b[j], changed: true });
        j++;
      }
    }
    while (i < n) left.push({ text: a[i++], changed: true });
    while (j < m) right.push({ text: b[j++], changed: true });
    const merge = (segs) => {
      const out = [];
      for (const seg of segs) {
        const last = out[out.length - 1];
        if (last && last.changed === seg.changed) last.text += seg.text;
        else out.push({ text: seg.text, changed: seg.changed });
      }
      return out;
    };
    return { left: merge(left), right: merge(right) };
  }

  // leftText = old line, rightText = new line; side picks which line to render.
  function renderIntraCode(leftText, rightText, side) {
    const segs = computeIntraSegments(leftText, rightText);
    const arr = side === 'left' ? segs.left : segs.right;
    const out = [];
    for (const seg of arr) {
      if (!seg.text) continue;
      if (seg.changed) {
        out.push(h('span', { className: side === 'left' ? 'intra-del' : 'intra-add' }, ...renderCodeTokens(seg.text)));
      } else {
        out.push(...renderCodeTokens(seg.text));
      }
    }
    return out;
  }

  function renderSbsCell(ln, side, other, lineSel = null, lineIdx = -1) {
    if (!ln) {
      return h('div', { className: `sbs-cell empty ${side}` },
        h('span', { className: 'ln' }, ''),
        h('span', { className: 'sign' }, ''),
        h('span', { className: 'code' }, '')
      );
    }
    const num = side === 'left' ? (ln.old ?? '') : (ln.nw ?? '');
    const useIntra = other && ln.t !== 'ctx' && other.t !== 'ctx' && other.t !== ln.t && ln.c !== other.c;
    const code = useIntra
      ? (side === 'left'
          ? renderIntraCode(ln.c, other.c, 'left')
          : renderIntraCode(other.c, ln.c, 'right'))
      : renderCodeTokens(ln.c);
    const selectable = Boolean(lineSel && (ln.t === 'add' || ln.t === 'del') && lineIdx >= 0);
    const selected = selectable && lineSel.set.has(lineIdx);
    const onPick = selectable
      ? (e) => { e.stopPropagation(); lineSel.toggle(lineIdx, e.shiftKey); }
      : null;
    return h('div', { className: `sbs-cell ${side} ${ln.t}${selectable ? ' is-selectable' : ''}${selected ? ' is-line-selected' : ''}` },
      h('span', { className: 'ln', title: selectable ? 'Click to select line · Shift+Click for range' : null, onClick: onPick }, num ?? ''),
      h('span', { className: 'code' }, ...code)
    );
  }

  function pairSbsOps(ops, start, end, headerHunks = null) {
    const items = [];
    let dels = [];
    let adds = [];
    const flush = () => {
      const n = Math.max(dels.length, adds.length);
      for (let k = 0; k < n; k++) {
        const d = dels[k] || null;
        const a = adds[k] || null;
        items.push({ left: d ? d.op : null, leftIdx: d ? d.idx : -1, right: a ? a.op : null, rightIdx: a ? a.idx : -1 });
      }
      dels = [];
      adds = [];
    };
    const headerMap = new Map();
    if (headerHunks) for (const h of headerHunks) headerMap.set(h.firstChange, h);
    let lastHeaderFirst = -1;
    let i = start;
    while (i <= end) {
      if (headerMap.has(i)) {
        const h = headerMap.get(i);
        if (h.firstChange !== lastHeaderFirst) {
          flush();
          items.push({ header: h });
          lastHeaderFirst = h.firstChange;
          continue;
        }
      }
      const op = ops[i];
      if (!op) { i++; continue; }
      if (op.t === 'ctx') {
        flush();
        items.push({ left: op, leftIdx: i, right: op, rightIdx: i, ctx: true });
        i++;
      } else if (op.t === 'del') {
        dels.push({ op, idx: i });
        i++;
      } else if (op.t === 'add') {
        adds.push({ op, idx: i });
        i++;
      } else {
        i++;
      }
    }
    flush();
    return items;
  }

  function renderSbsItems(items, hunkLabel, lineSel = null) {
    return h('div', { className: 'sbs' },
      ...items.map((it) => {
        if (it.header || it.rawHeader) {
          const text = it.rawHeader || formatHunkHeader(
            it.header.oldStart, it.header.oldCount, it.header.newStart, it.header.newCount, hunkLabel
          );
          return h('div', { className: 'sbs-row sbs-head-row' },
            h('div', { className: 'sbs-hunk-head left', title: text }, text),
            h('div', { className: 'sbs-hunk-head right', title: text }, text)
          );
        }
        if (it.gap !== undefined) {
          return h('button', {
            type: 'button',
            className: 'sbs-gap',
            title: 'Show entire file',
            onClick: showEntireFile
          }, `⋯ ${it.gap} unchanged line${it.gap === 1 ? '' : 's'}`);
        }
        return h('div', { className: 'sbs-row' },
          renderSbsCell(it.left, 'left', it.right, lineSel, it.leftIdx !== undefined ? it.leftIdx : -1),
          renderSbsCell(it.right, 'right', it.left, lineSel, it.rightIdx !== undefined ? it.rightIdx : -1)
        );
      })
    );
  }

  function renderDiffDocument(ops, hunks, opts = {}) {
    const o = state.diffOptions;
    const label = opts.label || '';
    const hasChanges = ops.some((op) => op.t !== 'ctx');
    if (!hasChanges) {
      return h('div', { className: 'diff-empty' },
        o.ignoreWs ? 'No differences shown — whitespace-only changes are ignored.' : 'No differences in this file.'
      );
    }
    const cls = `diff-doc ${o.wordWrap ? 'wrap' : ''}`;
    if (o.sideBySide) {
      const items = [];
      if (o.entireFile) {
        items.push(...pairSbsOps(ops, 0, ops.length - 1, hunks));
      } else {
        let cursor = 0;
        hunks.forEach((h) => {
          if (h.start > cursor) items.push({ gap: h.start - cursor });
          items.push({ header: h });
          items.push(...pairSbsOps(ops, h.start, h.end));
          cursor = h.end + 1;
        });
        if (cursor < ops.length) items.push({ gap: ops.length - cursor });
      }
      return h('div', { className: cls }, renderSbsItems(items, label));
    }
    const rows = [];
    const headerRow = (hk) => h('div', { className: 'diff-hunk-head' },
      formatHunkHeader(hk.oldStart, hk.oldCount, hk.newStart, hk.newCount, label)
    );
    if (o.entireFile) {
      const headerAt = new Map();
      for (const h of hunks) headerAt.set(h.firstChange, h);
      const positions = [...headerAt.keys()].sort((a, b) => a - b);
      let cursor = 0;
      for (const pos of positions) {
        if (pos > cursor) rows.push(...unifiedRowsRange(ops, cursor, pos - 1));
        rows.push(headerRow(headerAt.get(pos)));
        cursor = pos;
      }
      if (cursor < ops.length) rows.push(...unifiedRowsRange(ops, cursor, ops.length - 1));
    } else {
      let cursor = 0;
      for (const h of hunks) {
        if (h.start > cursor) rows.push(renderGapRow(h.start - cursor));
        rows.push(headerRow(h));
        rows.push(...unifiedRowsRange(ops, h.start, h.end));
        cursor = h.end + 1;
      }
      if (cursor < ops.length) rows.push(renderGapRow(ops.length - cursor));
    }
    return h('div', { className: cls }, h('div', { className: 'diff-lines' }, ...rows));
  }

  // ── Local Changes (working tree) diff helpers ──────────────────────
  function collapseWhitespaceLines(lines) {
    const out = [];
    let i = 0;
    while (i < lines.length) {
      if (lines[i].t === 'ctx') { out.push(lines[i++]); continue; }
      const run = [];
      while (i < lines.length && lines[i].t !== 'ctx') run.push(lines[i++]);
      const dels = run.filter((x) => x.t === 'del');
      const adds = run.filter((x) => x.t === 'add');
      const usedAdds = new Set();
      const result = [];
      for (const d of dels) {
        const norm = normalizeWsLine(d.c);
        const matchIdx = adds.findIndex((a, idx) => !usedAdds.has(idx) && normalizeWsLine(a.c) === norm);
        if (matchIdx >= 0) {
          usedAdds.add(matchIdx);
          result.push({ t: 'ctx', old: d.old, nw: adds[matchIdx].nw, c: d.c });
        } else {
          result.push(d);
        }
      }
      for (let idx = 0; idx < adds.length; idx++) {
        if (!usedAdds.has(idx)) result.push(adds[idx]);
      }
      out.push(...result);
    }
    return out;
  }

  function lineNums(lines, key) {
    return lines.map((l) => l[key]).filter((v) => v !== null && v !== undefined);
  }

  const localOpsCache = new Map();

  function getLocalFileDiff(file) {
    if (!localOpsCache.has(file.path)) {
      const ops = computeDiffOps(file.old || [], file.new || [], false);
      const groups = [];
      let i = 0;
      while (i < ops.length) {
        if (ops[i].t === 'ctx') { i++; continue; }
        const start = i;
        while (i < ops.length && ops[i].t !== 'ctx') i++;
        groups.push({ start, end: i - 1 });
      }
      localOpsCache.set(file.path, { ops, groups });
    }
    return localOpsCache.get(file.path);
  }

  function buildLocalHunkView(file, hk, displayHunks, idx, fullDiff) {
    const o = state.diffOptions;
    const label = extractHunkLabel(hk.header);
    if (hk.detached) {
      const lines = hk.lines.map((l) => ({ ...l }));
      const finalLines = o.ignoreWs ? collapseWhitespaceLines(lines) : lines;
      const hasChanges = finalLines.some((l) => l.t !== 'ctx');
      return { hk, lines: finalLines, header: hk.header, empty: o.ignoreWs && !hasChanges };
    }
    const ops = fullDiff.ops;
    const groups = fullDiff.groups;
    const ci = hk.changeIndex !== undefined ? hk.changeIndex : idx;
    const group = groups[ci] || groups[0];
    if (!group) {
      return { hk, lines: hk.lines.map((l) => ({ ...l })), header: hk.header, empty: true };
    }
    const prevHk = displayHunks[idx - 1];
    const nextHk = displayHunks[idx + 1];
    const prevCi = prevHk && prevHk.changeIndex !== undefined ? prevHk.changeIndex : null;
    const nextCi = nextHk && nextHk.changeIndex !== undefined ? nextHk.changeIndex : null;
    const prevGroup = prevCi !== null && groups[prevCi] ? groups[prevCi] : null;
    const nextGroup = nextCi !== null && groups[nextCi] ? groups[nextCi] : null;
    const ctxOpt = o.entireFile ? Infinity : o.context;
    const start = Math.max(prevGroup ? prevGroup.end + 1 : 0, group.start - ctxOpt);
    const end = Math.min(nextGroup ? nextGroup.start - 1 : ops.length - 1, group.end + ctxOpt);
    const lines = ops.slice(start, end + 1).map((op) => ({ ...op }));
    const finalLines = o.ignoreWs ? collapseWhitespaceLines(lines) : lines;
    const oldAll = lineNums(finalLines, 'old');
    const newAll = lineNums(finalLines, 'nw');
    const oldStart = oldAll.length
      ? Math.min(...oldAll)
      : ops.slice(0, start).filter((op) => op.old !== null && op.old !== undefined).length;
    const newStart = newAll.length
      ? Math.min(...newAll)
      : ops.slice(0, start).filter((op) => op.nw !== null && op.nw !== undefined).length;
    const header = formatHunkHeader(oldStart, oldAll.length, newStart, newAll.length, label);
    const hasChanges = finalLines.some((l) => l.t !== 'ctx');
    return { hk, lines: finalLines, header, empty: o.ignoreWs && !hasChanges };
  }

  function renderChangeFileRow(file, kind, depth = 0) {
    const counts = getFileCounts(file);
    const fmt = fmtGlyph(file.path);
    const leafName = file.name || file.path.split('/').pop();
    return h('div', {
      className: `change-file-row tree ${state.selectedDiffFile === file.path ? 'selected' : ''}`,
      style: { paddingLeft: `${6 + depth * 13}px` },
      title: `${file.path} — ${kind === 'staged' ? `${counts.staged} staged hunk(s)` : `${counts.unstaged} unstaged hunk(s)`} · Right-click for actions`,
      onContextMenu: (e) => openContextMenu(e, 'file', { path: file.path, kind }),
      onClick: () => {
        state.selectedDiffFile = file.path;
        state.mobileSidebarOpen = false;
        render();
      }
    },
      h('span', { className: `file-status st-${file.status}` }, file.status),
      h('span', { className: 'change-file-fmt', style: { color: fmt.color } }, icon(fmt.icon, 13)),
      h('span', { className: 'change-file-name' }, leafName),
      h('button', {
        className: 'change-file-action',
        title: kind === 'staged' ? `Unstage ${file.path}` : `Stage ${file.path}`,
        'aria-label': kind === 'staged' ? `Unstage ${file.path}` : `Stage ${file.path}`,
        onClick: (e) => {
          e.stopPropagation();
          if (kind === 'staged') unstageFile(file.path);
          else stageFile(file.path);
        }
      }, icon(kind === 'staged' ? 'minus' : 'plus', 12))
    );
  }

  function collectFolderFiles(node) {
    const out = [...node.files];
    for (const sub of node.folders.values()) out.push(...collectFolderFiles(sub));
    return out;
  }

  // Fork-style nested folder tree for changed files (Unstaged / Staged).
  function renderChangedFileTree(files, kind, query = '') {
    const q = query.trim().toLowerCase();
    const filtered = q ? files.filter((f) => f.path.toLowerCase().includes(q)) : files;
    if (filtered.length === 0) return null;
    const root = buildFileTree(filtered);
    const rows = [];
    const walk = (node, depth) => {
      const folders = [...node.folders.values()].sort((a, b) => a.name.localeCompare(b.name));
      const leafFiles = [...node.files].sort((a, b) => a.name.localeCompare(b.name));
      for (const folder of folders) {
        const key = `local-${kind}:${folder.path}`;
        const collapsed = q ? false : Boolean(state.treeCollapsedFolders[key]);
        const folderFiles = collectFolderFiles(folder);
        rows.push(h('div', { className: 'change-tree-folder-wrap' },
          h('button', {
            type: 'button',
            className: 'change-tree-folder',
            style: { paddingLeft: `${6 + depth * 13}px` },
            title: folder.path,
            'aria-expanded': collapsed ? 'false' : 'true',
            onClick: () => {
              if (q) return;
              state.treeCollapsedFolders[key] = !state.treeCollapsedFolders[key];
              render();
            }
          },
            h('span', { className: 'change-tree-chev' }, icon(collapsed ? 'chevronRight' : 'chevronDown', 11)),
            h('span', { className: 'change-tree-folder-ic' }, icon('folder', 13)),
            h('span', { className: 'change-tree-name' }, highlightAll(folder.name, q))
          ),
          h('button', {
            type: 'button',
            className: 'change-folder-action',
            title: kind === 'staged'
              ? `Unstage all in ${folder.path}/ (${folderFiles.length})`
              : `Stage all in ${folder.path}/ (${folderFiles.length})`,
            'aria-label': kind === 'staged' ? `Unstage folder ${folder.path}` : `Stage folder ${folder.path}`,
            onClick: (e) => {
              e.stopPropagation();
              if (kind === 'staged') unstageFolder(folder.path, folderFiles);
              else stageFolder(folder.path, folderFiles);
            }
          }, icon(kind === 'staged' ? 'minus' : 'plus', 12))
        ));
        if (!collapsed) walk(folder, depth + 1);
      }
      for (const file of leafFiles) rows.push(renderChangeFileRow(file, kind, depth));
    };
    walk(root, 0);
    return h('div', { className: 'change-file-tree' }, ...rows);
  }

  function measureChangesSplit() {
    const wrap = document.querySelector('.changes-sections');
    const uns = wrap && wrap.querySelector('.file-section.unstaged');
    const splitter = wrap && wrap.querySelector('.changes-splitter');
    if (!wrap || !uns) return 0.54;
    const total = wrap.getBoundingClientRect().height - (splitter ? splitter.getBoundingClientRect().height : 0);
    if (total <= 0) return 0.54;
    return Math.min(0.85, Math.max(0.15, uns.getBoundingClientRect().height / total));
  }

  function applyChangesSplit(ratio) {
    const wrap = document.querySelector('.changes-sections');
    if (!wrap) return;
    const uns = wrap.querySelector('.file-section.unstaged');
    const stg = wrap.querySelector('.file-section.staged');
    const splitter = wrap.querySelector('.changes-splitter');
    if (uns) uns.style.flex = `${ratio} 1 0`;
    if (stg) {
      stg.style.flex = `${1 - ratio} 1 0`;
      stg.style.maxHeight = 'none';
    }
    if (splitter) splitter.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  }

  function saveChangesSplit(ratio) {
    state.changesSplitRatio = ratio;
    try { localStorage.setItem('spectre_git_changes_split', String(ratio)); } catch { /* ignore */ }
  }

  function resetChangesSplit() {
    state.changesSplitRatio = null;
    try { localStorage.removeItem('spectre_git_changes_split'); } catch { /* ignore */ }
    render();
  }

  // Draggable horizontal divider between the Unstaged / Staged sidebar trees (drag vertically).
  function startChangesResize(e) {
    if (e.button !== undefined && e.button !== 0) return;
    const wrap = e.currentTarget.closest('.changes-sections');
    if (!wrap) return;
    e.preventDefault();
    const splitter = e.currentTarget;
    const rect = wrap.getBoundingClientRect();
    const avail = rect.height - splitter.getBoundingClientRect().height;
    if (avail <= 0) return;
    let ratio = state.changesSplitRatio !== null ? state.changesSplitRatio : measureChangesSplit();
    applyChangesSplit(ratio);
    document.body.classList.add('resizing-changes');
    splitter.classList.add('dragging');
    try { splitter.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    const onMove = (ev) => {
      ratio = Math.min(0.85, Math.max(0.15, (ev.clientY - rect.top) / avail));
      applyChangesSplit(ratio);
      splitter.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.classList.remove('resizing-changes');
      splitter.classList.remove('dragging');
      saveChangesSplit(ratio);
      render();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function renderChangesSplitter() {
    const pct = Math.round((state.changesSplitRatio !== null ? state.changesSplitRatio : measureChangesSplit()) * 100);
    return h('div', {
      id: 'changes-splitter',
      className: 'changes-splitter',
      role: 'separator',
      'aria-orientation': 'horizontal',
      'aria-label': 'Resize Unstaged and Staged sections',
      'aria-valuemin': 15,
      'aria-valuemax': 85,
      'aria-valuenow': pct,
      tabIndex: 0,
      title: 'Drag to resize Unstaged / Staged · Double-click to reset',
      onPointerDown: startChangesResize,
      onDblClick: (e) => {
        e.preventDefault();
        resetChangesSplit();
      },
      onKeyDown: (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const current = state.changesSplitRatio !== null ? state.changesSplitRatio : measureChangesSplit();
        const next = Math.min(0.85, Math.max(0.15, current + (e.key === 'ArrowUp' ? -0.04 : 0.04)));
        saveChangesSplit(next);
        render();
      }
    }, h('span', { className: 'changes-splitter-grip', 'aria-hidden': 'true' }));
  }

  function renderSidebarChanges(unstagedFiles, stagedFiles, query = '') {
    const q = query.trim().toLowerCase();

    // Truthful Git merge state: only Conflicted + Staged (auto-merged + resolved) appear; no unrelated Unstaged noise or duplicate paths.
    if (state.conflictMode) {
      const unresolved = getUnresolvedConflicts();
      const mergeStaged = getMergeStagedEntries();
      const shownConflicts = q ? unresolved.filter((f) => f.path.toLowerCase().includes(q)) : unresolved;
      const shownMergeStaged = q ? mergeStaged.filter((f) => f.path.toLowerCase().includes(q)) : mergeStaged;

      const conflictSection = shownConflicts.length > 0
        ? h('div', { className: 'file-section conflicted' },
            h('div', { className: 'file-section-head' },
              h('span', { className: 'file-section-title' },
                'Conflicted',
                h('span', { className: 'file-section-count' }, shownConflicts.length)
              ),
              h('span', { className: 'meta warn', style: { fontSize: '10.5px', fontWeight: 600 } }, 'Resolve')
            ),
            h('div', { className: 'change-file-list' },
              ...shownConflicts.map((cf) => {
                const fmt = fmtGlyph(cf.path);
                return h('div', {
                  className: `change-file-row tree ${state.selectedDiffFile === cf.path ? 'selected' : ''}`,
                  style: { paddingLeft: '6px' },
                  title: cf.code === 'UD' ? `${cf.path} — Modify / Delete conflict` : `${cf.path} — Content conflict`,
                  onClick: () => {
                    state.selectedDiffFile = cf.path;
                    state.mobileSidebarOpen = false;
                    render();
                  }
                },
                  h('span', { className: `file-status st-${cf.code}` }, cf.code),
                  h('span', { className: 'change-file-fmt', style: { color: fmt.color } }, icon(fmt.icon, 13)),
                  h('span', { className: 'change-file-name' }, cf.path.split('/').pop())
                );
              })
            )
          )
        : null;

      const stagedSection = h('div', { className: 'file-section staged', style: { flex: '1 1 0', maxHeight: 'none' } },
        h('div', { className: 'file-section-head' },
          h('span', { className: 'file-section-title' },
            'Staged',
            h('span', { className: 'file-section-count' }, shownMergeStaged.length)
          ),
          h('span', { className: 'meta', style: { fontSize: '10.5px' } }, 'Merge index')
        ),
        h('div', { className: 'change-file-list' },
          shownMergeStaged.length > 0
            ? shownMergeStaged.map((entry) => {
                const fmt = fmtGlyph(entry.path);
                return h('div', {
                  className: `change-file-row tree ${state.selectedDiffFile === entry.path ? 'selected' : ''}`,
                  style: { paddingLeft: '6px' },
                  title: `${entry.path} — ${entry.fromConflict ? 'Conflict resolved (staged)' : 'Auto-merged cleanly from main'}`,
                  onClick: () => {
                    state.selectedDiffFile = entry.path;
                    state.mobileSidebarOpen = false;
                    render();
                  }
                },
                  h('span', { className: `file-status st-${entry.st}` }, entry.st),
                  h('span', { className: 'change-file-fmt', style: { color: fmt.color } }, icon(fmt.icon, 13)),
                  h('span', { className: 'change-file-name' }, entry.path.split('/').pop())
                );
              })
            : h('div', { className: 'file-section-empty' }, 'No staged merge files')
        )
      );

      return h('div', { className: 'changes-sections' }, conflictSection, stagedSection);
    }

    const filterFiles = (files) => (q ? files.filter((f) => f.path.toLowerCase().includes(q)) : files);
    const shownUnstaged = filterFiles(unstagedFiles);
    const shownStaged = filterFiles(stagedFiles);
    if (q && shownUnstaged.length === 0 && shownStaged.length === 0) {
      return h('div', { className: 'filter-empty changes-filter-empty' },
        h('span', null, `No changed files match “${state.changesFilter.trim()}”.`),
        h('button', {
          className: 'link-btn',
          onClick: () => { state.changesFilter = ''; render(); }
        }, 'Clear filter')
      );
    }
    const splitStyle = (kind) => {
      if (state.changesSplitRatio === null) return null;
      return kind === 'unstaged'
        ? { flex: `${state.changesSplitRatio} 1 0` }
        : { flex: `${1 - state.changesSplitRatio} 1 0`, maxHeight: 'none' };
    };
    const section = (title, allFiles, files, kind, emptyText) =>
      h('div', { className: `file-section ${kind}`, style: splitStyle(kind) },
        h('div', { className: 'file-section-head' },
          h('span', { className: 'file-section-title' },
            title,
            h('span', { className: 'file-section-count' },
              q ? `${files.length}/${allFiles.length}` : files.length)
          ),
          h('button', {
            className: 'btn xs',
            disabled: allFiles.length === 0,
            title: kind === 'staged' ? 'Unstage all changes (git restore --staged .)' : 'Stage all changes (git add -A)',
            onClick: kind === 'staged' ? unstageAll : stageAll
          }, kind === 'staged' ? 'Unstage' : 'Stage')
        ),
        h('div', { className: 'change-file-list' },
          files.length > 0
            ? renderChangedFileTree(files, kind, q)
            : h('div', { className: 'file-section-empty' }, q ? 'No matching files' : emptyText)
        )
      );

    return h('div', { className: 'changes-sections' },
      section('Unstaged', unstagedFiles, shownUnstaged, 'unstaged', 'Working tree clean'),
      renderChangesSplitter(),
      section('Staged', stagedFiles, shownStaged, 'staged', 'Nothing staged yet')
    );
  }

  function renderHunk(file, view) {
    const hk = view.hk;
    const o = state.diffOptions;
    const pendingKey = `${file.path}::${hk.id}`;
    const confirming = state.pendingDiscardHunk === pendingKey;
    const selSet = getSelectedLineSet(file.path, hk.id);
    const selCount = [...selSet].filter((i) => view.lines[i] && (view.lines[i].t === 'add' || view.lines[i].t === 'del')).length;
    const lineSel = {
      set: selSet,
      toggle: (idx, shiftKey) => toggleLineSelect(file.path, hk.id, idx, shiftKey, view.lines)
    };
    const linesBody = o.sideBySide
      ? renderSbsItems([{ rawHeader: view.header }, ...pairSbsOps(view.lines, 0, view.lines.length - 1)], '', lineSel)
      : h('div', { className: 'diff-lines' },
          h('div', { className: 'diff-hunk-head', title: view.header }, view.header),
          ...unifiedRowsRange(view.lines, 0, view.lines.length - 1, lineSel)
        );
    const actionBtn = (label, extraCls, title, onClick) => h('button', {
      type: 'button',
      className: `hunk-action ${extraCls}`.trim(),
      title,
      'aria-label': title,
      onClick: (e) => {
        e.stopPropagation();
        onClick();
      }
    }, label);
    const actions = confirming
      ? h('div', { className: 'hunk-actions confirming', role: 'group', 'aria-label': 'Confirm discard hunk' },
          h('span', { className: 'hunk-confirm-label' }, 'Discard hunk?'),
          actionBtn('Cancel', '', 'Keep this hunk', () => {
            state.pendingDiscardHunk = null;
            render();
          }),
          actionBtn('Discard', 'danger', 'Discard this hunk from the working tree', () => discardHunk(file.path, hk.id))
        )
      : selCount > 0
        ? h('div', { className: 'hunk-actions', role: 'group', 'aria-label': 'Selected line actions' },
            actionBtn(
              hk.staged ? `Unstage ${selCount} line${selCount === 1 ? '' : 's'}` : `Stage ${selCount} line${selCount === 1 ? '' : 's'}`,
              hk.staged ? '' : 'stage',
              hk.staged ? 'Unstage only the selected lines' : 'Stage only the selected lines',
              () => stageSelectedLines(file.path, hk.id, !hk.staged)
            ),
            !hk.staged
              ? actionBtn(`Discard ${selCount}`, 'danger', 'Discard selected lines from working tree', () => discardSelectedLines(file.path, hk.id))
              : null,
            actionBtn('Clear', '', 'Clear line selection', () => { clearLineSelection(); render(); })
          )
        : h('div', { className: 'hunk-actions', role: 'group', 'aria-label': hk.staged ? 'Staged hunk actions' : 'Hunk actions' },
            actionBtn(
              hk.staged ? 'Unstage' : 'Stage',
              hk.staged ? '' : 'stage',
              hk.staged ? 'Move this hunk back to Unstaged' : 'Stage this hunk only',
              () => toggleHunkStage(file.path, hk.id, !hk.staged)
            ),
            !hk.staged
              ? actionBtn('Discard…', 'discard', 'Discard this hunk from the working tree', () => {
                  state.pendingDiscardHunk = pendingKey;
                  render();
                })
              : null
          );
    return h('div', { className: `local-hunk ${hk.staged ? 'staged' : ''}${confirming ? ' confirming' : ''}${selCount > 0 ? ' has-selection' : ''}` },
      actions,
      linesBody
    );
  }

  function openFileInAuthoring(path) {
    state.railView = 'files';
    state.explorerSelectedFile = path;
    if (!state.openTabs.includes(path) && authorContent[path]) state.openTabs.push(path);
    state.commitMenuOpen = false;
    state.repoMenuOpen = false;
    state.prefsOpen = false;
    state.mobileSidebarOpen = false;
    render();
  }

  function formatFileUnifiedDiff(file) {
    const out = [`diff --git a/${file.path} b/${file.path}`];
    for (const hk of file.hunks.filter(isActiveHunk)) {
      out.push(hk.header);
      for (const ln of hk.lines) {
        const prefix = ln.t === 'add' ? '+' : ln.t === 'del' ? '-' : ' ';
        out.push(`${prefix}${ln.c}`);
      }
    }
    return out.join('\n');
  }

  function renderDiffStrip(activeFile) {
    const fmt = fmtGlyph(activeFile.path);
    const lc = getFileLineCounts(activeFile);
    const conflictFile = state.conflictMode
      ? state.conflictFiles.find((f) => f.path === activeFile.path && !f.resolved)
      : null;
    const isUuConflict = Boolean(conflictFile && conflictFile.code === 'UU' && activeFile.path === 'schema.dbml');
    const readyToMark = isUuConflict && state.conflictBlocks.every(isBlockResolved);
    const hunkCount = isUuConflict ? state.conflictBlocks.length : activeFile.hunks.filter(isActiveHunk).length;
    const unresolvedCount = isUuConflict ? state.conflictBlocks.filter((b) => !isBlockResolved(b)).length : 0;
    const statusLabel = conflictFile
      ? conflictFile.code
      : (activeFile.status === 'R' && activeFile.similarity === 100 ? 'R100' : activeFile.status);
    const hideLineCounts = Boolean(
      conflictFile
      || activeFile.autoMerged
      || activeFile.binary
      || (activeFile.largeFile && !activeFile.largeFile.revealed)
      || activeFile.hunks.length === 0
    );
    return h('div', { className: 'strip diff-strip' },
      h('div', { className: 'diff-file-info' },
        h('span', { className: `file-status st-${conflictFile ? conflictFile.code : activeFile.status}` }, statusLabel),
        h('span', { className: 'diff-file-fmt', style: { color: fmt.color } }, icon(fmt.icon, 13)),
        h('span', { className: 'diff-file-path', title: activeFile.path }, activeFile.path),
        activeFile.renamedFrom ? h('span', { className: 'diff-meta-pill mono', title: `Renamed from ${activeFile.renamedFrom}` }, `← ${activeFile.renamedFrom}`) : null,
        activeFile.modeChange ? h('span', { className: 'diff-meta-pill mono', title: 'File mode changed' }, `mode ${activeFile.modeChange}`) : null,
        activeFile.eolWarning ? h('span', { className: 'diff-meta-pill warn mono', title: 'Line endings changed' }, activeFile.eolWarning) : null,
        activeFile.binary ? h('span', { className: 'diff-meta-pill mono' }, 'Binary') : null,
        activeFile.largeFile ? h('span', { className: 'diff-meta-pill warn mono' }, activeFile.largeFile.sizeLabel) : null,
        isUuConflict
          ? h('span', { className: `merge-conflict-count${unresolvedCount === 0 ? ' done' : ''}` },
              `(${unresolvedCount} conflict${unresolvedCount === 1 ? '' : 's'})`)
          : null,
        !hideLineCounts ? h('span', { className: 'add-count' }, `+${lc.additions}`) : null,
        !hideLineCounts ? h('span', { className: 'del-count' }, `−${lc.deletions}`) : null
      ),
      h('div', { className: 'diff-strip-tools' },
        isUuConflict
          ? h('button', {
              type: 'button',
              className: `btn xs ${readyToMark ? 'primary' : ''}`,
              disabled: !readyToMark,
              title: readyToMark ? `Save and stage ${activeFile.path}` : 'Resolve all conflicts first',
              onClick: () => markConflictFileResolved(activeFile.path, 'merged')
            }, icon(readyToMark ? 'check' : 'lock', 12), 'Save')
          : renderDiffTools({ showHunkNav: true, hunkCount }),
        h('button', {
          className: 'icon-btn-plain',
          title: 'File History & Blame',
          'aria-label': 'File History and Blame',
          onClick: () => openFileHistory(activeFile.path, 'history')
        }, icon('history', 14)),
        h('button', {
          className: 'icon-btn-plain',
          title: 'Copy unified diff',
          'aria-label': 'Copy unified diff',
          onClick: () => {
            addLog(`git diff --no-color -U3 -- ${activeFile.path}`, `copied diff for ${activeFile.path}`);
            copyText(formatFileUnifiedDiff(activeFile), `Copied diff for ${activeFile.path}`);
            render();
          }
        }, icon('copy', 14)),
        h('button', {
          className: 'icon-btn-plain',
          title: 'Open file in authoring workspace',
          'aria-label': 'Open file in authoring workspace',
          onClick: () => openFileInAuthoring(activeFile.path)
        }, icon('write', 14))
      )
    );
  }

  function renderBinaryMarkSvg(variant) {
    const isNew = variant === 'working';
    const svg = svgEl('svg', { viewBox: '0 0 120 120', width: '108', height: '108', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('rect', {
      x: '14', y: '14', width: '92', height: '92', rx: isNew ? '22' : '12',
      fill: isNew ? 'rgba(14,165,180,0.16)' : 'rgba(100,116,139,0.14)',
      stroke: isNew ? '#0ea5b4' : '#64748b',
      'stroke-width': isNew ? '3' : '2'
    }));
    svg.appendChild(svgEl('polygon', {
      points: isNew ? '60,28 90,60 60,92 30,60' : '60,34 84,60 60,86 36,60',
      fill: isNew ? '#0ea5b4' : '#64748b',
      opacity: isNew ? '0.92' : '0.72'
    }));
    svg.appendChild(svgEl('circle', {
      cx: '60', cy: '60', r: isNew ? '11' : '8',
      fill: '#ffffff',
      opacity: isNew ? '0.96' : '0.85'
    }));
    return svg;
  }

  function renderDiffBody(activeFile, totalChanged) {
    if (state.conflictMode) {
      const cf = state.conflictFiles.find((f) => f.path === activeFile.path);
      if (cf && cf.code === 'UD' && !cf.resolved) {
        return h('div', { className: 'hunk-scroll', 'data-scroll-key': 'hunks' },
          renderUdConflictResolver(cf)
        );
      }
      if (cf && cf.code === 'UU' && activeFile.path === 'schema.dbml' && !cf.resolved) {
        return renderConflictResolver();
      }
      if (activeFile.autoMerged) {
        const refCommit = tipCommit('main') || state.commits[0];
        return h('div', { className: 'hunk-scroll', 'data-scroll-key': 'hunks' },
          renderCommitDiff(refCommit, { path: activeFile.path, st: activeFile.status }, { labelPrefix: 'Auto-merged from main' })
        );
      }
      if (cf && cf.resolved) {
        return h('div', { className: 'hunk-scroll', 'data-scroll-key': 'hunks' },
          h('div', { className: 'empty-state' },
            h('div', { className: 'empty-title' }, `Staged — ${activeFile.path}`),
            cf.choice === 'delete'
              ? 'Deletion from main is staged for the merge commit.'
              : 'Resolved content is staged for the merge commit.'
          )
        );
      }
    }
    const counts = getFileCounts(activeFile);
    const isStagedOnly = counts.staged > 0 && counts.unstaged === 0;
    const stageBtn = h('button', {
      type: 'button',
      className: `btn ${isStagedOnly ? '' : 'primary'}`,
      onClick: () => (isStagedOnly ? unstageFile(activeFile.path) : stageFile(activeFile.path))
    }, icon(isStagedOnly ? 'minus' : 'plus', 13), isStagedOnly ? 'Unstage File' : 'Stage File');

    if (activeFile.binary) {
      const b = activeFile.binary;
      return h('div', { className: 'hunk-scroll', 'data-scroll-key': 'hunks' },
        h('div', { className: 'binary-diff-card' },
          h('div', { className: 'binary-diff-head' },
            h('div', { className: 'binary-diff-title' }, icon('eye', 14), `Binary file changed · ${b.mime}`),
            stageBtn
          ),
          h('div', { className: 'binary-diff-grid' },
            h('div', { className: 'binary-diff-side' },
              h('div', { className: 'binary-diff-side-head' },
                h('span', null, 'HEAD'),
                h('span', { className: 'mono' }, `${b.oldDims} · ${b.oldSize}`)
              ),
              h('div', { className: 'binary-diff-stage' }, renderBinaryMarkSvg('head'))
            ),
            h('div', { className: 'binary-diff-side' },
              h('div', { className: 'binary-diff-side-head' },
                h('span', null, 'Working'),
                h('span', { className: 'mono' }, `${b.newDims} · ${b.newSize}`)
              ),
              h('div', { className: 'binary-diff-stage' }, renderBinaryMarkSvg('working'))
            )
          )
        )
      );
    }

    if (activeFile.largeFile && !activeFile.largeFile.revealed) {
      const lf = activeFile.largeFile;
      return h('div', { className: 'hunk-scroll', 'data-scroll-key': 'hunks' },
        h('div', { className: 'large-file-card' },
          icon('alert', 20),
          h('div', { className: 'large-file-title' }, `Large / minified file (${lf.sizeLabel} · ${lf.lineCount.toLocaleString()} lines)`),
          h('div', { className: 'large-file-desc' }, 'Diff rendering is skipped by default so the workspace stays responsive.'),
          h('div', { className: 'large-file-actions' },
            h('button', {
              type: 'button',
              className: 'btn',
              onClick: () => { lf.revealed = true; render(); }
            }, icon('eye', 13), 'Load diff anyway'),
            stageBtn
          )
        )
      );
    }

    const activeHunks = activeFile.hunks.filter(isActiveHunk);
    if (activeHunks.length === 0) {
      return h('div', { className: 'hunk-scroll', 'data-scroll-key': 'hunks' },
        h('div', { className: 'empty-state' },
          h('div', { className: 'empty-title' }, totalChanged === 0 ? 'Working tree clean' : 'No remaining changes in this file'),
          totalChanged === 0
            ? 'Everything is committed. Make a new change in the authoring workspace to see a diff again.'
            : 'All hunks in this file were committed or discarded. Pick another file from the list to review.'
        )
      );
    }
    const metaNotes = [];
    if (activeFile.renamedFrom) metaNotes.push(`Renamed from ${activeFile.renamedFrom} (${activeFile.similarity || 100}% similarity)`);
    if (activeFile.modeChange) metaNotes.push(`Mode ${activeFile.modeChange}`);
    if (activeFile.eolWarning) metaNotes.push(`Line endings ${activeFile.eolWarning}`);
    const fullDiff = getLocalFileDiff(activeFile);
    const views = activeHunks.map((hk, i) => buildLocalHunkView(activeFile, hk, activeHunks, i, fullDiff));
    const visible = views.filter((v) => !v.empty);
    const wrapCls = state.diffOptions.wordWrap ? ' diff-wrap' : '';
    return h('div', { className: `hunk-scroll${wrapCls}`, 'data-scroll-key': 'hunks' },
      metaNotes.length > 0
        ? h('div', { className: 'diff-meta-bar mono' }, icon('file', 13), h('span', null, metaNotes.join('  ·  ')))
        : null,
      visible.length > 0
        ? visible.map((view) => renderHunk(activeFile, view))
        : h('div', { className: 'diff-empty' }, 'No differences shown — whitespace-only changes are ignored.')
    );
  }

  function renderComposer(stagedFiles) {
    const isMergeCommit = state.conflictMode && getUnresolvedConflicts().length === 0;
    const stagedCount = stagedFiles.length;
    const subjLen = state.commitSubject.length;
    const head = headCommit();
    const canCommit = isMergeCommit || stagedCount > 0 || state.amendMode;
    return h('div', { className: 'composer composer-docked' },
      h('div', { className: 'composer-subject-row' },
        h('input', {
          id: 'commit-subject',
          className: 'composer-input',
          type: 'text',
          placeholder: isMergeCommit ? `Merge branch 'main' into ${state.currentBranch}` : (state.amendMode ? 'Amend commit summary (50 chars)…' : 'Commit subject'),
          value: state.commitSubject,
          autocomplete: 'off',
          'aria-label': 'Commit subject',
          onInput: (e) => {
            state.commitSubject = e.target.value;
            const counter = document.getElementById('subj-counter');
            if (counter) {
              counter.textContent = `${state.commitSubject.length}/50`;
              counter.style.color = state.commitSubject.length > 50 ? 'var(--warn-fg)' : '';
            }
          }
        }),
        h('span', {
          id: 'subj-counter',
          className: 'char-count',
          style: { color: subjLen > 50 ? 'var(--warn-fg)' : '' }
        }, `${subjLen}/50`)
      ),
      h('textarea', {
        id: 'commit-body',
        className: 'composer-input',
        rows: 2,
        placeholder: isMergeCommit ? 'Optional merge commit description' : 'Description',
        value: state.commitBody,
        'aria-label': 'Commit description',
        onInput: (e) => { state.commitBody = e.target.value; }
      }),
      h('div', { className: 'composer-foot' },
        h('div', { className: 'composer-foot-left' },
          isMergeCommit
            ? h('span', { className: 'composer-hint' }, 'Merging main · .git/MERGE_MSG')
            : [
                h('label', { className: 'check-label' },
                  h('input', {
                    type: 'checkbox',
                    checked: state.amendMode,
                    onChange: (e) => { state.amendMode = e.target.checked; render(); }
                  }),
                  'Amend'
                ),
                h('span', { className: 'composer-hint' }, state.amendMode ? `Amends ${head.sha}` : 'Ctrl/Cmd + Enter')
              ]
        ),
        isMergeCommit
          ? h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
              h('button', { type: 'button', className: 'btn xs ghost-danger', onClick: abortMerge }, 'Abort Merge'),
              h('button', {
                type: 'button',
                className: 'btn primary',
                title: 'Finalize merge commit (Ctrl/⌘ + Enter)',
                onClick: continueMerge
              }, icon('check', 13), `Commit Merge (${stagedCount})`)
            )
          : h('div', { className: 'commit-split' },
          h('button', {
            className: 'btn primary commit-split-main',
            disabled: !canCommit,
            title: state.amendMode ? 'Amend the last commit (Ctrl/⌘ + Enter)' : 'Commit staged changes (Ctrl/⌘ + Enter)',
            onClick: performCommit
          }, icon('check', 13), state.amendMode ? 'Amend Commit' : `Commit (${stagedCount})`),
          h('button', {
            type: 'button',
            className: 'btn primary commit-split-caret',
            title: 'More commit options',
            'aria-label': 'More commit options',
            'aria-haspopup': 'menu',
            'aria-expanded': state.commitMenuOpen ? 'true' : 'false',
            onClick: (e) => {
              e.stopPropagation();
              state.commitMenuOpen = !state.commitMenuOpen;
              if (state.commitMenuOpen) {
                state.branchPopoverOpen = false;
                state.prefsOpen = false;
                state.repoMenuOpen = false;
                state.stashMenuOpen = false;
              }
              render();
            }
          }, icon('chevronDown', 12)),
          state.commitMenuOpen ? h('div', {
            className: 'commit-split-menu',
            role: 'menu',
            'aria-label': 'Commit options',
            onClick: (e) => e.stopPropagation()
          },
            !isSandbox()
              ? h('button', {
                  className: 'menu-item',
                  role: 'menuitem',
                  disabled: !canCommit,
                  onClick: commitAndPush
                }, 'Commit & Push')
              : null,
            h('button', {
              className: 'menu-item',
              role: 'menuitem',
              onClick: amendFromMenu
            }, 'Amend last commit')
          ) : null
        )
      )
    );
  }

  function renderVisualOnlyPane(activeFile) {
    const modes = [
      ['before', 'HEAD'],
      ['side', 'Side-by-Side'],
      ['after', 'Working']
    ];
    const fmt = fmtGlyph(activeFile.path);
    return h('div', { className: 'visual-only-pane' },
      h('div', { className: 'strip preview-strip' },
        h('div', { className: 'preview-title' }, icon('sparkle', 14), 'Rendered Preview'),
        h('div', { className: 'preview-file' },
          h('span', { style: { color: fmt.color, display: 'inline-flex' } }, icon(fmt.icon, 13)),
          h('span', { className: 'preview-file-name' }, activeFile.path)
        ),
        h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
          h('button', {
            type: 'button',
            className: 'btn xs',
            title: 'Flip between HEAD and Working rendered output',
            onClick: () => {
              state.previewMode = state.previewMode === 'before' ? 'after' : 'before';
              render();
            }
          }, 'Flip'),
          h('div', { className: 'seg', role: 'group', 'aria-label': 'Rendered preview mode' },
            ...modes.map(([m, label]) =>
              h('button', {
                className: `seg-btn ${state.previewMode === m ? 'active' : ''}`,
                'aria-pressed': state.previewMode === m ? 'true' : 'false',
                onClick: () => { state.previewMode = m; render(); }
              }, label)
            )
          )
        )
      ),
      h('div', { className: 'preview-scroll', 'data-scroll-key': 'visual-preview' },
        renderVisualPreview(activeFile.path, state.previewMode)
      )
    );
  }

  function renderGitChangesView() {
    const { stagedFiles, totalChanged } = getDirtySummary();
    let activeFile;
    if (state.conflictMode) {
      const cf = state.conflictFiles.find((x) => x.path === state.selectedDiffFile);
      const auto = state.conflictAutoMerged.find((x) => x.path === state.selectedDiffFile);
      if (cf) {
        activeFile = { path: cf.path, status: cf.resolved ? (cf.choice === 'delete' ? 'D' : 'M') : cf.code, hunks: [] };
      } else if (auto) {
        activeFile = { path: auto.path, status: auto.st, autoMerged: true, hunks: [] };
      } else {
        const firstUnres = getUnresolvedConflicts()[0] || getMergeStagedEntries()[0];
        activeFile = firstUnres
          ? { path: firstUnres.path, status: firstUnres.code || firstUnres.st, autoMerged: Boolean(firstUnres.autoMerged), hunks: [] }
          : (state.files[0] || { path: 'schema.dbml', status: 'M', hunks: [] });
      }
    } else {
      activeFile = state.files.find((f) => f.path === state.selectedDiffFile) || state.files[0];
    }

    // Side-menu view toggle: Split = sidebar file tree + diff · Write = diff focus · Read = visual preview.
    if (state.layout === 'preview') {
      return h('div', { className: 'changes-view' }, renderVisualOnlyPane(activeFile));
    }

    const unresolvedConflicts = getUnresolvedConflicts().length;
    const hideComposer = (state.conflictMode && unresolvedConflicts > 0)
      || Boolean(state.rebasePaused && state.rebasePaused.kind === 'conflict');

    return h('div', { className: 'changes-view' },
      h('div', { className: 'changes-main' },
        h('section', { className: 'diff-pane' },
          renderDiffStrip(activeFile),
          renderDiffBody(activeFile, totalChanged),
          hideComposer ? null : renderComposer(stagedFiles)
        )
      )
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // 7b. Commit graph, commit details (Commit / Changes)
  // ════════════════════════════════════════════════════════════════════
  function refPillStyle(r) {
    if (r.label === state.currentBranch) {
      return {
        background: 'color-mix(in srgb, var(--accent) 18%, var(--bg-raised))',
        color: 'var(--accent-fg)',
        borderColor: 'var(--accent-border)'
      };
    }
    if (r.kind === 'main') {
      return {
        background: 'color-mix(in srgb, var(--chart-1) 16%, var(--bg-raised))',
        color: 'var(--chart-1)',
        borderColor: 'color-mix(in srgb, var(--chart-1) 38%, transparent)'
      };
    }
    if (r.kind === 'remote') {
      return { background: 'var(--bg-chrome)', color: 'var(--text-3)', borderColor: 'var(--border)' };
    }
    if (r.kind === 'tag') {
      return {
        background: 'color-mix(in srgb, var(--warning) 16%, var(--bg-raised))',
        color: 'var(--warn-fg)',
        borderColor: 'var(--warn-border)'
      };
    }
    return {
      background: 'color-mix(in srgb, var(--chart-2) 14%, var(--bg-raised))',
      color: 'var(--chart-2)',
      borderColor: 'color-mix(in srgb, var(--chart-2) 36%, transparent)'
    };
  }

  function refPill(r) {
    const glyph = r.kind === 'tag' ? 'tag' : r.kind === 'remote' ? 'cloud' : r.kind === 'main' ? 'check' : 'branch';
    return h('span', { className: 'ref-pill', style: refPillStyle(r) }, icon(glyph, 10), r.label);
  }

  const commitDiffOpsCache = new Map();
  const compareDiffOpsCache = new Map();

  function getComparePair(commit, cmpCommit) {
    if (!commit || !cmpCommit || commit.id === cmpCommit.id) return null;
    const ia = state.commits.findIndex((c) => c.id === commit.id);
    const ib = state.commits.findIndex((c) => c.id === cmpCommit.id);
    if (ia < 0 || ib < 0) return null;
    // state.commits is newest-first: the larger index is the older base commit.
    return ia > ib ? { base: commit, target: cmpCommit } : { base: cmpCommit, target: commit };
  }

  function getCompareRangeCommits(base, target) {
    const ia = state.commits.findIndex((c) => c.id === base.id);
    const ib = state.commits.findIndex((c) => c.id === target.id);
    if (ia < 0 || ib < 0) return [target, base];
    return state.commits.slice(Math.min(ia, ib), Math.max(ia, ib) + 1);
  }

  function getCompareTreeEntries(base, target, showAll) {
    const map = new Map();
    for (const c of getCompareRangeCommits(base, target)) {
      for (const f of c.files) {
        const existing = map.get(f.path);
        if (!existing) map.set(f.path, { ...f, path: f.path });
        else if (existing.st !== f.st) existing.st = 'M';
      }
    }
    if (showAll) {
      for (const p of REPO_FILE_PATHS) {
        if (!map.has(p)) map.set(p, { path: p, st: null, unchanged: true });
      }
    }
    return [...map.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  function getCompareDiffData(base, target, file) {
    const known = COMMIT_DIFF_DATA[file.path];
    if (known) return known;
    const snap = CODE_SNAPSHOTS[file.path];
    if (file.st === 'A') {
      return { old: [], new: snap || [`// ${file.path}`, `// Added in ${target.sha}: ${target.msg}`] };
    }
    if (file.st === 'D') {
      return { old: snap || [`// ${file.path}`, `// Removed in ${target.sha}: ${target.msg}`], new: [] };
    }
    if (snap) {
      return {
        old: [`// ${base.sha} · ${file.path}`, ...snap.slice(1)],
        new: [`// ${target.sha} · ${file.path}`, ...snap.slice(1)]
      };
    }
    return {
      old: [`// ${file.path}`, `// ${base.sha}: ${base.msg}`],
      new: [`// ${file.path}`, `// ${target.sha}: ${target.msg}`]
    };
  }

  function getCompareDiffOps(base, target, file) {
    const ignoreWs = state.diffOptions.ignoreWs;
    const key = `${base.id}|${target.id}|${file.path}|${ignoreWs ? 'ws' : 'raw'}`;
    if (compareDiffOpsCache.has(key)) return compareDiffOpsCache.get(key);
    const data = getCompareDiffData(base, target, file);
    const ops = computeDiffOps(data.old, data.new, ignoreWs);
    compareDiffOpsCache.set(key, ops);
    return ops;
  }

  function renderCompareDiff(base, target, file) {
    const data = getCompareDiffData(base, target, file);
    const ops = getCompareDiffOps(base, target, file);
    const hunks = computeDiffHunks(ops, state.diffOptions.entireFile ? 0 : state.diffOptions.context);
    return renderDiffDocument(ops, hunks, { label: data.label || '' });
  }

  function getCommitDiffData(commit, file) {
    const known = COMMIT_DIFF_DATA[file.path];
    if (known) return known;
    const snap = CODE_SNAPSHOTS[file.path];
    if (file.st === 'A') {
      return {
        old: [],
        new: snap || [`// ${file.path}`, `// Added in ${commit.sha}: ${commit.msg}`]
      };
    }
    if (file.st === 'D') {
      return {
        old: snap || [`// ${file.path}`, '// Removed in this commit'],
        new: []
      };
    }
    if (snap) {
      return {
        old: [`// previous revision of ${file.path}`, ...snap.slice(1)],
        new: snap
      };
    }
    return {
      old: [`// ${file.path}`, '// previous revision'],
      new: [`// ${file.path}`, `// ${commit.msg}`]
    };
  }

  function getCommitDiffOps(commit, file) {
    const ignoreWs = state.diffOptions.ignoreWs;
    const key = `${commit.id}|${file.path}|${ignoreWs ? 'ws' : 'raw'}`;
    if (commitDiffOpsCache.has(key)) return commitDiffOpsCache.get(key);
    const data = getCommitDiffData(commit, file);
    const ops = computeDiffOps(data.old, data.new, ignoreWs);
    commitDiffOpsCache.set(key, ops);
    return ops;
  }

  function renderCommitDiff(commit, file, opts = {}) {
    const data = getCommitDiffData(commit, file);
    const ops = getCommitDiffOps(commit, file);
    const hunks = computeDiffHunks(ops, state.diffOptions.entireFile ? 0 : state.diffOptions.context);
    const label = [opts.labelPrefix, data.label].filter(Boolean).join(' ');
    return renderDiffDocument(ops, hunks, { label });
  }

  // ── File tree helpers ──────────────────────────────────────────────
  function buildFileTree(entries) {
    const root = { name: '', path: '', folders: new Map(), files: [] };
    for (const entry of entries) {
      const parts = entry.path.split('/');
      let node = root;
      let acc = '';
      for (let i = 0; i < parts.length - 1; i++) {
        const seg = parts[i];
        acc = acc ? `${acc}/${seg}` : seg;
        if (!node.folders.has(seg)) {
          node.folders.set(seg, { name: seg, path: acc, folders: new Map(), files: [] });
        }
        node = node.folders.get(seg);
      }
      node.files.push({ ...entry, name: parts[parts.length - 1] });
    }
    return root;
  }

  function collectFolderPaths(entries) {
    const out = new Set();
    for (const e of entries) {
      const parts = e.path.split('/');
      let acc = '';
      for (let i = 0; i < parts.length - 1; i++) {
        acc = acc ? `${acc}/${parts[i]}` : parts[i];
        out.add(acc);
      }
    }
    return [...out];
  }

  function setTreeCollapsed(scope, collapsed, entries) {
    for (const folder of collectFolderPaths(entries)) {
      const key = `${scope}:${folder}`;
      if (collapsed) state.treeCollapsedFolders[key] = true;
      else delete state.treeCollapsedFolders[key];
    }
    render();
  }

  function getCommitTreeEntries(commit, showAll) {
    const map = new Map();
    for (const f of commit.files) map.set(f.path, { ...f });
    if (showAll) {
      for (const p of REPO_FILE_PATHS) {
        if (!map.has(p)) map.set(p, { path: p, st: null, unchanged: true });
      }
    }
    return [...map.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  function renderFileTree(entries, opts) {
    const q = (opts.filter || '').trim().toLowerCase();
    const filtered = q ? entries.filter((e) => e.path.toLowerCase().includes(q)) : entries;
    const renderFileRow = (entry, depth) => {
      const selected = opts.selectedPath === entry.path;
      return h('button', {
        type: 'button',
        className: `tree-row file ${selected ? 'selected' : ''} ${entry.unchanged ? 'unchanged' : ''}`,
        style: { paddingLeft: `${8 + depth * 14}px` },
        title: entry.path,
        onClick: () => opts.onSelect(entry)
      },
        entry.st
          ? h('span', { className: `file-status st-${entry.st}` }, entry.st)
          : h('span', { className: 'file-status spacer' }, ''),
        h('span', { className: 'tree-file-ic' }, icon('file', 13)),
        h('span', { className: 'tree-name' }, highlightAll(entry.name, q))
      );
    };
    if (opts.flat) {
      return h('div', { className: 'file-tree flat' },
        ...filtered.slice().sort((a, b) => a.path.localeCompare(b.path)).map((e) => renderFileRow(e, 0))
      );
    }
    const root = buildFileTree(filtered);
    const rows = [];
    const walk = (node, depth) => {
      const folders = [...node.folders.values()].sort((a, b) => a.name.localeCompare(b.name));
      const files = [...node.files].sort((a, b) => a.name.localeCompare(b.name));
      for (const folder of folders) {
        const key = `${opts.scope}:${folder.path}`;
        const collapsed = q ? false : Boolean(state.treeCollapsedFolders[key]);
        rows.push(h('div', {
          className: 'tree-row folder',
          style: { paddingLeft: `${8 + depth * 14}px` },
          title: folder.path,
          onClick: () => {
            if (q) return;
            state.treeCollapsedFolders[key] = !state.treeCollapsedFolders[key];
            render();
          }
        },
          h('span', { className: 'tree-chevron' }, icon(collapsed ? 'chevronRight' : 'chevronDown', 11)),
          h('span', { className: 'tree-folder-ic' }, icon('folder', 13)),
          h('span', { className: 'tree-name' }, highlightAll(folder.name, q))
        ));
        if (!collapsed) walk(folder, depth + 1);
      }
      for (const file of files) rows.push(renderFileRow(file, depth));
    };
    walk(root, 0);
    return h('div', { className: 'file-tree' }, ...rows);
  }

  // ── Commit details actions ─────────────────────────────────────────
  // (No repository File Tree tab — Spectre's built-in explorer owns repo browsing.)
  function selectCommitById(id) {
    if (!id) return;
    state.selectedCommitId = id;
    state.compareCommitId = null;
    state.changesSelectedFile = null;
  }

  function clearCompareSelection() {
    state.compareCommitId = null;
    state.changesSelectedFile = null;
  }

  // Ctrl/⌘+Click toggles a second commit for quick comparison (Fork-style multi-select).
  function toggleCompareCommit(id) {
    if (!id) return;
    if (id === state.selectedCommitId) {
      if (!state.compareCommitId) return;
      state.selectedCommitId = state.compareCommitId;
      clearCompareSelection();
      showToast('Commit comparison cleared', 'info');
      return;
    }
    if (state.compareCommitId === id) {
      clearCompareSelection();
      showToast('Commit comparison cleared', 'info');
      return;
    }
    state.compareCommitId = id;
    state.changesSelectedFile = null;
    state.commitDetailTab = 'changes';
    const sel = state.commits.find((c) => c.id === state.selectedCommitId);
    const other = state.commits.find((c) => c.id === id);
    if (sel && other) showToast(`Comparing ${sel.sha} ↔ ${other.sha}`, 'info');
  }

  function toggleCommitFileExpanded(commitId, path) {
    if (!state.expandedCommitFiles[commitId]) state.expandedCommitFiles[commitId] = {};
    const map = state.expandedCommitFiles[commitId];
    if (map[path]) delete map[path];
    else map[path] = true;
    render();
  }

  function toggleExpandAllCommitFiles(key, files) {
    const map = state.expandedCommitFiles[key] || {};
    const allExpanded = files.length > 0 && files.every((f) => map[f.path]);
    state.expandedCommitFiles[key] = allExpanded
      ? {}
      : Object.fromEntries(files.map((f) => [f.path, true]));
    render();
  }

  function openCommitWindow(commitId) {
    state.commitWindowCommitId = commitId;
    state.commitWindowOpen = true;
    state.commitWindowMaximized = false;
    state.commitWindowMinimized = false;
    state.appearanceOpen = false;
    render();
  }

  function closeCommitWindow() {
    state.commitWindowOpen = false;
    state.commitWindowMinimized = false;
    render();
  }

  function renderCommitTab(commit, comparePair = null) {
    const fileList = comparePair
      ? getCompareTreeEntries(comparePair.base, comparePair.target, false)
      : commit.files;
    const expandKey = comparePair ? `cmp:${comparePair.base.id}..${comparePair.target.id}` : commit.id;
    const expanded = state.expandedCommitFiles[expandKey] || {};
    const allExpanded = fileList.length > 0 && fileList.every((f) => expanded[f.path]);
    const parents = commit.parents.map((pid) => state.commits.find((c) => c.id === pid)).filter(Boolean);
    const meta = h('div', { className: 'commit-meta-block' },
      h('div', { className: 'commit-author-label' }, 'Author'),
      h('div', { className: 'commit-author-row' },
        h('span', { className: 'author-avatar', style: { background: authorColor(commit.author) } }, commit.initials),
        h('div', { className: 'commit-author-info' },
          h('div', { className: 'commit-author-name' }, commit.author),
          h('div', { className: 'commit-author-date' }, commit.date || commit.time)
        )
      ),
      h('dl', { className: 'commit-meta-grid' },
        h('dt', null, 'REFS'),
        h('dd', { className: 'commit-refs' },
          ...commit.refs.filter((r) => !isRefHidden(r)).map((r) => refPill(r))
        ),
        h('dt', null, 'SHA'),
        h('dd', { className: 'commit-sha-line' },
          h('span', { className: 'mono', title: commit.fullSha }, commit.fullSha),
          h('button', {
            className: 'icon-btn-plain tiny',
            title: 'Copy full SHA',
            'aria-label': 'Copy full SHA',
            onClick: () => copyText(commit.fullSha, `Copied ${commit.fullSha.slice(0, 12)}…`)
          }, icon('copy', 12))
        ),
        h('dt', null, 'PARENTS'),
        h('dd', { className: 'commit-parents' },
          parents.length
            ? parents.map((p) => h('button', {
                type: 'button',
                className: 'parent-link mono',
                title: p.msg,
                onClick: () => { selectCommitById(p.id); render(); }
              }, p.sha))
            : h('span', { className: 'muted' }, '—')
        )
      )
    );
    const msgBlock = h('div', { className: 'commit-message-block' },
      h('div', { className: 'commit-subject' }, commit.msg),
      commit.body ? h('div', { className: 'commit-body' }, commit.body) : null
    );
    const filesHead = h('div', { className: 'commit-files-head' },
      h('span', { className: 'commit-files-title' },
        comparePair
          ? `Files changed between ${comparePair.base.sha} and ${comparePair.target.sha} (${fileList.length})`
          : `Changed files (${fileList.length})`
      ),
      h('button', {
        type: 'button',
        className: 'link-btn',
        onClick: () => toggleExpandAllCommitFiles(expandKey, fileList)
      }, allExpanded ? 'Collapse All' : 'Expand All')
    );
    const fileRows = [];
    for (const f of fileList) {
      const isExp = Boolean(expanded[f.path]);
      fileRows.push(h('div', {
        className: `commit-file-row ${isExp ? 'expanded' : ''}`,
        role: 'button',
        tabindex: '0',
        title: isExp ? 'Collapse diff' : 'Expand diff',
        onClick: () => toggleCommitFileExpanded(expandKey, f.path),
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleCommitFileExpanded(expandKey, f.path);
          }
        }
      },
        h('span', { className: 'commit-file-chev' }, icon(isExp ? 'chevronDown' : 'chevronRight', 12)),
        h('span', { className: `file-status st-${f.st || 'M'}` }, f.st || 'M'),
        h('span', { className: 'commit-file-ic' }, icon('file', 13)),
        h('span', { className: 'commit-file-path', title: f.path }, f.path),
        h('button', {
          type: 'button',
          className: 'icon-btn-plain tiny commit-file-hist-btn',
          title: `File History & Blame: ${f.path}`,
          'aria-label': `File History for ${f.path}`,
          onClick: (e) => {
            e.stopPropagation();
            openFileHistory(f.path, 'history');
          }
        }, icon('history', 13))
      ));
      if (isExp) {
        fileRows.push(h('div', { className: 'commit-file-diff' },
          comparePair ? renderCompareDiff(comparePair.base, comparePair.target, f) : renderCommitDiff(commit, f)
        ));
      }
    }
    return h('div', { className: 'commit-pane', 'data-scroll-key': 'commit-pane' },
      meta,
      h('div', { className: 'commit-divider' }),
      msgBlock,
      h('div', { className: 'commit-divider' }),
      filesHead,
      h('div', { className: 'commit-files-list' }, ...fileRows)
    );
  }

  function renderCommitChangesTab(commit, comparePair = null) {
    const entries = comparePair
      ? getCompareTreeEntries(comparePair.base, comparePair.target, state.changesTreeShowAll)
      : getCommitTreeEntries(commit, state.changesTreeShowAll);
    const fallback = entries.find((e) => e.st) || entries[0];
    const selected = entries.find((e) => e.path === state.changesSelectedFile) || fallback;
    const treePane = h('aside', { className: 'tree-pane changes-tree-pane' },
      h('div', { className: 'tree-search-row' },
        h('div', { className: 'tree-search-wrap' },
          icon('search', 13),
          h('input', {
            id: 'changes-tree-filter',
            type: 'search',
            className: 'tree-search-input',
            placeholder: 'Search files…',
            value: state.changesTreeFilter,
            autocomplete: 'off',
            'aria-label': 'Search files in commit changes',
            onInput: (e) => { state.changesTreeFilter = e.target.value; render(); }
          })
        ),
        h('div', { className: 'tree-tools' },
          h('button', {
            type: 'button',
            className: `icon-btn-plain ${state.changesTreeShowAll ? 'active' : ''}`,
            title: state.changesTreeShowAll ? 'Show changed files only' : 'Show unchanged files too',
            'aria-label': state.changesTreeShowAll ? 'Show changed files only' : 'Show unchanged files too',
            'aria-pressed': state.changesTreeShowAll ? 'true' : 'false',
            onClick: () => { state.changesTreeShowAll = !state.changesTreeShowAll; render(); }
          }, icon(state.changesTreeShowAll ? 'eyeOff' : 'eye', 14)),
          h('button', {
            type: 'button',
            className: `icon-btn-plain ${state.changesTreeFlat ? 'active' : ''}`,
            title: state.changesTreeFlat ? 'Show folder tree' : 'Show flat file list',
            'aria-label': state.changesTreeFlat ? 'Show folder tree' : 'Show flat file list',
            'aria-pressed': state.changesTreeFlat ? 'true' : 'false',
            onClick: () => { state.changesTreeFlat = !state.changesTreeFlat; render(); }
          }, icon('treeList', 14)),
          h('button', {
            type: 'button',
            className: 'icon-btn-plain',
            title: 'Expand all folders',
            'aria-label': 'Expand all folders',
            onClick: () => setTreeCollapsed('changes', false, entries)
          }, icon('chevronsUp', 14)),
          h('button', {
            type: 'button',
            className: 'icon-btn-plain',
            title: 'Collapse all folders',
            'aria-label': 'Collapse all folders',
            onClick: () => setTreeCollapsed('changes', true, entries)
          }, icon('chevronsDown', 14))
        )
      ),
      h('div', { className: 'tree-scroll', 'data-scroll-key': 'changes-tree' },
        entries.length === 0
          ? h('div', { className: 'stage-empty' }, 'No files in this commit')
          : renderFileTree(entries, {
              scope: 'changes',
              filter: state.changesTreeFilter,
              flat: state.changesTreeFlat,
              selectedPath: selected ? selected.path : null,
              onSelect: (entry) => { state.changesSelectedFile = entry.path; render(); }
            })
      )
    );

    let diffPane;
    if (!selected) {
      diffPane = h('section', { className: 'diff-pane commit-diff-pane' },
        h('div', { className: 'empty-state' }, 'Select a file to view changes.')
      );
    } else if (!selected.st || selected.unchanged) {
      diffPane = h('section', { className: 'diff-pane commit-diff-pane' },
        h('div', { className: 'strip diff-strip' },
          h('div', { className: 'diff-file-info' },
            h('span', { className: 'commit-file-ic' }, icon('file', 13)),
            h('span', { className: 'diff-file-path', title: selected.path }, selected.path),
            h('span', { className: 'pill-unmodified' }, 'Unchanged')
          )
        ),
        h('div', { className: 'commit-preview-scroll' },
          h('div', { className: 'empty-state' }, 'This file is unchanged in this commit. Select a changed file to view its diff.')
        )
      );
    } else {
      const fmt = fmtGlyph(selected.path);
      diffPane = h('section', { className: 'diff-pane commit-diff-pane' },
        h('div', { className: 'strip diff-strip' },
          h('div', { className: 'diff-file-info' },
            h('span', { className: `file-status st-${selected.st}` }, selected.st),
            h('span', { className: 'diff-file-fmt', style: { color: fmt.color } }, icon(fmt.icon, 13)),
            h('span', { className: 'diff-file-path', title: selected.path }, selected.path)
          ),
          h('div', { className: 'diff-strip-tools' },
            renderDiffTools(),
            h('button', {
              className: 'icon-btn-plain',
              title: 'Copy unified diff',
              'aria-label': 'Copy unified diff',
              onClick: () => {
                const cmd = comparePair
                  ? `git diff ${comparePair.base.sha}..${comparePair.target.sha} -- ${selected.path}`
                  : `git show ${commit.sha} -- ${selected.path}`;
                addLog(cmd, `copied diff for ${selected.path}`);
                const data = comparePair
                  ? getCompareDiffData(comparePair.base, comparePair.target, selected)
                  : getCommitDiffData(commit, selected);
                const diffText = [
                  `diff --git a/${selected.path} b/${selected.path}`,
                  ...(data.old || []).map((l) => `-${l}`),
                  ...(data.new || []).map((l) => `+${l}`)
                ].join('\n');
                copyText(diffText, `Copied diff for ${selected.path}`);
                render();
              }
            }, icon('copy', 14)),
            h('button', {
              className: 'icon-btn-plain',
              title: 'Open file in authoring workspace',
              'aria-label': 'Open file in authoring workspace',
              onClick: () => openFileInAuthoring(selected.path)
            }, icon('write', 14))
          )
        ),
        h('div', { className: `commit-diff-scroll ${state.diffOptions.wordWrap ? 'diff-wrap' : ''}`, 'data-scroll-key': 'commit-changes-diff' },
          comparePair
            ? renderCompareDiff(comparePair.base, comparePair.target, selected)
            : renderCommitDiff(commit, selected)
        )
      );
    }

    return h('div', { className: 'commit-changes' }, treePane, diffPane);
  }

  function renderCompareHeader(pair) {
    const row = (c) => h('div', { className: 'commit-context-row compare-row' },
      h('span', { className: 'author-avatar sm', style: { background: authorColor(c.author) } }, c.initials),
      h('span', { className: 'cc-author' }, c.author),
      h('span', { className: 'cc-sha mono', title: c.fullSha }, c.sha),
      h('span', { className: 'cc-date' }, c.date || c.time),
      h('span', { className: 'cc-msg', title: c.msg }, c.msg)
    );
    return h('div', { className: 'compare-panel' },
      h('div', { className: 'compare-panel-head' },
        h('span', { className: 'compare-panel-title' }, 'Compare'),
        h('span', { className: 'mono' }, pair.base.sha),
        h('span', { className: 'compare-arrow' }, '↔'),
        h('span', { className: 'mono' }, pair.target.sha),
        h('button', {
          type: 'button',
          className: 'link-btn',
          title: 'Clear commit comparison',
          onClick: () => { clearCompareSelection(); render(); }
        }, 'Clear')
      ),
      row(pair.base),
      row(pair.target)
    );
  }

  function renderCommitDetails(commit, opts = {}) {
    const inWindow = Boolean(opts.inWindow);
    const cmpCommit = state.compareCommitId
      ? state.commits.find((c) => c.id === state.compareCommitId)
      : null;
    const comparePair = getComparePair(commit, cmpCommit);
    const activeCommit = comparePair ? comparePair.target : commit;
    const tabs = [
      ['commit', 'Commit'],
      ['changes', 'Changes']
    ];
    const tabBar = h('div', { className: 'commit-tabs', role: 'tablist', 'aria-label': 'Commit details' },
      ...tabs.map(([id, label]) =>
        h('button', {
          type: 'button',
          className: `commit-tab ${state.commitDetailTab === id ? 'active' : ''}`,
          role: 'tab',
          'aria-selected': state.commitDetailTab === id ? 'true' : 'false',
          onClick: () => { state.commitDetailTab = id; render(); }
        }, label)
      ),
      h('div', { className: 'commit-tabs-actions' },
        !inWindow
          ? h('button', {
              type: 'button',
              className: 'icon-btn-plain',
              title: 'Open commit in a separate window',
              'aria-label': 'Open commit in a separate window',
              onClick: () => openCommitWindow(commit.id)
            }, icon('popout', 15))
          : null
      )
    );
    const cmpBanner = comparePair ? renderCompareHeader(comparePair) : null;
    const contextRow = !inWindow && !comparePair && state.commitDetailTab !== 'commit'
      ? h('div', { className: 'commit-context-row' },
          h('span', { className: 'author-avatar sm', style: { background: authorColor(commit.author) } }, commit.initials),
          h('span', { className: 'cc-author' }, commit.author),
          h('span', { className: 'cc-sha mono', title: commit.fullSha }, commit.sha),
          h('span', { className: 'cc-date' }, commit.date || commit.time),
          h('span', { className: 'cc-msg', title: commit.msg }, commit.msg)
        )
      : null;
    const body = state.commitDetailTab === 'changes'
      ? renderCommitChangesTab(activeCommit, comparePair)
      : renderCommitTab(activeCommit, comparePair);
    return h('div', { className: `commit-details ${inWindow ? 'in-window' : ''}` },
      tabBar,
      cmpBanner,
      contextRow,
      body
    );
  }

  function renderCommitWindow() {
    if (!state.commitWindowOpen) return null;
    const commit = state.commits.find((c) => c.id === state.commitWindowCommitId)
      || state.commits.find((c) => c.id === state.selectedCommitId)
      || state.commits[0];
    if (!commit) return null;
    return h('div', {
      className: `commit-window-overlay ${state.commitWindowMaximized ? 'max' : ''}`,
      onClick: closeCommitWindow
    },
      h('div', {
        className: `commit-window ${state.commitWindowMaximized ? 'maximized' : ''} ${state.commitWindowMinimized ? 'minimized' : ''}`,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': `Commit ${commit.sha} details`,
        onClick: (e) => e.stopPropagation()
      },
        h('div', { className: 'commit-window-titlebar' },
          h('span', { className: 'author-avatar sm', style: { background: authorColor(commit.author) } }, commit.initials),
          h('span', { className: 'cw-author' }, commit.author),
          h('span', { className: 'cw-sha mono', title: commit.fullSha }, commit.sha),
          h('span', { className: 'cw-date' }, commit.date || commit.time),
          h('span', { className: 'cw-msg', title: commit.msg }, commit.msg),
          h('div', { className: 'cw-controls' },
            h('button', {
              type: 'button',
              className: 'cw-btn',
              title: state.commitWindowMinimized ? 'Restore window' : 'Minimize window',
              'aria-label': state.commitWindowMinimized ? 'Restore window' : 'Minimize window',
              onClick: () => { state.commitWindowMinimized = !state.commitWindowMinimized; render(); }
            }, icon('minus', 13)),
            h('button', {
              type: 'button',
              className: 'cw-btn',
              title: state.commitWindowMaximized ? 'Restore size' : 'Maximize window',
              'aria-label': state.commitWindowMaximized ? 'Restore size' : 'Maximize window',
              onClick: () => {
                state.commitWindowMaximized = !state.commitWindowMaximized;
                state.commitWindowMinimized = false;
                render();
              }
            }, icon('maximize', 12)),
            h('button', {
              type: 'button',
              className: 'cw-btn close',
              title: 'Close window',
              'aria-label': 'Close commit window',
              onClick: closeCommitWindow
            }, icon('x', 14))
          )
        ),
        state.commitWindowMinimized
          ? null
          : h('div', { className: 'commit-window-body' }, renderCommitDetails(commit, { inWindow: true }))
      )
    );
  }

  function renderAppearancePopover() {
    const item = (opts) =>
      h('button', {
        type: 'button',
        className: `appearance-item ${opts.checked ? 'checked' : ''}`,
        role: 'menuitemradio',
        'aria-checked': opts.checked ? 'true' : 'false',
        onClick: (e) => { e.stopPropagation(); opts.onClick(); }
      },
        h('span', { className: 'appearance-check' }, opts.checked ? icon('check', 12) : null),
        h('span', null, opts.label)
      );
    return h('div', {
      className: 'appearance-popover',
      role: 'menu',
      'aria-label': 'Appearance',
      onClick: (e) => e.stopPropagation()
    },
      h('div', { className: 'appearance-section' }, 'Theme'),
      item({ label: 'Light', checked: state.theme === 'light', onClick: () => setTheme('light') }),
      item({ label: 'Dark', checked: state.theme === 'dark', onClick: () => setTheme('dark') }),
      h('div', { className: 'appearance-sep' }),
      h('div', { className: 'appearance-section' }, 'Commit List Layout'),
      item({ label: 'Horizontal', checked: state.commitListLayout === 'horizontal', onClick: () => { state.commitListLayout = 'horizontal'; render(); } }),
      item({ label: 'Vertical', checked: state.commitListLayout === 'vertical', onClick: () => { state.commitListLayout = 'vertical'; render(); } })
    );
  }

  function renderCommitGraphView() {
    const { totalChanged } = getDirtySummary();
    const ab = aheadBehind();
    const q = state.graphSearch.trim().toLowerCase();
    const branchFiltered = getBranchFilteredCommits();
    const filtered = getGraphCommits();

    // Keep the inspector anchored to something visible when filters hide the previous selection.
    const fallbackSel = filtered[0] || branchFiltered[0] || state.commits[0];
    const effectiveSelId = filtered.some((c) => c.id === state.selectedCommitId)
      ? state.selectedCommitId
      : (fallbackSel ? fallbackSel.id : state.selectedCommitId);

    const layout = state.commitListLayout === 'vertical' ? 'vertical' : 'horizontal';
    const rowH = layout === 'vertical' ? 48 : 34;
    const laneX = (l) => 20 + l * 22;
    const svgW = 112;
    const idxById = {};
    filtered.forEach((c, i) => { idxById[c.id] = i; });

    const totalH = (filtered.length + 1) * rowH;
    const edges = [];
    filtered.forEach((c, i) => {
      const y1 = (i + 1) * rowH + rowH / 2;
      const x1 = laneX(c.lane);
      for (const pid of c.parents) {
        const pi = idxById[pid];
        if (pi === undefined) continue;
        const pc = filtered[pi];
        const x2 = laneX(pc.lane);
        const y2 = (pi + 1) * rowH + rowH / 2;
        const col = LANE_COLORS[Math.max(c.lane, pc.lane) % LANE_COLORS.length];
        const d = x1 === x2
          ? `M ${x1} ${y1} L ${x1} ${y2}`
          : `M ${x1} ${y1} C ${x1} ${y1 + rowH * 0.55}, ${x2} ${y2 - rowH * 0.55}, ${x2} ${y2}`;
        edges.push(svgEl('path', { d, fill: 'none', stroke: col, 'stroke-width': 2, 'stroke-linecap': 'round' }));
      }
    });

    const head = headCommit();
    const headIdx = filtered.findIndex((c) => c.id === head.id);
    if (headIdx >= 0) {
      const hx = laneX(filtered[headIdx].lane);
      const hy = (headIdx + 1) * rowH + rowH / 2;
      edges.push(svgEl('path', {
        d: `M ${laneX(0)} ${rowH / 2} C ${laneX(0)} ${rowH}, ${hx} ${hy - 14}, ${hx} ${hy}`,
        fill: 'none',
        stroke: 'var(--warn-fg)',
        'stroke-width': 1.8,
        'stroke-dasharray': '3 3'
      }));
    }

    const svg = svgEl('svg', {
      class: 'graph-svg',
      width: svgW,
      height: totalH,
      viewBox: `0 0 ${svgW} ${totalH}`,
      'aria-hidden': 'true'
    },
      ...edges,
      svgEl('circle', {
        cx: laneX(0),
        cy: rowH / 2,
        r: 5.5,
        fill: 'var(--bg-editor)',
        stroke: 'var(--warn-fg)',
        'stroke-width': 2
      }),
      ...filtered.map((c, i) => {
        const col = LANE_COLORS[c.lane % LANE_COLORS.length];
        const isPicked = c.id === effectiveSelId || c.id === state.compareCommitId;
        return svgEl('circle', {
          cx: laneX(c.lane),
          cy: (i + 1) * rowH + rowH / 2,
          r: isPicked ? 5.5 : 4.2,
          fill: col,
          stroke: isPicked ? 'var(--text)' : 'var(--bg-editor)',
          'stroke-width': isPicked ? 2 : 1.5
        });
      })
    );

    const selCommit = state.commits.find((c) => c.id === effectiveSelId) || state.commits[0];

    const wipRow = layout === 'vertical'
      ? h('div', {
          className: 'graph-row vertical wip-row',
          title: 'Open Local Changes',
          onClick: () => { state.gitView = 'changes'; render(); }
        },
          h('div'),
          h('div', { className: 'graph-v-content' },
            h('div', { className: 'graph-v-top' },
              h('span', { className: 'graph-author ghost' }, 'Local'),
              h('span', { className: 'graph-sha' }, 'index'),
              h('span', { className: 'graph-time' }, 'now')
            ),
            h('div', { className: 'graph-v-bottom message-cell' },
              h('span', { className: 'ref-pill pill-wip' }, 'WIP'),
              h('span', { className: 'message ghost', style: { fontWeight: 600 } },
                totalChanged > 0 ? `${totalChanged} uncommitted file(s) — click to stage` : 'Working tree clean'
              )
            )
          )
        )
      : h('div', {
          className: 'graph-row horizontal wip-row',
          title: 'Open Local Changes',
          onClick: () => { state.gitView = 'changes'; render(); }
        },
          h('div'),
          h('div', { className: 'message-cell' },
            h('span', { className: 'ref-pill pill-wip' }, 'WIP'),
            h('span', { className: 'message ghost', style: { fontWeight: 600 } },
              totalChanged > 0 ? `${totalChanged} uncommitted file(s) — click to stage` : 'Working tree clean'
            )
          ),
          h('div', { className: 'graph-author ghost' }, 'Local'),
          h('div', { className: 'graph-sha' }, 'index'),
          h('div', { className: 'graph-time' }, 'now')
        );

    const msgQuery = state.searchField === 'message' ? q : '';
    const authorQuery = state.searchField === 'author' ? q : '';
    const commitRows = filtered.map((c) => {
      const isSel = c.id === effectiveSelId;
      const isCmp = c.id === state.compareCommitId;
      const refs = c.refs
        .filter((r) => !(isSandbox() && r.kind === 'remote') && !isRefHidden(r))
        .map((r) => refPill(r));
      const msgNode = h('span', { className: 'message', title: c.msg }, highlightAll(c.msg, msgQuery));
      const authorNode = h('span', { className: 'graph-author' },
        h('span', { className: 'avatar' }, c.initials),
        h('span', { className: 'graph-author-name', style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, highlightAll(c.author, authorQuery))
      );
      const shaNode = h('span', { className: 'graph-sha', title: c.fullSha }, c.sha);
      const dateNode = h('span', { className: 'graph-time', title: c.time }, c.date || c.time);
      const onRowClick = (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          if (state.selectedCommitId !== effectiveSelId) state.selectedCommitId = effectiveSelId;
          toggleCompareCommit(c.id);
        } else {
          selectCommitById(c.id);
        }
        render();
      };
      if (layout === 'vertical') {
        return h('div', {
          className: `graph-row vertical ${isSel ? 'selected' : ''} ${isCmp ? 'compare' : ''}`,
          onClick: onRowClick,
          onDblClick: () => openCommitWindow(c.id),
          onContextMenu: (e) => openContextMenu(e, 'commit', c.id)
        },
          h('div'),
          h('div', { className: 'graph-v-content' },
            h('div', { className: 'graph-v-top' },
              authorNode,
              shaNode,
              dateNode
            ),
            h('div', { className: 'graph-v-bottom message-cell' },
              ...refs,
              msgNode
            )
          )
        );
      }
      return h('div', {
        className: `graph-row horizontal ${isSel ? 'selected' : ''} ${isCmp ? 'compare' : ''}`,
        onClick: onRowClick,
        onDblClick: () => openCommitWindow(c.id),
        onContextMenu: (e) => openContextMenu(e, 'commit', c.id)
      },
        h('div'),
        h('div', { className: 'message-cell' }, ...refs, msgNode),
        authorNode,
        shaNode,
        dateNode
      );
    });

    const graphBody = h('div', { className: `graph-body ${layout}`, 'data-scroll-key': 'graph-scroll' },
      h('div', { className: `graph-canvas ${layout}` },
        svg,
        wipRow,
        ...commitRows,
        filtered.length === 0
          ? h('div', { className: 'graph-empty' },
              h('div', { style: { marginBottom: '8px' } },
                state.branchFilters.length > 0 && q
                  ? 'No commits match the active ref filters and search.'
                  : state.branchFilters.length > 0
                    ? 'No commits are reachable from the selected ref filters.'
                    : 'No commits match the search.'
              ),
              state.branchFilters.length > 0
                ? h('button', { className: 'btn xs', onClick: clearBranchFilters }, 'Clear ref filters')
                : null
            )
          : null
      )
    );

    const filterPanel = state.branchFilters.length > 0
      ? h('div', { className: 'strip filter-panel' },
          h('span', { className: 'filter-panel-label' }, icon('filter', 12), 'Filtered commits'),
          ...state.branchFilters.map((key) =>
            h('span', { className: 'filter-chip', title: refFilterTip(key) },
              icon(refFilterIcon(key), 11),
              refFilterLabel(key),
              h('button', {
                className: 'filter-chip-x',
                title: `Remove ${refFilterLabel(key)} filter`,
                'aria-label': `Remove ${refFilterLabel(key)} filter`,
                onClick: () => removeBranchFilter(key)
              }, icon('x', 10))
            )
          ),
          h('button', { className: 'link-btn filter-clear-link', onClick: clearBranchFilters }, 'Clear filter'),
          h('span', { className: 'filter-panel-hint' }, 'Ctrl/⌘-click a funnel in the sidebar to add refs')
        )
      : null;

    const commitCount = filtered.length === state.commits.length
      ? `${filtered.length} commits`
      : `${filtered.length} of ${state.commits.length} commits`;
    return h('div', { className: `graph-view ${layout}` },
      h('div', { className: 'strip graph-toolbar' },
        h('div', { className: 'diff-file-info' },
          h('span', { className: 'graph-strip-glyph' }, icon('branch', 13)),
          h('span', { className: 'diff-file-path', title: `Current branch: ${state.currentBranch}` }, state.currentBranch),
          !isSandbox() && ab.ahead > 0 ? h('span', { className: 'add-count', title: `${ab.ahead} commit(s) ahead of origin` }, `↑${ab.ahead}`) : null,
          !isSandbox() && ab.behind > 0 ? h('span', { className: 'del-count', title: `${ab.behind} commit(s) behind origin` }, `↓${ab.behind}`) : null,
          h('span', { className: 'diff-strip-count' }, commitCount)
        ),
        h('div', { className: 'diff-strip-tools graph-strip-tools', role: 'toolbar', 'aria-label': 'Commit graph actions' },
          h('span', { className: 'graph-tip' }, 'Ctrl+Click to compare · Double-click opens commit window'),
          h('button', {
            type: 'button',
            className: 'icon-btn-plain',
            title: `Jump to HEAD (${head.sha})`,
            'aria-label': 'Jump to HEAD',
            onClick: () => {
              const headVisible = filtered.some((c) => c.id === head.id);
              if (!headVisible) {
                state.branchFilters = [];
                state.graphSearch = '';
              }
              selectCommitById(head.id);
              render();
            }
          }, icon('arrowUp', 14)),
          h('button', {
            type: 'button',
            className: 'icon-btn-plain',
            title: 'Interactive rebase…',
            'aria-label': 'Interactive rebase',
            onClick: () => openRebaseDialog()
          }, icon('rebase', 14)),
          h('div', { className: 'appearance-wrap' },
            h('button', {
              type: 'button',
              className: `icon-btn-plain ${state.appearanceOpen ? 'active' : ''}`,
              title: 'Appearance — theme & commit list layout',
              'aria-label': 'Appearance',
              'aria-haspopup': 'menu',
              'aria-expanded': state.appearanceOpen ? 'true' : 'false',
              onClick: (e) => {
                e.stopPropagation();
                state.appearanceOpen = !state.appearanceOpen;
                if (state.appearanceOpen) {
                  state.branchPopoverOpen = false;
                  state.prefsOpen = false;
                  state.repoMenuOpen = false;
                  state.commitMenuOpen = false;
                  state.searchMenuOpen = false;
                  state.stashMenuOpen = false;
                }
                render();
              }
            }, icon('appearance', 14)),
            state.appearanceOpen ? renderAppearancePopover() : null
          )
        )
      ),
      filterPanel,
      h('div', { className: `graph-main ${layout}` },
        h('div', { className: 'commit-list-pane' }, graphBody),
        h('div', { className: 'commit-details-pane' },
          renderCommitDetails(selCommit)
        )
      )
    );
  }

  // ── Per-file History & Blame view (with Visual Time-Travel) ────────
  function renderFileHistoryView() {
    const filePath = state.fileHistoryPath || 'schema.dbml';
    const fmt = fmtGlyph(filePath);
    const commits = getCommitsForFile(filePath);
    const activeCommit = commits.find((c) => c.id === state.fileHistoryCommitId) || commits[0] || state.commits[0];
    const fileEntry = (activeCommit && activeCommit.files.find((f) => f.path === filePath)) || { path: filePath, st: 'M', add: 6, del: 2 };
    const isBlame = state.fileHistoryTab === 'blame';

    const buildBlameLines = () => {
      const snap = CODE_SNAPSHOTS[filePath];
      const rawAuthor = authorContent[filePath];
      const authorLines = Array.isArray(rawAuthor)
        ? rawAuthor
        : (rawAuthor && Array.isArray(rawAuthor.lines)
            ? rawAuthor.lines.map((l) => (typeof l === 'string' ? l : l.c))
            : (typeof rawAuthor === 'string' ? rawAuthor.split('\n') : null));
      const base = snap && snap.length
        ? snap
        : (authorLines && authorLines.length
            ? authorLines
            : [`// ${filePath}`, '// No snapshot available']);
      return base.map((line, i) => {
        const c = commits[Math.floor(i / 4) % commits.length] || state.commits[0];
        const prevC = i > 0 ? (commits[Math.floor((i - 1) / 4) % commits.length] || state.commits[0]) : null;
        return { ln: i + 1, code: line, commit: c, cont: prevC && prevC.id === c.id };
      });
    };

    const strip = h('div', { className: 'strip diff-strip' },
      h('div', { className: 'diff-file-info' },
        h('button', {
          type: 'button',
          className: 'btn xs',
          onClick: () => {
            state.gitView = state.fileHistoryReturnView === 'history' ? 'changes' : (state.fileHistoryReturnView || 'changes');
            render();
          }
        }, '← Back'),
        h('span', { className: 'diff-file-fmt', style: { color: fmt.color } }, icon(fmt.icon, 13)),
        h('span', { className: 'diff-file-path', title: filePath }, filePath),
        h('span', { className: 'diff-strip-count' }, `${commits.length} revision${commits.length === 1 ? '' : 's'}`)
      ),
      h('div', { className: 'diff-strip-tools', style: { gap: '8px' } },
        h('div', { className: 'seg', role: 'group', 'aria-label': 'File history mode' },
          h('button', {
            type: 'button',
            className: `seg-btn ${!isBlame ? 'active' : ''}`,
            onClick: () => { state.fileHistoryTab = 'history'; render(); }
          }, 'History'),
          h('button', {
            type: 'button',
            className: `seg-btn ${isBlame ? 'active' : ''}`,
            onClick: () => { state.fileHistoryTab = 'blame'; render(); }
          }, 'Blame')
        ),
        !isBlame
          ? h('div', { className: 'seg', role: 'group', 'aria-label': 'Revision view' },
              h('button', {
                type: 'button',
                className: `seg-btn ${state.fileHistoryView === 'diff' ? 'active' : ''}`,
                onClick: () => { state.fileHistoryView = 'diff'; render(); }
              }, 'Diff'),
              h('button', {
                type: 'button',
                className: `seg-btn ${state.fileHistoryView === 'preview' ? 'active' : ''}`,
                onClick: () => { state.fileHistoryView = 'preview'; render(); }
              }, 'Visual Preview')
            )
          : null
      )
    );

    if (isBlame) {
      const rows = buildBlameLines();
      return h('div', { className: 'file-history-view' },
        strip,
        h('div', { className: 'blame-wrap', 'data-scroll-key': 'blame-scroll' },
          ...rows.map((r) => {
            const stripe = authorColor(r.commit.author);
            return h('div', { className: 'blame-row' },
              h('div', {
                className: `blame-gutter ${r.cont ? 'is-cont' : ''}`,
                style: { borderLeftColor: stripe },
                title: `${r.commit.sha} · ${r.commit.author} · ${r.commit.msg} (click to open in All Commits)`,
                onClick: () => {
                  state.gitView = 'graph';
                  selectCommitById(r.commit.id);
                  render();
                }
              },
                !r.cont ? h('span', { className: 'blame-sha' }, r.commit.sha) : null,
                !r.cont ? h('span', { className: 'blame-author' }, r.commit.author) : null,
                !r.cont ? h('span', { className: 'blame-date' }, r.commit.date || r.commit.time) : null
              ),
              h('span', { className: 'blame-ln' }, r.ln),
              h('span', { className: 'blame-code' }, ...renderCodeTokens(r.code))
            );
          })
        )
      );
    }

    return h('div', { className: 'file-history-view' },
      strip,
      h('div', { className: 'file-history-body' },
        h('div', { className: 'file-history-list', 'data-scroll-key': 'fh-list' },
          ...commits.map((c) => {
            const active = activeCommit && c.id === activeCommit.id;
            return h('button', {
              type: 'button',
              className: `fh-commit-row ${active ? 'active' : ''}`,
              onClick: () => { state.fileHistoryCommitId = c.id; render(); }
            },
              h('div', { className: 'fh-commit-msg', title: c.msg }, c.msg),
              h('div', { className: 'fh-commit-meta' },
                h('span', { className: 'fh-commit-sha' }, c.sha),
                h('span', null, c.author),
                h('span', { style: { marginLeft: 'auto' } }, c.date || c.time)
              )
            );
          })
        ),
        h('div', { className: 'file-history-detail' },
          h('div', { className: 'fh-banner' },
            h('span', null,
              state.fileHistoryView === 'preview' ? 'Time-travel preview · ' : 'Revision diff · ',
              h('span', { className: 'mono', style: { fontWeight: 600, color: 'var(--text)' } }, activeCommit.sha),
              ` · ${activeCommit.msg}`
            ),
            h('button', {
              type: 'button',
              className: 'btn xs',
              onClick: () => { state.gitView = 'graph'; selectCommitById(activeCommit.id); render(); }
            }, 'Open Commit')
          ),
          state.fileHistoryView === 'preview'
            ? h('div', { className: 'fh-preview-wrap' }, renderVisualPreview(filePath, 'after', activeCommit))
            : h('div', { style: { padding: '8px 0' } }, renderCommitDiff(activeCommit, fileEntry))
        )
      )
    );
  }

  // ── Stash view ─────────────────────────────────────────────────────
  function renderStashView() {
    const s = state.stashes[state.selectedStashIdx] || state.stashes[0];
    if (!s) {
      return h('div', { className: 'stash-view', 'data-scroll-key': 'stash' },
        h('div', { className: 'stash-empty' },
          h('div', { style: { marginBottom: '10px' } }, 'No stashes saved. Use Stash in the toolbar to save your working tree.'),
          h('button', { type: 'button', className: 'btn xs', onClick: openStashDialog }, icon('plus', 12), 'Save Snapshot…')
        )
      );
    }
    return h('div', { className: 'stash-view', 'data-scroll-key': 'stash' },
      h('div', { className: 'stash-card' },
        h('div', null,
          h('div', { className: 'stash-card-title' }, icon('stash', 15), s.msg),
          h('div', { className: 'stash-card-meta' }, `${s.id} · created on ${s.branch} · ${s.time}`),
          h('div', { className: 'chips' }, ...s.files.map((f) => h('span', { className: 'chip' }, f)))
        ),
        h('div', { className: 'stash-actions' },
          h('button', { className: 'btn primary', onClick: () => popStash(s) }, 'Pop Stash'),
          h('button', { className: 'btn', onClick: () => applyStash(s) }, 'Apply'),
          h('button', {
            className: 'btn ghost-danger',
            onClick: () => dropStashAt(state.stashes.indexOf(s))
          }, 'Drop')
        )
      ),
      h('div', { className: 'stash-visual-card' },
        renderVisualPreview(s.files[0] || 'schema.dbml', 'after')
      )
    );
  }

  // ── Detached Git Console & Activity window (Option A) ─────────────
  const CONSOLE_PRESETS = [
    'status',
    'log --oneline -8',
    'branch -vv',
    'reflog -n 6',
    'diff --stat',
    'stash list',
    'tag -l',
    'help'
  ];

  function focusConsoleInput() {
    requestAnimationFrame(() => {
      const inp = document.getElementById('git-console-input');
      if (inp) {
        inp.focus({ preventScroll: true });
        try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch { /* ignore */ }
      }
    });
  }

  function openConsoleWindow(tab = null) {
    state.consoleOpen = true;
    state.consoleMinimized = false;
    if (tab === 'activity' || tab === 'console') state.consoleTab = tab;
    if (state.consoleTab === 'activity') state.hasUnreadLogError = false;
    render();
    if (state.consoleTab === 'console') focusConsoleInput();
  }

  function closeConsoleWindow() {
    state.consoleOpen = false;
    state.consoleMinimized = false;
    render();
  }

  function simulateHookFailure() {
    const out = [
      'husky > pre-commit (node v22.11.0)',
      '> dbml-lint schema.dbml',
      '  error  line 19: Column "role_id" references unknown table "roles" (no-dangling-ref)',
      '  error  line 42: Duplicate index name "idx_audit_actor"',
      '',
      'husky > pre-commit hook failed (exit code 1)'
    ].join('\n');
    addLog('git commit -m "chore: update users schema"  [pre-commit hook]', out, {
      exitCode: 1,
      durationMs: 412,
      kind: 'hook',
      expanded: true
    });
    showToast('pre-commit hook failed (exit 1)', 'error', {
      label: 'View Log',
      onClick: () => {
        state.consoleFilter = 'errors';
        openConsoleWindow('activity');
      }
    });
    render();
  }

  function evaluateConsoleCommand(rawInput) {
    const trimmed = rawInput.trim();
    const cleaned = trimmed.replace(/^git\s+--no-pager\s+/i, '').replace(/^git\s+/i, '');
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    const sub = (tokens[0] || '').toLowerCase();
    const rest = tokens.slice(1);
    const restStr = rest.join(' ');
    const ab = aheadBehind();
    const sandbox = isSandbox();

    if (sub === 'help' || trimmed === '?') {
      return {
        displayCmd: trimmed,
        exitCode: 0,
        durationMs: 4,
        out: [
          'Supported non-interactive Git commands in this prototype:',
          '  status [-s|--short]       Working tree / merge conflict index state',
          '  branch [-a|-vv]           Local branches, HEAD & upstream tracking',
          '  log [--oneline] [-N]      Recent commits from the active graph',
          '  reflog [-n N]             HEAD movement history',
          '  diff [--stat]             Line additions/deletions across files',
          '  stash list                Saved stashes',
          '  tag [-l]                  Local & pushed tags',
          '  remote -v                 Configured remotes',
          '  rev-parse <flag>          --show-toplevel | --abbrev-ref HEAD | HEAD',
          '  clear                     Clear console transcript',
          '',
          sandbox
            ? 'Note: Running in Browser Sandbox (isomorphic-git · local only).'
            : 'Note: Interactive TTY commands (e.g. rebase -i, add -p, vim) open in native terminal.'
        ].join('\n')
      };
    }

    const displayCmd = /^git\b/i.test(trimmed) ? trimmed : `git ${trimmed}`;

    if (sub === 'status') {
      const short = rest.includes('-s') || rest.includes('--short');
      if (state.conflictMode) {
        const unresolved = state.conflictFiles.filter((f) => !f.resolved);
        const resolved = state.conflictFiles.filter((f) => f.resolved);
        if (short) {
          const lines = [
            `## ${state.currentBranch}...origin/${state.currentBranch}`,
            ...state.conflictAutoMerged.map((f) => `M  ${f.path}`),
            ...resolved.map((f) => `${f.code === 'UD' && f.choice === 'delete' ? 'D ' : 'M '} ${f.path}`),
            ...unresolved.map((f) => `${f.code} ${f.path}`)
          ];
          return { displayCmd, exitCode: 0, durationMs: 18, out: lines.join('\n') };
        }
        const lines = [
          `On branch ${state.currentBranch}`,
          unresolved.length > 0
            ? `You have unmerged paths.\n  (fix conflicts and run "git commit" or use the Commit Merge button)`
            : 'All conflicts fixed but you are still merging.\n  (use "git commit" to conclude merge)',
          '',
          'Changes to be committed:',
          ...state.conflictAutoMerged.map((f) => `\tmodified:   ${f.path} (auto-merged)`),
          ...resolved.map((f) => `\t${f.code === 'UD' && f.choice === 'delete' ? 'deleted:    ' : 'modified:   '}${f.path}`)
        ];
        if (unresolved.length > 0) {
          lines.push('', 'Unmerged paths:');
          unresolved.forEach((f) => {
            lines.push(`\t${f.code === 'UD' ? 'deleted by them:' : 'both modified:  '} ${f.path}`);
          });
        }
        return { displayCmd, exitCode: 0, durationMs: 21, out: lines.join('\n') };
      }
      const staged = [];
      const unstaged = [];
      const untracked = [];
      state.files.forEach((f) => {
        const c = getFileCounts(f);
        if (f.status === 'U' && c.staged === 0) {
          if (c.unstaged > 0) untracked.push(f.path);
          return;
        }
        if (c.staged > 0) staged.push(f);
        if (c.unstaged > 0) unstaged.push(f);
      });
      if (short) {
        const rows = [
          state.detachedHead
            ? `## HEAD (no branch)`
            : `## ${state.currentBranch}${hasUpstream(state.currentBranch) ? `...origin/${state.currentBranch}` : ''}${ab.ahead ? ` [ahead ${ab.ahead}]` : ''}${ab.behind ? ` [behind ${ab.behind}]` : ''}`
        ];
        state.files.forEach((f) => {
          const c = getFileCounts(f);
          if (c.total === 0) return;
          if (f.status === 'U') rows.push(c.staged > 0 ? `A  ${f.path}` : `?? ${f.path}`);
          else rows.push(`${c.staged > 0 ? (f.status === 'R' ? 'R' : 'M') : ' '}${c.unstaged > 0 ? 'M' : ' '} ${f.path}`);
        });
        return { displayCmd, exitCode: 0, durationMs: 16, out: rows.join('\n') };
      }
      const lines = [
        state.detachedHead
          ? `HEAD detached at ${state.detachedHead.sha}`
          : `On branch ${state.currentBranch}`
      ];
      if (!state.detachedHead && !sandbox && hasUpstream(state.currentBranch)) {
        if (ab.diverged) lines.push(`Your branch and 'origin/${state.currentBranch}' have diverged.`);
        else if (ab.ahead > 0 && ab.behind > 0) lines.push(`Your branch is ahead by ${ab.ahead} and behind by ${ab.behind} commit(s).`);
        else if (ab.ahead > 0) lines.push(`Your branch is ahead of 'origin/${state.currentBranch}' by ${ab.ahead} commit(s).`);
        else if (ab.behind > 0) lines.push(`Your branch is behind 'origin/${state.currentBranch}' by ${ab.behind} commit(s).`);
        else lines.push(`Your branch is up to date with 'origin/${state.currentBranch}'.`);
      }
      if (staged.length === 0 && unstaged.length === 0 && untracked.length === 0) {
        lines.push('', 'nothing to commit, working tree clean');
      } else {
        if (staged.length > 0) {
          lines.push('', 'Changes to be committed:');
          staged.forEach((f) => lines.push(`\t${f.status === 'U' ? 'new file:   ' : 'modified:   '}${f.path}`));
        }
        if (unstaged.length > 0) {
          lines.push('', 'Changes not staged for commit:');
          unstaged.forEach((f) => lines.push(`\tmodified:   ${f.path}`));
        }
        if (untracked.length > 0) {
          lines.push('', 'Untracked files:');
          untracked.forEach((p) => lines.push(`\t${p}`));
        }
      }
      return { displayCmd, exitCode: 0, durationMs: 19, out: lines.join('\n') };
    }

    if (sub === 'branch') {
      const verbose = rest.includes('-vv') || rest.includes('-v');
      const all = rest.includes('-a') || rest.includes('--all');
      const lines = state.branches.map((b) => {
        const prefix = b === state.currentBranch ? '* ' : '  ';
        if (!verbose) return `${prefix}${b}`;
        const tip = state.commits.find((c) => (c.refs || []).some((r) => r.label === b)) || state.commits[0];
        const bAb = aheadBehind(b);
        let track = '';
        if (!sandbox && hasUpstream(b)) {
          const flags = [];
          if (bAb.ahead > 0) flags.push(`ahead ${bAb.ahead}`);
          if (bAb.behind > 0) flags.push(`behind ${bAb.behind}`);
          if (bAb.diverged) flags.push('diverged');
          track = flags.length ? ` [origin/${b}: ${flags.join(', ')}]` : ` [origin/${b}]`;
        }
        return `${prefix}${b.padEnd(16)} ${tip ? tip.sha : '0000000'}${track} ${tip ? tip.msg : ''}`;
      });
      if (all && !sandbox) {
        state.branches.filter((b) => hasUpstream(b)).forEach((b) => {
          lines.push(`  remotes/origin/${b}`);
        });
      }
      return { displayCmd, exitCode: 0, durationMs: 14, out: lines.join('\n') || '(no branches)' };
    }

    if (sub === 'log') {
      const oneline = rest.includes('--oneline');
      let limit = 8;
      for (let i = 0; i < rest.length; i += 1) {
        if (/^-\d+$/.test(rest[i])) {
          limit = Math.max(1, Math.min(30, Number(rest[i].slice(1))));
        } else if (rest[i] === '-n' && rest[i + 1] && /^\d+$/.test(rest[i + 1])) {
          limit = Math.max(1, Math.min(30, Number(rest[i + 1])));
          i += 1;
        }
      }
      const slice = state.commits.slice(0, limit);
      const out = slice.map((c) => {
        const refs = (c.refs || []).map((r) => r.label).join(', ');
        const dec = refs ? ` (${refs})` : '';
        if (oneline) return `${c.sha}${dec} ${c.msg}`;
        return `commit ${c.fullSha || c.sha}${dec}\nAuthor: ${c.author}\nDate:   ${c.date || c.time}\n\n    ${c.msg}\n`;
      }).join('\n');
      return { displayCmd, exitCode: 0, durationMs: 24, out: out.trimEnd() || '(no commits)' };
    }

    if (sub === 'reflog') {
      let limit = 10;
      const nIdx = rest.indexOf('-n');
      if (nIdx >= 0 && rest[nIdx + 1] && /^\d+$/.test(rest[nIdx + 1])) {
        limit = Math.max(1, Math.min(20, Number(rest[nIdx + 1])));
      }
      const lines = state.reflog.slice(0, limit).map((r, i) => `${r.sha} HEAD@{${i}}: ${r.action}: ${r.msg}`);
      return { displayCmd, exitCode: 0, durationMs: 13, out: lines.join('\n') || '(reflog empty)' };
    }

    if (sub === 'diff') {
      const activeFiles = state.files.filter((f) => getFileCounts(f).total > 0);
      if (activeFiles.length === 0) {
        return { displayCmd, exitCode: 0, durationMs: 15, out: '(no unstaged/staged diff)' };
      }
      const rows = activeFiles.map((f) => {
        const adds = f.hunks.reduce((s, hk) => s + (isActiveHunk(hk) ? hk.lines.filter((l) => l.t === '+').length : 0), 0);
        const dels = f.hunks.reduce((s, hk) => s + (isActiveHunk(hk) ? hk.lines.filter((l) => l.t === '-').length : 0), 0);
        const total = adds + dels;
        const bar = '+'.repeat(Math.min(12, adds)) + '-'.repeat(Math.min(12, dels));
        return ` ${f.path.padEnd(28)} | ${String(total).padStart(3)} ${bar}`;
      });
      const totalAdds = activeFiles.reduce((s, f) => s + f.hunks.reduce((a, hk) => a + (isActiveHunk(hk) ? hk.lines.filter((l) => l.t === '+').length : 0), 0), 0);
      const totalDels = activeFiles.reduce((s, f) => s + f.hunks.reduce((a, hk) => a + (isActiveHunk(hk) ? hk.lines.filter((l) => l.t === '-').length : 0), 0), 0);
      rows.push(` ${activeFiles.length} file(s) changed, ${totalAdds} insertion(s)(+), ${totalDels} deletion(s)(-)`);
      return { displayCmd, exitCode: 0, durationMs: 26, out: rows.join('\n') };
    }

    if (sub === 'stash' && (rest[0] === 'list' || rest.length === 0)) {
      if (state.stashes.length === 0) return { displayCmd, exitCode: 0, durationMs: 11, out: '(no stashes)' };
      const lines = state.stashes.map((s) => `${s.id}: On ${s.branch}: ${s.msg}`);
      return { displayCmd, exitCode: 0, durationMs: 12, out: lines.join('\n') };
    }

    if (sub === 'tag') {
      if (state.tags.length === 0) return { displayCmd, exitCode: 0, durationMs: 9, out: '(no tags)' };
      const lines = state.tags.map((t) => `${t.label}${!sandbox && !t.pushed ? '  (local)' : ''}`);
      return { displayCmd, exitCode: 0, durationMs: 11, out: lines.join('\n') };
    }

    if (sub === 'remote') {
      if (sandbox) {
        return {
          displayCmd,
          exitCode: 1,
          durationMs: 7,
          out: 'Browser Sandbox (isomorphic-git): remotes are disabled in local-only IndexedDB mode.\nSwitch to Disk mode (Desktop / VS Code) to access origin.'
        };
      }
      const lines = [];
      state.remotes.forEach((r) => {
        const url = `https://${r.host}/${r.repo}.git`;
        lines.push(`${r.name}\t${url} (fetch)`);
        lines.push(`${r.name}\t${url} (push)`);
      });
      return { displayCmd, exitCode: 0, durationMs: 10, out: lines.join('\n') || '(no remotes)' };
    }

    if (sub === 'rev-parse') {
      if (rest.includes('--show-toplevel')) {
        return { displayCmd, exitCode: 0, durationMs: 8, out: sandbox ? '/indexeddb/Spectre' : 'D:/GitHub/Spectre' };
      }
      if (rest.includes('--abbrev-ref') && rest.includes('HEAD')) {
        return { displayCmd, exitCode: 0, durationMs: 7, out: state.detachedHead ? 'HEAD' : state.currentBranch };
      }
      if (rest.includes('HEAD')) {
        const head = state.commits.find((c) => (c.refs || []).some((r) => r.label === state.currentBranch)) || state.commits[0];
        return { displayCmd, exitCode: 0, durationMs: 7, out: head ? (head.fullSha || head.sha) : '0000000' };
      }
      return { displayCmd, exitCode: 1, durationMs: 8, out: `fatal: unsupported rev-parse argument "${restStr}"` };
    }

    // Guard interactive TTY commands truthfully.
    const isInteractive =
      (sub === 'rebase' && (rest.includes('-i') || rest.includes('--interactive'))) ||
      (sub === 'add' && (rest.includes('-p') || rest.includes('--patch'))) ||
      (sub === 'commit' && !rest.includes('-m') && !rest.includes('--message') && !rest.includes('--no-edit')) ||
      ['vim', 'nvim', 'nano', 'less', 'emacs'].includes(sub);
    if (isInteractive) {
      return {
        displayCmd: trimmed,
        exitCode: 1,
        durationMs: 6,
        out: sandbox
          ? `Interactive command "${trimmed}" requires a PTY terminal, which is unavailable in Browser Sandbox.`
          : `Interactive command "${trimmed}" requires a TTY/PTY shell.\nThis runner executes non-interactive git --no-pager commands only.\nUse "Open native terminal" in the header to launch your OS shell in D:/GitHub/Spectre.`
      };
    }

    if (['fetch', 'pull', 'push'].includes(sub)) {
      if (sandbox) {
        return {
          displayCmd,
          exitCode: 1,
          durationMs: 9,
          out: `fatal: remote "${sub}" is disabled in Browser Sandbox (isomorphic-git local-only mode).\nExport ZIP (.git/) or open this workspace in Desktop / VS Code for remote sync.`
        };
      }
      return {
        displayCmd,
        exitCode: 0,
        durationMs: 28,
        out: `Tip: Use the ${sub[0].toUpperCase() + sub.slice(1)} button in the toolbar to configure remote options, auth & force-with-lease safely.`
      };
    }

    return {
      displayCmd,
      exitCode: 1,
      durationMs: 9,
      out: `git: '${sub || trimmed}' is not simulated in this prototype. Type 'help' to see supported commands.`
    };
  }

  function runConsoleCommand(rawInput) {
    const trimmed = (rawInput || '').trim();
    if (!trimmed) return;
    if (state.consoleCmdHistory[0] !== trimmed) {
      state.consoleCmdHistory.unshift(trimmed);
      if (state.consoleCmdHistory.length > 40) state.consoleCmdHistory.pop();
    }
    state.consoleHistoryIdx = -1;
    state.consoleInput = '';

    if (trimmed.toLowerCase() === 'clear') {
      state.consoleOutput = [];
      render();
      focusConsoleInput();
      return;
    }

    const res = evaluateConsoleCommand(trimmed);
    const entry = {
      id: ++logSeq,
      ts: nowTime(),
      cmd: res.displayCmd,
      out: res.out,
      exitCode: res.exitCode,
      durationMs: res.durationMs
    };
    state.consoleOutput.push(entry);
    if (state.consoleOutput.length > 60) state.consoleOutput.shift();
    addLog(res.displayCmd, res.out, {
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      kind: res.exitCode !== 0 ? 'error' : 'console',
      expanded: res.exitCode !== 0
    });
    render();
    requestAnimationFrame(() => {
      const sc = document.querySelector('[data-scroll-key="console-transcript"]');
      if (sc) sc.scrollTop = sc.scrollHeight;
      focusConsoleInput();
    });
  }

  function renderConsoleWindow() {
    if (!state.consoleOpen) return null;
    const errorCount = state.logEntries.filter((e) => e.exitCode !== 0).length;
    const sandbox = isSandbox();

    if (state.consoleMinimized) {
      const restoreConsole = () => {
        state.consoleMinimized = false;
        if (state.consoleTab === 'activity') state.hasUnreadLogError = false;
        render();
        if (state.consoleTab === 'console') focusConsoleInput();
      };
      return h('div', {
        className: 'console-minimized-pill',
        role: 'region',
        'aria-label': 'Minimized Git Console and Activity',
        onClick: restoreConsole
      },
        h('button', {
          type: 'button',
          className: 'console-pill-restore',
          onClick: (e) => {
            e.stopPropagation();
            restoreConsole();
          }
        },
          icon('terminal', 13),
          h('span', null, 'Git Console & Activity'),
          errorCount > 0 ? h('span', { className: 'console-pill-err' }, `${errorCount} err`) : null
        ),
        h('button', {
          type: 'button',
          className: 'cw-btn close',
          title: 'Close console window',
          'aria-label': 'Close console window',
          onClick: (e) => {
            e.stopPropagation();
            closeConsoleWindow();
          }
        }, icon('x', 13))
      );
    }

    const filteredLogs = state.consoleFilter === 'errors'
      ? state.logEntries.filter((e) => e.exitCode !== 0)
      : state.logEntries;

    const activityBody = h('div', { className: 'console-log-list', 'data-scroll-key': 'console-activity' },
      filteredLogs.length === 0
        ? h('div', { className: 'console-empty' },
            state.consoleFilter === 'errors'
              ? 'No errors logged. Run "Simulate hook error" or trigger a rejected push/merge to inspect failures.'
              : 'No Git activity logged yet.'
          )
        : filteredLogs.map((entry) => {
            const isErr = entry.exitCode !== 0;
            const firstLine = String(entry.out || '').split('\n')[0];
            return h('div', { className: `console-log-row ${isErr ? 'is-error' : ''}` },
              h('div', {
                className: 'console-log-head',
                role: 'button',
                tabIndex: 0,
                'aria-expanded': entry.expanded ? 'true' : 'false',
                onClick: () => { entry.expanded = !entry.expanded; render(); },
                onKeyDown: (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    entry.expanded = !entry.expanded;
                    render();
                  }
                }
              },
                h('span', { className: 'console-log-chev' }, icon(entry.expanded ? 'chevronDown' : 'chevronRight', 12)),
                h('span', { className: `console-exit ${isErr ? 'err' : 'ok'}` }, String(entry.exitCode)),
                entry.kind === 'hook' ? h('span', { className: 'console-kind-tag hook' }, 'hook') : null,
                entry.kind === 'console' ? h('span', { className: 'console-kind-tag cli' }, 'cli') : null,
                h('span', { className: 'console-log-ts mono' }, entry.ts),
                h('span', { className: 'console-log-dur mono' }, `${entry.durationMs}ms`),
                h('span', { className: 'console-log-cmd mono', title: entry.cmd }, `$ ${entry.cmd}`),
                h('button', {
                  type: 'button',
                  className: 'console-copy-btn',
                  title: 'Copy command',
                  'aria-label': 'Copy command',
                  onClick: (e) => {
                    e.stopPropagation();
                    copyText(entry.cmd, 'Copied command');
                  }
                }, icon('copy', 12))
              ),
              entry.expanded
                ? h('pre', { className: 'console-log-pre mono' }, entry.out || '(no output)')
                : null
            );
          })
    );

    const consoleBody = h('div', { className: 'console-cli-pane' },
      h('div', { className: 'console-presets' },
        h('span', { className: 'console-presets-label' }, 'Quick'),
        ...CONSOLE_PRESETS.map((p) =>
          h('button', {
            type: 'button',
            className: 'console-chip mono',
            onClick: () => runConsoleCommand(p)
          }, p)
        )
      ),
      h('div', { className: 'console-transcript', 'data-scroll-key': 'console-transcript' },
        h('div', { className: 'console-welcome mono' },
          sandbox
            ? 'Spectre Browser Sandbox · isomorphic-git (local-only, non-interactive). Type "help" for commands.'
            : `Spectre Git Runner · D:/GitHub/Spectre (git --no-pager, non-interactive). Type "help" for commands.`
        ),
        ...state.consoleOutput.map((entry) =>
          h('div', { className: `console-entry ${entry.exitCode !== 0 ? 'is-error' : ''}` },
            h('div', { className: 'console-entry-head mono' },
              h('span', { className: 'console-entry-cmd' }, `$ ${entry.cmd}`),
              h('span', { className: 'console-entry-meta' },
                h('span', { className: `console-exit ${entry.exitCode !== 0 ? 'err' : 'ok'}` }, `exit ${entry.exitCode}`),
                h('span', null, `${entry.durationMs}ms`),
                h('span', null, entry.ts)
              )
            ),
            h('pre', { className: 'console-entry-out mono' }, entry.out)
          )
        )
      ),
      h('div', { className: 'console-prompt-bar' },
        h('span', { className: 'console-prompt-glyph mono', 'aria-hidden': 'true' }, '$'),
        h('input', {
          id: 'git-console-input',
          type: 'text',
          className: 'console-input mono',
          value: state.consoleInput,
          placeholder: sandbox
            ? 'git status, log --oneline -8, branch -vv, reflog… (local only)'
            : 'git status, log --oneline -8, branch -vv, diff --stat, help…',
          'aria-label': 'Git console command input',
          autocomplete: 'off',
          spellcheck: 'false',
          onInput: (e) => {
            state.consoleInput = e.target.value;
            state.consoleHistoryIdx = -1;
          },
          onKeyDown: (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              runConsoleCommand(state.consoleInput);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (state.consoleCmdHistory.length === 0) return;
              const nextIdx = Math.min(state.consoleHistoryIdx + 1, state.consoleCmdHistory.length - 1);
              state.consoleHistoryIdx = nextIdx;
              state.consoleInput = state.consoleCmdHistory[nextIdx];
              e.target.value = state.consoleInput;
              try { e.target.setSelectionRange(state.consoleInput.length, state.consoleInput.length); } catch { /* ignore */ }
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (state.consoleHistoryIdx <= 0) {
                state.consoleHistoryIdx = -1;
                state.consoleInput = '';
              } else {
                state.consoleHistoryIdx -= 1;
                state.consoleInput = state.consoleCmdHistory[state.consoleHistoryIdx];
              }
              e.target.value = state.consoleInput;
              try { e.target.setSelectionRange(state.consoleInput.length, state.consoleInput.length); } catch { /* ignore */ }
            }
          }
        }),
        h('button', {
          type: 'button',
          className: 'btn primary xs',
          onClick: () => runConsoleCommand(state.consoleInput)
        }, 'Run')
      )
    );

    return h('div', {
      className: `console-window-overlay ${state.consoleMaximized ? 'max' : ''}`,
      onClick: closeConsoleWindow
    },
      h('div', {
        className: `console-window ${state.consoleMaximized ? 'maximized' : ''}`,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Git Console and Activity',
        onClick: (e) => e.stopPropagation()
      },
        h('div', { className: 'commit-window-titlebar' },
          icon('terminal', 14),
          h('span', { className: 'cw-msg' }, 'Git Console & Activity'),
          h('span', { className: `console-ctx-pill mono ${sandbox ? 'sandbox' : ''}` },
            sandbox ? 'Sandbox · isomorphic-git' : `Spectre · ${state.currentBranch}`
          ),
          h('div', { className: 'cw-controls' },
            h('button', {
              type: 'button',
              className: 'cw-btn',
              title: 'Minimize window',
              'aria-label': 'Minimize console window',
              onClick: () => { state.consoleMinimized = true; render(); }
            }, icon('minus', 13)),
            h('button', {
              type: 'button',
              className: 'cw-btn',
              title: state.consoleMaximized ? 'Restore size' : 'Maximize window',
              'aria-label': state.consoleMaximized ? 'Restore console size' : 'Maximize console window',
              onClick: () => { state.consoleMaximized = !state.consoleMaximized; render(); }
            }, icon('maximize', 12)),
            h('button', {
              type: 'button',
              className: 'cw-btn close',
              title: 'Close window (Esc)',
              'aria-label': 'Close console window',
              onClick: closeConsoleWindow
            }, icon('x', 14))
          )
        ),
        h('div', { className: 'console-substrip' },
          h('div', { className: 'console-tabs', role: 'tablist', 'aria-label': 'Console views' },
            h('button', {
              type: 'button',
              className: `console-tab ${state.consoleTab === 'activity' ? 'active' : ''}`,
              role: 'tab',
              'aria-selected': state.consoleTab === 'activity' ? 'true' : 'false',
              onClick: () => {
                state.consoleTab = 'activity';
                state.hasUnreadLogError = false;
                render();
              }
            },
              'Activity & Hook Log',
              h('span', { className: 'console-tab-count' }, String(state.logEntries.length)),
              errorCount > 0 ? h('span', { className: 'console-tab-err' }, String(errorCount)) : null
            ),
            h('button', {
              type: 'button',
              className: `console-tab ${state.consoleTab === 'console' ? 'active' : ''}`,
              role: 'tab',
              'aria-selected': state.consoleTab === 'console' ? 'true' : 'false',
              onClick: () => {
                state.consoleTab = 'console';
                render();
                focusConsoleInput();
              }
            },
              'Git Console',
              h('span', { className: 'console-tab-hint' }, 'non-interactive')
            )
          ),
          h('div', { className: 'console-substrip-actions' },
            state.consoleTab === 'activity'
              ? [
                  h('div', { className: 'console-filter-group' },
                    h('button', {
                      type: 'button',
                      className: `console-filter-btn ${state.consoleFilter === 'all' ? 'active' : ''}`,
                      onClick: () => { state.consoleFilter = 'all'; render(); }
                    }, `All (${state.logEntries.length})`),
                    h('button', {
                      type: 'button',
                      className: `console-filter-btn ${state.consoleFilter === 'errors' ? 'active' : ''}${errorCount > 0 ? ' has-err' : ''}`,
                      onClick: () => { state.consoleFilter = 'errors'; render(); }
                    }, `Errors (${errorCount})`)
                  ),
                  h('button', {
                    type: 'button',
                    className: 'btn xs',
                    title: 'Append a realistic pre-commit hook failure (exit 1)',
                    onClick: simulateHookFailure
                  }, icon('alert', 12), 'Simulate hook error'),
                  h('button', {
                    type: 'button',
                    className: 'btn xs',
                    onClick: () => {
                      state.logEntries = [];
                      state.hasUnreadLogError = false;
                      render();
                    }
                  }, 'Clear')
                ]
              : [
                  h('span', { className: 'console-runtime-badge mono' }, sandbox ? 'isomorphic-git · local' : 'git --no-pager'),
                  !sandbox
                    ? h('button', {
                        type: 'button',
                        className: 'btn xs',
                        onClick: openInConsole
                      }, icon('popout', 12), 'Open native terminal')
                    : null,
                  h('button', {
                    type: 'button',
                    className: 'btn xs',
                    onClick: () => {
                      state.consoleOutput = [];
                      render();
                      focusConsoleInput();
                    }
                  }, 'Clear')
                ]
          )
        ),
        h('div', { className: 'console-window-body' },
          state.consoleTab === 'activity' ? activityBody : consoleBody
        )
      )
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // 8. Renderers — authoring workspace
  // ════════════════════════════════════════════════════════════════════
  function renderAuthoringWorkspace() {
    const active = state.explorerSelectedFile;
    const showLeft = state.layout !== 'preview';
    const showRight = state.layout !== 'editor';
    const content = authorContent[active] || authorContent['schema.dbml'];

    return h('div', { className: 'main' },
      h('div', { className: 'authoring-view' },
        h('div', { className: 'strip authoring-strip' },
          h('button', {
            className: 'btn mobile-only',
            title: 'Show sidebar',
            'aria-label': 'Show sidebar',
            onClick: () => { state.mobileSidebarOpen = true; render(); }
          }, icon('menu', 14)),
          h('div', { className: 'tab-scroll', role: 'tablist' },
            ...state.openTabs.map((path) => {
              const f = state.files.find((x) => x.path === path);
              const dirty = f ? getFileCounts(f).total > 0 : false;
              const g = fmtGlyph(path);
              return h('button', {
                className: `tab ${active === path ? 'active' : ''}`,
                role: 'tab',
                'aria-selected': active === path ? 'true' : 'false',
                onClick: () => { state.explorerSelectedFile = path; render(); }
              },
                h('span', { style: { color: g.color, display: 'inline-flex' } }, icon(g.icon, 13)),
                h('span', null, path),
                dirty ? h('span', { className: 'dirty-dot', title: 'Modified in working tree' }) : null
              );
            })
          ),
          h('button', {
            className: 'btn',
            title: 'Open Source Control → Local Changes',
            onClick: () => { state.railView = 'git'; state.gitView = 'changes'; render(); }
          }, icon('git', 13), 'Review Changes')
        ),
        h('div', { className: 'split-panes' },
          showLeft ? h('div', {
            className: `editor-pane ${!showRight ? 'only-pane' : ''}`,
            'data-scroll-key': 'editor-scroll'
          },
            h('div', {
              className: `editor-code ${state.prefs.lineNumbers ? '' : 'hide-ln'}`,
              style: { fontSize: `${state.prefs.fontSize}px` }
            },
              h('div', { className: 'code-inner' },
                ...content.lines.map((ln, i) =>
                  h('div', { className: `code-line ${ln.t === 'add' ? 'add' : ''}` },
                    h('span', { className: 'code-ln' }, i + 1),
                    h('span', { className: 'code-text' }, ln.c || ' ')
                  )
                )
              )
            )
          ) : null,
          showRight ? h('div', {
            className: `authoring-preview ${!showLeft ? 'only-pane' : ''}`,
            'data-scroll-key': 'author-preview'
          },
            renderVisualPreview(active, 'after')
          ) : null
        )
      )
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // 9. Renderers — sustainable rendered previews (pure viewer output, no fake AST diff overlays)
  // ════════════════════════════════════════════════════════════════════
  function renderErdVisual(mode) {
    const showBefore = mode === 'before';

    if (!showBefore && state.conflictMode) {
      const unresolvedCount = state.conflictBlocks.filter((b) => !isBlockResolved(b)).length;
      if (unresolvedCount > 0) {
        return h('div', { className: 'preview-conflict-error', role: 'alert' },
          h('div', { className: 'preview-conflict-error-head' },
            icon('alert', 15),
            `Cannot parse schema.dbml — ${unresolvedCount} unresolved conflict block${unresolvedCount === 1 ? '' : 's'}`
          ),
          h('div', null, 'Git conflict markers (<<<<<<< / ======= / >>>>>>>) are still present in the file. Resolve each block in Split or Write view to preview the merged diagram using the real DBML parser.')
        );
      }
    }

    const fieldRow = (name, type, flags = '') =>
      h('div', { className: 'erd-field' },
        h('span', { className: 'fname' }, name),
        h('span', { className: 'ftype' }, [type, flags].filter(Boolean).join(' · '))
      );

    const tableHead = (name, tint, right) =>
      h('div', {
        className: 'erd-head',
        style: { background: `color-mix(in srgb, ${tint} 16%, var(--bg-raised))` }
      },
        h('span', { className: 'left' }, name),
        h('span', { className: 'erd-table-tag' }, right)
      );

    const uChoice = !showBefore && state.conflictMode
      ? (state.conflictBlocks.find((b) => b.id === 'cb-users') || {}).choice
      : null;
    const aChoice = !showBefore && state.conflictMode
      ? (state.conflictBlocks.find((b) => b.id === 'cb-audit') || {}).choice
      : null;

    const userFields = showBefore
      ? [fieldRow('role', 'varchar', '')]
      : uChoice === 'theirs'
        ? [fieldRow('role_tier', 'varchar', ''), fieldRow('verified_at', 'timestamp', '')]
        : uChoice === 'both'
          ? [fieldRow('role_id', 'uuid', 'FK'), fieldRow('last_active_at', 'timestamp', ''), fieldRow('role_tier', 'varchar', ''), fieldRow('verified_at', 'timestamp', '')]
          : [fieldRow('role_id', 'uuid', 'FK'), fieldRow('last_active_at', 'timestamp', '')];

    const auditFields = aChoice === 'theirs'
      ? [fieldRow('performed_by', 'uuid', 'FK'), fieldRow('event_type', 'varchar', 'NN')]
      : aChoice === 'both'
        ? [fieldRow('actor_id', 'uuid', 'FK'), fieldRow('action', 'varchar', 'NN'), fieldRow('performed_by', 'uuid', 'FK'), fieldRow('event_type', 'varchar', 'NN')]
        : [fieldRow('actor_id', 'uuid', 'FK'), fieldRow('action', 'varchar', 'NN')];

    return h('div', { className: 'visual' },
      h('div', { className: 'visual-head' },
        h('div', { className: 'visual-title' }, 'DBML Entity-Relationship Diagram'),
        h('span', { className: 'visual-mode-chip' }, showBefore ? 'HEAD' : 'Working')
      ),
      h('div', { className: 'erd-grid' },
        h('div', { className: 'erd-card' },
          tableHead('users', 'var(--chart-1)', 'Table'),
          fieldRow('id', 'uuid', 'PK'),
          fieldRow('email', 'varchar', 'UQ'),
          ...userFields,
          fieldRow('created_at', 'timestamp', 'NN')
        ),
        h('div', { className: 'erd-card' },
          tableHead('sessions', 'var(--chart-2)', 'Table'),
          fieldRow('id', 'uuid', 'PK'),
          fieldRow('user_id', 'uuid', 'FK'),
          fieldRow('expires_at', 'timestamp', 'NN')
        ),
        !showBefore
          ? h('div', { className: 'erd-card wide' },
              tableHead(
                'audit_logs',
                'var(--chart-4)',
                aChoice === 'theirs' ? 'ref: performed_by > users.id' : 'ref: actor_id > users.id'
              ),
              h('div', { className: 'erd-fields' },
                fieldRow('id', 'uuid', 'PK'),
                ...auditFields,
                fieldRow('occurred_at', 'timestamp', 'NN')
              )
            )
          : null
      ),
      h('div', { className: 'visual-note' },
        showBefore
          ? 'Rendered directly from git show HEAD:schema.dbml via Spectre’s existing DBML viewer.'
          : 'Rendered directly from the working buffer via Spectre’s existing DBML viewer — no custom diff overlay.'
      )
    );
  }

  function renderMermaidVisual(mode) {
    const showNew = mode !== 'before';
    const gitEdgeColor = 'var(--chart-2)';

    const node = (x, y, w, hgt, label, opts = {}) => {
      const fill = opts.fill || 'var(--bg-raised)';
      const stroke = opts.stroke || 'var(--border-strong)';
      return svgEl('g', null,
        svgEl('rect', { x, y, width: w, height: hgt, rx: 8, fill, stroke, 'stroke-width': 1.6 }),
        svgEl('text', {
          x: x + w / 2,
          y: y + hgt / 2 + 4,
          'text-anchor': 'middle',
          ...(opts.cls ? { class: opts.cls } : {})
        }, label)
      );
    };

    const edge = (d, opts = {}) =>
      svgEl('path', {
        d,
        fill: 'none',
        stroke: opts.stroke || 'var(--text-3)',
        'stroke-width': opts.width || 1.6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'marker-end': `url(#${opts.marker || 'arrow-neutral'})`
      });

    const defs = svgEl('defs', null,
      ...[
        ['arrow-neutral', 'var(--text-3)'],
        ['arrow-git', gitEdgeColor]
      ].map(([id, color]) =>
        svgEl('marker', {
          id, viewBox: '0 0 10 10', refX: '8.5', refY: '5',
          markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse'
        }, svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: color }))
      )
    );

    const svg = svgEl('svg', {
      class: 'mmd-svg',
      viewBox: '0 0 620 268',
      role: 'img',
      'aria-label': 'Mermaid flowchart preview of the Spectre Git architecture'
    },
      defs,
      edge('M156 38 H216', { marker: 'arrow-neutral' }),
      node(24, 18, 132, 40, 'Quiet Rails'),
      node(216, 18, 156, 40, 'projectManager'),
      edge('M294 58 V88 H108 V116', { marker: 'arrow-neutral' }),
      showNew ? edge('M294 58 V88 H374 V116', { stroke: gitEdgeColor, marker: 'arrow-git' }) : null,
      node(30, 116, 156, 42, 'StorageProvider', {
        fill: 'color-mix(in srgb, var(--chart-1) 9%, var(--bg-raised))',
        stroke: 'var(--chart-1)'
      }),
      showNew ? node(314, 116, 120, 42, 'GitProvider', {
        fill: 'color-mix(in srgb, var(--chart-2) 10%, var(--bg-raised))',
        stroke: gitEdgeColor
      }) : null,
      showNew ? edge('M374 158 V182 H230 V206', { stroke: gitEdgeColor, marker: 'arrow-git', width: 1.5 }) : null,
      showNew ? edge('M374 158 V182 H374 V206', { stroke: gitEdgeColor, marker: 'arrow-git', width: 1.5 }) : null,
      showNew ? edge('M374 158 V182 H520 V206', { stroke: gitEdgeColor, marker: 'arrow-git', width: 1.5 }) : null,
      showNew ? node(168, 206, 124, 34, 'Tauri · git CLI', { fill: 'var(--bg-raised)', stroke: 'var(--border-strong)', cls: 'sub' }) : null,
      showNew ? node(312, 206, 124, 34, 'VSIX · git CLI', { fill: 'var(--bg-raised)', stroke: 'var(--border-strong)', cls: 'sub' }) : null,
      showNew ? node(452, 206, 136, 34, 'Web · iso-git', { fill: 'var(--bg-raised)', stroke: 'var(--border-strong)', cls: 'sub' }) : null
    );

    return h('div', { className: 'visual' },
      h('div', { className: 'visual-head' },
        h('div', { className: 'visual-title' }, 'Mermaid Flowchart Preview'),
        h('span', { className: 'visual-mode-chip' }, showNew ? 'Working' : 'HEAD')
      ),
      h('div', { className: 'diagram-box' }, svg)
    );
  }

  function renderMarkdownVisual(mode) {
    if (mode === 'before') {
      return h('div', { className: 'visual' },
        h('div', { className: 'visual-head' },
          h('div', { className: 'visual-title' }, 'Rendered Markdown Preview')
        ),
        h('div', { className: 'empty-state' },
          h('div', { className: 'empty-title' }, 'No HEAD version'),
          'README.md is untracked — this is a new file with no previous revision.'
        )
      );
    }
    return h('div', { className: 'visual' },
      h('div', { className: 'visual-head' },
        h('div', { className: 'visual-title' }, 'Rendered Markdown Preview'),
        h('span', { className: 'visual-mode-chip' }, 'Working')
      ),
      h('div', { className: 'md-card' },
        h('div', { className: 'md-callout' },
          h('div', { className: 'md-callout-label' }, 'Note'),
          'Spectre Git pairs lossless code diffs with pure HEAD vs Working rendered previews.'
        ),
        h('table', { className: 'md-table' },
          h('thead', null,
            h('tr', null,
              h('th', null, 'Target'),
              h('th', null, 'Engine'),
              h('th', null, 'Remote push / pull')
            )
          ),
          h('tbody', null,
            ...[
              ['Tauri Desktop', 'Rust + git CLI', 'Yes'],
              ['VS Code VSIX', 'Node + git CLI', 'Yes'],
              ['Static Web', 'isomorphic-git', 'Local only']
            ].map(([a, b, c]) =>
              h('tr', null,
                h('td', null, a),
                h('td', { style: { fontFamily: 'var(--font-mono)', fontSize: '11px' } }, b),
                h('td', null, c)
              )
            )
          )
        )
      )
    );
  }

  function renderApiVisual() {
    const endpoints = [
      ['GET', '/notes', 'List notes'],
      ['POST', '/notes', 'Create note'],
      ['GET', '/notes/{id}', 'Get note by id'],
      ['DELETE', '/notes/{id}', 'Archive note']
    ];
    return h('div', { className: 'visual' },
      h('div', { className: 'visual-head' },
        h('div', { className: 'visual-title' }, 'OpenAPI Preview'),
        h('span', { className: 'visual-mode-chip' }, 'api.yaml')
      ),
      h('div', { className: 'api-list' },
        ...endpoints.map(([m, p, s]) =>
          h('div', { className: 'api-card' },
            h('span', { className: `method ${m === 'POST' ? 'post' : m === 'DELETE' ? 'delete' : ''}` }, m),
            h('span', { className: 'api-path' }, p),
            h('span', { className: 'api-summary' }, s)
          )
        )
      )
    );
  }

  function renderSnapshotVisual(filePath, commit) {
    const snap = CODE_SNAPSHOTS[filePath];
    const lines = snap || [
      `// ${filePath}`,
      commit ? `// snapshot at ${commit.sha} — ${commit.msg}` : '// preview'
    ];
    return h('div', { className: 'visual' },
      h('div', { className: 'visual-head' },
        h('div', { className: 'visual-title' }, 'Time-Travel Snapshot'),
        commit ? h('span', { className: 'visual-mode-chip' }, commit.sha) : null
      ),
      h('div', { className: 'snap-card' },
        h('div', { className: 'snap-head' }, commit ? `${filePath} @ ${commit.sha}` : filePath),
        h('div', { className: 'snap-lines' },
          ...lines.map((c) => h('div', { className: 'snap-line' }, c || ' '))
        )
      )
    );
  }

  function renderVisualPreview(filePath, mode, commit = null) {
    if (!filePath) return null;
    const renderOne = (m) => {
      if (filePath.endsWith('.mmd') || filePath.endsWith('.mermaid')) return renderMermaidVisual(m);
      if (filePath.endsWith('.md')) return renderMarkdownVisual(m);
      if (filePath.endsWith('.dbml')) return renderErdVisual(m);
      if (filePath.endsWith('.yaml') || filePath.endsWith('.yml') || filePath.endsWith('.json')) return renderApiVisual();
      return renderSnapshotVisual(filePath, commit);
    };
    if (mode === 'side') {
      return h('div', { className: 'preview-sbs' },
        h('div', { className: 'preview-sbs-pane' },
          h('div', { className: 'preview-sbs-head' }, 'HEAD (Before)', h('span', { className: 'mono' }, filePath)),
          h('div', { className: 'preview-sbs-body' }, renderOne('before'))
        ),
        h('div', { className: 'preview-sbs-pane' },
          h('div', { className: 'preview-sbs-head' }, 'Working Tree (After)', h('span', { className: 'mono' }, filePath)),
          h('div', { className: 'preview-sbs-body' }, renderOne('after'))
        )
      );
    }
    return renderOne(mode);
  }

  // ════════════════════════════════════════════════════════════════════
  // 10. Rebase modal
  // ════════════════════════════════════════════════════════════════════
  function renderAccountsModal() {
    const accs = state.accounts;
    const selIdx = Math.max(0, Math.min(state.selectedAccountIdx, accs.length - 1));
    const acc = accs[selIdx];

    const side = h('aside', { className: 'accounts-side' },
      h('div', { className: 'accounts-side-title' }, 'Accounts'),
      h('div', { className: 'accounts-list', 'data-scroll-key': 'accounts-list' },
        ...accs.map((a, idx) =>
          h('button', {
            className: `account-row ${idx === selIdx && !state.addingAccount ? 'active' : ''}`,
            onClick: () => selectAccountRow(idx)
          },
            h('span', { className: 'account-avatar', style: { background: a.color } },
              a.username.slice(0, 1),
              h('span', { className: `account-dot ${a.status === 'online' ? '' : 'offline'}` })
            ),
            h('span', { className: 'account-row-text' },
              h('span', { className: 'account-row-server' }, a.server),
              h('span', { className: 'account-row-name', title: a.username }, a.username)
            )
          )
        )
      ),
      h('div', { className: 'accounts-side-foot' },
        h('button', {
          className: 'icon-btn-plain',
          title: 'Add account',
          'aria-label': 'Add account',
          onClick: () => {
            state.addingAccount = true;
            state.tokenEditing = false;
            state.newAccount = { server: 'GitHub', username: '', token: '' };
            render();
          }
        }, '+'),
        h('button', {
          className: 'icon-btn-plain',
          title: accs.length <= 1 ? 'Keep at least one account' : 'Remove selected account',
          'aria-label': 'Remove selected account',
          disabled: accs.length <= 1,
          onClick: removeSelectedAccount
        }, '−')
      )
    );

    let detail;
    if (state.addingAccount) {
      detail = renderAddAccountForm();
    } else if (acc) {
      const host = acc.host || serverHost(acc.server);
      const tabBtn = (id, label) =>
        h('button', {
          className: `account-tab ${state.accountsTab === id ? 'active' : ''}`,
          role: 'tab',
          'aria-selected': state.accountsTab === id ? 'true' : 'false',
          onClick: () => { state.accountsTab = id; state.tokenEditing = false; state.tokenDraft = ''; render(); }
        }, label);

      detail = h('section', { className: 'accounts-detail' },
        h('div', { className: 'account-hero' },
          h('span', { className: 'account-avatar lg', style: { background: acc.color } }, acc.username.slice(0, 1)),
          h('div', { className: 'account-hero-text' },
            h('span', { className: 'account-hero-name' }, acc.username),
            h('button', {
              className: 'account-hero-link',
              onClick: () => showToast(`https://${host}/${acc.username} (demo link)`, 'info')
            }, `https://${host}/${acc.username}`)
          )
        ),
        h('div', { className: 'account-tabs', role: 'tablist', 'aria-label': 'Account details' },
          tabBtn('account', 'Account'),
          tabBtn('repos', 'Repositories')
        ),
        state.accountsTab === 'repos'
          ? h('div', { className: 'account-pane' },
              h('div', { className: 'account-repos' },
                ...acc.repos.map((repo) =>
                  h('div', { className: 'account-repo-row' },
                    icon(repo.visibility === 'Private' ? 'lock' : 'cloud', 13),
                    h('span', { className: 'account-repo-name' }, repo.name),
                    h('span', { className: 'account-repo-meta' }, `${repo.visibility} · ${repo.access}`)
                  )
                )
              ),
              h('div', { className: 'account-hint' },
                `Repositories ${acc.username} can access with this ${acc.authType.toLowerCase()}. Push / pull availability follows the access level.`
              )
            )
          : h('div', { className: 'account-pane' },
              h('dl', { className: 'account-fields' },
                h('dt', null, 'Server Type'),
                h('dd', null, icon('git', 13), acc.server),
                h('dt', null, 'Authentication Type'),
                h('dd', null, acc.authType),
                h('dt', null, 'Username'),
                h('dd', null, acc.username),
                h('dt', null, 'Status'),
                h('dd', null,
                  h('span', { className: `status-pill ${acc.status === 'online' ? '' : 'offline'}` },
                    h('span', { className: 'dot' }),
                    acc.status === 'online' ? 'Online' : 'Offline — token needs updating'
                  )
                )
              ),
              h('div', { className: 'account-actions' },
                state.tokenEditing
                  ? h('div', { className: 'token-form' },
                      h('input', {
                        id: 'account-token-input',
                        type: 'password',
                        placeholder: 'Paste a new personal access token…',
                        value: state.tokenDraft,
                        autocomplete: 'off',
                        'aria-label': 'New personal access token',
                        onInput: (e) => { state.tokenDraft = e.target.value; }
                      }),
                      h('button', { className: 'btn xs primary', onClick: () => saveAccountToken(acc) }, 'Save token'),
                      h('button', {
                        className: 'btn xs',
                        onClick: () => { state.tokenEditing = false; state.tokenDraft = ''; render(); }
                      }, 'Cancel')
                    )
                  : h('button', {
                      className: 'btn xs',
                      style: { alignSelf: 'flex-start' },
                      onClick: () => { state.tokenEditing = true; state.tokenDraft = ''; render(); }
                    }, 'Update token…'),
                h('label', { className: 'check-label' },
                  h('input', {
                    id: 'account-notifications',
                    type: 'checkbox',
                    checked: acc.notifications,
                    onChange: (e) => { acc.notifications = e.target.checked; render(); }
                  }),
                  'Enable Notifications'
                ),
                h('div', { className: 'account-hint' },
                  'Prototype only. Production must keep tokens in the OS keychain (Tauri) or VS Code SecretStorage — never localStorage or IndexedDB.'
                )
              )
            )
      );
    }

    return h('div', { className: 'modal-overlay', onClick: closeAccounts },
      h('div', {
        className: 'modal accounts-modal',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Accounts',
        onClick: (e) => e.stopPropagation()
      },
        h('div', { className: 'modal-head' },
          h('div', { className: 'modal-title' }, icon('user', 16), 'Accounts'),
          h('button', {
            className: 'icon-btn-plain',
            title: 'Close',
            'aria-label': 'Close accounts',
            onClick: closeAccounts
          }, icon('x', 16))
        ),
        h('div', { className: 'accounts-body' }, side, detail),
        h('div', { className: 'accounts-foot' },
          h('button', { className: 'btn', onClick: closeAccounts }, 'Close')
        )
      )
    );
  }

  function renderAddAccountForm() {
    const f = state.newAccount;
    return h('section', { className: 'accounts-detail' },
      h('div', { className: 'modal-title', style: { padding: '14px 18px 0', fontSize: '12.5px' } }, 'Add account'),
      h('div', { className: 'add-account-form' },
        h('label', null, 'Server type',
          h('select', {
            value: f.server,
            onChange: (e) => { f.server = e.target.value; render(); }
          },
            ...['GitHub', 'GitLab', 'Bitbucket'].map((s) =>
              h('option', { value: s, selected: f.server === s }, s)
            )
          )
        ),
        h('label', null, 'Username',
          h('input', {
            id: 'new-account-username',
            type: 'text',
            placeholder: 'e.g. a-chhiong',
            value: f.username,
            autocomplete: 'off',
            onInput: (e) => { f.username = e.target.value; }
          })
        ),
        h('label', null, 'Access token',
          h('input', {
            id: 'new-account-token',
            type: 'password',
            placeholder: 'Personal access token (leave empty to add offline)',
            value: f.token,
            autocomplete: 'off',
            onInput: (e) => { f.token = e.target.value; }
          })
        ),
        h('div', { className: 'account-hint' },
          'Prototype only: tokens are not persisted. Production should use GitHub OAuth device flow or a PAT stored in the OS keychain / SecretStorage.'
        ),
        h('div', { className: 'add-account-actions' },
          h('button', { className: 'btn', onClick: () => { state.addingAccount = false; render(); } }, 'Cancel'),
          h('button', { className: 'btn primary', onClick: addAccount }, 'Add account')
        )
      )
    );
  }

  // ── Shared Git dialog primitives ───────────────────────────────────
  function gitDialogShell({ type, iconName, title, subtitle, onSubmit, submitLabel, submitDisabled = false, submitTitle = null, children, footerLeft = null }) {
    const titleId = `git-dialog-title-${type}`;
    return h('div', { className: 'modal-overlay', onClick: closeGitDialog },
      h('div', {
        className: `modal git-dialog ${type}-dialog`,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        onClick: (e) => e.stopPropagation()
      },
        h('div', { className: 'git-dialog-head' },
          h('div', { className: 'git-dialog-badge', 'aria-hidden': 'true' }, icon(iconName, 18)),
          h('div', { className: 'git-dialog-heading' },
            h('h1', { id: titleId, className: 'git-dialog-title' }, title),
            h('p', { className: 'git-dialog-sub' }, subtitle)
          ),
          h('button', {
            type: 'button',
            className: 'icon-btn-plain',
            title: 'Close',
            'aria-label': `Close ${title} dialog`,
            onClick: closeGitDialog
          }, icon('x', 16))
        ),
        h('form', {
          className: 'git-dialog-form',
          onSubmit: (e) => { e.preventDefault(); onSubmit(); }
        },
          h('div', { className: 'git-dialog-body' }, ...children),
          h('div', { className: 'git-dialog-foot' },
            h('div', { className: 'git-dialog-foot-info' }, footerLeft || null),
            h('div', { className: 'git-dialog-actions' },
              h('button', { type: 'button', className: 'btn', onClick: closeGitDialog }, 'Cancel'),
              h('button', {
                type: 'submit',
                className: 'btn primary',
                disabled: Boolean(submitDisabled),
                title: submitTitle || undefined
              }, submitLabel)
            )
          )
        )
      )
    );
  }

  function dialogSelect({ id, label, value, options, onChange, iconName, hint, disabled = false }) {
    return h('div', { className: 'form-row' },
      h('label', { className: 'form-label', for: id }, label),
      h('div', { className: 'form-field' },
        h('div', { className: `select-wrap ${disabled ? 'is-disabled' : ''}` },
          iconName ? h('span', { className: 'select-icon' }, icon(iconName, 13)) : null,
          h('select', {
            id,
            className: 'form-select',
            disabled,
            onChange: (e) => onChange(e.target.value, e)
          },
            ...options.map((o) =>
              h('option', { value: o.value, selected: String(o.value) === String(value) }, o.label)
            )
          )
        ),
        hint ? h('span', { className: 'form-hint' }, hint) : null
      )
    );
  }

  function dialogCheck({ id, checked, label, onChange, hint, disabled = false, tone = null }) {
    const hintId = hint ? `${id}-hint` : null;
    return h('div', { className: `form-check${tone ? ` tone-${tone}` : ''}` },
      h('div', { className: 'form-check-line' },
        h('input', {
          id,
          type: 'checkbox',
          checked,
          disabled,
          'aria-describedby': hintId,
          onChange: (e) => onChange(e.target.checked)
        }),
        h('label', { for: id, className: 'form-check-label' }, label)
      ),
      hint ? h('div', { id: hintId, className: 'form-check-hint' }, hint) : null
    );
  }

  function dialogCallout(text, tone = 'info') {
    return h('div', { className: `dialog-callout ${tone}`, role: tone === 'danger' ? 'alert' : undefined },
      icon(tone === 'info' ? 'sparkle' : 'alert', 13),
      h('span', null, text)
    );
  }

  function dialogCmdPreview(text) {
    return h('span', { className: 'dialog-cmd-preview', title: 'Underlying Git command' },
      icon('terminal', 12),
      h('code', null, text)
    );
  }

  // ── Fetch dialog ───────────────────────────────────────────────────
  function renderFetchDialog() {
    const d = state.fetchDraft;
    if (!d) return null;
    const remoteOptions = state.remotes.map((r) => ({ value: r.name, label: `${r.name} (${r.host})` }));
    const remote = state.remotes.find((r) => r.name === d.remote) || state.remotes[0];
    const cmd = d.all ? 'git fetch --all --prune' : `git fetch ${d.remote} --prune`;
    const children = [
      dialogSelect({
        id: 'fetch-remote',
        label: 'Remote',
        iconName: 'cloud',
        value: d.remote,
        disabled: d.all,
        options: remoteOptions,
        hint: d.all ? 'Fetching every configured remote.' : `Fetches branches and tags from ${remote.host}:${remote.repo}`,
        onChange: (val) => { d.remote = val; render(); }
      }),
      h('div', { className: 'dialog-checks' },
        dialogCheck({
          id: 'fetch-all',
          checked: d.all,
          label: 'Fetch all remotes',
          hint: 'Runs git fetch --all --prune',
          onChange: (val) => { d.all = val; render(); }
        })
      )
    ];
    return gitDialogShell({
      type: 'fetch',
      iconName: 'fetch',
      title: 'Fetch',
      subtitle: 'Fetch latest changes from remote repository',
      onSubmit: submitFetch,
      submitLabel: 'Fetch',
      footerLeft: dialogCmdPreview(cmd),
      children
    });
  }

  // ── Pull dialog ────────────────────────────────────────────────────
  function renderPullDialog() {
    const d = state.pullDraft;
    if (!d) return null;
    const ab = aheadBehind();
    const { totalChanged } = getDirtySummary();
    const rbs = remoteRefNames();
    const remoteOptions = state.remotes.map((r) => ({ value: r.name, label: r.name }));
    if (!rbs.includes(d.remoteBranch) && rbs[0]) d.remoteBranch = rbs[0];
    const branchOptions = rbs.map((rb) => ({
      value: rb,
      label: rb === `origin/${state.currentBranch}` ? `${rb} (upstream)` : rb
    }));
    const remoteBranchName = d.remoteBranch.replace(/^[^/]+\//, '');
    const srcRemote = d.remoteBranch.startsWith(`${d.remote}/`) ? d.remote : (d.remoteBranch.split('/')[0] || d.remote);
    const cmd = `git pull ${d.rebase ? '--rebase' : '--no-rebase'} ${srcRemote} ${remoteBranchName}`;
    const summary = ab.behind > 0
      ? `Brings ${ab.behind} commit${ab.behind === 1 ? '' : 's'} from ${d.remoteBranch} into ${state.currentBranch}${d.rebase ? ' (rebase)' : ' (merge)'}`
      : `Already up to date with ${d.remoteBranch}`;
    const children = [
      dialogSelect({
        id: 'pull-remote',
        label: 'Remote',
        iconName: 'cloud',
        value: d.remote,
        options: remoteOptions,
        onChange: (val) => {
          d.remote = val;
          d.remoteBranch = rbs.find((rb) => rb.startsWith(`${val}/`)) || rbs[0];
          render();
        }
      }),
      dialogSelect({
        id: 'pull-branch',
        label: 'Branch',
        iconName: 'branch',
        value: d.remoteBranch,
        options: branchOptions,
        onChange: (val) => { d.remoteBranch = val; render(); }
      }),
      h('div', { className: 'form-row' },
        h('span', { className: 'form-label' }, 'Into'),
        h('div', { className: 'form-field' },
          h('div', { className: 'field-static' },
            icon('branch', 13),
            h('span', null, state.currentBranch),
            h('span', { className: 'field-static-meta' }, 'checked out')
          ),
          h('span', { className: 'form-hint' }, summary)
        )
      ),
      h('div', { className: 'dialog-checks' },
        dialogCheck({
          id: 'pull-rebase',
          checked: d.rebase,
          label: 'Rebase instead of merge',
          hint: ab.ahead > 0
            ? `Replays ${ab.ahead} local commit${ab.ahead === 1 ? '' : 's'} on top of ${d.remoteBranch}`
            : 'Replays local commits on top of the pulled branch (no-op when fast-forwarding)',
          onChange: (val) => { d.rebase = val; render(); }
        }),
        dialogCheck({
          id: 'pull-stash',
          checked: d.stash,
          label: 'Stash and reapply local changes',
          hint: totalChanged > 0
            ? `${totalChanged} changed file${totalChanged === 1 ? '' : 's'} will be stashed (including untracked) and reapplied`
            : 'No local changes to stash',
          disabled: totalChanged === 0,
          onChange: (val) => { d.stash = val; render(); }
        })
      )
    ];
    if (totalChanged > 0 && !d.stash) {
      children.push(dialogCallout(`You have ${totalChanged} uncommitted file${totalChanged === 1 ? '' : 's'}. Pull can fail if incoming changes overlap — consider stashing and reapplying.`, 'warn'));
    } else if (totalChanged > 0 && d.stash) {
      children.push(dialogCallout(`${totalChanged} changed file${totalChanged === 1 ? '' : 's'} will be stashed before the pull and reapplied afterwards.`, 'info'));
    }
    if (d.error) children.push(dialogCallout(d.error, 'danger'));
    return gitDialogShell({
      type: 'pull',
      iconName: 'pull',
      title: 'Pull',
      subtitle: 'Pull remote branches and merge them into your local branch',
      onSubmit: submitPull,
      submitLabel: 'Pull',
      footerLeft: dialogCmdPreview(cmd),
      children
    });
  }

  // ── Push dialog ────────────────────────────────────────────────────
  function pushTargetOptions(branch) {
    const opts = [{ value: 'default', label: `default (origin/${branch})` }];
    for (const rb of remoteRefNames()) {
      if (rb !== `origin/${branch}`) opts.push({ value: rb, label: rb });
    }
    return opts;
  }

  function renderPushDialog() {
    const d = state.pushDraft;
    if (!d) return null;
    const ab = aheadBehind(d.branch);
    const targetBranch = d.target === 'default' ? d.branch : d.target.replace(/^[^/]+\//, '');
    const sameTarget = targetBranch === d.branch;
    const unpushed = unpushedTags();
    const hasWork = ab.ahead > 0 || (d.pushTags && unpushed.length > 0) || ab.diverged || d.forcePush;
    const branchOptions = state.branches.map((b) => {
      const x = aheadBehind(b);
      const suffix = x.diverged ? ' · diverged' : x.ahead > 0 ? ` · ↑${x.ahead}` : x.behind > 0 ? ` · ↓${x.behind}` : '';
      return { value: b, label: `${b}${suffix}` };
    });
    const tagHint = state.tags.length === 0
      ? 'No tags in this repository'
      : unpushed.length > 0
        ? `${unpushed.length} new tag${unpushed.length === 1 ? '' : 's'} will be pushed (${unpushed.map((t) => t.label).join(', ')})`
        : `All ${state.tags.length} tag${state.tags.length === 1 ? '' : 's'} are already on origin`;
    const cmd = `git push${d.forcePush ? ' --force-with-lease' : ''} origin ${sameTarget ? d.branch : `${d.branch}:${targetBranch}`}`;
    const statusBits = [];
    if (ab.diverged) statusBits.push('diverged — force push required');
    if (ab.ahead > 0) statusBits.push(`↑${ab.ahead} commit${ab.ahead === 1 ? '' : 's'} ahead of origin/${d.branch}`);
    if (ab.behind > 0) statusBits.push(`↓${ab.behind} behind`);
    if (statusBits.length === 0) statusBits.push('Everything up-to-date');
    const children = [
      dialogSelect({
        id: 'push-branch',
        label: 'Branch',
        iconName: 'branch',
        value: d.branch,
        options: branchOptions,
        onChange: (val) => {
          d.branch = val;
          d.target = 'default';
          d.forcePush = false;
          d.error = null;
          render();
        }
      }),
      dialogSelect({
        id: 'push-target',
        label: 'To',
        iconName: 'branch',
        value: d.target,
        options: pushTargetOptions(d.branch),
        onChange: (val) => { d.target = val; d.error = null; render(); }
      }),
      h('div', { className: 'dialog-checks' },
        dialogCheck({
          id: 'push-all-tags',
          checked: d.pushTags,
          label: 'Push all tags',
          hint: tagHint,
          onChange: (val) => { d.pushTags = val; d.error = null; render(); }
        }),
        dialogCheck({
          id: 'push-force',
          checked: d.forcePush,
          label: 'Force push',
          hint: `Uses --force-with-lease — rewrites origin/${targetBranch} if it moved`,
          tone: d.forcePush ? 'danger' : null,
          onChange: (val) => { d.forcePush = val; d.error = null; render(); }
        })
      ),
      h('div', { className: 'dialog-status-line' },
        h('span', { className: `push-status${ab.diverged ? ' diverged' : ab.ahead > 0 ? ' ahead' : ''}` }, statusBits.join(' · '))
      )
    ];
    if (d.error) {
      children.push(dialogCallout(d.error, 'danger'));
    } else if (ab.diverged && d.forcePush) {
      children.push(dialogCallout(`Force push will replace origin/${targetBranch} with your rewritten ${d.branch}. --force-with-lease refuses if someone else pushed meanwhile.`, 'warn'));
    } else if (ab.diverged) {
      children.push(dialogCallout(`origin/${targetBranch} has diverged from ${d.branch} (history was rewritten). Normal push will be rejected — enable Force push to use --force-with-lease.`, 'warn'));
    }
    return gitDialogShell({
      type: 'push',
      iconName: 'push',
      title: 'Push',
      subtitle: 'Push your local changes to remote repository',
      onSubmit: submitPush,
      submitLabel: d.forcePush ? 'Force Push' : 'Push',
      submitDisabled: !hasWork,
      submitTitle: !hasWork ? 'Nothing to push — enable Push all tags or Force push' : null,
      footerLeft: dialogCmdPreview(cmd),
      children
    });
  }

  // ── Save stash dialog ──────────────────────────────────────────────
  function renderStashDialog() {
    const d = state.stashDraft;
    if (!d) return null;
    const { totalChanged } = getDirtySummary();
    const files = stashableFiles(d.includeUntracked);
    const remaining = state.files
      .filter((f) => getFileCounts(f).total > 0 && !files.some((x) => x.path === f.path))
      .map((f) => f.path);
    const msg = String(d.message || '').trim();
    const cmd = `git stash push${d.includeUntracked ? ' --include-untracked' : ''}${msg ? ` -m "${msg}"` : ''}`;
    const summary = files.length === 0
      ? 'No changed files match this option.'
      : `Stashes ${files.length} file${files.length === 1 ? '' : 's'}${remaining.length ? ` · leaves ${remaining.join(', ')} in the working tree` : ''}`;
    const children = [
      h('div', { className: 'form-row' },
        h('label', { className: 'form-label', for: 'stash-message' }, 'Message'),
        h('div', { className: 'form-field' },
          h('div', { className: 'select-wrap' },
            h('span', { className: 'select-icon' }, icon('stash', 13)),
            h('input', {
              id: 'stash-message',
              className: 'form-input has-icon',
              type: 'text',
              placeholder: 'Stash message (optional)',
              value: d.message,
              autocomplete: 'off',
              onInput: (e) => { d.message = e.target.value; d.error = null; render(); }
            })
          )
        )
      ),
      h('div', { className: 'dialog-checks' },
        dialogCheck({
          id: 'stash-include-untracked',
          checked: d.includeUntracked,
          label: 'Include untracked files',
          hint: 'By default stash ignores new files until you stage them',
          onChange: (val) => { d.includeUntracked = val; d.error = null; render(); }
        })
      ),
      h('div', { className: 'dialog-status-line' },
        h('span', { className: 'push-status' }, summary)
      )
    ];
    if (d.error) children.push(dialogCallout(d.error, 'danger'));
    return gitDialogShell({
      type: 'stash',
      iconName: 'stash',
      title: 'Save stash',
      subtitle: 'Save your local changes to a new stash',
      onSubmit: submitStash,
      submitLabel: 'Save Stash',
      footerLeft: dialogCmdPreview(cmd),
      children
    });
  }

  // ── New tag dialog ─────────────────────────────────────────────────
  function renderTagDialog() {
    const d = state.tagDraft;
    if (!d) return null;
    const head = headCommit();
    const recent = state.commits.slice(0, 5);
    if (head && !recent.some((c) => c.id === head.id)) recent.unshift(head);
    const targetOptions = recent.map((c) => {
      const refs = c.refs.length ? ` · ${c.refs.map((r) => r.label).join(', ')}` : '';
      const msg = c.msg.length > 44 ? `${c.msg.slice(0, 44)}…` : c.msg;
      return { value: c.id, label: `${c.sha} · ${msg}${refs}` };
    });
    const target = state.commits.find((c) => c.id === d.targetId) || head;
    const name = String(d.name || '').trim();
    const message = String(d.message || '').trim();
    const cmd = `git tag${message ? ' -a' : ''} ${name || '<name>'}${message ? ` -m "${message}"` : ''} ${target ? target.sha : 'HEAD'}`;
    const children = [
      h('div', { className: 'form-row' },
        h('label', { className: 'form-label', for: 'tag-name' }, 'Name'),
        h('div', { className: 'form-field' },
          h('div', { className: 'select-wrap' },
            h('span', { className: 'select-icon' }, icon('tag', 13)),
            h('input', {
              id: 'tag-name',
              className: 'form-input has-icon',
              type: 'text',
              placeholder: 'e.g. v0.2.2',
              value: d.name,
              autocomplete: 'off',
              autocapitalize: 'none',
              spellcheck: 'false',
              onInput: (e) => { d.name = e.target.value; d.error = null; render(); }
            })
          )
        )
      ),
      dialogSelect({
        id: 'tag-target',
        label: 'Target',
        iconName: 'commit',
        value: target ? target.id : d.targetId,
        options: targetOptions,
        onChange: (val) => { d.targetId = val; render(); }
      }),
      h('div', { className: 'form-row' },
        h('label', { className: 'form-label', for: 'tag-message' }, 'Message'),
        h('div', { className: 'form-field' },
          h('textarea', {
            id: 'tag-message',
            className: 'form-input form-textarea',
            rows: 2,
            placeholder: 'Annotation message (optional — creates an annotated tag)',
            value: d.message,
            onInput: (e) => { d.message = e.target.value; render(); }
          }),
          h('span', { className: 'form-hint' }, 'Leave empty for a lightweight tag. New tags stay local until you push them.')
        )
      )
    ];
    if (d.error) children.push(dialogCallout(d.error, 'danger'));
    return gitDialogShell({
      type: 'tag',
      iconName: 'tag',
      title: 'New tag',
      subtitle: 'Create a tag at a commit — push it from Push… → Push all tags',
      onSubmit: submitTag,
      submitLabel: 'Create Tag',
      footerLeft: dialogCmdPreview(cmd),
      children
    });
  }

  // ── Interactive rebase modal (deep-dive plan editor) ───────────────
  function renderRebaseModal() {
    const draft = state.rebaseDraft || (state.rebaseDraft = createRebaseDraft());
    const computed = computeRebaseResult(draft);
    const baseOptions = rebaseBaseOptions(draft.branch, draft.ontoKey).map((o) => ({
      value: o.key,
      label: `${o.label} (${o.commit.sha})`
    }));
    if (baseOptions.length > 0 && !baseOptions.some((o) => o.value === draft.ontoKey)) {
      draft.ontoKey = baseOptions[0].value;
      const rebuilt = createRebaseDraft(draft.branch, draft.ontoKey, draft);
      draft.rows = rebuilt.rows;
      draft.originalOrder = rebuilt.originalOrder;
      return renderRebaseModal();
    }
    const branchOptions = state.branches.map((b) => ({
      value: b,
      label: b === state.currentBranch ? `${b} (current)` : b
    }));
    const rows = draft.rows || [];
    const results = computed.results || [];
    const conflictStepIndex = results.length > 0 ? Math.min(1, results.length - 1) : 0;
    const conflictFileHint = (results[conflictStepIndex] && results[conflictStepIndex].files[0] && results[conflictStepIndex].files[0].path) || 'schema.dbml';
    const hasAutoCommits = rows.some((r) => /^(fixup|squash)!/.test(r.msg));
    const children = [
      h('div', { className: 'rebase-context' },
        dialogSelect({
          id: 'rebase-branch',
          label: 'Rebase',
          iconName: 'branch',
          value: draft.branch,
          options: branchOptions,
          onChange: (val) => {
            state.rebaseDraft = createRebaseDraft(val, null, draft);
            render();
          }
        }),
        dialogSelect({
          id: 'rebase-onto',
          label: 'Onto',
          iconName: 'commit',
          value: draft.ontoKey,
          options: baseOptions,
          onChange: (val) => {
            state.rebaseDraft = createRebaseDraft(draft.branch, val, draft);
            render();
          }
        })
      ),
      h('div', { className: 'rebase-summary-line' },
        computed.empty
          ? h('span', { className: 'muted' },
              computed.baseOpt
                ? `No commits to replay — ${draft.branch} is already based on ${computed.baseLabel}.`
                : 'Choose another branch or base to replay commits.'
            )
          : [
              h('span', null, `${rows.length} commit${rows.length === 1 ? '' : 's'} on `),
              h('code', null, draft.branch),
              h('span', null, ' not in '),
              h('code', null, computed.baseLabel),
              h('span', null, ' will be replayed, oldest first.')
            ]
      ),
      h('div', { className: 'rebase-options' },
        dialogCheck({
          id: 'rebase-autosquash',
          checked: draft.autosquash,
          label: 'Autosquash',
          hint: hasAutoCommits ? 'Auto-orders fixup!/squash! commits (--autosquash)' : 'No fixup!/squash! commits in this range yet — flag is still logged',
          onChange: (val) => { draft.autosquash = val; render(); }
        }),
        dialogCheck({
          id: 'rebase-conflict-demo',
          checked: draft.simulateConflict,
          label: 'Simulate conflict (demo)',
          hint: results.length > 0 ? `Pause the replay with a conflict in ${conflictFileHint}` : 'Pause the replay with a conflict after starting',
          tone: draft.simulateConflict ? 'warn' : null,
          onChange: (val) => { draft.simulateConflict = val; render(); }
        })
      ),
      rows.length === 0
        ? h('div', { className: 'rebase-empty' },
            icon('rebase', 18),
            h('div', null,
              h('div', { className: 'rebase-empty-title' }, 'Nothing to replay'),
              h('div', { className: 'rebase-empty-sub' },
                computed.baseOpt
                  ? `${draft.branch} is already based on ${computed.baseLabel}. Pick another branch or base — or use Pull → Rebase instead of merge to update from a remote.`
                  : 'Pick another branch or base to rebase onto.'
              )
            )
          )
        : h('div', { className: 'rebase-list' },
            h('div', { className: 'rebase-list-head' },
              h('span', { className: 'rebase-list-title' }, `Commits to replay (${rows.length})`),
              h('span', { className: 'rebase-order-hint' }, 'Oldest first · squash/fixup folds into the row above')
            ),
            h('div', { className: 'rebase-rows' },
              ...rows.map((row, idx) => {
                const actionDef = REBASE_ACTIONS.find(([a]) => a === row.action) || REBASE_ACTIONS[0];
                const rewordError = draft.attempted && row.action === 'reword' && !String(row.reword || '').trim();
                const note = row.action === 'drop'
                  ? 'Removed from the replayed history'
                  : row.action === 'squash'
                    ? 'Folds into the commit above — messages are combined'
                    : row.action === 'fixup'
                      ? 'Folds into the commit above — this message is discarded'
                      : actionDef[2];
                return h('div', { className: `rebase-row-wrap action-${row.action}` },
                  h('div', { className: `rebase-row${row.action === 'drop' ? ' is-dropped' : ''}${rewordError ? ' has-error' : ''}` },
                    h('span', { className: 'rebase-index', title: 'Replay order' }, String(idx + 1)),
                    h('select', {
                      id: `rebase-action-${row.id}`,
                      className: `rebase-action-select action-${row.action}`,
                      value: row.action,
                      'aria-label': `Action for ${row.sha}: ${row.msg}`,
                      onChange: (e) => {
                        row.action = e.target.value;
                        if (row.action === 'reword' && !row.reword) row.reword = row.msg;
                        render();
                      }
                    },
                      ...REBASE_ACTIONS.map(([op, label]) =>
                        h('option', { value: op, selected: row.action === op }, label)
                      )
                    ),
                    h('span', { className: 'rebase-sha', title: row.id }, row.sha),
                    row.action === 'reword'
                      ? h('input', {
                          id: `rebase-reword-${row.id}`,
                          className: 'rebase-reword-input',
                          type: 'text',
                          value: row.reword,
                          'aria-label': `New message for ${row.sha}`,
                          'aria-invalid': rewordError ? 'true' : undefined,
                          'aria-describedby': rewordError ? 'rebase-issues' : undefined,
                          onInput: (e) => { row.reword = e.target.value; render(); }
                        })
                      : h('span', { className: `rebase-msg${row.action === 'drop' ? ' dropped' : ''}`, title: row.msg }, row.msg),
                    h('button', {
                      type: 'button',
                      className: 'btn xs icon-only',
                      title: 'Move up (apply earlier)',
                      'aria-label': `Move ${row.sha} up`,
                      disabled: idx === 0,
                      onClick: () => moveRebaseRow(idx, -1)
                    }, icon('arrowUp', 12)),
                    h('button', {
                      type: 'button',
                      className: 'btn xs icon-only',
                      title: 'Move down (apply later)',
                      'aria-label': `Move ${row.sha} down`,
                      disabled: idx === rows.length - 1,
                      onClick: () => moveRebaseRow(idx, 1)
                    }, icon('arrowDown', 12))
                  ),
                  h('div', { className: 'rebase-row-note' }, note)
                );
              })
            )
          )
    ];
    if (draft.attempted && computed.errors.length > 0) {
      children.push(h('div', { id: 'rebase-issues', className: 'rebase-issues errors', role: 'alert' },
        ...computed.errors.map((err) => h('div', { className: 'rebase-issue error' }, icon('alert', 12), h('span', null, err)))
      ));
    }
    if (computed.warnings.length > 0) {
      children.push(h('div', { className: 'rebase-issues warnings', role: 'status' },
        ...computed.warnings.map((w) => h('div', { className: 'rebase-issue warn' }, icon('alert', 12), h('span', null, w)))
      ));
    }
    children.push(
      h('div', { className: 'rebase-preview' },
        h('div', { className: 'rebase-preview-head' },
          h('span', { className: 'rebase-preview-title' }, 'Resulting history'),
          h('span', { className: 'rebase-result-count' },
            results.length === rows.length
              ? `${results.length} commit${results.length === 1 ? '' : 's'}`
              : `${rows.length} → ${results.length} commit${results.length === 1 ? '' : 's'}`
          )
        ),
        results.length === 0
          ? h('div', { className: 'rebase-preview-empty' },
              computed.allDropped
                ? `All commits dropped — ${draft.branch} will point at ${computed.baseLabel}.`
                : 'Nothing to replay.'
            )
          : h('div', { className: 'rebase-result-list' },
              ...results.map((r) => {
                const kindLabel = r.kinds.length > 1 ? `${r.kinds[0]} + ${r.kinds.slice(1).join(' + ')}` : r.kinds[0];
                return h('div', { className: 'rebase-result-row' },
                  h('span', { className: `rebase-kind-chip action-${r.kinds[0]}` }, kindLabel),
                  h('span', { className: 'rebase-result-msg', title: r.msg }, r.msg.replace(/\n+/g, ' / ')),
                  r.sources.length > 1 ? h('span', { className: 'rebase-result-combined' }, `${r.sources.length} commits`) : null
                );
              })
            )
      )
    );
    return gitDialogShell({
      type: 'rebase',
      iconName: 'rebase',
      title: 'Interactive Rebase',
      subtitle: 'Reorder commits, choose an action per row, then replay them onto a new base. History rewrites stay undoable from the toolbar.',
      onSubmit: startRebase,
      submitLabel: 'Start Rebase',
      submitDisabled: computed.empty,
      submitTitle: computed.empty ? 'No commits to replay for this base' : null,
      footerLeft: dialogCmdPreview(computed.command),
      children
    });
  }

  // ── New branch dialog ──────────────────────────────────────────────
  function renderCloneDialog() {
    const d = state.cloneDraft;
    if (!d) return null;
    const url = d.url.trim();
    const dir = d.dir.trim();
    const flags = [];
    if (d.shallow) flags.push('--depth 1');
    if (d.submodules) flags.push('--recurse-submodules');
    if (d.branch.trim()) flags.push(`-b ${d.branch.trim()}`);
    const cmd = `git clone ${flags.length ? flags.join(' ') + ' ' : ''}${url || '<url>'} ${dir || '<folder>'}`;
    return gitDialogShell({
      type: 'clone',
      iconName: 'pull',
      title: 'Clone Repository',
      subtitle: 'Download a remote Git repository into a local workspace folder.',
      onSubmit: submitCloneDialog,
      submitLabel: 'Clone',
      footerLeft: dialogCmdPreview(cmd),
      children: [
        d.error ? dialogCallout(d.error, 'danger') : null,
        h('div', { className: 'form-row' },
          h('label', { className: 'form-label', for: 'clone-url-input' }, 'Repository URL'),
          h('div', { className: 'form-field' },
            h('input', {
              id: 'clone-url-input',
              className: 'form-input mono',
              type: 'text',
              value: d.url,
              placeholder: 'https://github.com/org/repo.git',
              autocomplete: 'off',
              spellcheck: 'false',
              onInput: (e) => {
                d.url = e.target.value;
                d.error = null;
                if (!d.customDir) {
                  const m = d.url.trim().match(/([^/:\\]+?)(?:\.git)?\/?$/);
                  if (m && m[1]) d.dir = `D:/GitHub/${m[1]}`;
                }
                render();
              }
            })
          )
        ),
        h('div', { className: 'form-row' },
          h('label', { className: 'form-label', for: 'clone-dir-input' }, 'Destination'),
          h('div', { className: 'form-field' },
            h('input', {
              id: 'clone-dir-input',
              className: 'form-input mono',
              type: 'text',
              value: d.dir,
              placeholder: 'D:/GitHub/repo',
              autocomplete: 'off',
              spellcheck: 'false',
              onInput: (e) => {
                d.dir = e.target.value;
                d.customDir = true;
                d.error = null;
                render();
              }
            })
          )
        ),
        h('div', { className: 'form-row' },
          h('label', { className: 'form-label', for: 'clone-branch-input' }, 'Branch'),
          h('div', { className: 'form-field' },
            h('input', {
              id: 'clone-branch-input',
              className: 'form-input mono',
              type: 'text',
              value: d.branch,
              placeholder: 'default branch',
              autocomplete: 'off',
              spellcheck: 'false',
              onInput: (e) => { d.branch = e.target.value; render(); }
            })
          )
        ),
        dialogCheck({
          id: 'clone-shallow',
          checked: d.shallow,
          label: 'Shallow clone (--depth 1)',
          hint: 'Downloads only the latest commit snapshot for faster setup.',
          onChange: (val) => { d.shallow = val; render(); }
        }),
        dialogCheck({
          id: 'clone-submodules',
          checked: d.submodules,
          label: 'Include submodules (--recurse-submodules)',
          hint: 'Automatically initializes nested repositories after cloning.',
          onChange: (val) => { d.submodules = val; render(); }
        })
      ]
    });
  }

  function renderBranchDialog() {
    const d = state.branchDraft;
    if (!d) return null;
    const head = headCommit();
    const targetOptions = state.commits.slice(0, 12).map((c) => {
      const refHint = c.refs.length ? ` [${c.refs[0].label}]` : '';
      const shortMsg = c.msg.length > 30 ? `${c.msg.slice(0, 29)}…` : c.msg;
      return { value: c.id, label: `${c.sha}${refHint} — ${shortMsg}` };
    });
    const target = state.commits.find((c) => c.id === d.targetId) || head;
    const trimmed = d.name.trim();
    const cmd = d.checkout
      ? `git switch -c ${trimmed || '<name>'} ${target ? target.sha : 'HEAD'}`
      : `git branch ${trimmed || '<name>'} ${target ? target.sha : 'HEAD'}`;
    return gitDialogShell({
      type: 'branch',
      iconName: 'branch',
      title: 'New Branch',
      subtitle: 'Create a local branch pointing at the selected commit or ref.',
      onSubmit: submitNewBranch,
      submitLabel: d.checkout ? 'Create & Checkout' : 'Create Branch',
      footerLeft: dialogCmdPreview(cmd),
      children: [
        d.error ? dialogCallout(d.error, 'danger') : null,
        h('div', { className: 'form-row' },
          h('label', { className: 'form-label', for: 'branch-name-input' }, 'Name'),
          h('div', { className: 'form-field' },
            h('input', {
              id: 'branch-name-input',
              className: 'form-input mono',
              type: 'text',
              value: d.name,
              placeholder: 'e.g. feat/hunk-nav',
              autocomplete: 'off',
              spellcheck: 'false',
              'aria-invalid': d.error ? 'true' : undefined,
              onInput: (e) => {
                d.name = e.target.value;
                d.error = null;
                render();
              }
            }),
            h('span', { className: 'form-hint' }, 'Use "/" to group branches into folders (e.g. feat/, fix/).')
          )
        ),
        dialogSelect({
          id: 'branch-target',
          label: 'Start from',
          iconName: 'commit',
          value: d.targetId || (head && head.id),
          options: targetOptions,
          onChange: (val) => { d.targetId = val; render(); }
        }),
        dialogCheck({
          id: 'branch-checkout',
          checked: d.checkout,
          label: 'Checkout branch after creating',
          hint: 'Switches HEAD to the new branch immediately.',
          onChange: (val) => { d.checkout = val; render(); }
        })
      ]
    });
  }

  // ── Safe Reset dialog (Soft / Mixed / Hard) ────────────────────────
  function renderResetDialog() {
    const d = state.resetDraft;
    if (!d) return null;
    const target = state.commits.find((c) => c.id === d.targetId);
    if (!target) return null;
    const modes = [
      ['soft', 'Soft', '--soft', 'Move branch pointer only. Keep all changes staged in the index.'],
      ['mixed', 'Mixed', '--mixed', 'Move branch pointer and reset index. Keep changes unstaged in the working tree.'],
      ['hard', 'Hard', '--hard', 'Move branch pointer and discard all staged and unstaged working tree changes.']
    ];
    const cmd = `git reset --${d.mode} ${target.sha}`;
    const isHard = d.mode === 'hard';
    const titleId = 'git-dialog-title-reset';
    return h('div', { className: 'modal-overlay', onClick: closeGitDialog },
      h('div', {
        className: 'modal git-dialog reset-dialog',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        onClick: (e) => e.stopPropagation()
      },
        h('div', { className: 'git-dialog-head' },
          h('div', { className: 'git-dialog-badge', 'aria-hidden': 'true' }, icon('undo', 18)),
          h('div', { className: 'git-dialog-heading' },
            h('h1', { id: titleId, className: 'git-dialog-title' }, `Reset ${state.currentBranch}`),
            h('p', { className: 'git-dialog-sub' }, 'Choose what happens to your staged index and working tree files.')
          ),
          h('button', {
            type: 'button',
            className: 'icon-btn-plain',
            title: 'Close',
            'aria-label': 'Close Reset dialog',
            onClick: closeGitDialog
          }, icon('x', 16))
        ),
        h('form', {
          className: 'git-dialog-form',
          onSubmit: (e) => { e.preventDefault(); submitReset(); }
        },
          h('div', { className: 'git-dialog-body' },
            h('div', { className: 'reset-target-card' },
              h('span', { className: 'reset-target-sha' }, target.sha),
              h('span', { className: 'reset-target-msg', title: target.msg }, target.msg)
            ),
            h('div', { className: 'reset-modes', role: 'radiogroup', 'aria-label': 'Reset mode' },
              ...modes.map(([id, title, flag, desc]) =>
                h('label', {
                  className: `reset-mode-card ${id === 'hard' ? 'is-danger' : ''} ${d.mode === id ? 'is-selected' : ''}`
                },
                  h('input', {
                    type: 'radio',
                    name: 'reset-mode',
                    value: id,
                    checked: d.mode === id,
                    onChange: () => { d.mode = id; render(); }
                  }),
                  h('span', { className: 'reset-mode-body' },
                    h('span', { className: 'reset-mode-title' }, title, h('code', null, flag)),
                    h('span', { className: 'reset-mode-desc' }, desc)
                  )
                )
              )
            ),
            isHard
              ? dialogCallout('Hard reset discards uncommitted edits in the working tree. You can still undo the branch move via ORIG_HEAD.', 'danger')
              : null
          ),
          h('div', { className: 'git-dialog-foot' },
            h('div', { className: 'git-dialog-foot-info' }, dialogCmdPreview(cmd)),
            h('div', { className: 'git-dialog-actions' },
              h('button', { type: 'button', className: 'btn', onClick: closeGitDialog }, 'Cancel'),
              h('button', { type: 'submit', className: `btn ${isHard ? 'danger' : 'primary'}` },
                isHard ? 'Hard Reset' : `Reset (${d.mode})`
              )
            )
          )
        )
      )
    );
  }

  // ── Rename branch dialog ───────────────────────────────────────────
  function renderRenameBranchDialog() {
    const d = state.renameDraft;
    if (!d) return null;
    const trimmed = d.newName.trim();
    const cmd = `git branch -m ${d.oldName} ${trimmed || '<new-name>'}`;
    return gitDialogShell({
      type: 'rename',
      iconName: 'branch',
      title: `Rename ${d.oldName}`,
      subtitle: 'Update the branch name locally and move any "/" folder grouping automatically.',
      onSubmit: submitRenameBranch,
      submitLabel: 'Rename Branch',
      footerLeft: dialogCmdPreview(cmd),
      children: [
        d.error ? dialogCallout(d.error, 'danger') : null,
        h('div', { className: 'form-row' },
          h('label', { className: 'form-label', for: 'rename-branch-input' }, 'New name'),
          h('div', { className: 'form-field' },
            h('input', {
              id: 'rename-branch-input',
              className: 'form-input mono',
              type: 'text',
              value: d.newName,
              autocomplete: 'off',
              spellcheck: 'false',
              'aria-invalid': d.error ? 'true' : undefined,
              onInput: (e) => {
                d.newName = e.target.value;
                d.error = null;
                render();
              }
            }),
            h('span', { className: 'form-hint' }, 'Existing upstream tracking and ref filters will follow the renamed branch.')
          )
        )
      ]
    });
  }

  // ── Fork-style Branch & Commit context menu ────────────────────────
  function renderContextMenu() {
    const cm = state.contextMenu;
    if (!cm) return null;
    const menuW = 252;
    const menuH = cm.kind === 'commit' ? 320 : cm.kind === 'file' ? 330 : 240;
    const left = Math.max(8, Math.min(cm.x, window.innerWidth - menuW - 8));
    const top = Math.max(8, Math.min(cm.y, window.innerHeight - menuH - 8));

    const item = (iconName, label, onClick, opts = {}) =>
      h('button', {
        type: 'button',
        role: 'menuitem',
        className: `ctx-menu-item${opts.danger ? ' danger' : ''}`,
        disabled: Boolean(opts.disabled),
        onClick: (e) => {
          e.stopPropagation();
          state.contextMenu = null;
          onClick();
        }
      },
        icon(iconName, 14),
        h('span', { className: 'ctx-menu-label' }, label)
      );

    let head = null;
    let body = [];

    if (cm.kind === 'branch') {
      const b = cm.target;
      const isCurrent = b === state.currentBranch;
      const tip = tipCommit(b);
      head = h('div', { className: 'ctx-menu-head' }, icon('branch', 12), h('span', { className: 'mono' }, b));
      body = [
        item('check', `Checkout ${b}`, () => switchBranch(b), { disabled: isCurrent }),
        item('branch', `New branch from ${b}…`, () => openBranchDialog(tip ? tip.id : null)),
        item('write', `Rename ${b}…`, () => openRenameBranchDialog(b), { disabled: b === 'main' }),
        h('div', { className: 'ctx-menu-sep' }),
        item('layers', `Merge ${b} into ${state.currentBranch}`, () => mergeBranchIntoCurrent(b), { disabled: isCurrent }),
        item('rebase', `Interactive rebase onto ${b}…`, () => openRebaseDialog(state.currentBranch, `branch:${b}`), { disabled: isCurrent }),
        h('div', { className: 'ctx-menu-sep' }),
        item('trash', `Delete ${b}`, () => deleteBranch(b), { disabled: isCurrent || b === 'main', danger: true })
      ];
    } else if (cm.kind === 'file') {
      const { path, kind } = cm.target;
      const f = state.files.find((x) => x.path === path);
      const base = path.split('/').pop();
      const dot = base.lastIndexOf('.');
      const ext = dot > 0 ? base.slice(dot + 1) : '';
      const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      const isUntracked = f && f.status === 'U';
      head = h('div', { className: 'ctx-menu-head' }, icon('file', 12), h('span', { className: 'mono' }, base));
      body = [
        item(kind === 'staged' ? 'minus' : 'plus', kind === 'staged' ? 'Unstage file' : 'Stage file', () => (kind === 'staged' ? unstageFile(path) : stageFile(path))),
        item('trash', isUntracked ? 'Delete untracked file…' : 'Discard changes…', () => discardFileChanges(path), { danger: true }),
        item('stash', 'Stash this file only', () => stashSingleFile(path)),
        h('div', { className: 'ctx-menu-sep' }),
        item('eyeOff', `Ignore "${base}" (.gitignore)`, () => ignorePattern(base, path)),
        ext ? item('eyeOff', `Ignore "*.${ext}" (.gitignore)`, () => ignorePattern(`*.${ext}`, path)) : null,
        dir ? item('eyeOff', `Ignore "${dir}/" (.gitignore)`, () => ignorePattern(`${dir}/`, path)) : null,
        h('div', { className: 'ctx-menu-sep' }),
        item('history', 'File History', () => openFileHistory(path, 'history')),
        item('user', 'Blame / Annotate', () => openFileHistory(path, 'blame')),
        item('write', 'Open in Authoring Workspace', () => openFileInAuthoring(path)),
        item('copy', 'Copy relative path', () => { copyText(path, `Copied ${path}`); render(); })
      ].filter(Boolean);
    } else if (cm.kind === 'explorerFile') {
      const path = cm.target;
      const f = state.files.find((x) => x.path === path);
      const isDirty = Boolean(f && getFileCounts(f).total > 0);
      head = h('div', { className: 'ctx-menu-head' }, icon('file', 12), h('span', { className: 'mono' }, path));
      body = [
        item('history', 'File History', () => openFileHistory(path, 'history')),
        item('user', 'Blame / Annotate', () => openFileHistory(path, 'blame')),
        isDirty ? item('git', 'Review Changes in Git', () => { state.railView = 'git'; state.gitView = 'changes'; state.selectedDiffFile = path; render(); }) : null,
        h('div', { className: 'ctx-menu-sep' }),
        item('copy', 'Copy relative path', () => { copyText(path, `Copied ${path}`); render(); })
      ].filter(Boolean);
    } else if (cm.kind === 'commit') {
      const c = state.commits.find((x) => x.id === cm.target);
      if (!c) return null;
      head = h('div', { className: 'ctx-menu-head' }, icon('commit', 12), h('span', { className: 'mono' }, c.sha));
      body = [
        item('branch', 'Create branch here…', () => openBranchDialog(c.id)),
        item('tag', 'New tag here…', () => openTagDialog(c.id)),
        item('commit', 'Checkout commit (detached HEAD)', () => checkoutDetachedCommit(c.id)),
        h('div', { className: 'ctx-menu-sep' }),
        item('plus', 'Cherry-pick commit', () => cherryPickCommit(c.id)),
        item('undo', 'Revert commit', () => revertCommit(c.id)),
        item('alert', `Reset ${state.currentBranch} to here…`, () => openResetDialog(c.id)),
        item('rebase', 'Interactive rebase from here…', () => openRebaseDialog(state.currentBranch, `commit:${c.id}`)),
        h('div', { className: 'ctx-menu-sep' }),
        item('popout', 'Open in commit window', () => openCommitWindow(c.id)),
        item('copy', 'Copy full SHA', () => { copyText(c.fullSha, `Copied ${c.fullSha.slice(0, 12)}…`); render(); })
      ];
    }

    return h('div', {
      className: 'git-context-menu',
      role: 'menu',
      style: { left: `${left}px`, top: `${top}px` },
      onClick: (e) => e.stopPropagation(),
      onContextMenu: (e) => e.preventDefault()
    }, head, ...body);
  }

  function renderModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.replaceChildren();
    if (state.contextMenu) {
      const cm = renderContextMenu();
      if (cm) root.appendChild(cm);
    }
    if (state.accountsOpen) {
      root.appendChild(renderAccountsModal());
      return;
    }
    if (state.commitWindowOpen) {
      root.appendChild(renderCommitWindow());
    }
    if (state.consoleOpen) {
      const cw = renderConsoleWindow();
      if (cw) root.appendChild(cw);
    }
    if (!state.gitDialog) return;
    const renderers = {
      rebase: renderRebaseModal,
      push: renderPushDialog,
      pull: renderPullDialog,
      fetch: renderFetchDialog,
      stash: renderStashDialog,
      tag: renderTagDialog,
      branch: renderBranchDialog,
      reset: renderResetDialog,
      rename: renderRenameBranchDialog,
      clone: renderCloneDialog
    };
    const renderer = renderers[state.gitDialog];
    const el = renderer ? renderer() : null;
    if (el) root.appendChild(el);
  }

  // ════════════════════════════════════════════════════════════════════
  // 11. Main render
  // ════════════════════════════════════════════════════════════════════
  function render() {
    const app = document.getElementById('app');
    if (!app) return;

    // Preserve input focus, caret, and scroll positions across full re-renders.
    const active = document.activeElement;
    const focusId = active && active.id ? active.id : null;
    let selStart = null;
    let selEnd = null;
    if (focusId && typeof active.selectionStart === 'number') {
      selStart = active.selectionStart;
      selEnd = active.selectionEnd;
    }
    const scrolls = {};
    document.querySelectorAll('[data-scroll-key]').forEach((el) => {
      scrolls[el.dataset.scrollKey] = el.scrollTop;
    });

    const sidebarContent = state.railView === 'git'
      ? renderGitSidebar()
      : state.railView === 'files'
        ? renderExplorerSidebar()
        : state.railView === 'projects'
          ? renderProjectsSidebar()
          : renderSimpleSidebar(
              state.railView === 'search' ? 'Search workspace' : 'Document outline',
              'Existing Spectre search and outline sidebars stay untouched — the Git layer only adds the Source Control entry on the rail.'
            );

    const main = state.railView === 'git' ? renderGitMain() : renderAuthoringWorkspace();
    const focusNoSidebar = state.railView === 'git' && state.gitView === 'changes' && state.layout === 'editor';
    app.className = `app-shell${state.railView === 'git' ? ' git-rail' : ''}${focusNoSidebar ? ' focus-no-sidebar' : ''}`;

    app.replaceChildren(
      renderActivityRail(),
      h('div', {
        className: `sidebar-backdrop ${state.mobileSidebarOpen ? 'open' : ''}`,
        onClick: () => { state.mobileSidebarOpen = false; render(); }
      }),
      h('aside', { className: `sidebar-pane ${state.mobileSidebarOpen ? 'open' : ''}` },
        sidebarContent,
        renderStatusFoot()
      ),
      main
    );

    renderModal();

    for (const [key, top] of Object.entries(scrolls)) {
      const el = document.querySelector(`[data-scroll-key="${key}"]`);
      if (el) el.scrollTop = top;
    }
    if (focusId) {
      const el = document.getElementById(focusId);
      if (el && el !== document.activeElement) {
        el.focus({ preventScroll: true });
        if (selStart !== null && typeof el.setSelectionRange === 'function') {
          try { el.setSelectionRange(selStart, selEnd); } catch { /* non-text input */ }
        }
      }
    }
  }

  // ════════════════════════════════════════════════════════════════════
  // 12. Global events + boot
  // ════════════════════════════════════════════════════════════════════
  window.addEventListener('click', () => {
    let changed = false;
    if (state.branchPopoverOpen) { state.branchPopoverOpen = false; changed = true; }
    if (state.prefsOpen) { state.prefsOpen = false; changed = true; }
    if (state.repoMenuOpen) { state.repoMenuOpen = false; changed = true; }
    if (state.commitMenuOpen) { state.commitMenuOpen = false; changed = true; }
    if (state.appearanceOpen) { state.appearanceOpen = false; changed = true; }
    if (state.searchMenuOpen) { state.searchMenuOpen = false; changed = true; }
    if (state.stashMenuOpen) { state.stashMenuOpen = false; changed = true; }
    if (state.undoMenuOpen) { state.undoMenuOpen = false; changed = true; }
    if (state.contextMenu) { state.contextMenu = null; changed = true; }
    if (state.pendingDiscardHunk) { state.pendingDiscardHunk = null; changed = true; }
    if (changed) render();
  });

  window.addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && state.railView === 'git' && state.gitView === 'changes') {
      if (e.key === 'ArrowUp') { e.preventDefault(); navigateHunk(-1); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); navigateHunk(1); return; }
    }
    if (e.key === 'Escape') {
      if (state.contextMenu) {
        closeContextMenu();
      } else if (state.accountsOpen) {
        closeAccounts();
      } else if (state.commitWindowOpen) {
        closeCommitWindow();
      } else if (state.gitDialog) {
        closeGitDialog();
      } else if (state.consoleOpen && !state.consoleMinimized) {
        closeConsoleWindow();
      } else if (state.appearanceOpen) {
        state.appearanceOpen = false;
        render();
      } else if (state.searchMenuOpen) {
        state.searchMenuOpen = false;
        render();
      } else if (state.prefsOpen) {
        state.prefsOpen = false;
        render();
      } else if (state.repoMenuOpen) {
        state.repoMenuOpen = false;
        render();
      } else if (state.stashMenuOpen) {
        state.stashMenuOpen = false;
        render();
      } else if (state.undoMenuOpen) {
        state.undoMenuOpen = false;
        render();
      } else if (state.commitMenuOpen) {
        state.commitMenuOpen = false;
        render();
      } else if (state.branchPopoverOpen) {
        state.branchPopoverOpen = false;
        render();
      } else if (Object.keys(state.selectedLines).length > 0) {
        clearLineSelection();
        render();
      } else if (state.pendingDiscardHunk) {
        state.pendingDiscardHunk = null;
        render();
      } else if (state.mobileSidebarOpen) {
        state.mobileSidebarOpen = false;
        render();
      } else if (state.railView === 'git' && state.gitView === 'changes' && state.changesFilter) {
        state.changesFilter = '';
        render();
      } else if (state.railView === 'git' && state.gitView === 'graph' && state.graphSearch) {
        state.graphSearch = '';
        render();
      } else if (state.railView === 'git' && state.refFilter) {
        state.refFilter = '';
        render();
      }
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      const blockedByConflict = (state.conflictMode && getUnresolvedConflicts().length > 0)
        || Boolean(state.rebasePaused && state.rebasePaused.kind === 'conflict');
      if (!blockedByConflict && !state.gitDialog && !state.accountsOpen && !state.commitWindowOpen && !(state.consoleOpen && !state.consoleMinimized) && state.railView === 'git' && state.gitView === 'changes') {
        e.preventDefault();
        if (state.conflictMode) continueMerge();
        else performCommit();
      }
    }
  });

  document.documentElement.dataset.theme = state.theme;
  if (params.get('diverge') === '1' && hasUpstream(state.currentBranch)) {
    if (!state.aheadBehind[state.currentBranch]) state.aheadBehind[state.currentBranch] = { ahead: 0, behind: 0, diverged: true };
    state.aheadBehind[state.currentBranch].diverged = true;
  }
  const bootModal = params.get('modal');
  if (bootModal && GIT_DIALOGS.includes(bootModal)) {
    openGitDialog(bootModal);
  } else {
    render();
  }
})();
