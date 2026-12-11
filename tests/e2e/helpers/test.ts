import { test as base, expect } from '@playwright/test';

/**
 * The e2e `test` for every spec that does not check audio: each page gets a tiny silent WAV in
 * place of the three music tracks (about 9.7 MB of OGG that every page load would otherwise fetch
 * and decode in the background, on a CPU-rendered Chromium). The tracks still "load", so
 * `state().audio.music` (current track, fading, loaded) behaves the same; only the sound is gone.
 * Specs that check audio itself (audio, music, soundButton) import `@playwright/test` directly and
 * get the real files. Owner, 2026-12-10: faster test runs.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('**/assets/audio/music/**', (route) =>
      route.fulfill({ status: 200, contentType: 'audio/wav', body: SILENT_WAV }),
    );
    await use(page);
  },
});

export { expect };

/** 0.1 s of 8 kHz mono 16-bit silence: a valid WAV that decodes in no time. */
const SILENT_WAV = silentWav(8000, 800);

/** Builds a PCM WAV file of `sampleCount` zero samples at `sampleRate` Hz (mono, 16 bit). */
function silentWav(sampleRate: number, sampleCount: number): Buffer {
  const dataBytes = sampleCount * 2;
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16); // fmt chunk size
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28); // byte rate
  wav.writeUInt16LE(2, 32); // block align
  wav.writeUInt16LE(16, 34); // bits per sample
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(dataBytes, 40);
  return wav; // samples are already zero
}
