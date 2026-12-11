// Shave & Shape sounds, all generated with WebAudio (DESIGN.md §2).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A slow, airy spa loop for forge's Music: soft marimba over warm pads. */
export const SPA_SONG: SongSpec = {
  bpm: 84,
  progression: [
    [50, 57, 62, 66],
    [47, 54, 59, 62],
    [43, 50, 55, 59],
    [45, 52, 57, 61],
  ],
  melody: [74, 76, 78, 81, 83, 86],
  density: 0.28,
  volume: 0.1,
};

export class Sfx {
  readonly synth = new Synth();
  private lastShave = 0;

  /** The blade shaving: short filtered-noise scrapes, louder and brighter the more comes off. */
  shave(amount: number): void {
    const now = performance.now();
    if (now - this.lastShave < 45) return;
    this.lastShave = now;
    const a = Math.min(1, amount / 40);
    this.synth.noiseBurst({ duration: 0.07, type: "bandpass", freq: 1800 + a * 2200, q: 1.4, gain: 0.05 + a * 0.09, attack: 0.01 });
  }

  /** A chunk drops off: a crumbly thunk. */
  thunk(size: number): void {
    const s = Math.min(1, size / 1500);
    this.synth.tone({ freq: 170 - s * 60, freqEnd: 80, duration: 0.18, type: "sine", gain: 0.18 + s * 0.12 });
    this.synth.noiseBurst({ duration: 0.12, type: "lowpass", freq: 900, gain: 0.12, delay: 0.02 });
    this.synth.noiseBurst({ duration: 0.05, type: "bandpass", freq: 2600, q: 3, gain: 0.05, delay: 0.16 });
  }

  /** Shaving into the safe band: a tiny warning tick. */
  nick(): void {
    this.synth.tone({ freq: 1400, duration: 0.03, type: "triangle", gain: 0.05 });
  }

  /** A chip: a sharp tick and crackle. */
  crack(): void {
    this.synth.noiseBurst({ duration: 0.05, type: "highpass", freq: 3500, gain: 0.2 });
    this.synth.noiseBurst({ duration: 0.18, type: "bandpass", freq: 1200, q: 2, gain: 0.14, delay: 0.03 });
    this.synth.tone({ freq: 240, freqEnd: 140, duration: 0.15, type: "triangle", gain: 0.12 });
  }

  /** The bar breaks. */
  breakBar(): void {
    this.synth.noiseBurst({ duration: 0.45, type: "lowpass", freq: 1400, gain: 0.3 });
    this.synth.tone({ freq: 180, freqEnd: 70, duration: 0.5, type: "sine", gain: 0.25 });
  }

  /** The blade scrapes a pumice pebble. */
  clink(): void {
    this.synth.noiseBurst({ duration: 0.04, type: "bandpass", freq: 4200, q: 8, gain: 0.08 });
  }

  /** A charm comes free. */
  sparkle(): void {
    this.synth.arpeggio([midi(84), midi(88), midi(91), midi(96)], 0.05, { gain: 0.08, duration: 0.4 });
  }

  /** The polish shine. */
  polish(): void {
    this.synth.noiseBurst({ duration: 0.8, type: "highpass", freq: 5000, freqEnd: 9000, gain: 0.06, attack: 0.2 });
  }

  /** Paper rustle and a ribbon zip. */
  wrap(): void {
    this.synth.noiseBurst({ duration: 0.25, type: "bandpass", freq: 3000, q: 0.8, gain: 0.08 });
    this.synth.noiseBurst({ duration: 0.12, type: "bandpass", freq: 5000, freqEnd: 2000, q: 2, gain: 0.07, delay: 0.25 });
  }

  /** A little bell as the soap goes on the shelf. */
  bell(): void {
    this.synth.tone({ freq: midi(88), duration: 0.9, type: "sine", gain: 0.1 });
    this.synth.tone({ freq: midi(100), duration: 0.5, type: "sine", gain: 0.04, delay: 0.01 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84), midi(88)], 0.08, { gain: 0.13, duration: 0.9 });
  }

  shelf(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76), midi(79), midi(84), midi(88)], 0.1, { gain: 0.12, duration: 1.2 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }

  bonk(): void {
    this.synth.tone({ freq: 190, freqEnd: 130, duration: 0.16, type: "sine", gain: 0.2 });
  }
}
