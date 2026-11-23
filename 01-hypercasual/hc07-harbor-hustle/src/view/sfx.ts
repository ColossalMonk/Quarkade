// Harbor Hustle sounds, all generated with WebAudio (DESIGN.md §2).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A breezy seaside tune for forge's Music: accordion-like lead, plucked bass. */
export const SEASIDE_SONG: SongSpec = {
  bpm: 104,
  progression: [
    [48, 55, 60, 64],
    [53, 57, 60, 65],
    [55, 59, 62, 67],
    [48, 55, 60, 64],
  ],
  melody: [72, 74, 76, 77, 79, 81],
  density: 0.4,
  volume: 0.12,
};

export class Sfx {
  readonly synth = new Synth();

  /** Casting off: a rope slap and an engine putter. */
  castOff(): void {
    this.synth.noiseBurst({ duration: 0.05, type: "bandpass", freq: 1800, q: 3, gain: 0.14 });
    for (let k = 0; k < 4; k++) this.synth.tone({ freq: 90, freqEnd: 70, duration: 0.05, type: "square", gain: 0.035, delay: 0.06 + k * 0.07 });
  }

  /** A passenger boards: a ding that rises as the ferry fills. */
  board(fill: number): void {
    this.synth.tone({ freq: midi(72 + Math.min(12, fill * 2)), duration: 0.08, type: "triangle", gain: 0.07 });
  }

  /** A full ferry sails: its horn. */
  horn(): void {
    this.synth.tone({ freq: 196, duration: 0.45, type: "sawtooth", gain: 0.05 });
    this.synth.tone({ freq: 247, duration: 0.45, type: "sawtooth", gain: 0.035 });
  }

  /** The harbour jams: a low horn and a clunk. */
  jam(): void {
    this.synth.tone({ freq: 110, freqEnd: 90, duration: 0.6, type: "sawtooth", gain: 0.06 });
    this.synth.noiseBurst({ duration: 0.08, type: "lowpass", freq: 400, gain: 0.25, delay: 0.1 });
  }

  bonk(): void {
    this.synth.tone({ freq: 190, freqEnd: 130, duration: 0.16, type: "sine", gain: 0.22 });
  }

  pick(): void {
    this.synth.tone({ freq: 760, duration: 0.05, type: "triangle", gain: 0.08 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76)], 0.09, { gain: 0.15, duration: 0.8 });
  }

  building(): void {
    this.synth.arpeggio([midi(67), midi(72), midi(76), midi(79)], 0.08, { gain: 0.13, duration: 0.7 });
  }

  island(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76), midi(79), midi(84)], 0.1, { gain: 0.13, duration: 1.1 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }
}
