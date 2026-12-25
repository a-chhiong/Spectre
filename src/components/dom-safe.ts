/**
 * Parses an HTML string into a DocumentFragment via DOMParser instead of using
 * an innerHTML assignment sink. Callers remain responsible for sanitizing any
 * untrusted markup (for example with DOMPurify) before calling this helper.
 */
export function htmlToFragment(html: string, targetDoc: Document = document): DocumentFragment {
  const ParserCtor = targetDoc.defaultView?.DOMParser ?? DOMParser;
  const parsed = new ParserCtor().parseFromString(String(html || ''), 'text/html');
  const fragment = targetDoc.createDocumentFragment();
  for (const node of Array.from(parsed.body.childNodes)) {
    fragment.appendChild(targetDoc.importNode(node, true));
  }
  return fragment;
}
