import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateAll } from '../../../scripts/gen-sfx.mjs';

// Slice 12 AC-2. The generator is imported from the script (like check-assets.test.ts does).
const SFX_DIR = resolve(__dirname, '../../../public/assets/audio/sfx');
const KEYS = [
  'shoot',
  'hit',
  'kill',
  'pickup',
  'pulse',
  'hurt',
  'levelUp',
  'select',
  'bossSpawn',
  'win',
  'lose',
];
const MAX_SECONDS: Record<string, number> = {
  shoot: 0.15,
  hit: 0.1,
  kill: 0.2,
  pickup: 0.12,
  pulse: 0.35,
  hurt: 0.25,
  levelUp: 0.6,
  select: 0.1,
  bossSpawn: 1.2,
  win: 2.0,
  lose: 2.0,
};
const SAMPLE_RATE = 22050;
const FULL_SCALE = 32768;

interface Wav {
  riff: string;
  wave: string;
  fmt: string;
  format: number;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  header: Buffer;
  samples: Int16Array;
}

/** Parses a canonical 44-byte-header PCM WAV (fmt chunk first, then data). */
function parseWav(buffer: Buffer): Wav {
  const riff = buffer.toString('ascii', 0, 4);
  const wave = buffer.toString('ascii', 8, 12);
  const fmt = buffer.toString('ascii', 12, 16);
  const fmtSize = buffer.readUInt32LE(16);
  const dataOffset = 20 + fmtSize;
  const dataTag = buffer.toString('ascii', dataOffset, dataOffset + 4);
  expect(dataTag).toBe('data');
  const dataSize = buffer.readUInt32LE(dataOffset + 4);
  const start = dataOffset + 8;
  const samples = new Int16Array(dataSize / 2);
  for (let i = 0; i < samples.length; i += 1) samples[i] = buffer.readInt16LE(start + i * 2);
  return {
    riff,
    wave,
    fmt,
    format: buffer.readUInt16LE(20),
    channels: buffer.readUInt16LE(22),
    sampleRate: buffer.readUInt32LE(24),
    bitsPerSample: buffer.readUInt16LE(34),
    header: buffer.subarray(0, start),
    samples,
  };
}

const generated = generateAll() as Map<string, Buffer>;
const committed = (key: string): Buffer => readFileSync(resolve(SFX_DIR, `${key}.wav`));
const peakOf = (samples: Int16Array): number => {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  return peak;
};

describe('generated SFX (slice 12)', () => {
  it('AC-2: generateAll returns exactly one sound per SFX key', () => {
    expect([...generated.keys()].sort()).toEqual([...KEYS].sort());
  });

  it('AC-2: the committed folder holds exactly one wav per SFX key and no others', () => {
    const files = readdirSync(SFX_DIR).sort();
    expect(files).toEqual(KEYS.map((k) => `${k}.wav`).sort());
  });

  it('AC-2: generating in memory reproduces each committed file (same header and length, samples within 1 LSB)', () => {
    for (const key of KEYS) {
      const fresh = parseWav(generated.get(key)!);
      const disk = parseWav(committed(key));
      expect(fresh.header.equals(disk.header), `${key}: header`).toBe(true);
      expect(fresh.samples.length, `${key}: sample count`).toBe(disk.samples.length);
      let worst = 0;
      for (let i = 0; i < fresh.samples.length; i += 1) {
        worst = Math.max(worst, Math.abs(fresh.samples[i]! - disk.samples[i]!));
      }
      expect(worst, `${key}: max sample difference`).toBeLessThanOrEqual(1);
    }
  });

  it('AC-2: generation is deterministic (two runs are identical)', () => {
    const again = generateAll() as Map<string, Buffer>;
    for (const key of KEYS) expect(again.get(key)!.equals(generated.get(key)!)).toBe(true);
  });

  it('AC-2: each committed file is RIFF/WAVE PCM mono 16-bit 22050 Hz', () => {
    for (const key of KEYS) {
      const wav = parseWav(committed(key));
      expect(wav.riff, key).toBe('RIFF');
      expect(wav.wave, key).toBe('WAVE');
      expect(wav.fmt, key).toBe('fmt ');
      expect(wav.format, key).toBe(1);
      expect(wav.channels, key).toBe(1);
      expect(wav.sampleRate, key).toBe(SAMPLE_RATE);
      expect(wav.bitsPerSample, key).toBe(16);
    }
  });

  it('AC-2: the RIFF size field matches the file length', () => {
    for (const key of KEYS) {
      const buffer = committed(key);
      expect(buffer.readUInt32LE(4) + 8, key).toBe(buffer.length);
    }
  });

  it('AC-2: duration is at most the table maximum and at least 0.04 s', () => {
    for (const key of KEYS) {
      const seconds = parseWav(committed(key)).samples.length / SAMPLE_RATE;
      expect(seconds, `${key} too long`).toBeLessThanOrEqual(MAX_SECONDS[key]!);
      expect(seconds, `${key} too short`).toBeGreaterThanOrEqual(0.04);
    }
  });

  it('AC-2: peak is at most -1 dBFS and at least -20 dBFS', () => {
    const upper = FULL_SCALE * 10 ** (-1 / 20);
    const lower = FULL_SCALE * 10 ** (-20 / 20);
    for (const key of KEYS) {
      const peak = peakOf(parseWav(committed(key)).samples);
      expect(peak, `${key} clips`).toBeLessThanOrEqual(upper);
      expect(peak, `${key} too quiet`).toBeGreaterThanOrEqual(lower);
    }
  });

  it('AC-2: first and last sample are within 1 % of full scale (no click)', () => {
    const limit = FULL_SCALE * 0.01;
    for (const key of KEYS) {
      const { samples } = parseWav(committed(key));
      expect(Math.abs(samples[0]!), `${key} start`).toBeLessThanOrEqual(limit);
      expect(Math.abs(samples[samples.length - 1]!), `${key} end`).toBeLessThanOrEqual(limit);
    }
  });

  it('AC-2: the in-memory sounds satisfy the same format and level rules', () => {
    for (const key of KEYS) {
      const wav = parseWav(generated.get(key)!);
      expect(wav.sampleRate, key).toBe(SAMPLE_RATE);
      expect(wav.samples.length / SAMPLE_RATE, key).toBeLessThanOrEqual(MAX_SECONDS[key]!);
      expect(peakOf(wav.samples), key).toBeLessThanOrEqual(FULL_SCALE * 10 ** (-1 / 20));
    }
  });
});
