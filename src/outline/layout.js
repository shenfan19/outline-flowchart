// Places the heading tree as flat boxes, one per heading, none inside
// another. Structure runs left to right: each heading level has its own
// column, so headings of the same level line up, and a section's
// subsections fan out in the column to its right. Reading runs top to
// bottom: a section sits level with its first subsection, the other
// subsections follow below it in reading order, and the next section starts
// below the whole subtree of the one before. Walking the boxes top to
// bottom, left to right within a row, is the reading order.
//
// Nothing here is stored: the layout is recomputed whenever the note or its
// links change, never from where a box was dragged.

export const BOX_WIDTH = 200;
export const BOX_HEIGHT = 34;
export const COLUMN_GAP = 60;
export const ROW_GAP = 16;
export const ROOT_GAP = 32;

const COLUMN = BOX_WIDTH + COLUMN_GAP;

// Column of a heading level; `baseLevel` is the level of top-level sections.
export const columnOf = (level, baseLevel) => Math.max(0, level - baseLevel);

// Children of `section` ('' for the top level, with `roots`) in reading
// order; without `order`, file order.
function childrenOf(id, list, order) {
  const ids = order?.get(id);
  return ids ? ids.map((c) => list.find((s) => s.id === c)).filter(Boolean) : list;
}

// Boxes in reading order: {id, section, parentId, column, absX, absY,
// width, height}. `order` maps a parent id ('' for the top level) to its
// children's ids in reading order.
export function layoutOutline(roots, order = null) {
  const out = [];
  const baseLevel = roots.length ? Math.min(...roots.map((r) => r.level)) : 1;

  // Places `section` with its top at `y`; returns the bottom of its subtree.
  const place = (section, y) => {
    const column = columnOf(section.level, baseLevel);
    out.push({
      id: section.id,
      section,
      parentId: section.parent?.id ?? null,
      column,
      absX: column * COLUMN,
      absY: y,
      width: BOX_WIDTH,
      height: BOX_HEIGHT
    });
    let bottom = y + BOX_HEIGHT;
    let cy = y;
    for (const child of childrenOf(section.id, section.children, order)) {
      bottom = place(child, cy);
      cy = bottom + ROW_GAP;
    }
    return Math.max(bottom, y + BOX_HEIGHT);
  };

  let y = 0;
  for (const root of childrenOf('', roots, order)) y = place(root, y) + ROOT_GAP;
  return out;
}

// Where a box dropped with its center at (x, y) lands. The column under the
// pointer gives the heading level, and the height gives the place in
// reading order: the new parent is the nearest box above that place with a
// lower level ({parentId: null} for the top level), and `index` counts that
// parent's children above the place, without the dragged section.
export function dropTarget(items, draggedId, x, y) {
  const insideDragged = (item) => {
    for (let s = item.section; s; s = s.parent) if (s.id === draggedId) return true;
    return false;
  };
  const rest = items.filter((i) => !insideDragged(i));
  const column = Math.max(0, Math.floor((x + COLUMN_GAP / 2) / COLUMN));
  // Items are in reading order, so the ones before the drop are a prefix.
  let at = 0;
  while (at < rest.length && rest[at].absY + rest[at].height / 2 < y) at++;
  // On a section's own row and to its right means under it, first: the
  // section shares that row with its first subsection.
  while (at < rest.length && rest[at].column < column && rest[at].absY - ROW_GAP / 2 <= y) at++;

  let parent = null;
  for (let k = at - 1; k >= 0; k--) {
    if (rest[k].column < column) {
      parent = rest[k];
      break;
    }
  }
  const before = new Set(rest.slice(0, at).map((i) => i.id));
  const siblings = rest.filter((i) => i.parentId === (parent?.id ?? null));
  const index = siblings.filter((s) => before.has(s.id)).length;
  return { parentId: parent?.id ?? null, index };
}
