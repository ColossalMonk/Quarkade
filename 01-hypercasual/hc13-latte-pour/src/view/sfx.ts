// Latte Pour sounds, all generated with WebAudio (DESIGN.md §2).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A mellow café loop for forge's Music: soft jazzy chords (Rhodes-ish) and a sparse lead. */
export const CAFE_SONG: SongSpec = {
  bpm: 84,
  progression: [
    [50, 57, 60, 65],
    [43, 53, 59, 64],
    [48, 55, 59, 64],
    [45, 55, 60, 64],
  ],
  melody: [69, 71, 72, 74, 76, 79],
  density: 0.26,
  volume: 0.09,
};

export class Sfx {
  readonly synth = new Synth();
  private lastPour = 0;

  /** The milk pouring: a soft hiss that rises with the flow (called every frame while pouring). */
  pour(level: number): void {
    const now = performance.now();
    if (now - this.lastPour < 70) return;
    this.lastPour = now;
    const a = Math.max(0, Math.min(1, level));
    this.synth.noiseBurst({ duration: 0.11, type: "bandpass", freq: 900 + a * 700, q: 0.7, gain: 0.035 + a * 0.04, attack: 0.03 });
  }

  /** The toothpick dragging through foam. */
  etch(): void {
    const now = performance.now();
    if (now - this.lastPour < 90) return;
    this.lastPour = now;
    this.synth.noiseBurst({ duration: 0.08, type: "highpass", freq: 2600, gain: 0.025 });
  }

  /** The first foam blooms on the crema. */
  bloom(): void {
    this.synth.tone({ freq: 520, freqEnd: 780, duration: 0.12, type: "sine", gain: 0.08 });
  }

  /** A spill: a drip and a "tsk". */
  spill(): void {
    this.synth.tone({ freq: 900, freqEnd: 300, duration: 0.14, type: "sine", gain: 0.12 });
    this.synth.noiseBurst({ duration: 0.06, type: "highpass", freq: 4000, gain: 0.08, delay: 0.12 });
  }

  /** The cup's full. */
  full(): void {
    this.synth.tone({ freq: 660, duration: 0.1, type: "triangle", gain: 0.08 });
    this.synth.tone({ freq: 880, duration: 0.14, type: "triangle", gain: 0.08, delay: 0.08 });
  }

  /** Cup on saucer. */
  clink(): void {
    this.synth.tone({ freq: 2400, freqEnd: 2300, duration: 0.18, type: "sine", gain: 0.08 });
    this.synth.tone({ freq: 3600, duration: 0.1, type: "sine", gain: 0.04, delay: 0.02 });
  }

  /** The cup's ruined. */
  ruined(): void {
    this.synth.tone({ freq: 300, freqEnd: 140, duration: 0.4, type: "triangle", gain: 0.14 });
  }

  /** A regular joins the album: a happy "mm-hm!". */
  regular(): void {
    this.synth.arpeggio([midi(67), midi(72), midi(76)], 0.09, { gain: 0.1, duration: 0.5 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84), midi(88)], 0.08, { gain: 0.13, duration: 0.9 });
  }

  cafe(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76), midi(79), midi(84), midi(88)], 0.1, { gain: 0.12, duration: 1.2 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }

  switchJug(): void {
    this.synth.tone({ freq: 700, freqEnd: 900, duration: 0.05, type: "square", gain: 0.04 });
  }
}
