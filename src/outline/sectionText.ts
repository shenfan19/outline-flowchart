// The text a section holds itself, without its subsections, and what the
// canvas shows of it: a preview, a word count and its tags. Plain strings
// in and out, no Obsidian API.

import type { Outline, Section } from './outline.ts';

export interface SectionText {
  text: string;
  words: number;
  tags: string[];
}

const BLOCK_ID_LINE = /^\^[A-Za-z0-9-]+\s*$/;
const FENCE = /^\s*(`{3,}|~{3,})/;
const TAG = /(?:^|[\s(])#([\p{L}\p{N}_/-]*[\p{L}_/-][\p{L}\p{N}_/-]*)/gu;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

// Lines of `section`'s own text: from under its heading to its first
// subsection, without block id lines.
export function ownLines(lines: string[], section: Section): string[] {
  const stop = section.children.length ? section.children[0].line : section.end;
  const out: string[] = [];
  for (let i = section.line + 1; i < stop; i++) {
    const line = lines[i].replace(/\r$/, '');
    if (BLOCK_ID_LINE.test(line.trim())) continue;
    out.push(line);
  }
  return out;
}

// One line of Markdown as plain words: no list or quote marks, no emphasis,
// links shown by their text.
const plainLine = (line: string): string => line
  .replace(/^\s*(?:>\s*)+/, '')
  .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?/, '')
  .replace(/!?\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
  .replace(/!?\[\[([^\]]*)\]\]/g, '$1')
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/(\*\*|__|~~|==|`)/g, '')
  .replace(/(^|\W)[*_](\S)/g, '$1$2')
  .replace(/(\S)[*_](\W|$)/g, '$1$2')
  .trim();

// The section's own text as plain prose, code blocks left out, in one
// string with a space between lines.
export function plainText(lines: string[], section: Section): string {
  const out: string[] = [];
  let fence: string | null = null;
  for (const line of ownLines(lines, section)) {
    const f = FENCE.exec(line);
    if (fence) {
      if (f && f[1][0] === fence[0]) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    const text = plainLine(line);
    if (text) out.push(text);
  }
  return out.join(' ');
}

// Words in `text`: each Chinese, Japanese or Korean character counts as
// one, and so does each run of other letters or digits.
export function wordCount(text: string): number {
  const cjk = (text.match(CJK) ?? []).length;
  const rest = text.replace(CJK, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
  return cjk + rest.length;
}

// Tags in the section's heading and own text, without the #, in order of
// first appearance.
export function tagsOf(lines: string[], section: Section): string[] {
  const text = [section.text, ...ownLines(lines, section)].join('\n');
  const tags: string[] = [];
  for (const m of text.matchAll(TAG)) if (!tags.includes(m[1])) tags.push(m[1]);
  return tags;
}

// {id -> {text, words, tags}} for every section of a parsed outline.
export function sectionTexts(outline: Outline): Map<string, SectionText> {
  const out = new Map<string, SectionText>();
  for (const s of outline.sections) {
    const text = plainText(outline.lines, s);
    out.set(s.id, { text, words: wordCount(text), tags: tagsOf(outline.lines, s) });
  }
  return out;
}
