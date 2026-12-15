// Rinse Reveal sounds, all generated with WebAudio (DESIGN.md §2).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A breezy, sunny loop for forge's Music: plucky ukulele-ish lead over soft pads. */
export const YARD_SONG: SongSpec = {
  bpm: 104,
  progression: [
    [48, 55, 60, 64],
    [53, 57, 60, 65],
    [45, 52, 57, 60],
    [43, 50, 55, 59],
  ],
  melody: [72, 74, 76, 79, 81, 84],
  density: 0.34,
  volume: 0.1,
};

export class Sfx {
  readonly synth = new Synth();
  private lastHiss = 0;

  /** The water hiss: brighter while grime comes off, softer on clean areas; the Jet is sharper. */
  hiss(washing: number, jet: boolean): void {
    const now = performance.now();
    if (now - this.lastHiss < 55) return;
    this.lastHiss = now;
    const a = Math.min(1, washing / 30);
    this.synth.noiseBurst({ duration: 0.09, type: "bandpass", freq: (jet ? 3600 : 2400) + a * 1800, q: jet ? 1.6 : 0.8, gain: 0.05 + a * 0.07, attack: 0.02 });
  }

  /** A patch comes fully clean: a little squeak. */
  squeak(): void {
    this.synth.tone({ freq: 1900, freqEnd: 2600, duration: 0.06, type: "sine", gain: 0.05 });
  }

  /** Foam going on. */
  foam(): void {
    const now = performance.now();
    if (now - this.lastHiss < 80) return;
    this.lastHiss = now;
    this.synth.noiseBurst({ duration: 0.12, type: "lowpass", freq: 1200, gain: 0.05 });
  }

  /** A sparkle uncovered. */
  sparkle(): void {
    this.synth.arpeggio([midi(84), midi(88), midi(91), midi(96)], 0.05, { gain: 0.09, duration: 0.4 });
  }

  /** A sticker chipped. */
  chip(): void {
    this.synth.noiseBurst({ duration: 0.05, type: "highpass", freq: 3000, gain: 0.16 });
    this.synth.tone({ freq: 320, freqEnd: 200, duration: 0.12, type: "triangle", gain: 0.1 });
  }

  /** The tank's running low. */
  gurgle(): void {
    this.synth.tone({ freq: 260, freqEnd: 140, duration: 0.25, type: "sine", gain: 0.12 });
    this.synth.tone({ freq: 200, freqEnd: 120, duration: 0.2, type: "sine", gain: 0.08, delay: 0.15 });
  }

  /** The tank's empty. */
  dry(): void {
    this.synth.noiseBurst({ duration: 0.3, type: "lowpass", freq: 600, gain: 0.18 });
    this.synth.tone({ freq: 180, freqEnd: 90, duration: 0.4, type: "triangle", gain: 0.14 });
  }

  /** The pattern pops at 100%. */
  reveal(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84), midi(88), midi(91)], 0.06, { gain: 0.12, duration: 0.8 });
    this.synth.noiseBurst({ duration: 0.6, type: "highpass", freq: 6000, freqEnd: 9000, gain: 0.05, attack: 0.15, delay: 0.1 });
  }

  /** The object flips over. */
  flip(): void {
    this.synth.noiseBurst({ duration: 0.2, type: "bandpass", freq: 900, freqEnd: 2400, q: 1, gain: 0.1 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84), midi(88)], 0.08, { gain: 0.13, duration: 0.9 });
  }

  set(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76), midi(79), midi(84), midi(88)], 0.1, { gain: 0.12, duration: 1.2 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }

  switchNozzle(): void {
    this.synth.tone({ freq: 700, freqEnd: 900, duration: 0.05, type: "square", gain: 0.04 });
  }
}
