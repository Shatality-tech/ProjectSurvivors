// Runs an npx command at below-normal CPU priority: `node scripts/low-priority.mjs playwright test`.
// Child processes inherit the lowered priority (on Windows a BELOW_NORMAL parent passes its class on),
// so the test browsers yield to the apps the user is working in. Tests are stepped with
// __test.step(), not real time, so a lower priority only makes them slower, never flaky.
import { spawnSync } from 'node:child_process';
import { constants, setPriority } from 'node:os';

try {
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
} catch {
  // Not permitted (some containers): run at normal priority instead.
}

const [command, ...args] = process.argv.slice(2);
if (!command) {
  process.stderr.write('Usage: node scripts/low-priority.mjs <command> [args...]\n');
  process.exit(1);
}
const result = spawnSync('npx', [command, ...args], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
