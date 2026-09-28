// Joining blocks into the manuscript, and the small text measures shown on
// each block. No Obsidian API here.

export function stripFrontmatter(text) {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/, '');
}

// `blocks` in reading order, each {name, kind, body}. Blocks not written yet
// (kind "missing") are skipped. With `headings` set to 1..6, each block
// starts with its name as a heading of that level.
export function buildManuscript(blocks, { headings = 0, separator = '' } = {}) {
  const level = Number(headings);
  const parts = [];
  for (const block of blocks) {
    if (block.kind === 'missing') continue;
    const body = (block.body ?? '').trim();
    const part = level >= 1 && level <= 6
      ? `${'#'.repeat(level)} ${block.name}${body ? `\n\n${body}` : ''}`
      : body;
    if (part) parts.push(part);
  }
  const joiner = separator ? `\n\n${separator}\n\n` : '\n\n';
  return parts.length > 0 ? `${parts.join(joiner)}\n` : '';
}

const CJK = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/g;

// Every CJK character counts as one word, and so does every run of letters
// or digits in other scripts, so a mixed Chinese/English draft gets a
// sensible count.
export function countWords(text) {
  const cjk = (text.match(CJK) || []).length;
  const other = (text.replace(CJK, ' ').match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
  return cjk + other;
}

const PREVIEW_LENGTH = 60;

// First line of actual prose, with the most common Markdown marks removed.
export function previewOf(text) {
  for (const raw of text.split('\n')) {
    const line = raw
      .replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+(\[.\]\s+)?|\d+[.)]\s+)/, '')
      .replace(/!?\[\[([^\]|]*)\|?([^\]]*)\]\]/g, (_, target, alias) => alias || target)
      .replace(/[*_`~=]/g, '')
      .trim();
    if (line && !/^(```|~~~|%%)/.test(raw.trim())) {
      return line.length > PREVIEW_LENGTH ? `${line.slice(0, PREVIEW_LENGTH)}…` : line;
    }
  }
  return '';
}
