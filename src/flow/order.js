// Key of the link source -> target, as returned in loopEdges.
export const edgeKey = (source, target) => `${source}->${target}`;

// The reading order of the blocks, which is also the order they are
// compiled in. Links decide what comes first; the distance between blocks
// plays no part, the same way the time axis in Tasks Flowchart uses dates
// for order only. Among the blocks that are free to come next, the one that
// continues the branch written most recently wins, so a branch is written
// out to its end before the next one starts; ties go to whichever block
// appears first in the code block.
//
// A link that closes a loop cannot be honored. When no block is free, the
// first remaining one (by appearance) is taken anyway, and the links into it
// from blocks not yet placed are returned in `loopEdges` so the view can
// show them in red.
export function flowOrder(nodes, edges) {
  const appearance = new Map(nodes.map((n, i) => [n, i]));
  const incoming = new Map(nodes.map((n) => [n, new Set()]));
  const outgoing = new Map(nodes.map((n) => [n, new Set()]));
  for (const { source, target } of edges) {
    if (!appearance.has(source) || !appearance.has(target) || source === target) continue;
    outgoing.get(source).add(target);
    incoming.get(target).add(source);
  }

  const placedAt = new Map();
  const waiting = new Map(nodes.map((n) => [n, incoming.get(n).size]));
  const loopEdges = new Set();
  const order = [];

  const lastPredecessor = (n) => {
    let latest = -1;
    for (const p of incoming.get(n)) if (placedAt.has(p)) latest = Math.max(latest, placedAt.get(p));
    return latest;
  };

  while (order.length < nodes.length) {
    let next = null;
    let bestPred = -2;
    for (const n of nodes) {
      if (placedAt.has(n) || waiting.get(n) > 0) continue;
      const pred = lastPredecessor(n);
      if (pred > bestPred) {
        next = n;
        bestPred = pred;
      }
    }
    if (next === null) {
      next = nodes.find((n) => !placedAt.has(n));
      for (const p of incoming.get(next)) if (!placedAt.has(p)) loopEdges.add(edgeKey(p, next));
    }
    placedAt.set(next, order.length);
    order.push(next);
    for (const t of outgoing.get(next)) if (!placedAt.has(t)) waiting.set(t, waiting.get(t) - 1);
  }

  return { order, loopEdges };
}
