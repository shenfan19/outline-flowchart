// Takes out what versions before 0.7 wrote into notes: the [!flow] callout
// and the ^of- block ids under headings.

import { codeLines, parseOutline } from './outline.ts';

const CALLOUT_START = /^>\s*\[!flow\]/i;
const ITEM = /\[\[#\^of-[A-Za-z0-9-]+(?:\|[^\]]*)?\]\]/.source;
const LINK_LINE = new RegExp(`^>\\s*-\\s*${ITEM}(?:\\s*->\\s*${ITEM})+\\s*$`);
const EMPTY_LINE = /^>\s*$/;
const ID_LINE = /^\^(of-[A-Za-z0-9-]+)\s*$/;
const ID_LINK = /#\^(of-[A-Za-z0-9-]+)/g;

// Ids of this plugin that `text` links to.
export const linkedIds = (text: string): string[] => [...text.matchAll(ID_LINK)].map((m) => m[1]);

// The note without them. A callout that holds anything else stays, and so
// does an id that the rest of the note, or `usedElsewhere`, links to.
export function removeFlowLinks(content: string, usedElsewhere: Iterable<string> = []): string {
  const { lines, bodyStart, title, sections } = parseOutline(content);
  const code = codeLines(lines, bodyStart);
  const drop = new Set<number>();

  for (let i = bodyStart; i < lines.length; i++) {
    if (code[i] || !CALLOUT_START.test(lines[i])) continue;
    let end = i + 1;
    while (end < lines.length && lines[end].startsWith('>')) end++;
    if (lines.slice(i + 1, end).every((l) => LINK_LINE.test(l) || EMPTY_LINE.test(l))) {
      for (let k = i; k < end; k++) drop.add(k);
      // One of the two blank lines around it goes too.
      const blankBefore = i === bodyStart || lines[i - 1].trim() === '';
      if (blankBefore && end < lines.length - 1 && lines[end].trim() === '') drop.add(end);
    }
    i = end - 1;
  }

  const used = new Set([...usedElsewhere, ...linkedIds(lines.filter((_, i) => !drop.has(i)).join('\n'))]);
  for (const heading of title ? [title, ...sections] : sections) {
    const i = lines[heading.line + 1]?.trim() === '' ? heading.line + 2 : heading.line + 1;
    const id = ID_LINE.exec(lines[i] ?? '')?.[1];
    if (id && !used.has(id)) drop.add(i);
  }
  return drop.size ? lines.filter((_, i) => !drop.has(i)).join('\n') : content;
}
