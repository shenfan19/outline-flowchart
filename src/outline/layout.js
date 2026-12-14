// Places the heading tree as flat boxes, one per heading, none inside
// another. Two directions describe the picture:
//
// - flow: the way reading runs. A section's subsections follow each other
//   along it in reading order, and the next section starts past the whole
//   subtree of the one before.
// - branch: the way structure runs, at a right angle to the flow. Each
//   heading level has its own column along it, so headings of the same
//   level line up, and a section's subsections sit one column further on.
//
// Along the flow, a section sits level with the start, the middle or the
// end of its subsections (`align`).
//
// The layout is worked out in a canonical frame, with v along the flow and
// u along the branch direction, both growing from 0, and only then turned
// into canvas coordinates; dropTarget turns a canvas point back the same
// way, so both work for every pair of directions.
//
// Nothing here is stored: the layout is recomputed whenever the note, its
// links or the view settings change, never from where a box was dragged.

export const DIRECTIONS = ['down', 'up', 'right', 'left'];
export const ALIGNS = ['start', 'center', 'end'];

export const DEFAULT_BOX = { width: 200, height: 34 };

const VERTICAL = new Set(['down', 'up']);
const FORWARD = new Set(['down', 'right']);

// Gaps in the canonical frame. The gap between columns is wider when the
// columns stand side by side, where tree lines need room to bend.
const gapsFor = (flow) => (VERTICAL.has(flow)
  ? { column: 60, row: 16, root: 32 }
  : { column: 48, row: 24, root: 40 });

export const isVertical = (direction) => VERTICAL.has(direction);

// A branch direction that fits `flow`: the one asked for when it is at a
// right angle to the flow, otherwise the default one for that flow.
export function branchFor(flow, branch) {
  const vertical = VERTICAL.has(flow);
  if (branch && VERTICAL.has(branch) !== vertical) return branch;
  return vertical ? 'right' : 'down';
}

// Column of a heading level; `baseLevel` is the level of top-level sections.
export const columnOf = (level, baseLevel) => Math.max(0, level - baseLevel);

function frame(options = {}) {
  const flow = DIRECTIONS.includes(options.flow) ? options.flow : 'down';
  const branch = branchFor(flow, options.branch);
  const width = options.boxWidth ?? DEFAULT_BOX.width;
  const height = options.boxHeight ?? DEFAULT_BOX.height;
  const vertical = VERTICAL.has(flow);
  // Size of a box along the flow (F) and along the branch direction (B).
  const F = vertical ? height : width;
  const B = vertical ? width : height;
  const gaps = gapsFor(flow);
  return { flow, branch, width, height, vertical, F, B, gaps, stride: B + gaps.column };
}

// Canvas position of the box at canonical (u, v).
function toCanvas(f, u, v) {
  const along = FORWARD.has(f.flow) ? v : -(v + f.F);
  const across = FORWARD.has(f.branch) ? u : -(u + f.B);
  return f.vertical ? { x: across, y: along } : { x: along, y: across };
}

// Canonical (u, v) of a canvas point.
function toCanonical(f, x, y) {
  const along = f.vertical ? y : x;
  const across = f.vertical ? x : y;
  return { u: FORWARD.has(f.branch) ? across : -across, v: FORWARD.has(f.flow) ? along : -along };
}

// Boxes in reading order: {id, section, parentId, column, u, v, x, y,
// width, height, collapsed, hiddenCount}.
//
// Options:
// - order: Map from a parent id ('' for the top level) to its children's
//   ids in reading order; without it, file order.
// - flow, branch, align: see the top of this file.
// - boxWidth, boxHeight: size of every box.
// - collapsed: ids of sections whose subsections are folded away.
// - visible: when given, only these ids get a box; a section left out
//   takes its subtree with it.
export function layoutOutline(roots, options = {}) {
  const f = frame(options);
  const { order = null, collapsed = new Set(), visible = null } = options;
  const align = ALIGNS.includes(options.align) ? options.align : 'start';
  const out = [];
  const baseLevel = roots.length ? Math.min(...roots.map((r) => r.level)) : 1;

  const childrenOf = (id, list) => {
    const ids = order?.get(id);
    const sorted = ids ? ids.map((c) => list.find((s) => s.id === c)).filter(Boolean) : list;
    return visible ? sorted.filter((s) => visible.has(s.id)) : sorted;
  };
  const countAll = (s) => s.children.reduce((n, c) => n + 1 + countAll(c), 0);

  // Places `section` from `v0` on; returns {v, end}: its own place and the
  // end of its subtree along the flow.
  const place = (section, v0) => {
    const column = columnOf(section.level, baseLevel);
    const folded = collapsed.has(section.id) && section.children.length > 0;
    const item = {
      id: section.id,
      section,
      parentId: section.parent?.id ?? null,
      column,
      u: column * f.stride,
      v: v0,
      width: f.width,
      height: f.height,
      collapsed: folded,
      hiddenCount: folded ? countAll(section) : 0
    };
    out.push(item);
    const kids = folded ? [] : childrenOf(section.id, section.children);
    if (!kids.length) return { v: v0, end: v0 + f.F };
    let cv = v0;
    let first = null;
    let last = null;
    let end = v0;
    for (const kid of kids) {
      const r = place(kid, cv);
      first ??= r.v;
      last = r.v;
      end = r.end;
      cv = r.end + f.gaps.row;
    }
    if (align === 'center') item.v = (first + last) / 2;
    else if (align === 'end') item.v = last;
    else item.v = first;
    return { v: item.v, end: Math.max(end, item.v + f.F) };
  };

  let v = 0;
  for (const root of childrenOf('', roots)) v = place(root, v).end + f.gaps.root;

  for (const item of out) Object.assign(item, toCanvas(f, item.u, item.v));
  return out;
}

