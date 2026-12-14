import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOutline, moveSection, moveProblem, promoteSection, demoteSection, promoteTarget, demoteTarget
} from '../src/outline/outline.js';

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

test('moves a section into another one, shifting its level', () => {
  const out = moveSection(NOTE, lineOf(NOTE, 'Letter'), lineOf(NOTE, 'Rain'), 1);
  assert.equal(shape(out), '## Rain [### Street, ### Letter, ### Window] | ## Reunion');
  assert.ok(out.includes('### Letter\n\nA letter came.\n\n### Window'));
  assert.ok(out.includes('## not a heading'), 'headings inside code are left alone');
  assert.ok(out.endsWith('They met.\n'));
});

test('moves a subtree out to the top level, keeping its shape', () => {
  const out = moveSection(NOTE, lineOf(NOTE, 'Rain'), null, 3);
  assert.equal(shape(out), '## Letter | ## Reunion | ## Rain [### Street, ### Window]');
  assert.ok(out.endsWith('## not a heading\n```\n'));
});

test('reorders siblings, and dropping in place changes nothing', () => {
  const street = lineOf(NOTE, 'Street');
  const rain = lineOf(NOTE, 'Rain');
  assert.equal(shape(moveSection(NOTE, street, rain, 1)), '## Rain [### Window, ### Street] | ## Letter | ## Reunion');
  assert.equal(moveSection(NOTE, street, rain, 0), NOTE);
  assert.equal(moveSection(NOTE, lineOf(NOTE, 'Reunion'), null, 2), NOTE);
});

test('refuses moves into itself or below level 6', () => {
  const rain = lineOf(NOTE, 'Rain');
  assert.match(moveProblem(NOTE, rain, lineOf(NOTE, 'Street')), /itself/);
  assert.equal(moveSection(NOTE, rain, lineOf(NOTE, 'Street'), 0), NOTE);
  const deep = '## a\n### b\n#### c\n##### d\n###### e\n## f\n';
  const at = (t) => deep.split('\n').indexOf(t);
  assert.match(moveProblem(deep, at('## f'), at('###### e')), /level/);
});

test('promote puts a section right after its parent, one level up', () => {
  const out = promoteSection(NOTE, lineOf(NOTE, 'Street'));
  assert.equal(shape(out), '## Rain [### Window] | ## Street | ## Letter | ## Reunion');
  // The last child is promoted in place.
  assert.equal(shape(promoteSection(NOTE, lineOf(NOTE, 'Window'))), '## Rain [### Street] | ## Window | ## Letter | ## Reunion');
  assert.equal(promoteTarget(NOTE, lineOf(NOTE, 'Rain')), null);
});

test('demote makes a section the last child of the one before it', () => {
  const out = demoteSection(NOTE, lineOf(NOTE, 'Letter'));
  assert.equal(shape(out), '## Rain [### Street, ### Window, ### Letter] | ## Reunion');
  assert.equal(demoteTarget(NOTE, lineOf(NOTE, 'Rain')), null);
  assert.equal(demoteTarget(NOTE, lineOf(NOTE, 'Street')), null);
  // Demoting a subtree shifts all of it.
  const both = demoteSection(NOTE.replace('## Letter', '## Letter\n\n### PS'), lineOf(NOTE, 'Letter'));
  assert.ok(both.includes('### Letter') && both.includes('#### PS'));
});

test('text before the first heading and the frontmatter stay put', () => {
  const out = moveSection(NOTE, lineOf(NOTE, 'Reunion'), null, 0);
  assert.ok(out.startsWith('---\ntags: x\n---\n# My Novel\n\nIntro text.\n\n## Reunion\n\nThey met.\n\n## Rain'));
  assert.equal(shape(out), '## Reunion | ## Rain [### Street, ### Window] | ## Letter');
});

import { layoutOutline, dropTarget, branchFor, DEFAULT_BOX } from '../src/outline/layout.js';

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

test('reading order from links decides the order along the flow', () => {
  const roots = parseOutline('## A\n## B\n## C\n').roots;
  const items = layoutOutline(roots, { order: new Map([['', ['C', 'A', 'B']]]) });
  assert.deepEqual(items.map((i) => i.id), ['C', 'A', 'B']);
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
  assert.deepEqual(dropTarget(items, 'Letter', col1, window.y + window.height + 2), { parentId: 'Rain', index: 2 });
  assert.deepEqual(dropTarget(items, 'Letter', col1, at('Rain').y + 2), { parentId: 'Rain', index: 0 });
  assert.deepEqual(dropTarget(items, 'Street', col0, 2000), { parentId: null, index: 3 });
  assert.deepEqual(dropTarget(items, 'Street', col0, at('Letter').y - 2), { parentId: null, index: 1 });
  assert.deepEqual(dropTarget(items, 'Rain', col1, window.y + 2).parentId, null);
  // Past the last chapter's column, below it: its last subsection.
  assert.deepEqual(dropTarget(items, 'Street', col1, 2000), { parentId: 'Reunion', index: 0 });
});

test('drop target works the same in a turned layout', () => {
  const options = { flow: 'left', branch: 'up' };
  const items = layoutOutline(parseOutline(NOTE).roots, options);
  const at = (id) => items.find((i) => i.id === id);
  const center = (i) => [i.x + i.width / 2, i.y + i.height / 2];
  // On Street itself, a column further on: Street's first subsection.
  const [sx, sy] = center(at('Street'));
  assert.deepEqual(dropTarget(items, 'Letter', sx, sy - (BOX_HEIGHT + 48), options), { parentId: 'Street', index: 0 });
  // Rain's own column, level with Window, the far half of Rain's subtree:
  // after Rain.
  const [, ry] = center(at('Rain'));
  const [wx] = center(at('Window'));
  assert.deepEqual(dropTarget(items, 'Reunion', wx, ry, options), { parentId: null, index: 1 });
});

import { renameHeading, insertSection } from '../src/outline/outline.js';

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
