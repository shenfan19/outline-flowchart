// Links between headings and the order they give. Plain strings in and
// out, no Obsidian API.
//
// A linked heading carries a block id on the line right below it, followed
// by a blank line:
//
//   ## Rain
//   ^of-k3x9
//
//   It rained.
//
// Obsidian files that id under the heading itself, so [[#^of-k3x9]] jumps
// to the heading, the id is hidden in reading view and the heading text
// stays clean. An id written at the end of the heading line is read too.
//
// The links live in a callout near the top of the note, one per line:
//
//   > [!flow]- Flow
//   > - [[#^of-k3x9|Rain]] -> [[#^of-p2m4|Letter]]
//
// They are ordinary links, so Obsidian lists them in backlinks and the
// graph view. The text after | is the heading's title at the time of
// writing, for people reading the note; the id is what counts.

import { parseOutline } from './outline.js';
import { flowOrder } from '../flow/order.js';

const CALLOUT_START = /^>\s*\[!flow\][-+]?(.*)$/i;
const BLOCK_ID_LINE = /^\^([A-Za-z0-9-]+)\s*$/;
const HEADING_TAIL_ID = /\s\^([A-Za-z0-9-]+)\s*$/;
const WIKILINK = /\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;

// Headings with their block ids: {sections (from parseOutline, each with
// blockId and idLine when it has one), outline, callout: {start, end} or
// null, links: [{from, to, line}] as block ids}.
export function readLinks(content) {
  const outline = parseOutline(content);
  const { lines } = outline;

  for (const s of outline.sections) {
    s.blockId = null;
    s.idLine = null;
    const tail = HEADING_TAIL_ID.exec(lines[s.line].replace(/\r$/, ''));
    if (tail) {
      s.blockId = tail[1];
      continue;
    }
    // The id line right below the heading, or after one blank line, and
    // followed by a blank line or nothing (Obsidian ignores it otherwise).
    for (const i of [s.line + 1, s.line + 2]) {
      if (i >= s.end) break;
      const m = BLOCK_ID_LINE.exec(lines[i].replace(/\r$/, ''));
      if (m) {
        const next = lines[i + 1]?.replace(/\r$/, '');
        if (next === undefined || next.trim() === '' || i + 1 >= s.end) {
          s.blockId = m[1];
          s.idLine = i;
        }
        break;
      }
      if (lines[i].trim() !== '') break;
    }
  }

  let callout = null;
  for (let i = outline.bodyStart; i < lines.length; i++) {
    if (!CALLOUT_START.test(lines[i])) continue;
    let end = i + 1;
    while (end < lines.length && /^>/.test(lines[end])) end++;
    callout = { start: i, end };
    break;
  }

  const links = [];
  if (callout) {
    for (let i = callout.start + 1; i < callout.end; i++) {
      const parts = lines[i].replace(/^>\s?/, '').split('->');
      const ids = parts.map((part) => {
        const m = [...part.matchAll(WIKILINK)][0];
        if (!m) return null;
        const target = m[1].trim();
        const hash = target.indexOf('#^');
        // Links into other notes are kept in the file but not drawn yet.
        return hash === 0 ? target.slice(2) : null;
      });
      for (let k = 0; k + 1 < ids.length; k++) {
        if (ids[k] && ids[k + 1] && ids[k] !== ids[k + 1]) links.push({ from: ids[k], to: ids[k + 1], line: i });
      }
    }
  }
  return { outline, sections: outline.sections, lines, callout, links };
}

