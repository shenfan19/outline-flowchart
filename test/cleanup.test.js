import test from 'node:test';
import assert from 'node:assert/strict';
import { removeFlowLinks } from '../src/outline/cleanup.ts';

const CLEAN = '# Novel\n\nIntro.\n\n## Rain\n\nIt rained.\n\n## Letter\n\nA letter.\n';
const OLD = '# Novel\n\n> [!flow]- Flow\n> - [[#^of-aaaa|Rain]] -> [[#^of-bbbb|Letter]]\n\nIntro.\n\n## Rain\n^of-aaaa\n\nIt rained.\n\n## Letter\n^of-bbbb\n\nA letter.\n';

test('the callout and the ids go, and the note is as it was before them', () => {
  assert.equal(removeFlowLinks(OLD), CLEAN);
  assert.equal(removeFlowLinks(CLEAN), CLEAN);
  assert.equal(removeFlowLinks(OLD.replace(/\n/g, '\r\n')), CLEAN.replace(/\n/g, '\r\n'));
});

test('a callout at the very top goes with the blank line after it', () => {
  assert.equal(removeFlowLinks('> [!flow]- Flow\n> - [[#^of-a|A]] -> [[#^of-b|B]]\n\n# A\n^of-a\n\n# B\n^of-b\n'), '# A\n\n# B\n');
});

test('an id that something links to stays', () => {
  const linked = OLD.replace('Intro.', 'See [[#^of-bbbb|the letter]].');
  assert.ok(removeFlowLinks(linked).includes('## Letter\n^of-bbbb\n'));
  assert.ok(!removeFlowLinks(linked).includes('^of-aaaa'));
  assert.ok(removeFlowLinks(OLD, ['of-aaaa']).includes('## Rain\n^of-aaaa\n'));
});

test('ids the user wrote, callouts with other text and code blocks stay', () => {
  const own = '## A\n^mine\n\ntext\n';
  assert.equal(removeFlowLinks(own), own);
  const notes = OLD.replace('\n\nIntro.', '\n> my own note\n\nIntro.');
  assert.equal(removeFlowLinks(notes), notes);
  const code = '## A\n\n```\n> [!flow]- Flow\n> - [[#^of-a|A]] -> [[#^of-b|B]]\n```\n';
  assert.equal(removeFlowLinks(code), code);
});
