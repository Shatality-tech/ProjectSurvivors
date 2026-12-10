// Runs `vitest run` with any extra args: `npm run test -- tests/unit/foo.test.ts`.
// Windows: when the cwd has a lowercase drive letter (d:\...), Vitest loads two copies of its runner
// and every suite fails with "Cannot read properties of undefined (reading 'config')".
// Starting Vitest from a cwd with an uppercase drive letter avoids it. Setting `root` in the
// config does not help, because module resolution already used the lowercase cwd.
import { spawnSync } from 'node:child_process';
import { constants, setPriority } from 'node:os';

// Below-normal priority (inherited by the Vitest workers) so a test run doesn't lag the desktop.
try {
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
} catch {
  // Not permitted: run at normal priority.
}

const cwd = process.cwd();
const fixedCwd = /^[a-z]:/.test(cwd) ? cwd.charAt(0).toUpperCase() + cwd.slice(1) : cwd;

// Vitest's default is one worker per core (23 here), which lags the desktop (owner, 2026-12-10).
// Cap it at VITEST_WORKERS (default 4) unless the caller passes its own --maxWorkers.
const args = process.argv.slice(2);
const workerArgs = args.some((arg) => arg.startsWith('--maxWorkers'))
  ? []
  : [`--maxWorkers=${process.env.VITEST_WORKERS ?? 4}`];

const result = spawnSync('npx', ['vitest', 'run', ...workerArgs, ...args], {
  cwd: fixedCwd,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
