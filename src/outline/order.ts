// The arrows that show the reading order, worked out from the headings
// alone: each section points to the next one under the same parent. Nothing
// is written to the note for them.

import { movingSections } from './outline.ts';
import type { Outline, MoveTarget } from './outline.ts';

export interface Arrow {
  source: string;
  target: string;
}

// Section ids in the order of the note, one list per parent; the top level
// has the key null.
export type Groups = Map<string | null, string[]>;

export function groupsOf(outline: Outline): Groups {
  const groups: Groups = new Map([[null, outline.roots.map((s) => s.id)]]);
  for (const s of outline.sections) if (s.children.length) groups.set(s.id, s.children.map((c) => c.id));
  return groups;
}

// The groups as a move would leave them, under the ids sections have now.
export function groupsAfterMove(outline: Outline, ids: string[], { parentId, afterId }: MoveTarget): Groups {
  const moving = movingSections(outline, ids).map((s) => s.id);
  const groups: Groups = new Map();
  for (const [key, list] of groupsOf(outline)) groups.set(key, list.filter((id) => !moving.includes(id)));
  const into = groups.get(parentId) ?? [];
  const at = afterId === null ? 0 : into.indexOf(afterId) + 1;
  groups.set(parentId, [...into.slice(0, at), ...moving, ...into.slice(at)]);
  return groups;
}

// One arrow between each two neighbours; a section that `isShown` turns
// down is skipped over.
export function arrowsOf(groups: Groups, isShown: (id: string) => boolean = () => true): Arrow[] {
  const out: Arrow[] = [];
  for (const list of groups.values()) {
    const shown = list.filter(isShown);
    for (let i = 0; i + 1 < shown.length; i++) out.push({ source: shown[i], target: shown[i + 1] });
  }
  return out;
}
