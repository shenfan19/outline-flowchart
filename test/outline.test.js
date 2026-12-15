import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOutline, moveSections, promoteTarget, demoteTarget
} from '../src/outline/outline.ts';
import { groupsOf, groupsAfterMove, arrowsOf } from '../src/outline/order.ts';

const NOTE = `---
tags: x
---
# My Novel

Intro text.

## Rain

It rained.

### Street

Wet street.

### Window

\`\`\`md
## not a heading
\`\`\`

## Letter

A letter came.

## Reunion

They met.
`;

const shape = (content) => {
  const walk = (s) => `${'#'.repeat(s.level)} ${s.text}${s.children.length ? ` [${s.children.map(walk).join(', ')}]` : ''}`;
  return parseOutline(content).roots.map(walk).join(' | ');
};

const lineOf = (content, text) => content.split('\n').findIndex((l) => l.replace(/^#+\s+/, '') === text && /^#/.test(l));

test('parses the tree, skipping the title H1 and headings in code', () => {
  const o = parseOutline(NOTE);
  assert.equal(o.title.text, 'My Novel');
  assert.equal(o.baseLevel, 2);
  assert.equal(shape(NOTE), '## Rain [### Street, ### Window] | ## Letter | ## Reunion');
  const window = o.sections.find((s) => s.text === 'Window');
  assert.equal(window.end, lineOf(NOTE, 'Letter'));
});

test('two H1s are both sections, and duplicate titles get distinct ids', () => {
  const o = parseOutline('# A\n## x\n# B\n## x\n');
  assert.equal(o.title, null);
  assert.deepEqual(o.sections.map((s) => s.id), ['A', 'x', 'B', 'x#2']);
});

const move = (content, ids, parentId, afterId) => {
  const r = moveSections(content, ids, { parentId, afterId });
  assert.equal(r.problem, null);
  return r.content;
};

test('moves a section into another one, shifting its level', () => {
  const out = move(NOTE, ['Letter'], 'Rain', 'Street');
  assert.equal(shape(out), '## Rain [### Street, ### Letter, ### Window] | ## Reunion');
  assert.ok(out.includes('### Letter\n\nA letter came.\n\n### Window'));
  assert.ok(out.includes('## not a heading'), 'headings inside code are left alone');
  assert.ok(out.endsWith('They met.\n'));
});

test('moves a subtree to the end, keeping its shape', () => {
  const out = move(NOTE, ['Rain'], null, 'Reunion');
  assert.equal(shape(out), '## Letter | ## Reunion | ## Rain [### Street, ### Window]');
  assert.ok(out.endsWith('## not a heading\n```\n'));
});

test('reorders siblings, and dropping in place changes nothing', () => {
  assert.equal(shape(move(NOTE, ['Street'], 'Rain', 'Window')), '## Rain [### Window, ### Street] | ## Letter | ## Reunion');
  assert.equal(move(NOTE, ['Street'], 'Rain', null), NOTE);
  assert.equal(move(NOTE, ['Reunion'], null, 'Letter'), NOTE);
  assert.equal(move(NOTE, ['Letter', 'Reunion'], null, 'Rain'), NOTE);
});

test('a move writes nothing but the moved text', () => {
  const sorted = (t) => t.split('\n').filter((l) => l.trim()).sort();
  assert.deepEqual(sorted(move(NOTE, ['Reunion'], null, null)), sorted(NOTE));
});

test('several sections move together, in the order of the note', () => {
  assert.equal(shape(move(NOTE, ['Reunion', 'Letter'], 'Rain', null)), '## Rain [### Letter, ### Reunion, ### Street, ### Window]');
  // A subsection picked along with its parent moves inside it.
  assert.equal(shape(move(NOTE, ['Rain', 'Street'], null, 'Reunion')), '## Letter | ## Reunion | ## Rain [### Street, ### Window]');
  // From different places, around the place they go to.
  assert.equal(shape(move(NOTE, ['Street', 'Reunion'], null, 'Rain')), '## Rain [### Window] | ## Street | ## Reunion | ## Letter');
  // All the subsections of a section, back into it.
  assert.equal(move(NOTE, ['Street', 'Window'], 'Rain', null), NOTE);
});

test('headings with the same text are told apart', () => {
  const out = move('## A\n### x\none\n## B\n### x\ntwo\n', ['x', 'x#2'], null, null);
  assert.equal(out, '## x\none\n\n## x\ntwo\n\n## A\n## B\n');
});

test('refuses moves into itself or below level 6', () => {
  const into = moveSections(NOTE, ['Rain'], { parentId: 'Street', afterId: null });
  assert.match(into.problem, /itself/);
  assert.equal(into.content, NOTE);
  const deep = '## a\n### b\n#### c\n##### d\n###### e\n## f\n';
  assert.match(moveSections(deep, ['f'], { parentId: 'e', afterId: null }).problem, /level/);
});

test('text before the first heading and the frontmatter stay put', () => {
  const out = move(NOTE, ['Reunion'], null, null);
  assert.ok(out.startsWith('---\ntags: x\n---\n# My Novel\n\nIntro text.\n\n## Reunion\n\nThey met.\n\n## Rain'));
  assert.equal(shape(out), '## Reunion | ## Rain [### Street, ### Window] | ## Letter');
});

test('promote goes after the parent, demote under the sibling before', () => {
  const o = parseOutline(NOTE);
  const at = (id) => o.sections.find((s) => s.id === id);
  assert.deepEqual(promoteTarget(at('Street')), { parentId: null, afterId: 'Rain' });
  assert.equal(promoteTarget(at('Rain')), null);
  assert.deepEqual(demoteTarget(o, at('Letter')), { parentId: 'Rain', afterId: 'Window' });
  assert.deepEqual(demoteTarget(o, at('Reunion')), { parentId: 'Letter', afterId: null });
  assert.equal(demoteTarget(o, at('Rain')), null);
});

test('arrows join neighbours under one parent, as they are and after a move', () => {
  const o = parseOutline(NOTE);
  const names = (arrows) => arrows.map((a) => `${a.source}>${a.target}`);
  assert.deepEqual(names(arrowsOf(groupsOf(o))), ['Rain>Letter', 'Letter>Reunion', 'Street>Window']);
  assert.deepEqual(names(arrowsOf(groupsOf(o), (id) => id !== 'Letter')), ['Rain>Reunion', 'Street>Window']);
  const groups = groupsAfterMove(o, ['Letter'], { parentId: 'Rain', afterId: 'Street' });
  assert.deepEqual(names(arrowsOf(groups)), ['Rain>Reunion', 'Street>Letter', 'Letter>Window']);
  assert.deepEqual(groups, groupsOf(parseOutline(move(NOTE, ['Letter'], 'Rain', 'Street'))));
});

import { layoutOutline, dropTarget, branchFor, DEFAULT_BOX } from '../src/outline/layout.ts';

const BOX_WIDTH = DEFAULT_BOX.width;
const BOX_HEIGHT = DEFAULT_BOX.height;
const COLUMN = BOX_WIDTH + 60;
const ROW_GAP = 16;

test('flat boxes: one column per heading level, reading order top to bottom', () => {
  const items = layoutOutline(parseOutline(NOTE).roots);
  const at = (id) => items.find((i) => i.id === id);
  assert.deepEqual(items.map((i) => i.id), ['Rain', 'Street', 'Window', 'Letter', 'Reunion']);
  assert.ok(items.every((i) => i.width === BOX_WIDTH && i.height === BOX_HEIGHT), 'no box holds another');
  assert.equal(at('Rain').x, 0);
  assert.equal(at('Letter').x, 0);
  assert.equal(at('Street').x, COLUMN);
  assert.equal(at('Window').x, at('Street').x);
  assert.equal(at('Street').y, at('Rain').y);
  assert.equal(at('Window').y, at('Street').y + BOX_HEIGHT + ROW_GAP);
  assert.ok(at('Letter').y > at('Window').y + BOX_HEIGHT, 'the next chapter starts below the subtree');
  const ys = items.map((i) => i.y);
  assert.deepEqual([...ys].sort((a, b) => a - b), ys);
});

test('columns follow heading levels, so a skipped level leaves its column empty', () => {
  const items = layoutOutline(parseOutline('## A\n#### Deep\n### B\n## C\n### D\n').roots);
  const x = Object.fromEntries(items.map((i) => [i.id, i.x]));
  assert.deepEqual(x, { A: 0, Deep: 2 * COLUMN, B: COLUMN, C: 0, D: COLUMN });
});

test('a section sits level with the start, middle or end of its subsections', () => {
  const roots = parseOutline('## A\n### B\n### C\n### D\n').roots;
  const y = (align) => Object.fromEntries(layoutOutline(roots, { align }).map((i) => [i.id, i.y]));
  assert.equal(y('start').A, y('start').B);
  assert.equal(y('center').A, y('center').C);
  assert.equal(y('end').A, y('end').D);
});

test('every flow direction with each branch direction at a right angle to it', () => {
  const roots = parseOutline(NOTE).roots;
  const at = (items, id) => items.find((i) => i.id === id);
  const up = layoutOutline(roots, { flow: 'up', branch: 'left' });
  assert.ok(at(up, 'Letter').y < at(up, 'Rain').y, 'reading runs upward');
  assert.ok(at(up, 'Street').x < at(up, 'Rain').x, 'subsections to the left');
  const right = layoutOutline(roots, { flow: 'right', branch: 'down' });
  assert.ok(at(right, 'Letter').x > at(right, 'Rain').x);
  assert.ok(at(right, 'Street').y > at(right, 'Rain').y);
  assert.equal(at(right, 'Street').x, at(right, 'Rain').x);
  assert.equal(at(right, 'Street').y, at(right, 'Window').y, 'same level, same row');
  // A branch direction along the flow is not possible; the default stands in.
  assert.equal(branchFor('down', 'up'), 'right');
  assert.equal(branchFor('left', 'right'), 'down');
  assert.equal(branchFor('left', 'up'), 'up');
});

test('a collapsed section hides its subtree; a filter keeps only the visible ids', () => {
  const roots = parseOutline(NOTE).roots;
  const folded = layoutOutline(roots, { collapsed: new Set(['Rain']) });
  assert.deepEqual(folded.map((i) => i.id), ['Rain', 'Letter', 'Reunion']);
  assert.equal(folded[0].collapsed, true);
  assert.equal(folded[0].hiddenCount, 2);
  const some = layoutOutline(roots, { visible: new Set(['Rain', 'Window', 'Reunion']) });
  assert.deepEqual(some.map((i) => i.id), ['Rain', 'Window', 'Reunion']);
});

test('drop target: column gives the level, place along the flow the position', () => {
  const items = layoutOutline(parseOutline(NOTE).roots);
  const at = (id) => items.find((i) => i.id === id);
  const col1 = at('Street').x + BOX_WIDTH / 2;
  const col0 = BOX_WIDTH / 2;
  const window = at('Window');
  assert.deepEqual(dropTarget(items, 'Letter', col1, window.y + window.height + 2), { parentId: 'Rain', index: 2, afterId: 'Window' });
  assert.deepEqual(dropTarget(items, 'Letter', col1, at('Rain').y + 2), { parentId: 'Rain', index: 0, afterId: null });
  assert.deepEqual(dropTarget(items, 'Street', col0, 2000), { parentId: null, index: 3, afterId: 'Reunion' });
  assert.deepEqual(dropTarget(items, 'Street', col0, at('Letter').y - 2), { parentId: null, index: 1, afterId: 'Rain' });
  assert.deepEqual(dropTarget(items, 'Rain', col1, window.y + 2).parentId, null);
  // Past the last chapter's column, below it: its last subsection.
  assert.deepEqual(dropTarget(items, 'Street', col1, 2000), { parentId: 'Reunion', index: 0, afterId: null });
  // Several boxes: none of them counts as a place to drop.
  assert.deepEqual(dropTarget(items, ['Letter', 'Street'], col0, 2000), { parentId: null, index: 2, afterId: 'Reunion' });
  // A folded section takes the drop at the end of its children.
  const folded = layoutOutline(parseOutline(NOTE).roots, { collapsed: new Set(['Rain']) });
  const rain = folded.find((i) => i.id === 'Rain');
  assert.deepEqual(dropTarget(folded, 'Letter', col1, rain.y + 2), { parentId: 'Rain', index: 2, afterId: 'Window' });
});

test('drop target works the same in a turned layout', () => {
  const options = { flow: 'left', branch: 'up' };
  const items = layoutOutline(parseOutline(NOTE).roots, options);
  const at = (id) => items.find((i) => i.id === id);
  const center = (i) => [i.x + i.width / 2, i.y + i.height / 2];
  // On Street itself, a column further on: Street's first subsection.
  const [sx, sy] = center(at('Street'));
  assert.deepEqual(dropTarget(items, 'Letter', sx, sy - (BOX_HEIGHT + 48), options), { parentId: 'Street', index: 0, afterId: null });
  // Rain's own column, level with Window, the far half of Rain's subtree:
  // after Rain.
  const [, ry] = center(at('Rain'));
  const [wx] = center(at('Window'));
  assert.deepEqual(dropTarget(items, 'Reunion', wx, ry, options), { parentId: null, index: 1, afterId: 'Rain' });
});

import { renameHeading, insertSection } from '../src/outline/outline.ts';

test('rename keeps the level and a block id at the end of the line', () => {
  const out = renameHeading('## Rain ^of-k3x9\n\nIt rained.\n', 0, 'Storm');
  assert.equal(out, '## Storm ^of-k3x9\n\nIt rained.\n');
  assert.equal(renameHeading('## Rain\n', 0, ''), '## Rain\n');
});

test('insert a section as a child or a chapter, at the level of its siblings', () => {
  const child = insertSection(NOTE, lineOf(NOTE, 'Rain'), 1, 'Fog');
  assert.equal(shape(child), '## Rain [### Street, ### Fog, ### Window] | ## Letter | ## Reunion');
  const last = insertSection(NOTE, lineOf(NOTE, 'Letter'), 0, 'PS');
  assert.equal(shape(last), '## Rain [### Street, ### Window] | ## Letter [### PS] | ## Reunion');
  const top = insertSection(NOTE, null, 3, 'End');
  assert.ok(top.endsWith('They met.\n\n## End\n'));
});
