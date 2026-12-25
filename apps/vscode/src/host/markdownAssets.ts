import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

const IMAGE_EXTENSION_RE = /\.(png|jpe?g|gif|webp|bmp|ico|svg)(?:[?#].*)?$/i;
// CommonMark backslash escapes for ASCII punctuation. Any remaining
// backslashes are Windows path separators.
const MARKDOWN_ESCAPE_RE = /\\([!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~])/g;

function isSkippableUrl(rawUrl: string): boolean {
  const value = rawUrl.trim();
  if (!value) return true;
  if (value.startsWith('#') || value.startsWith('//')) return true;
  if (/^(https?:|data:|blob:|mailto:|tel:|vscode-webview:|command:)/i.test(value)) return true;
  return false;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function splitUrlSuffix(value: string): { pathPart: string; suffix: string } {
  let escaped = false;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '?' || ch === '#') {
      return { pathPart: value.slice(0, i), suffix: value.slice(i) };
    }
  }
  return { pathPart: value, suffix: '' };
}

function decodeDestinationPath(rawDestination: string): { pathPart: string; suffix: string } {
  const { pathPart, suffix } = splitUrlSuffix(rawDestination.trim());
  const unescaped = pathPart.replace(MARKDOWN_ESCAPE_RE, '$1');
  const decoded = safeDecode(unescaped).replace(/\\/g, '/');
  return { pathPart: decoded, suffix };
}

function isExistingFile(candidate: string): boolean {
  try {
    return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

function parseMarkdownImageAt(
  content: string,
  start: number
): { destStart: number; destEnd: number; destRaw: string; angle: boolean; end: number } | null {
  const length = content.length;
  if (content[start] !== '!' || content[start + 1] !== '[') return null;

  // Find the closing bracket for the alt text, allowing nested brackets and
  // backslash escapes.
  let depth = 0;
  let closeAlt = -1;
  for (let i = start + 1; i < length; i += 1) {
    const ch = content[i];
    if (ch === '\\') {
      i += 1;
      continue;
    }
    if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        closeAlt = i;
        break;
      }
    }
  }
  if (closeAlt === -1) return null;

  let i = closeAlt + 1;
  if (content[i] !== '(') return null;
  i += 1;
  while (i < length && /\s/.test(content[i])) i += 1;
  if (i >= length) return null;

  let destStart = 0;
  let destEnd = 0;
  let destRaw = '';
  const angle = content[i] === '<';

  if (angle) {
    destStart = i;
    let j = i + 1;
    let closed = false;
    while (j < length) {
      const ch = content[j];
      if (ch === '\\' && j + 1 < length) {
        j += 2;
        continue;
      }
      if (ch === '\n' || ch === '\r') return null;
      if (ch === '>') {
        destRaw = content.slice(i + 1, j);
        destEnd = j + 1;
        closed = true;
        break;
      }
      j += 1;
    }
    if (!closed) return null;
    i = destEnd;
  } else {
    destStart = i;
    let j = i;
    let parenDepth = 0;
    while (j < length) {
      const ch = content[j];
      if (ch === '\\' && j + 1 < length) {
        j += 2;
        continue;
      }
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') break;
      if (ch === '(') {
        parenDepth += 1;
        j += 1;
        continue;
      }
      if (ch === ')') {
        if (parenDepth === 0) break;
        parenDepth -= 1;
        j += 1;
        continue;
      }
      j += 1;
    }
    if (parenDepth > 0) return null;
    destEnd = j;
    destRaw = content.slice(destStart, destEnd);
    i = destEnd;
  }

  while (i < length && /\s/.test(content[i])) i += 1;

  // Optional link title: "title", 'title', or (title).
  if (i < length && (content[i] === '"' || content[i] === "'")) {
    const quote = content[i];
    i += 1;
    let closed = false;
    while (i < length) {
      const ch = content[i];
      if (ch === '\\' && i + 1 < length) {
        i += 2;
        continue;
      }
      if (ch === quote) {
        i += 1;
        closed = true;
        break;
      }
      i += 1;
    }
    if (!closed) return null;
    while (i < length && /\s/.test(content[i])) i += 1;
  } else if (i < length && content[i] === '(') {
    i += 1;
    let closed = false;
    while (i < length) {
      const ch = content[i];
      if (ch === '\\' && i + 1 < length) {
        i += 2;
        continue;
      }
      if (ch === ')') {
        i += 1;
        closed = true;
        break;
      }
      i += 1;
    }
    if (!closed) return null;
    while (i < length && /\s/.test(content[i])) i += 1;
  }

  if (content[i] !== ')') return null;
  return { destStart, destEnd, destRaw, angle, end: i + 1 };
}

function findFencedCodeEnd(
  content: string,
  openingLineEnd: number,
  fenceChar: string,
  fenceLength: number
): number {
  let lineStart = openingLineEnd;
  while (lineStart < content.length) {
    let lineEnd = content.indexOf('\n', lineStart);
    if (lineEnd === -1) lineEnd = content.length;
    const line = content.slice(lineStart, lineEnd).replace(/\r$/, '');
    const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
    if (close && close[1][0] === fenceChar && close[1].length >= fenceLength) {
      return lineEnd < content.length ? lineEnd + 1 : lineEnd;
    }
    lineStart = lineEnd < content.length ? lineEnd + 1 : content.length;
  }
  return content.length;
}

function findCodeSpanEnd(content: string, from: number, runLength: number): number {
  let i = from;
  while (i < content.length) {
    if (content[i] === '`') {
      let run = 1;
      while (content[i + run] === '`') run += 1;
      if (run === runLength) return i + run;
      i += run;
    } else {
      i += 1;
    }
  }
  return -1;
}

function rewriteMarkdownImages(
  content: string,
  resolveLink: (rawUrl: string) => string
): string {
  let output = '';
  let i = 0;
  let atLineStart = true;
  const length = content.length;

  while (i < length) {
    if (atLineStart) {
      // Skip fenced code blocks (``` / ~~~) so image-like examples inside
      // code are never rewritten.
      let probe = i;
      let spaces = 0;
      while (probe < length && content[probe] === ' ' && spaces < 4) {
        probe += 1;
        spaces += 1;
      }
      const fenceMatch = spaces <= 3 ? /^(`{3,}|~{3,})/.exec(content.slice(probe)) : null;
      if (fenceMatch) {
        const fence = fenceMatch[1];
        const openingLineEnd = content.indexOf('\n', probe);
        const nextLine =
          openingLineEnd === -1 ? length : openingLineEnd + 1;
        const blockEnd = findFencedCodeEnd(content, nextLine, fence[0], fence.length);
        output += content.slice(i, blockEnd);
        i = blockEnd;
        atLineStart = i > 0 && content[i - 1] === '\n';
        continue;
      }
    }

    if (content[i] === '`') {
      let run = 1;
      while (content[i + run] === '`') run += 1;
      const spanEnd = findCodeSpanEnd(content, i + run, run);
      if (spanEnd !== -1) {
        output += content.slice(i, spanEnd);
        i = spanEnd;
        atLineStart = i > 0 && content[i - 1] === '\n';
        continue;
      }
      output += content.slice(i, i + run);
      i += run;
      atLineStart = false;
      continue;
    }

    if (content[i] === '!' && content[i + 1] === '[') {
      const parsed = parseMarkdownImageAt(content, i);
      if (parsed) {
        const rewritten = resolveLink(parsed.destRaw);
        const replacement = parsed.angle ? `<${rewritten}>` : rewritten;
        output +=
          content.slice(i, parsed.destStart) +
          replacement +
          content.slice(parsed.destEnd, parsed.end);
        i = parsed.end;
        atLineStart = i > 0 && content[i - 1] === '\n';
        continue;
      }
    }

    const ch = content[i];
    output += ch;
    i += 1;
    if (ch === '\n') atLineStart = true;
    else if (ch !== '\r') atLineStart = false;
  }

  return output;
}

export function rewriteMarkdownAssets(
  content: string,
  docUri: vscode.Uri,
  webview: vscode.Webview,
  workspaceFolders: readonly vscode.WorkspaceFolder[]
): string {
  if (!content || docUri.scheme !== 'file') return content;
  // Fast path for the common case where a document references no images.
  if (!/(!\[|<img\b|^\s*\[[^\]]+\]:\s*\S+)/im.test(content)) return content;
  const baseDir = path.dirname(docUri.fsPath);
  const folderRoots = workspaceFolders.map((folder) => folder.uri.fsPath);

  const resolveLink = (rawUrl: string): string => {
    if (isSkippableUrl(rawUrl)) return rawUrl;
    const trimmed = rawUrl.trim();
    const unwrapped =
      trimmed.startsWith('<') && trimmed.endsWith('>') ? trimmed.slice(1, -1) : trimmed;
    const { pathPart: decoded, suffix } = decodeDestinationPath(unwrapped);
    if (!decoded) return rawUrl;

    const isRootRelative = decoded.startsWith('/');
    const isDriveAbsolute = /^[a-zA-Z]:\//.test(decoded);
    const isAbsolute = isDriveAbsolute || (!isRootRelative && path.isAbsolute(decoded));

    let candidate: string | null = null;
    if (isAbsolute) {
      candidate = path.normalize(decoded);
    } else if (isRootRelative) {
      const cleaned = decoded.replace(/^\/+/, '');
      // Prefer workspace-root-relative paths (e.g. /images/pic.png).
      for (const root of folderRoots) {
        const fromRoot = path.resolve(root, cleaned);
        if (isExistingFile(fromRoot)) {
          candidate = fromRoot;
          break;
        }
      }
      if (!candidate) {
        const fromBase = path.resolve(baseDir, cleaned);
        if (isExistingFile(fromBase)) candidate = fromBase;
      }
    } else {
      candidate = path.resolve(baseDir, decoded);
    }

    try {
      if (!candidate || !isExistingFile(candidate)) return rawUrl;
      const rewritten = webview.asWebviewUri(vscode.Uri.file(candidate)).toString();
      return suffix ? `${rewritten}${suffix}` : rewritten;
    } catch {
      return rawUrl;
    }
  };

  let processed = rewriteMarkdownImages(content, resolveLink);

  // Reference-style image definitions: [id]: url "title" (only rewrite image-like targets)
  processed = processed.replace(
    /^(\s{0,3}\[[^\]]+\]:\s*)(?:<([^>\n]+)>|([^\s"'\n]+))/gm,
    (match, before: string, angleUrl: string | undefined, bareUrl: string | undefined) => {
      const url = angleUrl ?? bareUrl ?? '';
      if (!url || isSkippableUrl(url)) return match;
      const { pathPart } = decodeDestinationPath(url);
      if (!IMAGE_EXTENSION_RE.test(pathPart)) return match;
      const rewritten = resolveLink(url);
      if (rewritten === url) return match;
      return `${before}${angleUrl ? `<${rewritten}>` : rewritten}`;
    }
  );

  // Inline HTML images: <img ... src="url" ...>
  processed = processed.replace(/<img\b[^>]*>/gi, (tag) =>
    tag.replace(/(\ssrc\s*=\s*)(["'])([^"']+)\2/i, (attrMatch, before: string, quote: string, url: string) => {
      if (isSkippableUrl(url)) return attrMatch;
      const rewritten = resolveLink(url);
      if (rewritten === url) return attrMatch;
      return `${before}${quote}${rewritten}${quote}`;
    })
  );

  return processed;
}
