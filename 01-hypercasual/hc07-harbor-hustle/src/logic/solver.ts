// Cast-off solver (DESIGN.md §5): depth-first search with memo over (pier ends, berths, queue
// position). Boarding is deterministic, so the only choices are which pier to cast off from.

import type { Board, Move } from "./rules.ts";
import { applyMove, cloneBoard, isWon, legalMoves, stateKey } from "./rules.ts";

export interface SolveResult {
  plan: Move[] | null;
  nodes: number;
  exhausted: boolean;
}

export function solve(start: Board, opts: { maxNodes?: number; prefer?: Move[] } = {}): SolveResult {
  const maxNodes = opts.maxNodes ?? 60000;
  const dead = new Set<string>();
  let nodes = 0;
  let exhausted = false;
  const prefer = opts.prefer ?? [];
  const go = (b: Board, path: Move[]): Move[] | null => {
    if (isWon(b)) return path;
    if (++nodes > maxNodes) {
      exhausted = true;
      return null;
    }
    const key = stateKey(b);
    if (dead.has(key)) return null;
    // Try the preferred move for this step first (e.g. the level's own plan).
    const moves = legalMoves(b).sort((x, y) => (prefer[path.length] === x ? -1 : prefer[path.length] === y ? 1 : 0));
    for (const m of moves) {
      const nb = cloneBoard(b);
      applyMove(nb, m);
      const r = go(nb, [...path, m]);
      if (r) return r;
      if (exhausted) return null;
    }
    dead.add(key);
    return null;
  };
  const plan = go(cloneBoard(start), []);
  return { plan, nodes, exhausted };
}

/** The next safe move from here (Compass, Hint), or -1 if the harbour can't be cleared. */
export function nextMove(b: Board, prefer: Move[] = []): Move {
  const r = solve(b, { prefer });
  return r.plan && r.plan.length ? r.plan[0] : -1;
}

/** Share of the legal first moves that lead to a jam (the level's traps). */
export function trapRate(b: Board, maxNodes = 20000): number {
  const moves = legalMoves(b);
  if (!moves.length) return 0;
  let traps = 0;
  for (const m of moves) {
    const nb = cloneBoard(b);
    applyMove(nb, m);
    const r = solve(nb, { maxNodes });
    if (!r.plan && !r.exhausted) traps++;
  }
  return traps / moves.length;
}

/** A greedy player: casts the ferry whose colour the front passenger wants, else the first legal one. */
export function greedyJams(b0: Board): boolean {
  const b = cloneBoard(b0);
  for (let guard = 0; guard < 200 && !isWon(b); guard++) {
    const moves = legalMoves(b);
    if (!moves.length) return true;
    const want = b.queue[b.qpos]?.c;
    const pick =
      moves.find((m) => {
        const q = b.piers[Math.floor(m / 2)];
        const id = m % 2 ? q[q.length - 1] : q[0];
        return b.ferries[id].c === want;
      }) ?? moves[0];
    applyMove(b, pick);
  }
  return !isWon(b);
}
