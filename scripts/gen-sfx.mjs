// Synthesises the game's sound effects and writes them as 16-bit mono PCM WAV files.
// Usage: npm run gen:sfx   (writes public/assets/audio/sfx/<key>.wav)
//
// Plain Node, no dependency. The output is deterministic: noise comes from a seeded generator and
// everything else is arithmetic, so running this again reproduces the committed files (within
// 1 LSB, because Math.sin / Math.exp may differ slightly between V8 versions). Recipes live here
// and not in src/data/ on purpose: the game only knows file names, volumes and gaps.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Sample rate of every generated file. */
export const SAMPLE_RATE = 22050;

/** Final peak of every sound: -3 dBFS of a 16-bit signal. */
const PEAK_AMPLITUDE = 32768 * 10 ** (-3 / 20);

/** Fade applied to every sound so none starts or ends with a click. */
const FADE_IN_MS = 5;
const FADE_OUT_MS = 10;

/**
 * @typedef {object} Envelope ADSR in ms and a level. Sustain is held until the release starts.
 * @property {number} attackMs
 * @property {number} decayMs
 * @property {number} sustain Level 0..1 reached after the decay.
 * @property {number} releaseMs Fade to 0 at the end of the note.
 */

/**
 * @typedef {object} Note One pitch (optionally sliding) of a layer.
 * @property {number} hz Start frequency.
 * @property {number} [endHz] End frequency (exponential slide); default: no slide.
 * @property {number} ms Length of the note.
 * @property {number} [releaseMs] Overrides the layer envelope's release for this note.
 */

/**
 * @typedef {object} Layer One oscillator with its own envelope; layers are summed.
 * @property {'square' | 'triangle' | 'sine' | 'saw' | 'noise'} osc
 * @property {number} [duty] Square pulse width 0..1, default 0.5.
 * @property {number} gain Mix level 0..1 before the final normalisation.
 * @property {number} [hz] Single-note shortcut: start frequency (with `endHz`).
 * @property {number} [endHz] Single-note shortcut: end frequency.
 * @property {Note[]} [notes] A sequence of notes; replaces hz/endHz.
 * @property {number} [startMs] When the layer starts inside the sound, default 0.
 * @property {number} [durationMs] Layer length for the single-note shortcut; default: to the end.
 * @property {Envelope} env Applied to each note.
 * @property {number} [lowpass] One-pole low-pass coefficient 0..1 (smaller = darker); default off.
 * @property {{ hz: number, depth: number }} [tremolo] Amplitude wobble, depth 0..1.
 */

/**
 * @typedef {object} Recipe
 * @property {number} durationMs Total length.
 * @property {number} seed Seed of the noise generator.
 * @property {Layer[]} layers
 */

/** Short percussive envelope shared by clicks and pops. */
const percussive = (/** @type {number} */ decayMs, /** @type {number} */ releaseMs) => ({
  attackMs: 1,
  decayMs,
  sustain: 0,
  releaseMs,
});

/**
 * The recipe of every sound, in the order of the Sounds table of docs/slices/12-audio.md. Lengths
 * stay under the table's maximum.
 * @type {Record<string, Recipe>}
 */
