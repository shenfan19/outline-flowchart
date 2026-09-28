import test from 'node:test';
import assert from 'node:assert/strict';
import { flowOrder } from '../src/flow/order.js';
import { buildManuscript, countWords, previewOf, stripFrontmatter } from '../src/flow/manuscript.js';

// Edges as the order module takes them.
const graph = (nodes, pairs) => ({ nodes, edges: pairs.map(([source, target]) => ({ source, target })) });

test('order finishes a branch before starting the next', () => {
  const { nodes, edges } = graph(['A', 'B1', 'C1', 'B2', 'D', 'C2'], [['A', 'B1'], ['A', 'C1'], ['B1', 'B2'], ['B2', 'D'], ['C1', 'C2'], ['C2', 'D']]);
  assert.deepEqual(flowOrder(nodes, edges).order, ['A', 'B1', 'B2', 'C1', 'C2', 'D']);
});

test('unlinked blocks keep their written order, loops are reported', () => {
  const plain = graph(['X', 'A', 'B', 'Y'], [['A', 'B']]);
  assert.deepEqual(flowOrder(plain.nodes, plain.edges).order, ['X', 'A', 'B', 'Y']);
  const loop = graph(['A', 'B', 'C'], [['A', 'B'], ['B', 'C'], ['C', 'A']]);
  const result = flowOrder(loop.nodes, loop.edges);
  assert.deepEqual(result.order, ['A', 'B', 'C']);
  assert.deepEqual([...result.loopEdges], ['C->A']);
});

test('manuscript, word count and preview', () => {
  const blocks = [
    { name: 'A', kind: 'text', body: 'First.' },
    { name: 'B', kind: 'missing', body: '' },
    { name: 'C', kind: 'doc', body: 'Second.' }
  ];
  assert.equal(buildManuscript(blocks), 'First.\n\nSecond.\n');
  assert.equal(buildManuscript(blocks, { headings: 2, separator: '* * *' }), '## A\n\nFirst.\n\n* * *\n\n## C\n\nSecond.\n');
  assert.equal(countWords('今天下雨 and it rained.'), 7);
  assert.equal(previewOf('# Title\n\n> **Bold** start of [[Link|text]]'), 'Title');
  assert.equal(previewOf('\n- **Bold** start of [[Link|text]]'), 'Bold start of text');
  assert.equal(stripFrontmatter('---\na: 1\n---\nBody'), 'Body');
});
