import type { CompletionContext, CompletionResult, CompletionSource } from '@codemirror/autocomplete';
import type { Diagnostic } from '@codemirror/lint';
import { openSearchPanel } from '@codemirror/search';
import { EditorView } from '@codemirror/view';
import { projectManager } from '../../../../packages/state/project-manager';
import { showToast } from '../../../../packages/ui/toast';
import { promptDialog } from '../../../../packages/ui/dialog';
import { computeDiagnostics } from '../../../../packages/core/markdown/diagnostics';
import { formatDocument } from '../../../../packages/core/markdown/format-document';
import {
  addTableColumn,
  addTableRow,
  deleteTableColumn,
  deleteTableRow,
  insertBlock,
  insertCallout,
  insertHorizontalRule,
  insertImage,
  insertLink,
  insertTable,
  insertTocMarker,
  setParagraph,
  toggleBullet,
  toggleHeading,
  toggleLinePrefix,
  toggleNumbered,
  toggleTaskList,
  wrapCodeBlock,
  wrapSelection,
  type FormatResult
} from '../../../../packages/core/markdown/markdown-format';
import { expandSnippet, getSnippetByLabel, matchSnippets } from '../../../../packages/core/workspace/snippets';
import { findDefinitionLine, findPointerLine, getWordAt, replaceSymbol } from '../../../../packages/core/workspace/symbol-refs';
import type { WorkspaceFile } from '../../../../packages/core/types/workspace';

export function applyFormatResult(view: EditorView, result: FormatResult): void {
  const max = result.text.length;
  const anchor = Math.max(0, Math.min(result.selectionStart, max));
  const head = Math.max(0, Math.min(result.selectionEnd, max));
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: result.text },
    selection: { anchor, head }
  });
  view.focus();
}

export function gotoLine(view: EditorView, lineNo: number, column = 1): void {
  const doc = view.state.doc;
  const lineNumber = Math.max(1, Math.min(lineNo, doc.lines));
  const line = doc.line(lineNumber);
  const col = Math.max(0, Math.min(column - 1, line.length));
  const pos = line.from + col;
  view.dispatch({
    selection: { anchor: pos, head: pos },
    effects: EditorView.scrollIntoView(pos, { y: 'center' })
  });
  view.focus();
}

function findLineForSymbol(path: string, content: string, symbol?: string, pointer?: string): number | null {
  if (pointer) return findPointerLine(path, content, pointer);
  if (!symbol) return null;
  if (symbol.startsWith('#') || symbol.startsWith('/')) return findPointerLine(path, content, symbol);
  return findDefinitionLine(path, content, symbol);
}

export function gotoLineWhenReady(path: string, line: number, column = 1): void {
  const dispatch = () => {
    window.dispatchEvent(
      new CustomEvent('spectre-editor-command', {
        detail: { command: 'goto-line', line, column, path }
      })
    );
  };
  dispatch();
  setTimeout(dispatch, 60);
}

export async function goToDefinitionAtCursor(view: EditorView, path: string): Promise<void> {
  const sel = view.state.selection.main;
  const line = view.state.doc.lineAt(sel.head);
  const text = line.text;

  const patterns = [
    /\$ref["']?\s*:\s*["']([^"']+)["']/,
    /use\s+[^'"\n]*from\s+['"]([^'"]+)['"]/,
    /(?<!!)\[[^\]]*\]\(([^)\s]+)\)/
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const raw = match[1].trim();
    if (!raw || /^https?:\/\//i.test(raw) || /^mailto:/i.test(raw)) continue;
    const [refPath, pointer] = raw.split('#');
    if (!refPath && pointer) {
      const targetLine = findPointerLine(path, view.state.doc.toString(), '#' + pointer);
      if (targetLine) {
        gotoLine(view, targetLine);
        return;
      }
    }
    if (refPath) {
      window.dispatchEvent(
        new CustomEvent('spectre-open-ref', {
          detail: { refPath, pointer: pointer ? '#' + pointer : '' }
        })
      );
      return;
    }
  }

  const wordInfo = getWordAt(view.state.doc.toString(), sel.head);
  if (!wordInfo) {
    showToast('Place the cursor on a reference or symbol first', 'info');
    return;
  }
  const files = projectManager.files$.value.filter((f) => f.type === 'file');
  const ordered = [
    ...files.filter((f) => f.path === path),
    ...files.filter((f) => f.path !== path)
  ];
  for (const file of ordered) {
    const targetLine = findDefinitionLine(file.path, file.content, wordInfo.word);
    if (targetLine) {
      if (file.path === path) {
        gotoLine(view, targetLine);
      } else {
        projectManager.openTab(file.path);
        gotoLineWhenReady(file.path, targetLine);
      }
      return;
    }
  }
  showToast(`No definition found for "${wordInfo.word}"`, 'info');
}

