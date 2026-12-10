// Marble Junction sounds, all generated with WebAudio (DESIGN.md §2).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A light playroom tune for forge's Music: marimba-like lead over plucked chords. */
export const PLAYROOM_SONG: SongSpec = {
  bpm: 112,
  progression: [
    [48, 55, 60, 64],
    [45, 52, 57, 60],
    [41, 48, 53, 57],
    [43, 50, 55, 59],
  ],
  melody: [72, 74, 76, 79, 81, 84],
  density: 0.38,
  volume: 0.11,
};

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class Sfx {
  readonly synth = new Synth();

  /** A switch snaps over: a wooden click. */
  flip(): void {
    this.synth.noiseBurst({ duration: 0.03, type: "bandpass", freq: 2400, q: 5, gain: 0.16 });
    this.synth.tone({ freq: 520, freqEnd: 380, duration: 0.05, type: "triangle", gain: 0.08 });
  }

  /** A marble drops from the hopper. */
  drop(): void {
    this.synth.tone({ freq: 900, freqEnd: 600, duration: 0.06, type: "sine", gain: 0.05 });
  }

  /** A marble clacks over a switch. */
  clack(): void {
    this.synth.noiseBurst({ duration: 0.025, type: "bandpass", freq: 1800, q: 6, gain: 0.06 });
  }

  /** A marble lands in the right cup: a bright note, higher with the streak. */
  plink(streak: number): void {
    const n = 72 + SCALE[Math.min(SCALE.length - 1, streak % SCALE.length)];
    this.synth.tone({ freq: midi(n), duration: 0.22, type: "sine", gain: 0.12 });
    this.synth.tone({ freq: midi(n + 12), duration: 0.12, type: "triangle", gain: 0.04, delay: 0.02 });
  }

  /** A wrong cup: a bonk and a buzz. */
  wrong(): void {
    this.synth.tone({ freq: 160, freqEnd: 110, duration: 0.25, type: "sine", gain: 0.25 });
    this.synth.tone({ freq: 90, duration: 0.18, type: "sawtooth", gain: 0.04, delay: 0.05 });
  }

  /** Out of hearts. */
  out(): void {
    this.synth.tone({ freq: 220, freqEnd: 110, duration: 0.5, type: "triangle", gain: 0.15 });
  }

  bonk(): void {
    this.synth.tone({ freq: 190, freqEnd: 130, duration: 0.16, type: "sine", gain: 0.2 });
  }

  pick(): void {
    this.synth.tone({ freq: 1500, duration: 0.03, type: "triangle", gain: 0.06 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84), midi(88)], 0.08, { gain: 0.14, duration: 0.9 });
  }

  piece(): void {
    this.synth.arpeggio([midi(67), midi(72), midi(76), midi(79), midi(84)], 0.07, { gain: 0.13, duration: 0.8 });
  }

  machine(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76), midi(79), midi(84), midi(88)], 0.1, { gain: 0.13, duration: 1.2 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }
}
