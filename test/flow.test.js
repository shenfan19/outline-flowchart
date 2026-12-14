import test from 'node:test';
import assert from 'node:assert/strict';
import { flowOrder } from '../src/flow/order.ts';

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
