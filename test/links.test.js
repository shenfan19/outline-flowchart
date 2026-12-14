import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readLinks, sectionLinks, readingOrder, addLink, removeLink, refreshLinkTitles, reorderByFlow, linkInNoteOrder,
  moveInFlow, promoteTarget, demoteTarget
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

test('reorder puts the note in reading order', () => {
  let out = addLink(NOTE, line(NOTE, 'Reunion'), line(NOTE, 'Rain'));
  out = addLink(out, line(out, 'Window'), line(out, 'Street'));
  const reordered = reorderByFlow(out);
  const heads = reordered.split('\n').filter((l) => /^#/.test(l));
  assert.deepEqual(heads, ['# Novel', '## Letter', '## Reunion', '## Rain', '### Window', '### Street']);
  assert.ok(reordered.includes('## Rain\n^'), 'ids travel with their headings');
  assert.equal(reorderByFlow(reordered), reordered, 'reordering twice changes nothing');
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
  // The text of the note, without the flow callout and the block ids.
  const words = (t) => t.split('\n').filter((l) => l.trim() && !l.startsWith('>') && !l.startsWith('^of-'));
  assert.deepEqual(words(out), words(NOTE), 'the text is the same, bar the callout, the ids and a blank line the id needed');
});

const linked = linkInNoteOrder(NOTE).content;
const linkList = (content) => sectionLinks(readLinks(content)).map((l) => `${l.source}>${l.target}`).sort();
const move = (content, ids, parentId, afterId) => {
  const r = moveInFlow(content, ids, parentId, afterId);
  assert.equal(r.problem, null);
  return r.content;
};

test('a move across levels takes the links with it', () => {
  const out = move(linked, ['Letter'], 'Rain', 'Street');
  assert.deepEqual(order(out), ['Rain', 'Reunion']);
  assert.deepEqual(order(out, 'Rain'), ['Street', 'Letter', 'Window']);
  assert.deepEqual(linkList(out), ['Letter>Window', 'Rain>Reunion', 'Street>Letter']);
  assert.match(out, /### Letter/);
});

test('a move within its level rewires the links around it', () => {
  const out = move(linked, ['Reunion'], null, 'Rain');
  assert.deepEqual(order(out), ['Rain', 'Reunion', 'Letter']);
  assert.deepEqual(linkList(out).filter((l) => !l.startsWith('Street')), ['Rain>Reunion', 'Reunion>Letter']);
  assert.equal(move(linked, ['Letter'], null, 'Rain'), linked, 'dropped where it is, nothing changes');
});

test('the place after a section is taken in reading order, not note order', () => {
  // Reading order Rain, Reunion, Letter; the note has Letter before Reunion.
  const flow = move(linked, ['Reunion'], null, 'Rain');
  const out = move(flow, ['Street'], null, 'Reunion');
  assert.deepEqual(order(out), ['Rain', 'Reunion', 'Street', 'Letter']);
  assert.deepEqual(order(out, 'Rain'), ['Window']);
});

test('several sections move together, in reading order', () => {
  const out = move(linked, ['Reunion', 'Letter'], 'Rain', null);
  assert.deepEqual(order(out), ['Rain']);
  assert.deepEqual(order(out, 'Rain'), ['Letter', 'Reunion', 'Street', 'Window']);
  // A subsection chosen along with its parent moves inside it.
  const both = move(linked, ['Rain', 'Street'], null, 'Reunion');
  assert.deepEqual(order(both), ['Letter', 'Reunion', 'Rain']);
  assert.deepEqual(order(both, 'Rain'), ['Street', 'Window']);
});

test('a move into itself or past level 6 is refused and changes nothing', () => {
  const r = moveInFlow(linked, ['Rain'], 'Street', null);
  assert.match(r.problem, /itself/);
  assert.equal(r.content, linked);
});

test('a note without links gets the links its new order needs', () => {
  const out = move(NOTE, ['Window'], null, null);
  assert.deepEqual(order(out), ['Window', 'Rain', 'Letter', 'Reunion']);
  assert.deepEqual(linkList(out), ['Window>Rain']);
});

test('promote and demote follow the reading order', () => {
  const read = readLinks(linked);
  const up = promoteTarget(read, 'Street');
  assert.deepEqual(up, { parentId: null, afterId: 'Rain' });
  const out = move(linked, ['Street'], up.parentId, up.afterId);
  assert.deepEqual(order(out), ['Rain', 'Street', 'Letter', 'Reunion']);
  assert.equal(promoteTarget(read, 'Rain'), null);
  // Reunion comes right after Rain once it is moved there, so it goes under Rain.
  const flow = move(linked, ['Reunion'], null, 'Rain');
  const down = demoteTarget(readLinks(flow), 'Reunion');
  assert.deepEqual(down, { parentId: 'Rain', afterId: 'Window' });
  assert.equal(demoteTarget(read, 'Rain'), null);
});
