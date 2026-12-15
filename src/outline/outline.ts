// A note's heading tree, and the edits that move whole sections around in
// it. Plain strings in and out, no Obsidian API, so every edit can be
// tested on its own before it ever touches a real note.
//
// A section is a heading and everything under it up to the next heading of
// the same or a higher level. Sections nest: an H3 under an H2 is a child of
// that H2. Moving a section always moves its whole subtree, and the heading
// levels inside it shift together, so the shape of the subtree is kept.

const FENCE = /^\s*(`{3,}|~{3,})/;
const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;

export const MAX_LEVEL = 6;

export interface Heading {
  level: number;
  text: string;
  line: number;
}

// One heading and everything under it. [line, end) is its range of lines,
// children included.
export interface Section {
  id: string;
  level: number;
  text: string;
  line: number;
  end: number;
  parent: Section | null;
  children: Section[];
  depth: number;
}

export interface Outline {
  lines: string[];
  bodyStart: number;
  title: Heading | null;
  baseLevel: number;
  roots: Section[];
  sections: Section[];
  headings: Heading[];
}

// Which lines belong to a fenced code block, its fences included.
export function codeLines(lines: string[], from = 0): boolean[] {
  const out = lines.map(() => false);
  let fence: string | null = null;
  for (let i = from; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, '');
    const f = FENCE.exec(line);
    out[i] = fence !== null || f !== null;
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
    } else if (f) {
      fence = f[1];
    }
  }
  return out;
}

// {lines, bodyStart, title, baseLevel, roots, sections}
//
// - bodyStart: first line after the frontmatter.
// - title: the one H1 that names the whole document, when the note has a
//   single H1 above deeper headings; it is not a section of its own.
// - baseLevel: the level of top-level sections.
// - roots: top-level sections in file order; each section is
//   {id, level, text, line, end, parent, children, depth}, where [line, end)
//   is its range of lines, children included.
export function parseOutline(content: string): Outline {
  const lines = content.split('\n');
  let bodyStart = 0;
  if (lines[0]?.replace(/\r$/, '') === '---') {
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i].replace(/\r$/, '');
      if (l === '---' || l === '...') {
        bodyStart = i + 1;
        break;
      }
    }
  }

  const headings: Heading[] = [];
  const code = codeLines(lines, bodyStart);
  for (let i = bodyStart; i < lines.length; i++) {
    if (code[i]) continue;
    const line = lines[i].replace(/\r$/, '');
    const h = HEADING.exec(line);
    if (h) headings.push({ level: h[1].length, text: h[2].trim(), line: i });
  }

  let title: Heading | null = null;
  const h1s = headings.filter((h) => h.level === 1);
  if (h1s.length === 1 && headings.some((h) => h.level > 1) && headings[0] === h1s[0]) title = h1s[0];
  const body = headings.filter((h) => h !== title);
  const baseLevel = body.length ? Math.min(...body.map((h) => h.level)) : 2;

  // Stable ids from the heading text and how many headings before it share
  // that text, so an edit elsewhere in the note does not rename every node.
  const seen = new Map<string, number>();
  const sections = body.map((h, k): Section => {
    const n = (seen.get(h.text) ?? 0) + 1;
    seen.set(h.text, n);
    let end = lines.length;
    for (let j = k + 1; j < body.length; j++) {
      if (body[j].level <= h.level) {
        end = body[j].line;
        break;
      }
    }
    return { id: n > 1 ? `${h.text}#${n}` : h.text, level: h.level, text: h.text, line: h.line, end, parent: null, children: [], depth: 0 };
  });

  const roots: Section[] = [];
  const stack: Section[] = [];
  for (const s of sections) {
    while (stack.length && stack[stack.length - 1].level >= s.level) stack.pop();
    const parent = stack[stack.length - 1] ?? null;
    s.parent = parent;
    s.depth = parent ? parent.depth + 1 : 0;
    (parent ? parent.children : roots).push(s);
    stack.push(s);
  }

  return { lines, bodyStart, title, baseLevel, roots, sections, headings: body };
}

const findSection = (outline: Outline, line: number) => outline.sections.find((s) => s.line === line) ?? null;

// Whether `section` is `maybeAncestor` or anywhere under it.
export const isInside = (section: Section, maybeAncestor: Section): boolean => {
  for (let s: Section | null = section; s; s = s.parent) if (s === maybeAncestor) return true;
  return false;
};

// Deepest heading level found in a subtree.
const deepestLevel = (s: Section): number => Math.max(s.level, ...s.children.map(deepestLevel));

// Level a section gets when it becomes a child of `parent`, or a top-level
// section when `parent` is null: the level its new siblings already use, or
// one below the parent when it has none yet.
function levelUnder(outline: Outline, parent: Section | null, except: Section[] = []) {
  const siblings = (parent ? parent.children : outline.roots).filter((c) => !except.includes(c));
  if (siblings.length) return siblings[0].level;
  return parent ? parent.level + 1 : outline.baseLevel;
}

// The note after a move, or unchanged with the reason it could not be done.
export interface MoveResult {
  content: string;
  problem: string | null;
}

// Where sections land: under `parentId` (null for the top level), right
// after its child `afterId` (null: first of all).
export interface MoveTarget {
  parentId: string | null;
  afterId: string | null;
}

// The sections that move when `ids` are picked, in the order of the note.
// One picked along with a section above it moves inside that one.
export function movingSections(outline: Outline, ids: string[]): Section[] {
  const picked = outline.sections.filter((s) => ids.includes(s.id));
  return picked.filter((s) => !picked.some((o) => o !== s && isInside(s, o)));
}

const GONE = 'The sections to move are gone from the note.';

