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

import { layoutOutline, dropTarget, BOX_WIDTH, BOX_HEIGHT, COLUMN_GAP, ROW_GAP } from '../src/outline/layout.js';

test('flat boxes: one column per heading level, reading order top to bottom', () => {
  const items = layoutOutline(parseOutline(NOTE).roots);
  const at = (id) => items.find((i) => i.id === id);
  assert.deepEqual(items.map((i) => i.id), ['Rain', 'Street', 'Window', 'Letter', 'Reunion']);
  assert.ok(items.every((i) => i.width === BOX_WIDTH && i.height === BOX_HEIGHT), 'no box holds another');
  // Same level, same column.
  assert.equal(at('Rain').absX, 0);
  assert.equal(at('Letter').absX, 0);
  assert.equal(at('Street').absX, BOX_WIDTH + COLUMN_GAP);
  assert.equal(at('Window').absX, at('Street').absX);
  // A section is level with its first subsection; the rest follow below.
  assert.equal(at('Street').absY, at('Rain').absY);
  assert.equal(at('Window').absY, at('Street').absY + BOX_HEIGHT + ROW_GAP);
  assert.ok(at('Letter').absY > at('Window').absY + BOX_HEIGHT, 'the next chapter starts below the subtree');
  const ys = items.map((i) => i.absY);
  assert.deepEqual([...ys].sort((a, b) => a - b), ys);
});

test('columns follow heading levels, so a skipped level leaves its column empty', () => {
  const items = layoutOutline(parseOutline('## A\n#### Deep\n### B\n## C\n### D\n').roots);
  const x = Object.fromEntries(items.map((i) => [i.id, i.absX]));
  const col = BOX_WIDTH + COLUMN_GAP;
  assert.deepEqual(x, { A: 0, Deep: 2 * col, B: col, C: 0, D: col });
});

test('reading order from links decides the order top to bottom', () => {
  const roots = parseOutline('## A\n## B\n## C\n').roots;
  const items = layoutOutline(roots, new Map([['', ['C', 'A', 'B']]]));
  assert.deepEqual(items.map((i) => i.id), ['C', 'A', 'B']);
});

test('drop target: column gives the level, height the place', () => {
  const items = layoutOutline(parseOutline(NOTE).roots);
  const at = (id) => items.find((i) => i.id === id);
  const col1 = at('Street').absX + 5;
  const window = at('Window');
  // Below Window in the subsection column: Rain's last child.
  assert.deepEqual(dropTarget(items, 'Letter', col1, window.absY + window.height + 2), { parentId: 'Rain', index: 2 });
  // Above Street in that column, on Rain's row: Rain's first child.
  assert.deepEqual(dropTarget(items, 'Letter', col1, at('Rain').absY + 2), { parentId: 'Rain', index: 0 });
  // Far below everything in the first column: last chapter.
  assert.deepEqual(dropTarget(items, 'Street', 5, 2000), { parentId: null, index: 3 });
  // Between Rain's subtree and Letter, first column: chapter after Rain.
  assert.deepEqual(dropTarget(items, 'Street', 5, at('Letter').absY - 2), { parentId: null, index: 1 });
  // A section never goes under itself.
  assert.deepEqual(dropTarget(items, 'Rain', col1, window.absY + 2).parentId, null);
});