// Links between sections that exist, as {source, target} section ids,
// without duplicates.
export function sectionLinks(read) {
  const byBlock = new Map(read.sections.filter((s) => s.blockId).map((s) => [s.blockId, s]));
  const seen = new Set();
  const out = [];
  for (const { from, to } of read.links) {
    const a = byBlock.get(from);
    const b = byBlock.get(to);
    if (!a || !b || a === b) continue;
    const key = `${a.id}->${b.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ source: a.id, target: b.id });
  }
  return out;
}

const pathToRoot = (s) => {
  const path = [];
  for (let x = s; x; x = x.parent) path.unshift(x);
  return path;
};

// The reading order of every group of siblings, as Map(parent id or '' ->
// [section ids]). A link between two sections orders the two siblings that
// hold them under their closest common parent, so a link from a subsection
// of chapter A to one of chapter B puts A before B. Sections with no links
// keep their order in the note. Also returns the links that close a loop.
export function readingOrder(read) {
  const byId = new Map(read.sections.map((s) => [s.id, s]));
  const groups = new Map();
  const groupOf = (parent) => {
    const key = parent ? parent.id : '';
    if (!groups.has(key)) {
      const children = parent ? parent.children : read.outline.roots;
      groups.set(key, { ids: children.map((c) => c.id), edges: [] });
    }
    return groups.get(key);
  };
  groupOf(null);
  for (const s of read.sections) if (s.children.length) groupOf(s);

  for (const link of sectionLinks(read)) {
    const pa = pathToRoot(byId.get(link.source));
    const pb = pathToRoot(byId.get(link.target));
    let k = 0;
    while (k < pa.length && k < pb.length && pa[k] === pb[k]) k++;
    // One end holds the other: a heading linked to its own subsection says
    // nothing about the order of siblings.
    if (k === pa.length || k === pb.length) continue;
    const parent = k > 0 ? pa[k - 1] : null;
    groupOf(parent).edges.push({ source: pa[k].id, target: pb[k].id, link });
  }

  const order = new Map();
  const loopLinks = new Set();
  for (const [key, g] of groups) {
    const { order: ids, loopEdges } = flowOrder(g.ids, g.edges);
    order.set(key, ids);
    for (const e of g.edges) if (loopEdges.has(`${e.source}->${e.target}`)) loopLinks.add(`${e.link.source}->${e.link.target}`);
  }
  return { order, loopLinks };
}

// Block ids this plugin writes start with this, so export can tell them
// from ids the user wrote.
export const ID_PREFIX = 'of-';

const randomId = () => `${ID_PREFIX}${Math.random().toString(36).slice(2, 6)}`;

function newBlockId(read) {
  const used = new Set(read.sections.map((s) => s.blockId).filter(Boolean));
  let id = randomId();
  while (used.has(id)) id = randomId();
  return id;
}

// Where the callout goes when there is none yet: after the frontmatter, and
// after the note's title H1 when it has one.
function calloutInsertLine(read) {
  const { outline } = read;
  return outline.title ? outline.title.line + 1 : outline.bodyStart;
}

const linkText = (section) => `[[#^${section.blockId}|${section.text.replace(/[|\]]/g, ' ')}]]`;

// Adds a link from the section whose heading is on `fromLine` to the one on
// `toLine`: gives each a block id if it has none, and adds a line to the
// flow callout, creating the callout if needed. Returns the new content.
export function addLink(content, fromLine, toLine) {
  if (fromLine === toLine) return content;
  let read = readLinks(content);
  const lines = [...read.lines];
  const at = (line) => read.sections.find((s) => s.line === line);
  const from = at(fromLine);
  const to = at(toLine);
  if (!from || !to) return content;
  if (from.blockId && to.blockId && read.links.some((l) => l.from === from.blockId && l.to === to.blockId)) return content;

  // Block ids first, bottom-up so earlier line numbers stay valid. Lines
  // added above the callout move it down by as many.
  const missing = [from, to].filter((s) => !s.blockId).sort((a, b) => b.line - a.line);
  let calloutShift = 0;
  for (const s of missing) {
    s.blockId = newBlockId(read);
    const next = lines[s.line + 1];
    const idLines = [`^${s.blockId}`];
    // Obsidian only takes the id when a blank line (or nothing) follows it.
    if (next !== undefined && next.trim() !== '' && s.line + 1 < s.end) idLines.push('');
    lines.splice(s.line + 1, 0, ...idLines);
    if (read.callout && s.line < read.callout.start) calloutShift += idLines.length;
  }
  const entry = `> - ${linkText(from)} -> ${linkText(to)}`;

  if (read.callout) {
    lines.splice(read.callout.end + calloutShift, 0, entry);
    return lines.join('\n');
  }
  // A new callout, with a blank line on either side: without one after it,
  // the next paragraph would be read as part of the quote.
  const insertAt = calloutInsertLine(read);
  const block = ['> [!flow]- Flow', entry];
  if (insertAt > 0 && (lines[insertAt - 1] ?? '').trim() !== '') block.unshift('');
  if (lines[insertAt] === undefined || lines[insertAt].trim() !== '') block.push('');
  lines.splice(insertAt, 0, ...block);
  return lines.join('\n');
}

// Links every pair of neighbouring siblings in the order of the note, at
// every level: chapter to next chapter, and inside each frame subsection
// to next subsection. Used once, when a note without a flow callout is
// first opened, so it opens as a flow the user can then rewire. Returns the
// new content and how many links it added.
export function linkInNoteOrder(content) {
  const pairs = [];
  const collect = (children) => {
    for (let i = 0; i + 1 < children.length; i++) pairs.push([children[i].id, children[i + 1].id]);
    for (const c of children) collect(c.children);
  };
  collect(parseOutline(content).roots);
  let text = content;
  for (const [a, b] of pairs) {
    // Line numbers move as ids are added, so each pair is looked up anew.
    const sections = parseOutline(text).sections;
    const from = sections.find((s) => s.id === a);
    const to = sections.find((s) => s.id === b);
    if (from && to) text = addLink(text, from.line, to.line);
  }
  return { content: text, added: pairs.length };
}

// Removes every link from block id `from` to block id `to`. A chain line
// "A -> B -> C" losing A -> B keeps B -> C. The block ids stay on their
// headings; removing the last link leaves an empty callout, which the next
// link fills again.
export function removeLink(content, from, to) {
  const read = readLinks(content);
  if (!read.callout) return content;
  const lines = [...read.lines];
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const inCallout = i > read.callout.start && i < read.callout.end;
    if (!inCallout || !read.links.some((l) => l.line === i && l.from === from && l.to === to)) {
      out.push(lines[i]);
      continue;
    }
    const parts = lines[i].replace(/^>\s?(-\s*)?/, '').split('->').map((p) => p.trim());
    const idOf = (part) => [...part.matchAll(WIKILINK)][0]?.[1]?.trim().replace(/^#\^/, '');
    let piece = [parts[0]];
    for (let k = 1; k < parts.length; k++) {
      if (idOf(parts[k - 1]) === from && idOf(parts[k]) === to) {
        if (piece.length > 1) out.push(`> - ${piece.join(' -> ')}`);
        piece = [];
      }
      piece.push(parts[k]);
    }
    if (piece.length > 1) out.push(`> - ${piece.join(' -> ')}`);
  }
  return out.join('\n');
}

// Titles in the callout written as the headings read now, so the note stays
// readable after headings are renamed.
export function refreshLinkTitles(content) {
  const read = readLinks(content);
  if (!read.callout) return content;
  const byBlock = new Map(read.sections.filter((s) => s.blockId).map((s) => [s.blockId, s]));
  const lines = [...read.lines];
  let changed = false;
  for (let i = read.callout.start + 1; i < read.callout.end; i++) {
    const next = lines[i].replace(WIKILINK, (whole, target, title) => {
      const t = target.trim();
      const s = t.startsWith('#^') ? byBlock.get(t.slice(2)) : null;
      if (!s) return whole;
      const fresh = linkText(s);
      return fresh === whole ? whole : fresh;
    });
    if (next !== lines[i]) {
      lines[i] = next;
      changed = true;
    }
  }
  return changed ? lines.join('\n') : content;
}

// The note with every group of sibling sections put in reading order. The
// text before the first heading, including the callout, stays first; each
// section keeps its own text above its subsections.
export function reorderByFlow(content) {
  const read = readLinks(content);
  const { order } = readingOrder(read);
  const { lines, outline } = read;
  if (!outline.sections.length) return content;
  const byId = new Map(outline.sections.map((s) => [s.id, s]));
  const emit = (s, out) => {
    const ownEnd = s.children.length ? s.children[0].line : s.end;
    out.push(...trimBlock(lines.slice(s.line, ownEnd)), '');
    for (const id of order.get(s.id) ?? []) emit(byId.get(id), out);
  };
  const out = trimBlock(lines.slice(0, outline.sections[0].line));
  if (out.length) out.push('');
  for (const id of order.get('')) emit(byId.get(id), out);
  while (out.length && out[out.length - 1].trim() === '') out.pop();
  const result = `${out.join('\n')}\n`;
  return result === content || `${result}` === `${content}\n` ? content : result;
}

const trimBlock = (block) => {
  const b = [...block];
  while (b.length && b[b.length - 1].trim() === '') b.pop();
  return b;
};

// The manuscript: the note in reading order without the flow callout and
// without the block ids this plugin added (^of-...).
export function exportText(content) {
  const ordered = reorderByFlow(content);
  const read = readLinks(ordered);
  const drop = new Set();
  if (read.callout) for (let i = read.callout.start; i < read.callout.end; i++) drop.add(i);
  for (const s of read.sections) {
    if (s.idLine !== null && s.blockId?.startsWith(ID_PREFIX)) drop.add(s.idLine);
  }
  const kept = read.lines.filter((_, i) => !drop.has(i));
  // Collapse the blank lines the removals left behind.
  const out = [];
  for (const l of kept) {
    if (l.trim() === '' && out.length && out[out.length - 1].trim() === '') continue;
    out.push(l);
  }
  while (out.length && out[0].trim() === '') out.shift();
  return out.join('\n');
}
