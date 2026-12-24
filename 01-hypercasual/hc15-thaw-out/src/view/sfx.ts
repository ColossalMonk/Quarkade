// Thaw Out sounds, all generated with WebAudio (DESIGN.md §8).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A soft, bell-like loop for forge's Music. */
export const SNOW_SONG: SongSpec = {
  bpm: 84,
  progression: [
    [50, 57, 62, 66],
    [47, 54, 59, 62],
    [43, 50, 55, 59],
    [45, 52, 57, 61],
  ],
  melody: [74, 78, 81, 83, 86],
  density: 0.28,
  volume: 0.08,
};

export class Sfx {
  readonly synth = new Synth();

  /** The strike's glassy tink, then a rising tick for each step the cracks run. */
  strike(steps: number): void {
    this.synth.tone({ freq: 2300, freqEnd: 1900, duration: 0.12, type: "triangle", gain: 0.16 });
    this.synth.noiseBurst({ duration: 0.05, type: "highpass", freq: 4200, gain: 0.14 });
    for (let i = 0; i < Math.min(6, steps); i++) this.synth.tone({ freq: midi(84 + i * 2), duration: 0.06, type: "sine", gain: 0.08, delay: 0.05 + i * 0.055 });
  }

  /** A slab breaks away and shatters on the bench. */
  calve(size: number): void {
    const k = Math.min(1, size / 8);
    this.synth.tone({ freq: 150 - k * 50, freqEnd: 55, duration: 0.3 + k * 0.2, type: "triangle", gain: 0.2 });
    this.synth.noiseBurst({ duration: 0.12, type: "bandpass", freq: 1500, q: 0.8, gain: 0.16 });
    setTimeout(() => {
      this.synth.noiseBurst({ duration: 0.25 + k * 0.2, type: "highpass", freq: 3200, gain: 0.12 });
      for (let i = 0; i < 4; i++) this.synth.tone({ freq: 1800 + Math.random() * 2200, duration: 0.08, type: "sine", gain: 0.05, delay: i * 0.04 });
    }, 420);
  }

  /** A crack reached the item. */
  hit(): void {
    this.synth.tone({ freq: 170, freqEnd: 80, duration: 0.25, type: "square", gain: 0.12 });
  }

  bubble(): void {
    this.synth.tone({ freq: 500, freqEnd: 1300, duration: 0.09, type: "sine", gain: 0.14 });
  }

  undo(): void {
    this.synth.tone({ freq: 700, freqEnd: 420, duration: 0.12, type: "triangle", gain: 0.1 });
  }

  /** The item's free; an animal wakes with a squeak. */
  free(animal: boolean): void {
    this.synth.arpeggio([midi(74), midi(78), midi(81), midi(86)], 0.07, { gain: 0.11, duration: 0.7 });
    if (animal) {
      this.synth.tone({ freq: 700, freqEnd: 1250, duration: 0.14, type: "sine", gain: 0.13, delay: 0.4 });
      this.synth.tone({ freq: 900, freqEnd: 1500, duration: 0.12, type: "sine", gain: 0.12, delay: 0.58 });
    }
  }

  collect(): void {
    this.synth.arpeggio([midi(69), midi(74), midi(78), midi(81)], 0.08, { gain: 0.1, duration: 0.6 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(74), midi(78), midi(81), midi(86), midi(90)], 0.08, { gain: 0.13, duration: 0.9 });
  }

  hall(): void {
    this.synth.arpeggio([midi(62), midi(66), midi(69), midi(74), midi(78), midi(81), midi(86), midi(90)], 0.1, { gain: 0.12, duration: 1.2 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }

  fail(): void {
    this.synth.tone({ freq: 300, freqEnd: 140, duration: 0.4, type: "triangle", gain: 0.14 });
  }
}
