// A tidy washing bot (DESIGN.md §5): checks the tank on the real wash grid. It foams the hard grime
// first (when it has Soap), sweeps the Fan over what a Fan can shift, then the Jet over what's left
// (never over a sticker), in serpentine rows from the top down so drips run onto dirt, and only
// sprays where there's something to wash. Used by tools/selftest.ts and tools/curve.ts.

import type { LevelDef, NozzleId, SideDef } from "./level.ts";
import { nozzle } from "./level.ts";
import { AUTO_FINISH, EPS, WashGrid } from "./wash.ts";

export interface BotResult {
  water: number;
  clean: number;
  seconds: number;
  chipped: boolean;
}

export function botWash(def: LevelDef, side: SideDef = def): BotResult {
  const g = new WashGrid(def, side);
  const dt = 1 / 30;
  let water = 0;
  let seconds = 0;
  const has = (id: NozzleId) => def.nozzles.includes(id);
  /**
   * How long this nozzle must stay over (x, y) to wash what it can there (0 = nothing to do, -1 =
   * there's a sticker under a Jet).
   */
  const dwell = (id: NozzleId, x: number, y: number): number => {
    const z = nozzle(id);
    const r = z.radius;
    let need = 0;
    const step = id === "jet" ? 1 : 2; // every cell for the Jet, so it never touches a sticker
    for (let j = Math.max(0, Math.floor(y - r - 1)); j <= Math.min(g.h - 1, Math.ceil(y + r + 1)); j += step)
      for (let i = Math.max(0, Math.floor(x - r - 1)); i <= Math.min(g.w - 1, Math.ceil(x + r + 1)); i += step) {
        if (id === "jet" && (i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= (r + 1.5) ** 2 && g.sticker[j * g.w + i] && g.inside[j * g.w + i]) return -1;
        if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 > r * r) continue;
        const k = j * g.w + i;
        if (!g.inside[k] || g.dirt(k) <= EPS) continue;
        if (id === "jet" && g.sticker[k]) return -1;
        const foamed = g.foam[k] > 0;
        const tops: Array<[number, number]> = [[g.gum[k], 5], [g.streak[k], 0.7], ...g.layers.map((l, li) => [l[k], g.hardness[li]] as [number, number])];
        if (id === "soap") {
          const top = tops.find(([t]) => t > 0);
          if (top && !foamed && WashGrid.rate(1, top[1], false) <= 0) need = Math.max(need, 0.15);
          continue;
        }
        let t = 0;
        for (const [thick, h] of tops) {
          if (thick <= 0) continue;
          const rt = WashGrid.rate(z.strength, h, foamed);
          if (rt <= 0) break;
          t += thick / rt;
        }
        need = Math.max(need, t);
      }
    return need;
  };
  /** One pass of a nozzle along a row, slowing over hard grime and gliding over the rest. */
  const pass = (id: NozzleId, y: number, dir: number): void => {
    const r = nozzle(id).radius;
    let x = dir > 0 ? 0 : g.w;
    let last = { x, y };
    while (dir > 0 ? x <= g.w : x >= 0) {
      const need = dwell(id, x + dir * r * 0.5, y);
      const speed = need > 0 ? Math.max(6, Math.min(140, (1.6 * r) / need)) : 160;
      x += dir * speed * dt;
      if (need > 0 && dwell(id, x, y) > 0 && dwell(id, (last.x + x) / 2, y) >= 0 && dwell(id, last.x, y) >= 0) {
        g.spray(last.x, last.y, x, y, id, dt, false);
        water += nozzle(id).use * dt;
      }
      g.update(dt);
      seconds += dt;
      last = { x, y };
      if (g.cleanShare >= AUTO_FINISH) return;
    }
  };
  /** Rows from the top down; in each, foam first, then the Fan, then the Jet. */
  const round = (): number => {
    const before = g.clean;
    const r = nozzle("fan").radius;
    let dir = 1;
    for (let y = g.h - r * 0.8; y > -r * 0.5 && g.cleanShare < AUTO_FINISH; y -= r * 1.4) {
      if (has("soap")) pass("soap", y, dir);
      pass("fan", y, -dir);
      if (has("jet")) for (const dy of [-r * 0.45, r * 0.45]) pass("jet", y + dy, dir);
      dir = -dir;
    }
    return g.clean - before;
  };
  for (let i = 0; i < 6 && g.cleanShare < AUTO_FINISH; i++) if (round() < g.total * 0.002) break;
  return { water, clean: g.cleanShare, seconds, chipped: g.chipped };
}