export const SFX_RECIPES = {
  // Soft "fwip": a falling triangle with a breath of dark noise.
  shoot: {
    durationMs: 140,
    seed: 101,
    layers: [
      {
        osc: 'triangle',
        gain: 0.9,
        hz: 950,
        endHz: 320,
        env: { attackMs: 4, decayMs: 100, sustain: 0.15, releaseMs: 30 },
      },
      {
        osc: 'noise',
        gain: 0.6,
        hz: 1,
        lowpass: 0.25,
        env: { attackMs: 3, decayMs: 70, sustain: 0, releaseMs: 20 },
      },
    ],
  },
  // Click/thud: a quick low square drop plus a very short noise tick.
  hit: {
    durationMs: 90,
    seed: 102,
    layers: [
      { osc: 'square', gain: 0.7, hz: 260, endHz: 90, env: percussive(60, 20) },
      { osc: 'noise', gain: 0.5, hz: 1, lowpass: 0.5, env: percussive(25, 10) },
    ],
  },
  // Pop: a sine that falls fast (the "bloop") over a short noise puff. Lower than `hit`.
  kill: {
    durationMs: 180,
    seed: 103,
    layers: [
      {
        osc: 'sine',
        gain: 1,
        hz: 330,
        endHz: 70,
        env: { attackMs: 2, decayMs: 140, sustain: 0, releaseMs: 30 },
      },
      { osc: 'noise', gain: 0.7, hz: 1, lowpass: 0.3, env: percussive(60, 20) },
      { osc: 'square', gain: 0.25, duty: 0.25, hz: 180, endHz: 60, env: percussive(80, 20) },
    ],
  },
  // High rising blip.
  pickup: {
    durationMs: 110,
    seed: 104,
    layers: [
      {
        osc: 'square',
        duty: 0.25,
        gain: 0.7,
        hz: 820,
        endHz: 1640,
        env: { attackMs: 2, decayMs: 70, sustain: 0.3, releaseMs: 30 },
      },
      {
        osc: 'triangle',
        gain: 0.4,
        hz: 1640,
        endHz: 3280,
        env: { attackMs: 2, decayMs: 60, sustain: 0.2, releaseMs: 30 },
      },
    ],
  },
  // Low "whum": two sines that swell and fall a little, with a soft noise wash.
  pulse: {
    durationMs: 330,
    seed: 105,
    layers: [
      {
        osc: 'sine',
        gain: 1,
        hz: 95,
        endHz: 48,
        env: { attackMs: 40, decayMs: 240, sustain: 0.2, releaseMs: 50 },
      },
      {
        osc: 'triangle',
        gain: 0.5,
        hz: 190,
        endHz: 96,
        env: { attackMs: 30, decayMs: 200, sustain: 0.1, releaseMs: 60 },
      },
      {
        osc: 'noise',
        gain: 0.7,
        hz: 1,
        lowpass: 0.08,
        env: { attackMs: 50, decayMs: 200, sustain: 0, releaseMs: 60 },
      },
    ],
  },
  // Harsh low buzz: two slightly detuned squares beat against each other, plus noise.
  hurt: {
    durationMs: 240,
    seed: 106,
    layers: [
      {
        osc: 'square',
        gain: 0.8,
        hz: 120,
        endHz: 80,
        lowpass: 0.5,
        tremolo: { hz: 38, depth: 0.5 },
        env: { attackMs: 2, decayMs: 160, sustain: 0.5, releaseMs: 60 },
      },
      {
        osc: 'square',
        gain: 0.6,
        duty: 0.4,
        hz: 127,
        endHz: 85,
        lowpass: 0.5,
        env: { attackMs: 2, decayMs: 160, sustain: 0.5, releaseMs: 60 },
      },
      {
        osc: 'noise',
        gain: 0.3,
        hz: 1,
        lowpass: 0.4,
        env: { attackMs: 1, decayMs: 100, sustain: 0, releaseMs: 30 },
      },
    ],
  },
  // Rising 3-note arpeggio C5 E5 G5, the last note held and chimed an octave up.
  levelUp: {
    durationMs: 580,
    seed: 107,
    layers: [
      {
        osc: 'square',
        duty: 0.25,
        gain: 0.7,
        notes: [
          { hz: 523.25, ms: 140 },
          { hz: 659.25, ms: 140 },
          { hz: 783.99, ms: 300, releaseMs: 200 },
        ],
        env: { attackMs: 3, decayMs: 80, sustain: 0.5, releaseMs: 30 },
      },
      {
        osc: 'triangle',
        gain: 0.5,
        notes: [
          { hz: 1046.5, ms: 140 },
          { hz: 1318.5, ms: 140 },
          { hz: 1568, ms: 300, releaseMs: 200 },
        ],
        env: { attackMs: 3, decayMs: 80, sustain: 0.4, releaseMs: 30 },
      },
    ],
  },
  // UI click: two quick tones going up.
  select: {
    durationMs: 90,
    seed: 108,
    layers: [
      {
        osc: 'square',
        gain: 0.7,
        notes: [
          { hz: 880, ms: 35 },
          { hz: 1320, ms: 55 },
        ],
        env: { attackMs: 2, decayMs: 40, sustain: 0.3, releaseMs: 20 },
      },
    ],
  },
  // Long growl: a low saw with a fast wobble, a sub sine and dark noise, swelling then fading.
  bossSpawn: {
    durationMs: 1150,
    seed: 109,
    layers: [
      {
        osc: 'saw',
        gain: 0.8,
        hz: 62,
        endHz: 38,
        lowpass: 0.12,
        tremolo: { hz: 24, depth: 0.7 },
        env: { attackMs: 150, decayMs: 700, sustain: 0.5, releaseMs: 250 },
      },
      {
        osc: 'sine',
        gain: 0.8,
        hz: 46,
        endHz: 32,
        env: { attackMs: 100, decayMs: 700, sustain: 0.5, releaseMs: 250 },
      },
      {
        osc: 'noise',
        gain: 1.5,
        hz: 1,
        lowpass: 0.05,
        tremolo: { hz: 17, depth: 0.5 },
        env: { attackMs: 200, decayMs: 600, sustain: 0.4, releaseMs: 300 },
      },
    ],
  },
  // Major jingle: C5 E5 G5 then a held C6, with the same line an octave lower underneath.
  win: {
    durationMs: 1700,
    seed: 110,
    layers: [
      {
        osc: 'square',
        duty: 0.25,
        gain: 0.6,
        notes: [
          { hz: 523.25, ms: 160 },
          { hz: 659.25, ms: 160 },
          { hz: 783.99, ms: 160 },
          { hz: 1046.5, ms: 1220, releaseMs: 700 },
        ],
        env: { attackMs: 4, decayMs: 120, sustain: 0.55, releaseMs: 40 },
      },
      {
        osc: 'triangle',
        gain: 0.7,
        notes: [
          { hz: 261.63, ms: 160 },
          { hz: 329.63, ms: 160 },
          { hz: 392, ms: 160 },
          { hz: 523.25, ms: 1220, releaseMs: 700 },
        ],
        env: { attackMs: 4, decayMs: 120, sustain: 0.6, releaseMs: 40 },
      },
      {
        osc: 'square',
        duty: 0.5,
        gain: 0.25,
        startMs: 480,
        notes: [{ hz: 659.25, ms: 1220, releaseMs: 700 }],
        env: { attackMs: 20, decayMs: 200, sustain: 0.5, releaseMs: 40 },
      },
    ],
  },
  // Falling minor jingle: A4 F4 D4 then a low A3 that sags, muffled.
  lose: {
    durationMs: 1800,
    seed: 111,
    layers: [
      {
        osc: 'square',
        duty: 0.5,
        gain: 0.6,
        lowpass: 0.4,
        notes: [
          { hz: 440, ms: 240 },
          { hz: 349.23, ms: 240 },
          { hz: 293.66, ms: 240 },
          { hz: 220, endHz: 196, ms: 1080, releaseMs: 600 },
        ],
        env: { attackMs: 5, decayMs: 140, sustain: 0.5, releaseMs: 50 },
      },
      {
        osc: 'triangle',
        gain: 0.8,
        notes: [
          { hz: 220, ms: 240 },
          { hz: 174.61, ms: 240 },
          { hz: 146.83, ms: 240 },
          { hz: 110, endHz: 98, ms: 1080, releaseMs: 600 },
        ],
        env: { attackMs: 5, decayMs: 140, sustain: 0.6, releaseMs: 50 },
      },
    ],
  },
};

