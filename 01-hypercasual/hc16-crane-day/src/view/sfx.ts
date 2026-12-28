// Crane Day sounds, all generated with WebAudio (DESIGN.md §8).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A bouncy toy-xylophone loop for forge's Music. */
export const TOY_SONG: SongSpec = {
  bpm: 112,
  progression: [
    [48, 55, 60, 64],
    [53, 57, 60, 65],
    [45, 52, 57, 60],
    [43, 50, 55, 59],
  ],
  melody: [72, 76, 79, 81, 84],
  density: 0.36,
  volume: 0.07,
};

export class Sfx {
  readonly synth = new Synth();

  /** The hook lets go. */
  release(): void {
    this.synth.tone({ freq: 620, freqEnd: 900, duration: 0.07, type: "square", gain: 0.05 });
  }

  /** A wooden clonk, lower for heavier loads. */
  land(mass: number, id: string): void {
    const f = 330 - Math.min(3.2, mass) * 62;
    this.synth.tone({ freq: f, freqEnd: f * 0.55, duration: 0.16, type: "triangle", gain: 0.26 });
    this.synth.noiseBurst({ duration: 0.05, type: "bandpass", freq: f * 4, q: 1.2, gain: 0.16 });
    // A piano lands on the wrong chord; animals have something to say.
    if (id === "piano") for (const n of [52, 53, 58, 63]) this.synth.tone({ freq: midi(n), duration: 0.8, type: "triangle", gain: 0.08, delay: 0.03 });
    if (id === "cow" || id === "camel") this.synth.tone({ freq: id === "cow" ? 190 : 150, freqEnd: 120, duration: 0.55, type: "sawtooth", gain: 0.07, delay: 0.12 });
    if (id === "bathtub") this.synth.noiseBurst({ duration: 0.3, type: "lowpass", freq: 900, gain: 0.12 });
  }

  /** A click and a note that climbs with the chain. */
  perfect(chain: number): void {
    const n = 72 + [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, chain - 1)];
    this.synth.tone({ freq: 2400, duration: 0.03, type: "square", gain: 0.05 });
    this.synth.tone({ freq: midi(n), duration: 0.35, type: "sine", gain: 0.18, delay: 0.02 });
    this.synth.tone({ freq: midi(n + 12), duration: 0.3, type: "sine", gain: 0.08, delay: 0.04 });
  }

  chain(): void {
    this.synth.arpeggio([midi(79), midi(84), midi(88), midi(91)], 0.06, { gain: 0.12, duration: 0.5 });
  }

  creak(): void {
    this.synth.tone({ freq: 95, freqEnd: 130, duration: 0.35, type: "sawtooth", gain: 0.035 });
  }

  /** A load hits the ground. */
  thud(): void {
    this.synth.tone({ freq: 120, freqEnd: 50, duration: 0.3, type: "triangle", gain: 0.26 });
    this.synth.tone({ freq: 900, freqEnd: 300, duration: 0.25, type: "sine", gain: 0.07, delay: 0.08 });
  }

  /** A comic clatter. */
  topple(): void {
    for (let i = 0; i < 9; i++) {
      const f = 380 - i * 26;
      this.synth.tone({ freq: f, freqEnd: f * 0.5, duration: 0.12, type: "triangle", gain: 0.16, delay: i * 0.075 });
      this.synth.noiseBurst({ duration: 0.05, type: "bandpass", freq: 900 + i * 120, q: 1, gain: 0.09 });
    }
  }

  pop(): void {
    this.synth.tone({ freq: 900, freqEnd: 250, duration: 0.07, type: "square", gain: 0.12 });
    this.synth.noiseBurst({ duration: 0.06, type: "highpass", freq: 2500, gain: 0.16 });
  }

  rewind(): void {
    for (let i = 0; i < 6; i++) this.synth.tone({ freq: 900 - i * 90, freqEnd: 1100 - i * 90, duration: 0.07, type: "sine", gain: 0.1, delay: i * 0.06 });
  }

  /** The tower turns into its building. */
  built(): void {
    this.synth.arpeggio([midi(67), midi(72), midi(76), midi(79), midi(84)], 0.07, { gain: 0.12, duration: 0.7 });
  }

  collect(): void {
    this.synth.arpeggio([midi(69), midi(74), midi(78), midi(81)], 0.08, { gain: 0.1, duration: 0.6 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84), midi(88)], 0.08, { gain: 0.13, duration: 0.9 });
  }

  district(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76), midi(79), midi(84), midi(88)], 0.1, { gain: 0.12, duration: 1.2 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }

  fail(): void {
    this.synth.tone({ freq: 300, freqEnd: 140, duration: 0.4, type: "triangle", gain: 0.14 });
  }
}
