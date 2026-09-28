import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readLinks, sectionLinks, readingOrder, addLink, removeLink, refreshLinkTitles, reorderByFlow, exportText, linkInNoteOrder
} from '../src/outline/links.js';

const NOTE = `# Novel

Intro.

## Rain

It rained.

### Street

Wet.

### Window

Glass.

## Letter

A letter.

## Reunion
They met.
`;

const line = (content, text) => content.split('\n').findIndex((l) => /^#/.test(l) && l.replace(/^#+\s+/, '') === text);
const order = (content, key = '') => readingOrder(readLinks(content)).order.get(key);

test('adds ids under both headings and a callout under the title', () => {
  const out = addLink(NOTE, line(NOTE, 'Reunion'), line(NOTE, 'Rain'));
  const read = readLinks(out);
  const rain = read.sections.find((s) => s.text === 'Rain');
  const reunion = read.sections.find((s) => s.text === 'Reunion');
  assert.match(rain.blockId, /^of-[a-z0-9]{4}$/);
  assert.equal(out.split('\n')[rain.line + 1], `^${rain.blockId}`);
  // Reunion's text followed its heading directly, so a blank line is added.
  assert.deepEqual(out.split('\n').slice(reunion.line, reunion.line + 4), ['## Reunion', `^${reunion.blockId}`, '', 'They met.']);
  assert.ok(out.startsWith(`# Novel\n\n> [!flow]- Flow\n> - [[#^${reunion.blockId}|Reunion]] -> [[#^${rain.blockId}|Rain]]\n\nIntro.`));
  assert.deepEqual(sectionLinks(read), [{ source: 'Reunion', target: 'Rain' }]);
});

test('a second link reuses ids and the callout, duplicates are ignored', () => {
  let out = addLink(NOTE, line(NOTE, 'Reunion'), line(NOTE, 'Rain'));
  out = addLink(out, line(out, 'Rain'), line(out, 'Letter'));
  const again = addLink(out, line(out, 'Rain'), line(out, 'Letter'));
  assert.equal(again, out);
  const read = readLinks(out);
  assert.equal(read.sections.filter((s) => s.blockId).length, 3);
  assert.equal(read.links.length, 2);
  assert.equal(out.split('\n').filter((l) => l.startsWith('> [!flow]')).length, 1);
});

test('links order siblings, and a link between subsections orders their chapters', () => {
  let out = addLink(NOTE, line(NOTE, 'Reunion'), line(NOTE, 'Rain'));
  assert.deepEqual(order(out), ['Letter', 'Reunion', 'Rain']);
  out = addLink(out, line(out, 'Window'), line(out, 'Street'));
  assert.deepEqual(order(out, 'Rain'), ['Window', 'Street']);
  // Street -> Letter lifts to Rain -> Letter, which with Reunion -> Rain
  // gives Reunion, Rain, Letter.
  out = addLink(out, line(out, 'Street'), line(out, 'Letter'));
  assert.deepEqual(order(out), ['Reunion', 'Rain', 'Letter']);
});

test('ids written at the end of a heading line, or after a blank line, are read', () => {
  const read = readLinks('## A ^mine\n\ntext\n\n## B\n\n^other\n\n## C\n^bad\ntext\n');
  assert.deepEqual(read.sections.map((s) => s.blockId), ['mine', 'other', null]);
});

test('removing a link keeps the rest of a chain', () => {
  let out = addLink(NOTE, line(NOTE, 'Rain'), line(NOTE, 'Letter'));
  const read = readLinks(out);
  const id = (t) => read.sections.find((s) => s.text === t).blockId;
  out = out.replace(/(> - .*)\n/, `$1 -> [[#^${id('Rain')}|Rain]]\n`);
  assert.equal(readLinks(out).links.length, 2);
  out = removeLink(out, id('Rain'), id('Letter'));
  assert.deepEqual(readLinks(out).links.map((l) => `${l.from}>${l.to}`), [`${id('Letter')}>${id('Rain')}`]);
});

test('link titles follow renamed headings', () => {
  let out = addLink(NOTE, line(NOTE, 'Rain'), line(NOTE, 'Letter'));
  out = out.replace('## Letter', '## The Letter');
  assert.match(refreshLinkTitles(out), /\|The Letter\]\]/);
});

test('reorder puts the note in reading order, export drops the flow markup', () => {
  let out = addLink(NOTE, line(NOTE, 'Reunion'), line(NOTE, 'Rain'));
  out = addLink(out, line(out, 'Window'), line(out, 'Street'));
  const reordered = reorderByFlow(out);
  const heads = reordered.split('\n').filter((l) => /^#/.test(l));
  assert.deepEqual(heads, ['# Novel', '## Letter', '## Reunion', '## Rain', '### Window', '### Street']);
  assert.ok(reordered.includes('## Rain\n^'), 'ids travel with their headings');
  assert.equal(reorderByFlow(reordered), reordered, 'reordering twice changes nothing');
  const exported = exportText(out);
  assert.ok(!exported.includes('[!flow]') && !exported.includes('^of-'));
  assert.ok(exported.startsWith('# Novel\n\nIntro.\n\n## Letter\n\nA letter.\n\n## Reunion\n\nThey met.'));
});

test('without links, reorder changes nothing', () => {
  assert.equal(reorderByFlow(NOTE), NOTE);
});

test('linking in note order chains siblings at every level and changes no order', () => {
  const { content: out, added } = linkInNoteOrder(NOTE);
  assert.equal(added, 3);
  const read = readLinks(out);
  assert.deepEqual(sectionLinks(read).map((l) => `${l.source}>${l.target}`), ['Rain>Letter', 'Letter>Reunion', 'Street>Window']);
  assert.equal(read.sections.filter((s) => s.blockId).length, 5);
  assert.deepEqual(order(out), ['Rain', 'Letter', 'Reunion']);
  assert.deepEqual(order(out, 'Rain'), ['Street', 'Window']);
  const words = (t) => t.split('\n').filter((l) => l.trim());
  assert.deepEqual(words(exportText(out)), words(exportText(NOTE)), 'the manuscript is the same, bar a blank line the id needed');
});
