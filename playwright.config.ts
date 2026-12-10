import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  forbidOnly: !!process.env.CI,
  // Flaky tests must fail loudly, not hide behind retries.
  retries: 0,
  // Locally each worker is a Chromium rendering WebGL on the CPU; the default (half the cores) can
  // lag the whole machine (owner, 2026-12-10: 4 still did). Override with PW_WORKERS=4 (or --workers).
  // CI keeps the default.
  workers: process.env.CI ? undefined : Number(process.env.PW_WORKERS ?? 2),
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices['Desktop Chrome'],
    // Lets the audio context start without a click, so tests run with real playback (the game's
    // audio state is real), while --mute-audio keeps the speakers silent.
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] },
  },
  projects: [
    { name: 'e2e', testDir: 'tests/e2e' },
    // Full 5:00 runs. Run with `npm run test:soak` at phase ends, not in `verify`.
    { name: 'soak', testDir: 'tests/soak', timeout: 15 * 60 * 1000 },
  ],
  webServer: {
    // The npm scripts build first; this only serves dist/.
    command: 'npm run preview',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