/**
 * mulberry32 PRNG: returns a function giving floats in [0, 1).
 * @param {number} seed
 * @returns {() => number}
 */
function createNoise(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One oscillator value for a phase in [0, 1).
 * @param {Layer['osc']} osc
 * @param {number} phase
 * @param {number} duty
 * @param {() => number} noise
 */
function oscillate(osc, phase, duty, noise) {
  switch (osc) {
    case 'square':
      return phase < duty ? 1 : -1;
    case 'triangle':
      return 4 * Math.abs(phase - 0.5) - 1;
    case 'sine':
      return Math.sin(2 * Math.PI * phase);
    case 'saw':
      return 2 * phase - 1;
    case 'noise':
      return noise() * 2 - 1;
  }
}

/**
 * ADSR level at `timeMs` into a note of `lengthMs`.
 * @param {Envelope} env
 * @param {number} timeMs
 * @param {number} lengthMs
 * @param {number} releaseMs
 */
function envelopeLevel(env, timeMs, lengthMs, releaseMs) {
  let level;
  if (timeMs < env.attackMs) {
    level = timeMs / env.attackMs;
  } else if (timeMs < env.attackMs + env.decayMs) {
    level = 1 - ((1 - env.sustain) * (timeMs - env.attackMs)) / env.decayMs;
  } else {
    level = env.sustain;
  }
  const releaseStart = lengthMs - releaseMs;
  if (timeMs > releaseStart) level *= Math.max(0, (lengthMs - timeMs) / releaseMs);
  return level;
}

/**
 * Turns a layer's `hz`/`endHz` shortcut into a notes list.
 * @param {Layer} layer
 * @param {number} recipeMs
 * @returns {Note[]}
 */
function notesOf(layer, recipeMs) {
  if (layer.notes !== undefined) return layer.notes;
  const lengthMs = layer.durationMs ?? recipeMs - (layer.startMs ?? 0);
  return [{ hz: layer.hz ?? 440, endHz: layer.endHz, ms: lengthMs }];
}

/**
 * Renders one layer into `mix` (adds to it).
 * @param {Layer} layer
 * @param {number} layerIndex
 * @param {Recipe} recipe
 * @param {Float64Array} mix
 */
function renderLayer(layer, layerIndex, recipe, mix) {
  const noise = createNoise(recipe.seed * 100 + layerIndex);
  const duty = layer.duty ?? 0.5;
  const startSample = Math.round(((layer.startMs ?? 0) * SAMPLE_RATE) / 1000);
  let phase = 0;
  let filtered = 0;
  let noteStartSample = startSample;
  for (const note of notesOf(layer, recipe.durationMs)) {
    const noteSamples = Math.round((note.ms * SAMPLE_RATE) / 1000);
    const releaseMs = note.releaseMs ?? layer.env.releaseMs;
    const endHz = note.endHz ?? note.hz;
    for (let i = 0; i < noteSamples; i += 1) {
      const index = noteStartSample + i;
      if (index >= mix.length) break;
      const timeMs = (i * 1000) / SAMPLE_RATE;
      const slide = note.ms > 0 ? i / noteSamples : 0;
      const hz = note.hz * (endHz / note.hz) ** slide;
      phase = (phase + hz / SAMPLE_RATE) % 1;
      let value = oscillate(layer.osc, phase, duty, noise);
      if (layer.lowpass !== undefined) {
        filtered += layer.lowpass * (value - filtered);
        value = filtered;
      }
      if (layer.tremolo !== undefined) {
        const wobble = Math.sin(2 * Math.PI * layer.tremolo.hz * (index / SAMPLE_RATE));
        value *= 1 - layer.tremolo.depth * (0.5 + 0.5 * wobble);
      }
      mix[index] =
        (mix[index] ?? 0) +
        value * layer.gain * envelopeLevel(layer.env, timeMs, note.ms, releaseMs);
    }
    noteStartSample += noteSamples;
  }
}

/**
 * Renders a recipe to 16-bit samples: layers summed, scaled to a -3 dBFS peak, with a short
 * fade-in and fade-out so the sound never starts or ends with a click.
 * @param {Recipe} recipe
 * @returns {Int16Array}
 */
export function renderSfx(recipe) {
  const length = Math.round((recipe.durationMs * SAMPLE_RATE) / 1000);
  const mix = new Float64Array(length);
  recipe.layers.forEach((layer, layerIndex) => renderLayer(layer, layerIndex, recipe, mix));

  let peak = 0;
  for (let i = 0; i < length; i += 1) peak = Math.max(peak, Math.abs(mix[i] ?? 0));
  const scale = peak > 0 ? PEAK_AMPLITUDE / peak : 0;

  const fadeInSamples = Math.round((FADE_IN_MS * SAMPLE_RATE) / 1000);
  const fadeOutSamples = Math.round((FADE_OUT_MS * SAMPLE_RATE) / 1000);
  const samples = new Int16Array(length);
  for (let i = 0; i < length; i += 1) {
    let fade = 1;
    if (i < fadeInSamples) fade = i / fadeInSamples;
    const fromEnd = length - 1 - i;
    if (fromEnd < fadeOutSamples) fade = Math.min(fade, fromEnd / fadeOutSamples);
    samples[i] = Math.round((mix[i] ?? 0) * scale * fade);
  }
  return samples;
}

/**
 * Wraps 16-bit mono samples in a canonical 44-byte-header RIFF/WAVE file.
 * @param {Int16Array} samples
 * @param {number} sampleRate
 * @returns {Buffer}
 */
export function encodeWav(samples, sampleRate) {
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // fmt chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i += 1) buffer.writeInt16LE(samples[i] ?? 0, 44 + i * 2);
  return buffer;
}

/**
 * Generates every sound in memory.
 * @returns {Map<string, Uint8Array>} WAV file bytes (a Buffer each) by SFX key, in recipe order
 */
export function generateAll() {
  /** @type {Map<string, Uint8Array>} */
  const files = new Map();
  for (const [key, recipe] of Object.entries(SFX_RECIPES)) {
    files.set(key, encodeWav(renderSfx(recipe), SAMPLE_RATE));
  }
  return files;
}

/** CLI: writes public/assets/audio/sfx/<key>.wav. */
function main() {
  const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public/assets/audio/sfx');
  mkdirSync(outDir, { recursive: true });
  for (const [key, bytes] of generateAll()) {
    writeFileSync(resolve(outDir, `${key}.wav`), bytes);
    console.log(`wrote ${key}.wav (${bytes.length} bytes)`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
