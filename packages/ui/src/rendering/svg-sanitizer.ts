import { hasUnsafeCss } from '../../../core/src/domain/shared/css-safety';

const SVG_NS = 'http://www.w3.org/2000/svg';

const DISALLOWED_ELEMENTS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'foreignobject',
  'applet',
  'base',
  'form',
  'input',
  'textarea',
  'button',
  'select',
  'meta',
  'link',
  'audio',
  'video',
  'source',
  'track',
  'canvas',
  'portal',
  'frame',
  'frameset',
  'template',
  'noscript',
]);

const ANIMATION_ELEMENTS = new Set([
  'animate',
  'set',
  'animatetransform',
  'animatemotion',
]);

const URL_ATTRS = new Set(['href', 'xlink:href', 'src']);
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|gif|webp|avif|bmp);base64,[A-Za-z0-9+/=]+$/i;

function isSafeUrl(rawValue: string, tagName: string): boolean {
  const value = rawValue.trim();
  if (value.length === 0) {
    return false;
  }
  if (value.startsWith('#')) {
    return true;
  }
  if (value.startsWith('//')) {
    return false;
  }
  if (/^data:/i.test(value)) {
    return tagName === 'image' && SAFE_DATA_IMAGE_RE.test(value);
  }
  try {
    const parsed = new URL(value, 'https://invalid.local');
    if (parsed.origin === 'https://invalid.local' && !/^https?:/i.test(value)) {
      return false;
    }
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

function sanitizeAttributes(el: Element, tagName: string): void {
  for (const attr of [...el.attributes]) {
    const attrName = attr.name.toLowerCase();
    if (attrName.startsWith('on')) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (attrName === 'style' && hasUnsafeCss(attr.value)) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (
      attrName === 'srcdoc' ||
      attrName === 'formaction' ||
      attrName === 'srcset'
    ) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (URL_ATTRS.has(attrName) && !isSafeUrl(attr.value, tagName)) {
      el.removeAttribute(attr.name);
    }
  }
}

function sanitizeElementTree(root: Element): void {
  const stack: Element[] = [root];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }

    const children = [...current.childNodes];
    for (const child of children) {
      if (child.nodeType === 8 || child.nodeType === 7) {
        // Strip comments and processing instructions such as <?plantuml-src ...?>.
        child.parentNode?.removeChild(child);
        continue;
      }
      if (child.nodeType !== 1) {
        continue;
      }

      const el = child as Element;
      const localName = (el.localName || el.tagName).toLowerCase();

      if (DISALLOWED_ELEMENTS.has(localName)) {
        el.parentNode?.removeChild(el);
        continue;
      }

      if (ANIMATION_ELEMENTS.has(localName)) {
        const attrName = (el.getAttribute('attributeName') ?? '').trim();
        if (
          attrName === '' ||
          /^(on|href|xlink:href|src|data|attributeName)/i.test(attrName)
        ) {
          el.parentNode?.removeChild(el);
          continue;
        }
      }

      if (localName === 'use') {
        const useHref = (
          el.getAttribute('href') ??
          el.getAttribute('xlink:href') ??
          ''
        ).trim();
        if (useHref !== '' && !useHref.startsWith('#')) {
          el.parentNode?.removeChild(el);
          continue;
        }
      }

      if (localName === 'style') {
        if (hasUnsafeCss(el.textContent ?? '')) {
          el.parentNode?.removeChild(el);
          continue;
        }
      }

      sanitizeAttributes(el, localName);
      stack.push(el);
    }
  }
}

/**
 * Sanitizes an SVG element in place. The caller is responsible for ensuring the
 * root is an actual SVG document element.
 */
export function sanitizeSvgElement(root: Element): void {
  const rootName = (root.localName || root.tagName).toLowerCase();
  sanitizeAttributes(root, rootName);
  sanitizeElementTree(root);
}

export interface SvgSanitizeOptions {
  /**
   * Maximum allowed rendered width/height in pixels. `0` or `undefined`
   * disables the check. Mirrors Markdown Preview Kit's `plantuml.maxSvgSize`.
   */
  readonly maxDimension?: number;
}

function parseSvgLength(value: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = /^(\d+(?:\.\d+)?)(?:px)?$/i.exec(trimmed);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function getSvgDimensions(svg: Element): { width: number; height: number } {
  let width = parseSvgLength(svg.getAttribute('width')) ?? 0;
  let height = parseSvgLength(svg.getAttribute('height')) ?? 0;

  const viewBox = svg.getAttribute('viewBox');
  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).map(Number);
    if (parts.length === 4 && Number.isFinite(parts[2]) && Number.isFinite(parts[3])) {
      if (parts[2] > 0) width = Math.max(width, parts[2]);
      if (parts[3] > 0) height = Math.max(height, parts[3]);
    }
  }

  return { width, height };
}

function assertSvgWithinMaxDimension(svg: Element, maxDimension: number | undefined): void {
  if (typeof maxDimension !== 'number' || !Number.isFinite(maxDimension) || maxDimension <= 0) {
    return;
  }
  const limit = Math.floor(maxDimension);
  const { width, height } = getSvgDimensions(svg);
  if (width > limit || height > limit) {
    throw new Error(
      `Rendered SVG is ${Math.round(width)}x${Math.round(height)}px, which exceeds the maximum allowed size of ${limit}px.`
    );
  }
}

/**
 * Parses and sanitizes an untrusted SVG string into a standalone SVG element
 * without using innerHTML or allowing active/unsafe nodes and URLs.
 */
export function parseAndSanitizeSvg(
  svgString: string,
  targetDoc: Document = document,
  options: SvgSanitizeOptions = {}
): SVGSVGElement {
  const ParserCtor = targetDoc.defaultView?.DOMParser ?? DOMParser;
  const parser = new ParserCtor();
  const parsed = parser.parseFromString(svgString, 'image/svg+xml');

  if (parsed.querySelector('parsererror')) {
    throw new Error('Invalid SVG markup (XML parse error)');
  }

  const root = parsed.documentElement;
  if (!root || root.localName.toLowerCase() !== 'svg' || root.namespaceURI !== SVG_NS) {
    throw new Error('Rendered output is not a valid <svg> document');
  }

  sanitizeSvgElement(root);
  assertSvgWithinMaxDimension(root, options.maxDimension);
  return targetDoc.importNode(root, true) as unknown as SVGSVGElement;
}

/**
 * Parses, sanitizes, and re-serializes an SVG string so it can be cached and
 * later mounted through parseAndSanitizeSvg without ever touching innerHTML.
 */
export function sanitizeSvgString(
  svgString: string,
  targetDoc: Document = document,
  options: SvgSanitizeOptions = {}
): string {
  const sanitized = parseAndSanitizeSvg(svgString, targetDoc, options);
  const SerializerCtor = targetDoc.defaultView?.XMLSerializer ?? XMLSerializer;
  return new SerializerCtor().serializeToString(sanitized);
}
