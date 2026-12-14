import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOutline } from '../src/outline/outline.js';
import { ownLines, plainText, wordCount, tagsOf, sectionTexts } from '../src/outline/sectionText.js';
import { applyFilter, emptyFilter, isActive } from '../src/outline/filter.js';

const NOTE = `## Rain #mood
^of-k3x9

It **rained** on [[Town|the town]], all *night*.
- a [link](http://x) and #weather/wet

\`\`\`js
code();
\`\`\`

### Street

雨下了一夜。 #draft

## Letter

A letter came.
`;

const outline = parseOutline(NOTE);
const at = (id) => outline.sections.find((s) => s.id === id);

test('own text stops at the first subsection and skips block ids', () => {
  const own = ownLines(outline.lines, at('Rain #mood'));
  assert.ok(!own.some((l) => l.includes('^of-')));
  assert.ok(!own.some((l) => l.includes('雨')));
});

test('plain text drops Markdown marks and code', () => {
  assert.equal(plainText(outline.lines, at('Rain #mood')), 'It rained on the town, all night. a link and #weather/wet');
});

test('words: CJK characters one each, other words as runs', () => {
  assert.equal(wordCount('雨下了一夜。'), 5);
  assert.equal(wordCount("It isn't over, 2 times"), 5);
  assert.equal(wordCount('Rain 雨'), 2);
});

test('tags from the heading and the own text', () => {
  assert.deepEqual(tagsOf(outline.lines, at('Rain #mood')), ['mood', 'weather/wet']);
  assert.deepEqual(tagsOf(outline.lines, at('Street')), ['draft']);
  assert.deepEqual(tagsOf(parseOutline('## A\n\nIssue #12 and c#\n').lines, parseOutline('## A\n\nIssue #12 and c#\n').sections[0]), []);
});

test('filter: headings always, body when asked, tags, and hide keeps ancestors', () => {
  const texts = sectionTexts(outline);
  const ids = (set) => [...set].sort();
  const f = { ...emptyFilter(), keywords: 'letter, 雨' };
  assert.deepEqual(ids(applyFilter(outline.sections, texts, f).matched), ['Letter']);
  assert.deepEqual(ids(applyFilter(outline.sections, texts, { ...f, body: true }).matched), ['Letter', 'Street']);
  const tags = { ...emptyFilter(), tags: ['draft'], hide: true };
  const r = applyFilter(outline.sections, texts, tags);
  assert.deepEqual(ids(r.matched), ['Street']);
  assert.deepEqual(ids(r.visible), ['Rain #mood', 'Street']);
  assert.equal(isActive(emptyFilter()), false);
  assert.equal(applyFilter(outline.sections, texts, emptyFilter()).matched.size, 3);
});
