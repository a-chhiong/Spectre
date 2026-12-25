import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import {
  getSvgDimensions,
  parseAndSanitizeSvg,
  sanitizeSvgString,
} from '../packages/preview/rendering/svg-sanitizer';

function createDocument(): Document {
  return new JSDOM('<!DOCTYPE html><html><body></body></html>').window.document;
}

describe('parseAndSanitizeSvg with PlantUML-like output', () => {
  it('preserves valid SVG geometry, safe links, internal <use>, safe styles, and raster data images', () => {
    const doc = createDocument();
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <defs><rect id="box" width="10" height="10"/></defs>
        <!-- comment stripped -->
        <style>.node path { fill: #fff; stroke: url(#gradient); }</style>
        <g>
          <a href="https://plantuml.com"><text x="10" y="20">Docs</text></a>
          <use href="#box"/>
          <image href="data:image/png;base64,iVBORw0KGgo="/>
        </g>
        <?plantuml-src abc123?>
      </svg>
    `;

    const el = parseAndSanitizeSvg(svg, doc);
    expect(el.tagName.toLowerCase()).toBe('svg');
    expect(el.querySelector('a')?.getAttribute('href')).toBe('https://plantuml.com');
    expect(el.querySelector('use')?.getAttribute('href')).toBe('#box');
    expect(el.querySelector('image')?.getAttribute('href')).toBe(
      'data:image/png;base64,iVBORw0KGgo='
    );
    expect(el.querySelector('style')?.textContent).toContain('url(#gradient)');
    expect(el.innerHTML).not.toContain('comment stripped');
  });

  it('strips active elements, event handlers, unsafe URL schemes, external <use>, and malicious animations', () => {
    const doc = createDocument();
    const malicious = `
      <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="alert(1)">
        <script>alert(1)</script>
        <iframe src="https://evil.test"></iframe>
        <foreignObject width="10" height="10"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(1)"/></body></foreignObject>
        <g onclick="alert(2)">
          <a id="badLink" href="javascript:alert(3)"><text>Click</text></a>
          <a id="badData" xlink:href="data:text/html,&lt;script&gt;alert(4)&lt;/script&gt;"><text>Data</text></a>
          <use id="extUse" href="https://evil.test/sprite.svg#icon"/>
          <animate id="badAnim" attributeName="href" to="javascript:alert(5)"/>
          <set id="badSet" attributeName="onbegin" to="alert(6)"/>
          <style>@import url("https://evil.test/x.css");</style>
          <rect id="badStyle" style="background: url(https://evil.test/track.png)" width="5" height="5"/>
          <rect id="protoRel" href="//evil.test/x" width="5" height="5"/>
        </g>
      </svg>
    `;

    const el = parseAndSanitizeSvg(malicious, doc);
    expect(el.getAttribute('onload')).toBeNull();
    expect(el.querySelector('script')).toBeNull();
    expect(el.querySelector('iframe')).toBeNull();
    expect(el.querySelector('foreignObject')).toBeNull();
    expect(el.querySelector('g')?.getAttribute('onclick')).toBeNull();
    expect(el.querySelector('#badLink')?.getAttribute('href')).toBeNull();
    expect(el.querySelector('#badData')?.getAttribute('xlink:href')).toBeNull();
    expect(el.querySelector('#extUse')).toBeNull();
    expect(el.querySelector('#badAnim')).toBeNull();
    expect(el.querySelector('#badSet')).toBeNull();
    expect(el.querySelector('style')).toBeNull();
    expect(el.querySelector('#badStyle')?.getAttribute('style')).toBeNull();
    expect(el.querySelector('#protoRel')?.getAttribute('href')).toBeNull();
  });

  it('rejects malformed XML and non-SVG roots', () => {
    const doc = createDocument();
    expect(() => parseAndSanitizeSvg('<svg><unclosed></svg>', doc)).toThrow();
    expect(() =>
      parseAndSanitizeSvg('<div xmlns="http://www.w3.org/1999/xhtml">hi</div>', doc)
    ).toThrow();
  });

  it('enforces the maxDimension fail-safe and allows 0 to disable it', () => {
    const doc = createDocument();
    const huge = '<svg xmlns="http://www.w3.org/2000/svg" width="9000" height="100"><rect width="10" height="10"/></svg>';
    expect(getSvgDimensions(parseAndSanitizeSvg(huge, doc))).toEqual({
      width: 9000,
      height: 100,
    });
    expect(() => parseAndSanitizeSvg(huge, doc, { maxDimension: 8192 })).toThrow(
      /maximum allowed size/
    );
    expect(() => parseAndSanitizeSvg(huge, doc, { maxDimension: 0 })).not.toThrow();
    expect(() => parseAndSanitizeSvg(huge, doc, { maxDimension: 9000 })).not.toThrow();
    expect(() =>
      parseAndSanitizeSvg(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 9000"><rect/></svg>',
        doc,
        { maxDimension: 8192 }
      )
    ).toThrow(/maximum allowed size/);
  });

  it('can re-serialize sanitized SVG for the render cache', () => {
    const doc = createDocument();
    const sanitized = sanitizeSvgString(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>x</script><rect width="10" height="10" onclick="x"/></svg>',
      doc
    );
    expect(sanitized).toContain('<svg');
    expect(sanitized).toContain('<rect');
    expect(sanitized).not.toContain('script');
    expect(sanitized).not.toContain('onclick');
  });
});

describe('parseAndSanitizeSvg with Mermaid output', () => {
  const MERMAID_STYLE_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" id="spectre-mermaid-test" viewBox="0 0 120 40">' +
    '<style>#spectre-mermaid-test .node rect { fill: #ECECFF; stroke: #9370DB; }</style>' +
    '<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="8" refY="4">' +
    '<path d="M0,0 L8,4 L0,8 Z"/></marker></defs>' +
    '<g class="node"><rect x="0" y="0" width="60" height="30"/>' +
    '<text x="8" y="20">Start</text></g>' +
    '<path d="M60,15 L100,15" marker-end="url(#arrow)"/>' +
    '</svg>';

  it('keeps Mermaid styles, markers, shapes, and text', () => {
    const doc = createDocument();
    const sanitized = parseAndSanitizeSvg(MERMAID_STYLE_SVG, doc);
    const serialized = new doc.defaultView!.XMLSerializer().serializeToString(sanitized);

    expect(serialized).toContain('<style>');
    expect(serialized).toContain('url(#arrow)');
    expect(serialized).toContain('<marker');
    expect(serialized).toContain('<rect');
    expect(serialized).toContain('<text');
  });

  it('strips active content and unsafe URLs from Mermaid-style SVG', () => {
    const doc = createDocument();
    const sanitized = parseAndSanitizeSvg(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
        '<script>alert(1)</script>' +
        '<foreignObject><div>x</div></foreignObject>' +
        '<a href="javascript:alert(1)"><text>link</text></a>' +
        '<rect onclick="alert(1)" width="10" height="10"/>' +
        '</svg>',
      doc
    );
    const serialized = new doc.defaultView!.XMLSerializer().serializeToString(sanitized);

    expect(serialized).not.toContain('<script');
    expect(serialized).not.toContain('foreignObject');
    expect(serialized).not.toContain('javascript:');
    expect(serialized).not.toContain('onclick');
  });
});