// Moves sections, each with its whole subtree, to one place, one after
// another in the order of the note. Their heading levels shift to the level
// used there. Ids are section ids of `content`.
export function moveSections(content: string, ids: string[], target: MoveTarget): MoveResult {
  const outline = parseOutline(content);
  const { lines } = outline;
  const refuse = (problem: string): MoveResult => ({ content, problem });
  const find = (id: string | null) => (id === null ? null : outline.sections.find((s) => s.id === id) ?? null);

  const moving = movingSections(outline, ids);
  const parent = find(target.parentId);
  const after = find(target.afterId);
  if (!moving.length || (target.parentId !== null && !parent)) return refuse(GONE);
  if (parent && moving.some((s) => isInside(parent, s))) return refuse('A section cannot move into itself.');
  if (target.afterId !== null && (!after || after.parent !== parent || moving.includes(after))) return refuse('The drop place is gone from the note.');

  const level = levelUnder(outline, parent, moving);
  if (moving.some((s) => deepestLevel(s) + level - s.level > MAX_LEVEL)) return refuse('Markdown has no heading level below 6.');

  // Where they go, as a line number in the original text.
  const siblings = (parent ? parent.children : outline.roots).filter((s) => !moving.includes(s));
  const at = after ? after.end : siblings[0]?.line ?? parent?.end ?? moving[0].line;

  // Dropped where they already are.
  const last = moving[moving.length - 1];
  const together = moving.every((s, i) => s.level === level && (i === 0 || moving[i - 1].end === s.line));
  if (together && at >= moving[0].line && at <= last.end) return { content, problem: null };

  // Every moved block, with the headings in it shifted.
  const headingLines = new Set(outline.headings.map((h) => h.line));
  const block: string[] = [];
  for (const s of moving) {
    if (block.length) block.push('');
    const own = lines.slice(s.line, s.end).map((text, i) => (headingLines.has(s.line + i)
      ? text.replace(/^#{1,6}/, (hashes) => '#'.repeat(hashes.length + level - s.level))
      : text));
    while (own[own.length - 1].trim() === '') own.pop();
    block.push(...own);
  }

  const isMoved = (i: number) => moving.some((s) => i >= s.line && i < s.end);
  const before = lines.slice(0, at).filter((_, i) => !isMoved(i));
  const rest = lines.filter((_, i) => !isMoved(i));
  const moved = joinBlock(rest, before.length, block);
  // The last section may have taken the newline at the end with it.
  return { content: content.endsWith('\n') && !moved.endsWith('\n') ? `${moved}\n` : moved, problem: null };
}

// Where Promote puts a section: right after its parent, among the parent's
// siblings. Null for a top-level section.
export function promoteTarget(section: Section): MoveTarget | null {
  const { parent } = section;
  return parent ? { parentId: parent.parent?.id ?? null, afterId: parent.id } : null;
}

// Where Demote puts a section: last of the subsections of the sibling just
// before it. Null when it is the first.
export function demoteTarget(outline: Outline, section: Section): MoveTarget | null {
  const siblings = section.parent ? section.parent.children : outline.roots;
  const prev = siblings[siblings.indexOf(section) - 1];
  if (!prev) return null;
  return { parentId: prev.id, afterId: prev.children[prev.children.length - 1]?.id ?? null };
}

// Inserts `block` at `at`, keeping one blank line between it and the text
// on either side, and a trailing newline at the end of the note.
function joinBlock(rest: string[], at: number, block: string[]) {
  const body = [...block];
  while (body.length && body[body.length - 1].trim() === '') body.pop();
  const before = rest.slice(0, at);
  const after = rest.slice(at);
  const endsWithNewline = rest.length > 0 && rest[rest.length - 1] === '';
  if (before.length && before[before.length - 1].trim() !== '') before.push('');
  const out = [...before, ...body];
  if (after.length && after.some((l) => l.trim() !== '')) {
    if (after[0].trim() !== '') out.push('');
    out.push(...after);
  } else if (endsWithNewline || after.length) {
    out.push('');
  }
  return out.join('\n');
}

// Heading text that keeps the note's structure: one line, and not empty.
export function headingProblem(text: string): string | null {
  if (!text.trim()) return 'Enter a title.';
  if (/[\r\n]/.test(text)) return 'A heading is one line.';
  return null;
}

// Gives the heading on `line` the text `text`, keeping its level and any
// block id at the end of the line.
export function renameHeading(content: string, line: number, text: string): string {
  const outline = parseOutline(content);
  const section = findSection(outline, line);
  if (!section || headingProblem(text)) return content;
  const lines = [...outline.lines];
  const old = lines[line];
  const cr = old.endsWith('\r') ? '\r' : '';
  const tail = /(\s\^[A-Za-z0-9-]+)\s*\r?$/.exec(old);
  lines[line] = `${'#'.repeat(section.level)} ${text.trim()}${tail ? tail[1] : ''}${cr}`;
  return lines.join('\n');
}

// Adds an empty section titled `text` as child number `index` of the
// section on `parentLine`, or as top-level section number `index` when that
// is null, at the level its new siblings use. Returns the new content, or
// the old content when the level would pass 6.
export function insertSection(content: string, parentLine: number | null, index: number, text: string): string {
  const outline = parseOutline(content);
  const parent = parentLine === null ? null : findSection(outline, parentLine);
  if ((parentLine !== null && !parent) || headingProblem(text)) return content;
  const level = levelUnder(outline, parent);
  if (level > MAX_LEVEL) return content;
  const siblings = parent ? parent.children : outline.roots;
  let at;
  if (index < siblings.length) at = siblings[Math.max(0, index)].line;
  else if (parent) at = parent.end;
  else at = outline.lines.length;
  return joinBlock([...outline.lines], at, [`${'#'.repeat(level)} ${text.trim()}`]);
}
