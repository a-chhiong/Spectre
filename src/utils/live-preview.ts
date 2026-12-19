import { syntaxTree } from '@codemirror/language';
import type { Range } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';

function selectionTouches(view: EditorView, from: number, to: number): boolean {
  return view.state.selection.ranges.some((r) => r.from <= to && r.to >= from);
}

function buildDecorations(view: EditorView): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  const doc = view.state.doc;
  const tree = syntaxTree(view.state);

  const hideMark = (from: number, to: number) => {
    if (to <= from) return;
    if (!selectionTouches(view, from, to)) {
      ranges.push(Decoration.replace({}).range(from, to));
    }
  };

  const addInline = (from: number, to: number, cls: string, openLen: number, closeLen: number) => {
    if (to - from < openLen + closeLen) return;
    const innerFrom = from + openLen;
    const innerTo = to - closeLen;
    if (innerTo > innerFrom) {
      ranges.push(Decoration.mark({ class: cls }).range(innerFrom, innerTo));
    }
    hideMark(from, innerFrom);
    hideMark(innerTo, to);
  };

  tree.iterate({
    enter(node) {
      const name = node.name;
      const headingMatch = /^ATXHeading([1-6])$/.exec(name);
      if (headingMatch) {
        const level = Number(headingMatch[1]);
        const line = doc.lineAt(node.from);
        ranges.push(Decoration.line({ class: `cm-md-heading cm-md-h${level}` }).range(line.from));
        const m = line.text.match(/^(#{1,6}\s+)/);
        if (m) {
          hideMark(line.from, line.from + m[1].length);
        }
        return;
      }
      if (name === 'StrongEmphasis') {
        addInline(node.from, node.to, 'cm-md-strong', 2, 2);
        return;
      }
      if (name === 'Emphasis') {
        addInline(node.from, node.to, 'cm-md-em', 1, 1);
        return;
      }
      if (name === 'Strikethrough' || name === 'Strikethrough1') {
        addInline(node.from, node.to, 'cm-md-strike', 2, 2);
        return;
      }
      if (name === 'InlineCode') {
        addInline(node.from, node.to, 'cm-md-inline-code', 1, 1);
        return;
      }
      if (name === 'FencedCode') {
        const startLine = doc.lineAt(node.from);
        const endLine = doc.lineAt(node.to);
        for (let lineNo = startLine.number; lineNo <= endLine.number; lineNo++) {
          const line = doc.line(lineNo);
          if (lineNo === startLine.number || lineNo === endLine.number) {
            ranges.push(Decoration.line({ class: 'cm-md-code-fence' }).range(line.from));
          } else {
            ranges.push(Decoration.line({ class: 'cm-md-codeblock' }).range(line.from));
          }
        }
      }
      if (name === 'LinkMark') {
        hideMark(node.from, node.to);
        return;
      }
      if (name === 'URL') {
        hideMark(node.from, node.to);
        return;
      }
      if (name === 'Blockquote') {
        const line = doc.lineAt(node.from);
        ranges.push(Decoration.line({ class: 'cm-md-blockquote' }).range(line.from));
        return;
      }
      if (name === 'ListMark') {
        ranges.push(Decoration.mark({ class: 'cm-md-list-mark' }).range(node.from, node.to));
      }
    }
  });

  return Decoration.set(ranges, true);
}

class HybridMarkdownPlugin {
  decorations: DecorationSet;
  constructor(view: EditorView) {
    this.decorations = buildDecorations(view);
  }
  update(update: ViewUpdate) {
    if (
      update.docChanged ||
      update.selectionSet ||
      update.viewportChanged ||
      syntaxTree(update.startState) !== syntaxTree(update.state)
    ) {
      this.decorations = buildDecorations(update.view);
    }
  }
}

export function hybridMarkdown() {
  return ViewPlugin.fromClass(HybridMarkdownPlugin, {
    decorations: (plugin) => plugin.decorations
  });
}
