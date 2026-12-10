// Catnap Shuffle sounds, all generated with WebAudio (DESIGN.md §2).

import { Synth, midi } from "../../../../forge/src/core/audio.ts";
import type { SongSpec } from "../../../../forge/src/core/music.ts";

/** A slow lullaby for forge's Music: music-box lead over soft pads. */
export const LULLABY_SONG: SongSpec = {
  bpm: 76,
  progression: [
    [48, 55, 60, 64],
    [45, 52, 57, 60],
    [41, 48, 53, 57],
    [43, 50, 55, 59],
  ],
  melody: [72, 74, 76, 79, 81, 84],
  density: 0.3,
  volume: 0.1,
};

export class Sfx {
  readonly synth = new Synth();

  /** A cat is picked up: a soft pat. */
  pick(): void {
    this.synth.tone({ freq: 900, duration: 0.03, type: "sine", gain: 0.05 });
  }

  /** A cat slides: a soft swoosh of fur on the rug. */
  slide(dist: number): void {
    this.synth.noiseBurst({ duration: 0.12 + Math.min(4, dist) * 0.04, type: "bandpass", freq: 1200, q: 0.9, gain: 0.07 });
  }

  /** A cat settles: a gentle purr. */
  purr(): void {
    for (let k = 0; k < 4; k++) this.synth.tone({ freq: 46, duration: 0.07, type: "triangle", gain: 0.12, delay: k * 0.075 });
  }

  /** Last safe slide used: a sleepy murmur (a warning). */
  murmur(): void {
    this.synth.tone({ freq: 330, freqEnd: 260, duration: 0.3, type: "triangle", gain: 0.09 });
    this.synth.tone({ freq: 300, freqEnd: 360, duration: 0.25, type: "triangle", gain: 0.07, delay: 0.25 });
  }

  /** A cat wakes: a big yawn and a "mrrow?". */
  wake(): void {
    this.synth.tone({ freq: 380, freqEnd: 220, duration: 0.6, type: "sawtooth", gain: 0.06 });
    this.synth.tone({ freq: 520, freqEnd: 760, duration: 0.25, type: "triangle", gain: 0.1, delay: 0.62 });
    this.synth.tone({ freq: 760, freqEnd: 620, duration: 0.2, type: "triangle", gain: 0.1, delay: 0.86 });
  }

  /** Cushion: a soft sigh back to deep sleep. */
  cushion(): void {
    this.synth.noiseBurst({ duration: 0.4, type: "lowpass", freq: 600, gain: 0.08 });
    this.synth.tone({ freq: midi(76), duration: 0.3, type: "sine", gain: 0.06, delay: 0.1 });
  }

  /** The mouse scurries out: squeaks and pitter-patter, then a pop into the hole. */
  scurry(): void {
    this.synth.tone({ freq: 2600, freqEnd: 3200, duration: 0.06, type: "sine", gain: 0.06 });
    this.synth.tone({ freq: 2900, freqEnd: 3500, duration: 0.05, type: "sine", gain: 0.05, delay: 0.1 });
    for (let k = 0; k < 6; k++) this.synth.noiseBurst({ duration: 0.02, type: "highpass", freq: 4000, gain: 0.05, delay: 0.05 + k * 0.06 });
  }

  pop(): void {
    this.synth.tone({ freq: 600, freqEnd: 1200, duration: 0.08, type: "sine", gain: 0.14 });
  }

  vacuum(): void {
    this.synth.tone({ freq: 120, freqEnd: 140, duration: 0.18, type: "sawtooth", gain: 0.025 });
  }

  bonk(): void {
    this.synth.tone({ freq: 190, freqEnd: 130, duration: 0.16, type: "sine", gain: 0.2 });
  }

  coin(): void {
    this.synth.tone({ freq: 1320, duration: 0.08, type: "triangle", gain: 0.12 });
    this.synth.tone({ freq: 1760, duration: 0.12, type: "triangle", gain: 0.12, delay: 0.06 });
  }

  win(): void {
    this.synth.arpeggio([midi(72), midi(76), midi(79), midi(84), midi(88)], 0.09, { gain: 0.13, duration: 0.9 });
  }

  /** A new breed joins the album: a music-box sparkle. */
  breed(): void {
    this.synth.arpeggio([midi(84), midi(88), midi(91), midi(96)], 0.07, { gain: 0.11, duration: 0.8 });
  }

  page(): void {
    this.synth.arpeggio([midi(60), midi(64), midi(67), midi(72), midi(76), midi(79), midi(84), midi(88)], 0.1, { gain: 0.13, duration: 1.2 });
  }

  power(): void {
    this.synth.tone({ freq: 440, freqEnd: 880, duration: 0.25, type: "triangle", gain: 0.14 });
    this.synth.noiseBurst({ duration: 0.3, type: "highpass", freq: 3000, gain: 0.08 });
  }

  lullaby(): void {
    this.synth.arpeggio([midi(79), midi(76), midi(72), midi(76)], 0.16, { gain: 0.1, duration: 0.6 });
  }
}