export function findReferencesAtCursor(view: EditorView): void {
  const sel = view.state.selection.main;
  const wordInfo = getWordAt(view.state.doc.toString(), sel.head);
  if (!wordInfo) {
    showToast('Place the cursor on a symbol first', 'info');
    return;
  }
  window.dispatchEvent(new CustomEvent('spectre-open-search', { detail: { query: wordInfo.word } }));
}

export async function renameSymbolAtCursor(view: EditorView, path: string): Promise<void> {
  const sel = view.state.selection.main;
  const wordInfo = getWordAt(view.state.doc.toString(), sel.head);
  if (!wordInfo) {
    showToast('Place the cursor on a symbol to rename', 'info');
    return;
  }
  if (projectManager.locked$.value) {
    showToast('Unlock the project before renaming symbols', 'error');
    return;
  }
  const nextName = await promptDialog(
    'Rename Symbol',
    `Rename "${wordInfo.word}" across the workspace to:`,
    wordInfo.word
  );
  if (!nextName || nextName === wordInfo.word) return;
  if (!/^[A-Za-z0-9_$.-]+$/.test(nextName)) {
    showToast('Name contains unsupported characters', 'error');
    return;
  }
  const files = projectManager.files$.value.filter((f) => f.type === 'file');
  const updates: Array<{ path: string; content: string }> = [];
  let total = 0;
  for (const file of files) {
    const result = replaceSymbol(file.content, wordInfo.word, nextName);
    if (result.count > 0) {
      updates.push({ path: file.path, content: result.content });
      total += result.count;
    }
  }
  if (updates.length === 0) return;
  try {
    await projectManager.applyWorkspaceEdits(updates);
    showToast(`Renamed ${wordInfo.word} → ${nextName} (${total} occurrence${total === 1 ? '' : 's'})`, 'success');
    void path;
  } catch (err) {
    showToast(err instanceof Error ? err.message : String(err), 'error');
  }
}

function applySnippet(view: EditorView, template: string): void {
  const sel = view.state.selection.main;
  const doc = view.state.doc.toString();
  const expanded = expandSnippet(doc, sel.from, sel.to, template);
  applyFormatResult(view, {
    text: expanded.text,
    selectionStart: expanded.selectionStart,
    selectionEnd: expanded.selectionEnd
  });
}

