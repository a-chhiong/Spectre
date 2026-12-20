import hljs from 'highlight.js/lib/core';
import type { LanguageFn } from 'highlight.js';
import bash from 'highlight.js/lib/languages/bash';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import diff from 'highlight.js/lib/languages/diff';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import go from 'highlight.js/lib/languages/go';
import graphql from 'highlight.js/lib/languages/graphql';
import http from 'highlight.js/lib/languages/http';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import markdown from 'highlight.js/lib/languages/markdown';
import plaintext from 'highlight.js/lib/languages/plaintext';
import protobuf from 'highlight.js/lib/languages/protobuf';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import shell from 'highlight.js/lib/languages/shell';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';

const LANGUAGES: Record<string, LanguageFn> = {
  bash,
  csharp,
  css,
  diff,
  dockerfile,
  go,
  graphql,
  http,
  java,
  javascript,
  json,
  markdown,
  plaintext,
  protobuf,
  python,
  rust,
  shell,
  sql,
  typescript,
  xml,
  yaml
};

for (const [name, definition] of Object.entries(LANGUAGES)) {
  hljs.registerLanguage(name, definition);
}

/**
 * Safely syntax-highlight a fenced code block element without throwing on unknown languages.
 */
export function highlightCodeBlock(block: HTMLElement | null | undefined): void {
  if (!block) return;
  // Diff fences are rendered with explicit line-level spans; keep them intact.
  if (block.closest('pre.spectre-diff')) return;
  try {
    hljs.highlightElement(block);
  } catch {
    // Ignore unregistered language errors gracefully
  }
}

export default hljs;
