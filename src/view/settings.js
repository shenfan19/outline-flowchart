// View settings, kept in the plugin's data and shared by every note, and
// the box size they give. A saved value of the wrong kind falls back to
// its default, so settings from an older version always load.

import { DIRECTIONS, ALIGNS, branchFor } from '../outline/layout.js';

// Shapes a branch line can take. Links are always straight.
export const BRANCH_SHAPES = [
  { value: 'default', label: 'Bezier' },
  { value: 'simplebezier', label: 'Simple curve' },
  { value: 'smoothstep', label: 'Rounded step' },
  { value: 'step', label: 'Step' },
  { value: 'straight', label: 'Straight' }
];

export const DEFAULT_VIEW = {
  flow: 'down',
  branch: 'right',
  align: 'start',
  showNumbers: true,
  showImplied: true,
  showWords: false,
  previewLines: 0,
  levelColors: true
};

// An empty color or font follows the Obsidian theme. Two kinds of line,
// set apart: branches, from a section to its subsections, show the
// structure; links, arrows written in the flow callout, set the reading
// order.
export const DEFAULT_STYLE = {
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
  linkWidth: 1.5,
  linkColor: '',
  arrowSize: 16
};

export const LIMITS = {
  fontSize: [8, 32],
  previewSize: [8, 24],
  boxWidth: [120, 480],
  branchWidth: [0.5, 6],
  linkWidth: [0.5, 6],
  arrowSize: [6, 40],
  previewLines: [0, 6]
};

const pick = (defaults, saved, check) => {
  const out = { ...defaults };
  for (const key of Object.keys(defaults)) {
    const value = saved?.[key];
    if (value !== undefined && typeof value === typeof defaults[key] && check(key, value)) out[key] = value;
  }
  return out;
};

const inRange = (key, value) => !LIMITS[key] || (value >= LIMITS[key][0] && value <= LIMITS[key][1]);

export function loadView(saved) {
  const view = pick(DEFAULT_VIEW, saved, (key, value) => {
    if (key === 'flow' || key === 'branch') return DIRECTIONS.includes(value);
    if (key === 'align') return ALIGNS.includes(value);
    return inRange(key, value);
  });
  view.branch = branchFor(view.flow, view.branch);
  return view;
}

// Settings saved by 0.3.0 had one line width for both kinds of line, the
// branch shape in the view, and named branches tree lines.
const fromOlder = (style, view) => ({
  ...(style?.lineWidth !== undefined && { branchWidth: style.lineWidth, linkWidth: style.lineWidth }),
  ...(style?.treeColor !== undefined && { branchColor: style.treeColor }),
  ...(view?.treeEdge !== undefined && { branchShape: view.treeEdge }),
  ...style
});

export const loadStyle = (saved, savedView) => pick(DEFAULT_STYLE, fromOlder(saved, savedView), (key, value) => {
  if (key === 'branchShape') return BRANCH_SHAPES.some((t) => t.value === value);
  return inRange(key, value);
});

// Box height: the title line, and the preview lines when shown.
export function boxHeight(view, style) {
  const title = Math.round(style.fontSize * 1.5) + 14;
  if (!view.previewLines) return title;
  return title + Math.ceil(view.previewLines * style.previewSize * 1.45) + 4;
}
