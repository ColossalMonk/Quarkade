// One Peel sounds, all generated with WebAudio (DESIGN.md §2).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A light, plucky acoustic loop for forge's Music. */
export const KITCHEN_SONG: SongSpec = {
  bpm: 100,
  progression: [
    [48, 55, 60, 64],
    [45, 52, 57, 60],
    [41, 48, 53, 57],
    [43, 50, 55, 59],
  ],
  melody: [72, 74, 76, 79, 81],
  density: 0.3,
  volume: 0.09,
};

export class Sfx {
  readonly synth = new Synth();
  private last = 0;

  /** The blade's "shhhk", brighter when steering fast (called every frame while cutting). */
  peel(speed: number): void {
    const now = performance.now();
    if (now - this.last < 65) return;
    this.last = now;
    const a = Math.min(1, speed);
    this.synth.noiseBurst({ duration: 0.09, type: "bandpass", freq: 2600 + a * 1800, q: 1.2, gain: 0.04 + a * 0.04, attack: 0.02 });
  }

  /** The strip's under strain. */
  creak(): void {
    this.synth.tone({ freq: 180, freqEnd: 140, duration: 0.18, type: "sawtooth", gain: 0.05 });
  }

  /** It snapped. */
  snap(): void {
    this.synth.noiseBurst({ duration: 0.06, type: "highpass", freq: 3500, gain: 0.2 });
    this.synth.tone({ freq: 260, freqEnd: 90, duration: 0.3, type: "triangle", gain: 0.14, delay: 0.04 });
  }

  /** The last bit falls away: a juicy pop. */
  finish(): void {
    this.synth.tone({ freq: 420, freqEnd: 900, duration: 0.12, type: "sine", gain: 0.12 });
    setTimeout(() => this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84)], 0.07, { gain: 0.1, duration: 0.6 }), 100);
  }

  /** A sculpture joins the stall. */
  collect(): void {
    this.synth.arpeggio([midi(67), midi(72), midi(76), midi(79)], 0.08, { gain: 0.1, duration: 0.6 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84), midi(88)], 0.08, { gain: 0.13, duration: 0.9 });
  }

  stall(): void {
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
