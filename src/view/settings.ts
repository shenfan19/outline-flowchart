// View settings, kept in the plugin's data and shared by every note, and
// the box size they give. A saved value of the wrong kind falls back to
// its default, so settings from an older version always load.

import { DIRECTIONS, ALIGNS, branchFor } from '../outline/layout.ts';
import type { Direction, Align } from '../outline/layout.ts';

// Shapes a branch line can take. Arrows are always straight.
export const BRANCH_SHAPES = [
  { value: 'default', label: 'Curve' },
  { value: 'smoothstep', label: 'Step' },
  { value: 'straight', label: 'Straight' }
];

// Shapes that 0.6.5 folded into the one closest to them.
const MERGED_SHAPES: Record<string, string> = { simplebezier: 'default', step: 'smoothstep' };

export interface ViewSettings {
  flow: Direction;
  branch: Direction;
  align: Align;
  showNumbers: boolean;
  showArrows: boolean;
  showWords: boolean;
  previewLines: number;
  levelColors: boolean;
}

export interface StyleSettings {
  fontFamily: string;
  fontSize: number;
  previewSize: number;
  boxWidth: number;
  textColor: string;
  backgroundColor: string;
  borderColor: string;
  branchShape: string;
  branchWidth: number;
  branchColor: string;
  arrowWidth: number;
  arrowColor: string;
  arrowSize: number;
}

// Saved settings as read back from the plugin's data: anything at all.
type Saved = Record<string, unknown> | null | undefined;

export const DEFAULT_VIEW: ViewSettings = {
  flow: 'down',
  branch: 'right',
  align: 'start',
  showNumbers: true,
  showArrows: true,
  showWords: false,
  previewLines: 0,
  levelColors: true
};

// An empty color or font follows the Obsidian theme. Two kinds of line,
// set apart: branches, from a section to its subsections, show the
// structure; arrows, from each section to the next, show the reading order.
export const DEFAULT_STYLE: StyleSettings = {
  fontFamily: '',
  fontSize: 13,
  previewSize: 11,
  boxWidth: 200,
  textColor: '',
  backgroundColor: '',
  borderColor: '',
  branchShape: 'smoothstep',
  branchWidth: 1.5,
  branchColor: '',
  arrowWidth: 1.5,
  arrowColor: '',
  arrowSize: 16
};

export const LIMITS: Record<string, [number, number]> = {
  fontSize: [8, 32],
  previewSize: [8, 24],
  boxWidth: [120, 480],
  branchWidth: [0.5, 6],
  arrowWidth: [0.5, 6],
  arrowSize: [6, 40],
  previewLines: [0, 6]
};

// The defaults, with every saved value of the same kind that `check`
// accepts put in their place.
function pick<T extends object>(defaults: T, saved: Saved, check: (key: string, value: unknown) => boolean): T {
  const out: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = saved?.[key];
    if (value !== undefined && typeof value === typeof fallback && check(key, value)) out[key] = value;
  }
  return out as T;
}

const inRange = (key: string, value: unknown) => {
  const limits = LIMITS[key];
  return !limits || (typeof value === 'number' && value >= limits[0] && value <= limits[1]);
};

const isOneOf = (list: readonly string[], value: unknown) => typeof value === 'string' && list.includes(value);

export function loadView(saved?: Saved): ViewSettings {
  const view = pick(DEFAULT_VIEW, saved, (key, value) => {
    if (key === 'flow' || key === 'branch') return isOneOf(DIRECTIONS, value);
    if (key === 'align') return isOneOf(ALIGNS, value);
    return inRange(key, value);
  });
  view.branch = branchFor(view.flow, view.branch);
  return view;
}

// Settings saved by 0.3.0 had one line width for both kinds of line, the
// branch shape in the view, and named branches tree lines; those saved
// before 0.6.5 can name a shape since folded into another; those saved
// before 0.7 named arrows links.
const fromOlder = (style: Saved, view: Saved): Saved => {
  const out: Record<string, unknown> = {
    ...(style?.lineWidth !== undefined && { branchWidth: style.lineWidth, arrowWidth: style.lineWidth }),
    ...(style?.treeColor !== undefined && { branchColor: style.treeColor }),
    ...(style?.linkWidth !== undefined && { arrowWidth: style.linkWidth }),
    ...(style?.linkColor !== undefined && { arrowColor: style.linkColor }),
    ...(view?.treeEdge !== undefined && { branchShape: view.treeEdge }),
    ...style
  };
  const shape = out.branchShape;
  if (typeof shape === 'string' && shape in MERGED_SHAPES) out.branchShape = MERGED_SHAPES[shape];
  return out;
};

export const loadStyle = (saved?: Saved, savedView?: Saved): StyleSettings => pick(DEFAULT_STYLE, fromOlder(saved, savedView), (key, value) => {
  if (key === 'branchShape') return BRANCH_SHAPES.some((t) => t.value === value);
  return inRange(key, value);
});

// Box height: the title line, and the preview lines when shown.
export function boxHeight(view: ViewSettings, style: StyleSettings): number {
  const title = Math.round(style.fontSize * 1.5) + 14;
  if (!view.previewLines) return title;
  return title + Math.ceil(view.previewLines * style.previewSize * 1.45) + 4;
}