export async function executeEditorCommand(
  view: EditorView | null,
  command: string,
  detail: Record<string, unknown> = {},
  path = ''
): Promise<void> {
  if (!view) return;
  const sel = view.state.selection.main;
  const doc = view.state.doc.toString();
  const run = (result: FormatResult | null, emptyMessage?: string) => {
    if (!result) {
      if (emptyMessage) showToast(emptyMessage, 'info');
      return;
    }
    applyFormatResult(view, result);
  };

  switch (command) {
    case 'bold':
      run(wrapSelection(doc, sel.from, sel.to, '**'));
      return;
    case 'italic':
      run(wrapSelection(doc, sel.from, sel.to, '*'));
      return;
    case 'strike':
      run(wrapSelection(doc, sel.from, sel.to, '~~'));
      return;
    case 'inline-code':
      run(wrapSelection(doc, sel.from, sel.to, '`'));
      return;
    case 'link':
      run(insertLink(doc, sel.from, sel.to));
      return;
    case 'code-block':
      run(wrapCodeBlock(doc, sel.from, sel.to));
      return;
    case 'heading1':
      run(toggleHeading(doc, sel.from, sel.to, 1));
      return;
    case 'heading2':
      run(toggleHeading(doc, sel.from, sel.to, 2));
      return;
    case 'heading3':
      run(toggleHeading(doc, sel.from, sel.to, 3));
      return;
    case 'paragraph':
      run(setParagraph(doc, sel.from, sel.to));
      return;
    case 'bullet-list':
      run(toggleBullet(doc, sel.from, sel.to));
      return;
    case 'numbered-list':
      run(toggleNumbered(doc, sel.from, sel.to));
      return;
    case 'task-list':
      run(toggleTaskList(doc, sel.from, sel.to));
      return;
    case 'quote':
      run(toggleLinePrefix(doc, sel.from, sel.to, '> '));
      return;
    case 'insert-table':
    case 'table':
      run(insertTable(doc, sel.from, sel.to));
      return;
    case 'table-add-row':
      run(addTableRow(doc, sel.head), 'Place the cursor inside a Markdown table first');
      return;
    case 'table-delete-row':
      run(deleteTableRow(doc, sel.head), 'Place the cursor inside a Markdown table with more than one body row');
      return;
    case 'table-add-column':
      run(addTableColumn(doc, sel.head), 'Place the cursor inside a Markdown table first');
      return;
    case 'table-delete-column':
      run(deleteTableColumn(doc, sel.head), 'Place the cursor inside a Markdown table first');
      return;
    case 'callout':
      run(insertCallout(doc, sel.from, sel.to));
      return;
    case 'horizontal-rule':
      run(insertHorizontalRule(doc, sel.from, sel.to));
      return;
    case 'toc':
      run(insertTocMarker(doc, sel.from, sel.to));
      return;
    case 'insert-image-data': {
      const url = String(detail.url || '');
      const alt = String(detail.alt || 'image');
      if (!url) return;
      run(insertImage(doc, sel.from, sel.to, url, alt));
      return;
    }
    case 'insert-snippet': {
      const label = String(detail.label || '');
      const snippet = getSnippetByLabel(path, label);
      if (!snippet) {
        showToast(`No snippet named "${label}" for this file type`, 'error');
        return;
      }
      applySnippet(view, snippet.insertText);
      return;
    }
    case 'insert-text': {
      const text = String(detail.text || '');
      if (!text) return;
      applyFormatResult(view, {
        text: doc.slice(0, sel.from) + text + doc.slice(sel.to),
        selectionStart: sel.from + text.length,
        selectionEnd: sel.from + text.length
      });
      return;
    }
    case 'find':
      openSearchPanel(view);
      return;
    case 'format-document': {
      const result = formatDocument(path, doc);
      if (result.error) {
        showToast(`Format failed: ${result.error}`, 'error');
        return;
      }
      if (!result.changed) {
        showToast('Document is already formatted', 'info');
        return;
      }
      const anchor = Math.min(sel.from, result.content.length);
      applyFormatResult(view, {
        text: result.content,
        selectionStart: anchor,
        selectionEnd: Math.min(sel.to, result.content.length)
      });
      showToast('Document formatted', 'success');
      return;
    }
    case 'goto-line': {
      const line = Number(detail.line) || 1;
      const column = Number(detail.column) || 1;
      gotoLine(view, line, column);
      return;
    }
    case 'goto-symbol': {
      const symbol = detail.symbol ? String(detail.symbol) : undefined;
      const pointer = detail.pointer ? String(detail.pointer) : undefined;
      const targetLine = findLineForSymbol(path, doc, symbol, pointer);
      if (targetLine) gotoLine(view, targetLine);
      else showToast(`Could not locate ${pointer || symbol || 'symbol'}`, 'info');
      return;
    }
    case 'go-to-definition':
      await goToDefinitionAtCursor(view, path);
      return;
    case 'find-references':
      findReferencesAtCursor(view);
      return;
    case 'rename-symbol':
      await renameSymbolAtCursor(view, path);
      return;
    default:
      console.warn(`Unknown editor command: ${command}`);
  }
}

export function createSnippetCompletionSource(getPath: () => string): CompletionSource {
  return (context: CompletionContext): CompletionResult | null => {
    const line = context.state.doc.lineAt(context.pos);
    const before = line.text.slice(0, context.pos - line.from);
    const match = /::([\w-]*)$/.exec(before);
    if (!match) return null;
    const prefix = match[1];
    const snippets = matchSnippets(getPath(), prefix);
    if (snippets.length === 0) return null;
    const triggerStart = context.pos - match[0].length;
    const triggerEnd = context.pos;
    return {
      from: context.pos - prefix.length,
      validFor: /^[\w-]*$/,
      options: snippets.map((snippet) => ({
        label: snippet.label,
        detail: snippet.detail,
        type: 'snippet',
        apply: (view: EditorView) => {
          const doc = view.state.doc.toString();
          const expanded = expandSnippet(doc, triggerStart, triggerEnd, snippet.insertText);
          applyFormatResult(view, {
            text: expanded.text,
            selectionStart: expanded.selectionStart,
            selectionEnd: expanded.selectionEnd
          });
        }
      }))
    };
  };
}

export function createDiagnosticsSource(
  getPath: () => string,
  getFiles: () => WorkspaceFile[]
): (view: EditorView) => Diagnostic[] {
  return (view: EditorView): Diagnostic[] => {
    const path = getPath();
    if (!path) return [];
    const content = view.state.doc.toString();
    const diagnostics = computeDiagnostics(path, content, getFiles());
    const max = view.state.doc.length;
    return diagnostics.map((d) => {
      let from = Math.max(0, Math.min(d.from, max));
      let to = Math.max(0, Math.min(d.to, max));
      if (to <= from) to = Math.min(max, from + 1);
      return {
        from,
        to,
        severity: d.severity,
        message: d.message,
        source: d.source
      };
    });
  };
}

export { insertBlock };
