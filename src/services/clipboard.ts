import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { htmlToFragment } from '../components/dom-safe';

let turndownInstance: TurndownService | null = null;

function getTurndown(): TurndownService {
  if (!turndownInstance) {
    const td = new TurndownService({
      headingStyle: 'atx',
      bulletListMarker: '-',
      codeBlockStyle: 'fenced',
      emDelimiter: '*',
      strongDelimiter: '**'
    });
    td.use(gfm);
    // Preserve Markdown hard breaks from HTML line breaks.
    td.addRule('lineBreak', {
      filter: 'br',
      replacement: () => '  \n'
    });
    turndownInstance = td;
  }
  return turndownInstance;
}

export function htmlToMarkdown(html: string): string {
  if (!html || !html.trim()) return '';
  try {
    return getTurndown().turndown(html).trim();
  } catch (err) {
    console.error('Failed to convert HTML to Markdown:', err);
    return '';
  }
}

export async function copyPlainText(text: string): Promise<boolean> {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (err) {
    console.warn('Clipboard write failed, falling back:', err);
  }

  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch (err) {
    console.error('Copy failed:', err);
    return false;
  }
}

export async function copyRichHtml(html: string, plainText: string): Promise<boolean> {
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' })
      });
      await navigator.clipboard.write([item]);
      return true;
    }
  } catch (err) {
    console.warn('Rich clipboard write failed, falling back:', err);
  }

  // Fallback: select rendered content and copy via execCommand.
  try {
    const container = document.createElement('div');
    container.replaceChildren(htmlToFragment(html, document));
    container.style.position = 'fixed';
    container.style.left = '-99999px';
    container.style.top = '0';
    document.body.appendChild(container);
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(container);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const ok = document.execCommand('copy');
    selection?.removeAllRanges();
    container.remove();
    return ok;
  } catch (err) {
    console.error('Copy failed:', err);
    return false;
  }
}

export function readFileAsDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function readFileAsText(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
    reader.readAsText(file);
  });
}
