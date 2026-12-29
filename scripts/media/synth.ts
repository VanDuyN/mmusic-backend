export const SAMPLE_RATE = 32_000;

const MAJOR = [0, 4, 7, 12];
const MINOR = [0, 3, 7, 12];
/** Chord roots relative to the key, one chord per bar. */
const PROGRESSION = { major: [0, 7, 9, 5], minor: [0, 8, 3, 10] };
const MINOR_CHORDS = { major: [false, false, true, false], minor: [true, false, false, false] };

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Renders a short arpeggio over a four-chord loop as 16-bit mono PCM. */
export function renderTrack(
  tone: { bpm: number; root: number; minor: boolean },
  seconds: number,
): Buffer {
  const samples = new Float32Array(SAMPLE_RATE * seconds);
  const step = 60 / tone.bpm / 2;
  const mode = tone.minor ? "minor" : "major";

  const addNote = (start: number, midi: number, length: number, gain: number) => {
    const from = Math.floor(start * SAMPLE_RATE);
    const count = Math.min(Math.floor(length * SAMPLE_RATE), samples.length - from);
    const w = (2 * Math.PI * frequency(midi)) / SAMPLE_RATE;
    for (let i = 0; i < count; i++) {
      const t = i / SAMPLE_RATE;
      const envelope = Math.min(1, t / 0.008) * Math.exp(-3.2 * (t / length));
      const wave = Math.sin(w * i) + 0.35 * Math.sin(2 * w * i) + 0.12 * Math.sin(3 * w * i);
      samples[from + i] = (samples[from + i] as number) + wave * envelope * gain;
    }
  };

  for (let i = 0; i * step < seconds; i++) {
    const bar = Math.floor(i / 8) % 4;
    const chordRoot = tone.root + (PROGRESSION[mode][bar] as number);
    const chord = MINOR_CHORDS[mode][bar] ? MINOR : MAJOR;
    const pattern = [0, 1, 2, 3, 2, 1, 2, 1];
    addNote(i * step, chordRoot + (chord[pattern[i % 8] as number] as number), step * 3, 0.16);
    if (i % 4 === 0) addNote(i * step, chordRoot - 24, step * 4, 0.22);
  }

  const pcm = Buffer.alloc(samples.length * 2);
  const fade = SAMPLE_RATE * 1.5;
  samples.forEach((sample, i) => {
    const gain = Math.min(1, i / 800, (samples.length - i) / fade);
    pcm.writeInt16LE(Math.round(Math.tanh(sample) * gain * 0.9 * 32767), i * 2);
  });
  return pcm;
}
