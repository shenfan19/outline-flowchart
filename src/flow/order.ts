// Key of the link source -> target, as returned in loopEdges.
export const edgeKey = (source: string, target: string) => `${source}->${target}`;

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
export interface OrderEdge {
  source: string;
  target: string;
}

export function flowOrder(nodes: string[], edges: OrderEdge[]): { order: string[]; loopEdges: Set<string> } {
  const appearance = new Map(nodes.map((n, i) => [n, i]));
  const incoming = new Map(nodes.map((n) => [n, new Set<string>()]));
  const outgoing = new Map(nodes.map((n) => [n, new Set<string>()]));
  for (const { source, target } of edges) {
    if (!appearance.has(source) || !appearance.has(target) || source === target) continue;
    outgoing.get(source)?.add(target);
    incoming.get(target)?.add(source);
  }

  const placedAt = new Map<string, number>();
  const waiting = new Map(nodes.map((n) => [n, incoming.get(n)?.size ?? 0]));
  const loopEdges = new Set<string>();
  const order: string[] = [];
  const into = (n: string) => incoming.get(n) ?? new Set<string>();

  const lastPredecessor = (n: string) => {
    let latest = -1;
    for (const p of into(n)) latest = Math.max(latest, placedAt.get(p) ?? -1);
    return latest;
  };

  while (order.length < nodes.length) {
    let next: string | null = null;
    let bestPred = -2;
    for (const n of nodes) {
      if (placedAt.has(n) || (waiting.get(n) ?? 0) > 0) continue;
      const pred = lastPredecessor(n);
      if (pred > bestPred) {
        next = n;
        bestPred = pred;
      }
    }
    if (next === null) {
      const first = nodes.find((n) => !placedAt.has(n)) as string;
      for (const p of into(first)) if (!placedAt.has(p)) loopEdges.add(edgeKey(p, first));
      next = first;
    }
    placedAt.set(next, order.length);
    order.push(next);
    for (const t of outgoing.get(next) ?? []) if (!placedAt.has(t)) waiting.set(t, (waiting.get(t) ?? 0) - 1);
  }

  return { order, loopEdges };
}
