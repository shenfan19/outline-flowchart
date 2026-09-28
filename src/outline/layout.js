// Places the heading tree as nested boxes. A section with children is a
// frame: a title bar with its child sections stacked below it, in reading
// order. A section without children is a single row. Top-level sections
// each take their own step along the flow direction, in reading order, and
// are spread across it where links branch, the way the time axis of Tasks
// Flowchart places tasks by date. Where a box sits comes from the links and
// the note, never from where it was dragged.
//
// Nothing here is stored: the layout is recomputed whenever the note or its
// links change.

export const LEAF_WIDTH = 200;
export const LEAF_HEIGHT = 34;
export const HEADER_HEIGHT = 30;
export const PAD = 10;
export const GAP = 16;
export const ROOT_GAP = 40;

// `order` maps a parent id ('' for the top level) to its children's ids in
// reading order; without it, file order is used.
function measure(section, order) {
  if (!section.children.length) return { section, width: LEAF_WIDTH, height: LEAF_HEIGHT, kids: [] };
  const ids = order?.get(section.id);
  const children = ids ? ids.map((id) => section.children.find((c) => c.id === id)).filter(Boolean) : section.children;
  const kids = children.map((c) => measure(c, order));
  const width = Math.max(...kids.map((k) => k.width)) + 2 * PAD;
  const height = HEADER_HEIGHT + kids.reduce((sum, k) => sum + k.height, 0) + GAP * (kids.length - 1) + PAD;
  return { section, width, height, kids };
}

// Every child is stretched to its frame's inner width, so a column of
// siblings lines up on both edges.
function stretch(box, width) {
  box.width = width;
  for (const k of box.kids) stretch(k, width - 2 * PAD);
}

// Boxes in parent-before-child order, as Vue Flow needs them:
// {id, section, parentId, x, y (relative to the parent), absX, absY,
// width, height, depth}.
// `rootLinks` are links between top-level sections ({source, target} ids),
// which decide the lanes branches are spread over.
export function layoutOutline(roots, direction = 'LR', order = null, rootLinks = []) {
  const out = [];
  const place = (box, parent, x, y) => {
    const absX = (parent?.absX ?? 0) + x;
    const absY = (parent?.absY ?? 0) + y;
    const item = {
      id: box.section.id,
      section: box.section,
      parentId: parent?.id ?? null,
      x, y, absX, absY,
      width: box.width,
      height: box.height,
      depth: box.section.depth
    };
    out.push(item);
    let cy = HEADER_HEIGHT;
    for (const k of box.kids) {
      place(k, item, PAD, cy);
      cy += k.height + GAP;
    }
  };

  const vertical = direction === 'TB';
  const ids = order?.get('');
  const ordered = ids ? ids.map((id) => roots.find((r) => r.id === id)).filter(Boolean) : roots;
  const boxes = ordered.map((root) => {
    const box = measure(root, order);
    stretch(box, box.width);
    return box;
  });

  // Along the flow direction, one step per chapter in reading order, so the
  // chapters read in order and never overlap. Across it, lanes: a chapter
  // continues the lane of a chapter it follows, unless another chapter
  // already continued it, in which case it opens a new lane beside it. Chapters
  // without links all stay in the first lane, in one line.
  const preds = new Map(boxes.map((b) => [b.section.id, []]));
  for (const link of rootLinks) preds.get(link.target)?.push(link.source);
  const laneLast = [];
  const laneOf = new Map();
  for (const box of boxes) {
    const id = box.section.id;
    const ps = preds.get(id);
    let lane = 0;
    if (ps.length) {
      // A predecessor that is still the last chapter of its lane.
      const open = ps.find((p) => laneOf.has(p) && laneLast[laneOf.get(p)] === p);
      lane = open !== undefined ? laneOf.get(open) : laneLast.length;
    }
    laneOf.set(id, lane);
    laneLast[lane] = id;
  }
  const laneSize = [];
  for (const box of boxes) {
    const l = laneOf.get(box.section.id);
    laneSize[l] = Math.max(laneSize[l] ?? 0, vertical ? box.width : box.height);
  }
  const laneStart = [0];
  for (let l = 1; l < laneSize.length; l++) laneStart[l] = laneStart[l - 1] + (laneSize[l - 1] ?? 0) + ROOT_GAP;

  let offset = 0;
  for (const box of boxes) {
    const cross = laneStart[laneOf.get(box.section.id)];
    if (vertical) place(box, null, cross, offset);
    else place(box, null, offset, cross);
    offset += (vertical ? box.height : box.width) + ROOT_GAP;
  }
  return out;
}

// Where a box dropped with its center at (x, y) lands: the deepest frame
// under that point other than the dragged section and its own subtree
// ({parentId: null} for the top level), and its position among that
// frame's children, counted without the dragged section.
export function dropTarget(items, draggedId, x, y, direction = 'LR') {
  const byId = new Map(items.map((i) => [i.id, i]));
  const insideDragged = (item) => {
    for (let s = item.section; s; s = s.parent) if (s.id === draggedId) return true;
    return false;
  };
  let target = null;
  for (const item of items) {
    if (insideDragged(item)) continue;
    const hit = x >= item.absX && x <= item.absX + item.width && y >= item.absY && y <= item.absY + item.height;
    if (hit && (!target || item.depth > target.depth)) target = item;
  }
  // A drop onto a single row means "next to it", so the row's parent is the
  // frame that takes it.
  if (target && !target.section.children.length) {
    const row = target;
    target = row.parentId ? byId.get(row.parentId) : null;
    if (target && insideDragged(target)) target = null;
  }

  const siblings = items.filter((i) => i.parentId === (target?.id ?? null) && i.id !== draggedId);
  const vertical = target !== null || direction === 'TB';
  const index = siblings.filter((s) => (vertical ? s.absY + s.height / 2 < y : s.absX + s.width / 2 < x)).length;
  return { parentId: target?.id ?? null, index };
}
