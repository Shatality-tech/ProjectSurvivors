import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: true },
  // Phaser alone is ~1.2 MB minified; warn only if the bundle grows well past that.
  build: { chunkSizeWarningLimit: 1400 },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    // Leave cores free for the desktop on local runs; CI keeps the default.
    maxWorkers: process.env.CI ? undefined : '25%',
  },
});
