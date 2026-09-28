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

import { layoutOutline, dropTarget, LEAF_WIDTH, PAD, HEADER_HEIGHT } from '../src/outline/layout.js';

test('lays frames out nested, children stretched to the frame width', () => {
  const items = layoutOutline(parseOutline(NOTE).roots, 'LR');
  const rain = items.find((i) => i.id === 'Rain');
  const street = items.find((i) => i.id === 'Street');
  const letter = items.find((i) => i.id === 'Letter');
  assert.equal(street.parentId, 'Rain');
  assert.equal(street.absY, rain.absY + HEADER_HEIGHT);
  assert.equal(street.width, rain.width - 2 * PAD);
  assert.equal(rain.width, LEAF_WIDTH + 2 * PAD);
  assert.ok(letter.absX > rain.absX + rain.width, 'top-level sections sit side by side');
  assert.deepEqual(items.map((i) => i.id).indexOf('Rain') < items.map((i) => i.id).indexOf('Street'), true);
});

test('drop target: frame under the pointer, a row means next to it, top level by x', () => {
  const items = layoutOutline(parseOutline(NOTE).roots, 'LR');
  const at = (id) => items.find((i) => i.id === id);
  const rain = at('Rain');
  const window = at('Window');
  // Dropped on the lower half of Window, inside Rain: after Window.
  assert.deepEqual(dropTarget(items, 'Letter', window.absX + 5, window.absY + window.height - 2), { parentId: 'Rain', index: 2 });
  // Dropped on Rain's title bar: first child.
  assert.deepEqual(dropTarget(items, 'Letter', rain.absX + 5, rain.absY + 5), { parentId: 'Rain', index: 0 });
  // Dropped in empty space right of everything: last top-level section.
  const reunion = at('Reunion');
  assert.deepEqual(dropTarget(items, 'Street', reunion.absX + reunion.width + 100, 500), { parentId: null, index: 3 });
  // A frame is never a target for itself.
  assert.deepEqual(dropTarget(items, 'Rain', at('Street').absX + 5, at('Street').absY + 5).parentId, null);
});

test('chapters without links sit in one line; a branch opens a second lane', () => {
  const roots = parseOutline('## A\n## B\n## C\n## D\n').roots;
  const flat = layoutOutline(roots, 'LR');
  assert.deepEqual(flat.map((i) => i.absY), [0, 0, 0, 0]);
  const order = new Map([['', ['A', 'B', 'C', 'D']]]);
  const links = [{ source: 'A', target: 'B' }, { source: 'A', target: 'C' }, { source: 'B', target: 'D' }, { source: 'C', target: 'D' }];
  const branched = layoutOutline(roots, 'LR', order, links);
  const y = Object.fromEntries(branched.map((i) => [i.id, i.absY]));
  assert.equal(y.A, 0);
  assert.equal(y.B, 0);
  assert.ok(y.C > 0, 'C branches off A beside B');
  assert.equal(y.D, 0);
  const x = branched.map((i) => i.absX);
  assert.deepEqual([...x].sort((a, b) => a - b), x, 'one step per chapter in reading order');
});