// Where boxes dropped with the center of the one held at canvas (x, y) land:
// {parentId (null for the top level), index among that parent's shown
// children without the dragged sections, afterId: the child they go right
// after in reading order, or null when they go first}. `dragged` is a
// section id or a list of them. The column under the pointer gives the
// heading level. The place along the flow picks, level by level, the
// subtree the drop falls in: a drop past a subtree's column goes inside it,
// a drop at its column or before goes next to it, before or after by which
// half of the subtree it falls in. `options.order` is the reading order,
// used for the children of folded sections, which have no boxes.
export function dropTarget(items, dragged, x, y, options = {}) {
  const f = frame(options);
  const draggedIds = new Set(Array.isArray(dragged) ? dragged : [dragged]);
  const insideDragged = (item) => {
    for (let s = item.section; s; s = s.parent) if (draggedIds.has(s.id)) return true;
    return false;
  };
  const rest = items.filter((i) => !insideDragged(i));
  const p = toCanonical(f, x, y);
  const uc = p.u - f.B / 2;
  const vc = p.v;
  const column = Math.max(0, Math.round(uc / f.stride));
  const tolerance = f.gaps.row / 2;

  // Extent of each subtree along the flow, from the boxes left.
  const span = new Map(rest.map((i) => [i.id, { start: i.v, end: i.v + f.F }]));
  for (let k = rest.length - 1; k >= 0; k--) {
    const item = rest[k];
    const up = item.parentId && span.get(item.parentId);
    if (!up) continue;
    const s = span.get(item.id);
    up.start = Math.min(up.start, s.start);
    up.end = Math.max(up.end, s.end);
  }
  const kidsOf = (id) => rest.filter((i) => i.parentId === id);
  // All children of a section, shown or not, in reading order.
  const childIds = (item) => (options.order?.get(item.id) ?? item.section.children.map((c) => c.id)).filter((id) => !draggedIds.has(id));
  const atEnd = (item) => {
    const ids = childIds(item);
    return { parentId: item.id, index: ids.length, afterId: ids.length ? ids[ids.length - 1] : null };
  };
  const between = (parentId, kids, index) => ({ parentId, index, afterId: index > 0 ? kids[index - 1].id : null });

  const descend = (parent) => {
    const kids = kidsOf(parent?.id ?? null);
    if (!kids.length) return parent ? atEnd(parent) : { parentId: null, index: 0, afterId: null };
    for (let i = 0; i < kids.length; i++) {
      const kid = kids[i];
      const s = span.get(kid.id);
      if (vc < s.start - tolerance || vc > s.end + tolerance) continue;
      if (column > kid.column) return kid.collapsed ? atEnd(kid) : descend(kid);
      return between(parent?.id ?? null, kids, vc < (s.start + s.end) / 2 ? i : i + 1);
    }
    // In a gap between subtrees: next to them, or at the end of the one
    // just before when the drop is past its column.
    const index = kids.filter((k) => span.get(k.id).end < vc).length;
    const before = kids[index - 1];
    if (before && column > before.column) return atEnd(before);
    return between(parent?.id ?? null, kids, index);
  };
  return descend(null);
}

// Handle names for a link leaving toward `side` and arriving from the
// opposite side.
export const HANDLES = {
  right: { source: 'right-source', target: 'left-target' },
  left: { source: 'left-source', target: 'right-target' },
  down: { source: 'bottom-source', target: 'top-target' },
  up: { source: 'top-source', target: 'bottom-target' }
};
