import type { Element, ElementContent, Root } from 'hast';
import { createLowlight } from 'lowlight';
import bash from 'highlight.js/lib/languages/bash';
import diff from 'highlight.js/lib/languages/diff';
import go from 'highlight.js/lib/languages/go';
import json from 'highlight.js/lib/languages/json';
import python from 'highlight.js/lib/languages/python';
import ini from 'highlight.js/lib/languages/ini';
import yaml from 'highlight.js/lib/languages/yaml';

/**
 * Only the languages beanstalk bodies use. `rehype-highlight` was not used
 * because it statically imports lowlight's 37-language `common` set, which a
 * bundler cannot drop. `toml` is highlight.js's `ini` grammar (its alias).
 */
const lowlight = createLowlight({ bash, diff, go, json, python, ini, yaml });

/**
 * Size guard. highlight.js grammars (ini/toml, bash) go quadratic on one long
 * unbroken line: ~5 s for 40,000 chars of ini, and the preview freezes while
 * it runs. Blocks over either limit stay plain text.
 */
export const MAX_HIGHLIGHT_CHARS = 20_000;
export const MAX_HIGHLIGHT_LINE = 1_000;

function tooLarge(text: string): boolean {
  if (text.length > MAX_HIGHLIGHT_CHARS) return true;
  return text.split('\n').some((l) => l.length > MAX_HIGHLIGHT_LINE);
}

function textOf(node: ElementContent): string {
  if (node.type === 'text') return node.value;
  if (node.type === 'element') return node.children.map(textOf).join('');
  return '';
}

function languageOf(code: Element): string | null {
  const classes = code.properties?.className;
  if (!Array.isArray(classes)) return null;
  for (const c of classes) {
    if (typeof c === 'string' && c.startsWith('language-')) return c.slice(9);
  }
  return null;
}

function walk(node: Root | Element): void {
  for (const child of node.children) {
    if (child.type !== 'element') continue;
    if (child.tagName === 'pre') {
      const code = child.children.find(
        (c): c is Element => c.type === 'element' && c.tagName === 'code',
      );
      const lang = code ? languageOf(code) : null;
      // Unknown or missing language: leave the block as plain text.
      if (code && lang && lowlight.registered(lang)) {
        try {
          const text = textOf(code);
          if (tooLarge(text)) continue;
          const result = lowlight.highlight(lang, text);
          code.children = result.children as ElementContent[];
          const classes = code.properties.className as string[];
          code.properties.className = ['hljs', ...classes];
        } catch {
          // A grammar failure must never break the preview; stay plain.
        }
      }
    } else {
      walk(child);
    }
  }
}

/**
 * rehype plugin: syntax-highlight fenced code blocks that name a registered
 * language. Output is only text nodes and `<span class="hljs-*">` elements, so
 * it cannot introduce raw HTML (no rehype-raw anywhere in the pipeline).
 */
export function rehypeHighlight() {
  return (tree: Root) => walk(tree);
}
