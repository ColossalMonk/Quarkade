// Untwine sounds, all generated with WebAudio (DESIGN.md §2).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A warm festival-night tune for forge's Music: music-box lead over soft chords. */
export const FESTIVAL_SONG: SongSpec = {
  bpm: 92,
  progression: [
    [45, 52, 57, 60],
    [41, 48, 53, 57],
    [43, 50, 55, 59],
    [40, 47, 52, 55],
  ],
  melody: [69, 72, 74, 76, 79, 81],
  density: 0.35,
  volume: 0.11,
};

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export class Sfx {
  readonly synth = new Synth();

  /** A hook is picked up: a light click. */
  pick(): void {
    this.synth.tone({ freq: 1500, duration: 0.03, type: "triangle", gain: 0.06 });
  }

  /** A hook drops into a hole: a soft wooden tock. */
  drop(): void {
    this.synth.noiseBurst({ duration: 0.04, type: "bandpass", freq: 900, q: 4, gain: 0.18 });
    this.synth.tone({ freq: 320, freqEnd: 240, duration: 0.07, type: "sine", gain: 0.12 });
  }

  /** A string lights up: a glassy chime run, higher with each string in a cascade. */
  light(index: number): void {
    const base = 72 + SCALE[Math.min(SCALE.length - 4, index * 2)];
    for (let k = 0; k < 4; k++) this.synth.tone({ freq: midi(base + SCALE[k]), duration: 0.22, type: "sine", gain: 0.08, delay: k * 0.045 });
    this.synth.noiseBurst({ duration: 0.35, type: "highpass", freq: 5000, gain: 0.03, delay: 0.1 });
  }

  /** A string floats away: a gentle whoosh. */
  whoosh(): void {
    this.synth.noiseBurst({ duration: 0.45, type: "bandpass", freq: 700, q: 1.2, gain: 0.05 });
  }

  /** Out of moves: a muffled thup. */
  out(): void {
    this.synth.tone({ freq: 150, freqEnd: 90, duration: 0.35, type: "sine", gain: 0.25 });
    this.synth.noiseBurst({ duration: 0.1, type: "lowpass", freq: 300, gain: 0.2 });
  }

  bonk(): void {
    this.synth.tone({ freq: 190, freqEnd: 130, duration: 0.16, type: "sine", gain: 0.2 });
  }

  snip(): void {
    this.synth.noiseBurst({ duration: 0.05, type: "highpass", freq: 3500, gain: 0.15 });
    this.synth.noiseBurst({ duration: 0.05, type: "highpass", freq: 4200, gain: 0.12, delay: 0.07 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(69), midi(72), midi(76), midi(81), midi(84)], 0.09, { gain: 0.14, duration: 0.9 });
  }

  decoration(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84)], 0.08, { gain: 0.13, duration: 0.8 });
  }

  place(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76), midi(79), midi(84), midi(88)], 0.1, { gain: 0.13, duration: 1.2 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }
}
