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

// {lines, bodyStart, title, baseLevel, roots, sections}
//
// - bodyStart: first line after the frontmatter.
// - title: the one H1 that names the whole document, when the note has a
//   single H1 above deeper headings; it is not a section of its own.
// - baseLevel: the level of top-level sections.
// - roots: top-level sections in file order; each section is
//   {id, level, text, line, end, parent, children, depth}, where [line, end)
//   is its range of lines, children included.
export function parseOutline(content) {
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

  const headings = [];
  let fence = null;
  for (let i = bodyStart; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, '');
    const f = FENCE.exec(line);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    const h = HEADING.exec(line);
    if (h) headings.push({ level: h[1].length, text: h[2].trim(), line: i });
  }

  let title = null;
  const h1s = headings.filter((h) => h.level === 1);
  if (h1s.length === 1 && headings.some((h) => h.level > 1) && headings[0] === h1s[0]) title = h1s[0];
  const body = headings.filter((h) => h !== title);
  const baseLevel = body.length ? Math.min(...body.map((h) => h.level)) : 2;

  // Stable ids from the heading text and how many headings before it share
  // that text, so an edit elsewhere in the note does not rename every node.
  const seen = new Map();
  const sections = body.map((h, k) => {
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

  const roots = [];
  const stack = [];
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

const findSection = (outline, line) => outline.sections.find((s) => s.line === line) ?? null;

const isInside = (section, maybeAncestor) => {
  for (let s = section; s; s = s.parent) if (s === maybeAncestor) return true;
  return false;
};

// Deepest heading level found in a subtree.
const deepestLevel = (s) => Math.max(s.level, ...s.children.map(deepestLevel));

// Level a section gets when it becomes a child of `parent`, or a top-level
// section when `parent` is null: the level its new siblings already use, or
// one below the parent when it has none yet.
function levelUnder(outline, parent, except) {
  const siblings = (parent ? parent.children : outline.roots).filter((c) => c !== except);
  if (siblings.length) return siblings[0].level;
  return parent ? parent.level + 1 : outline.baseLevel;
}

// Why a move cannot be done, or null when it can.
export function moveProblem(content, fromLine, toParentLine) {
  const outline = parseOutline(content);
  const section = findSection(outline, fromLine);
  if (!section) return 'No heading on that line.';
  const parent = toParentLine === null ? null : findSection(outline, toParentLine);
  if (toParentLine !== null && !parent) return 'No heading at the drop target.';
  if (parent && isInside(parent, section)) return 'A section cannot move into itself.';
  const delta = levelUnder(outline, parent, section) - section.level;
  if (deepestLevel(section) + delta > MAX_LEVEL) return 'Markdown has no heading level below 6.';
  return null;
}

// Moves the section whose heading is on `fromLine`, with its whole subtree,
// to be child number `index` of the section whose heading is on
// `toParentLine`, or top-level section number `index` when that is null.
// `index` counts the new siblings without the moved section itself. Returns
// the new content, or the old content unchanged when the move is not
// possible (see moveProblem).
export function moveSection(content, fromLine, toParentLine, index) {
  if (moveProblem(content, fromLine, toParentLine)) return content;
  const outline = parseOutline(content);
  const { lines } = outline;
  const section = findSection(outline, fromLine);
  const parent = toParentLine === null ? null : findSection(outline, toParentLine);
  const delta = levelUnder(outline, parent, section) - section.level;

  // The moved block, with every heading in it shifted by `delta`.
  const headingLines = new Set(outline.headings.map((h) => h.line));
  const block = lines.slice(section.line, section.end).map((text, i) => {
    if (!delta || !headingLines.has(section.line + i)) return text;
    return text.replace(/^#{1,6}/, (hashes) => '#'.repeat(hashes.length + delta));
  });

  // Where it goes, as a line number in the original text: before the new
  // next sibling, or at the end of the parent (the end of the note for a
  // top-level move).
  const siblings = (parent ? parent.children : outline.roots).filter((c) => c !== section);
  let at;
  if (index < siblings.length) at = siblings[Math.max(0, index)].line;
  else if (parent) at = parent.end;
  else at = lines.length;
  if (at >= section.line && at <= section.end) {
    // Dropped where it already is.
    if (!delta) return content;
    at = section.line;
  }

  const rest = [...lines.slice(0, section.line), ...lines.slice(section.end)];
  const insertAt = at > section.line ? at - (section.end - section.line) : at;
  return joinBlock(rest, insertAt, block);
}

// Inserts `block` at `at`, keeping one blank line between it and the text
// on either side, and a trailing newline at the end of the note.
function joinBlock(rest, at, block) {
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

// Where a section can go one level up: right after its parent, among the
// parent's siblings. Null for a top-level section.
export function promoteTarget(content, line) {
  const outline = parseOutline(content);
  const section = findSection(outline, line);
  if (!section?.parent) return null;
  const parent = section.parent;
  const grand = parent.parent;
  const siblings = (grand ? grand.children : outline.roots);
  return { parentLine: grand ? grand.line : null, index: siblings.indexOf(parent) + 1 };
}

// Where a section can go one level down: as the last child of the section
// just before it at the same level. Null when there is none.
export function demoteTarget(content, line) {
  const outline = parseOutline(content);
  const section = findSection(outline, line);
  if (!section) return null;
  const siblings = section.parent ? section.parent.children : outline.roots;
  const i = siblings.indexOf(section);
  if (i <= 0) return null;
  const prev = siblings[i - 1];
  return { parentLine: prev.line, index: prev.children.length };
}

export function promoteSection(content, line) {
  const t = promoteTarget(content, line);
  return t ? moveSection(content, line, t.parentLine, t.index) : content;
}

export function demoteSection(content, line) {
  const t = demoteTarget(content, line);
  return t ? moveSection(content, line, t.parentLine, t.index) : content;
}

// Heading text that keeps the note's structure: one line, and not empty.
export function headingProblem(text) {
  if (!text.trim()) return 'Enter a title.';
  if (/[\r\n]/.test(text)) return 'A heading is one line.';
  return null;
}

// Gives the heading on `line` the text `text`, keeping its level and any
// block id at the end of the line.
export function renameHeading(content, line, text) {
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
export function insertSection(content, parentLine, index, text) {
  const outline = parseOutline(content);
  const parent = parentLine === null ? null : findSection(outline, parentLine);
  if ((parentLine !== null && !parent) || headingProblem(text)) return content;
  const level = levelUnder(outline, parent, null);
  if (level > MAX_LEVEL) return content;
  const siblings = parent ? parent.children : outline.roots;
  let at;
  if (index < siblings.length) at = siblings[Math.max(0, index)].line;
  else if (parent) at = parent.end;
  else at = outline.lines.length;
  return joinBlock([...outline.lines], at, [`${'#'.repeat(level)} ${text.trim()}`]);
}
