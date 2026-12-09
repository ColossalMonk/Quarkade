// Untwine solver (DESIGN.md §5): a beam search over moves (hook × empty hole), scored by strings lit
// and crossings left. It powers the Spark (which prefers the level's own plan while the player is
// still on it), and the difficulty rating (traps and the greedy player).

import type { Board, Move } from "./rules.ts";
import { applyMove, cloneBoard, isWon, legalMoves, stateKey, tangles } from "./rules.ts";

export interface SolveResult {
  plan: Move[] | null;
  nodes: number;
}

function score(b: Board): number {
  const lit = b.lit.filter(Boolean).length;
  return lit * 100 - tangles(b).pairs * 6;
}

/** Find a move list that lights every string within the moves left. */
export function solve(start: Board, opts: { width?: number; maxNodes?: number } = {}): SolveResult {
  const width = opts.width ?? 40;
  const maxNodes = opts.maxNodes ?? 40000;
  if (isWon(start)) return { plan: [], nodes: 0 };
  let beam: Array<{ b: Board; path: Move[]; sc: number }> = [{ b: cloneBoard(start), path: [], sc: score(start) }];
  const seen = new Set<string>([stateKey(start)]);
  let nodes = 0;
  for (let depth = 0; depth < start.moves && beam.length; depth++) {
    const next: Array<{ b: Board; path: Move[]; sc: number }> = [];
    for (const node of beam) {
      for (const m of legalMoves(node.b)) {
        if (++nodes > maxNodes) return { plan: null, nodes };
        const nb = cloneBoard(node.b);
        applyMove(nb, m);
        const path = [...node.path, m];
        if (isWon(nb)) return { plan: path, nodes };
        const key = stateKey(nb);
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ b: nb, path, sc: score(nb) });
      }
    }
    next.sort((x, y) => y.sc - x.sc);
    // Keep the best, plus a few spread through the rest for variety.
    beam = next.slice(0, width);
    const rest = next.slice(width);
    const extra = Math.min(6, rest.length);
    for (let i = 0; i < extra; i++) beam.push(rest[Math.floor((i * rest.length) / extra)]);
  }
  return { plan: null, nodes };
}

/** The next move from here: the level's plan when the player is on it, else the beam's; -1 if none. */
export function nextMove(b: Board, history: Move[], opts: { width?: number } = {}): Move {
  const sol = b.def.sol;
  if (history.length < sol.length && history.every((m, i) => m === sol[i])) return sol[history.length];
  const r = solve(b, { width: opts.width ?? 60, maxNodes: 120000 });
  return r.plan && r.plan.length ? r.plan[0] : -1;
}

/** The "obvious" move: the one that lights the most strings now (ties: fewest crossings left). */
export function greedyMove(b: Board): Move {
  let best = -1;
  let bestSc = -Infinity;
  for (const m of legalMoves(b)) {
    const nb = cloneBoard(b);
    applyMove(nb, m);
    const sc = score(nb);
    if (sc > bestSc) {
      bestSc = sc;
      best = m;
    }
  }
  return best;
}

/** Does a greedy player run out of moves? */
export function greedyFails(b0: Board): boolean {
  const b = cloneBoard(b0);
  while (!isWon(b) && b.moves > 0) {
    const m = greedyMove(b);
    if (m < 0) return true;
    applyMove(b, m);
  }
  return !isWon(b);
}

/**
 * The traps, measured the way people play: a player who looks at the board and picks one of the
 * six best-looking moves (at random) each time. Returns the share of such playthroughs that run
 * out of moves. Deterministic (a fixed little random sequence).
 */
export function trapRate(b0: Board, runs = 8): number {
  let fails = 0;
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let r = 0; r < runs; r++) {
    const b = cloneBoard(b0);
    while (!isWon(b) && b.moves > 0) {
      const ranked = legalMoves(b)
        .map((m) => {
          const nb = cloneBoard(b);
          applyMove(nb, m);
          return { m, sc: score(nb) };
        })
        .sort((x, y) => y.sc - x.sc);
      if (!ranked.length) break;
      const pick = ranked[Math.min(ranked.length - 1, Math.floor(rnd() * 6))];
      applyMove(b, pick.m);
    }
    if (!isWon(b)) fails++;
  }
  return fails / runs;
}
