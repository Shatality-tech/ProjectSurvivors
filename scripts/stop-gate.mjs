// Stop hook: runs `npm run verify:fast` when game code or tests changed.
// Exit 0 = let Claude stop. Exit 2 = stderr goes back to Claude, which keeps working.
// Written in Node (not bash) so it runs on Windows.
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

function readStdin() {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

// 1. Avoid an endless loop: if this stop was already triggered by the hook, let it go.
let input = {};
try {
  input = JSON.parse(readStdin() || '{}');
} catch {
  input = {};
}
if (input.stop_hook_active) process.exit(0);

// 2. Nothing to check before scaffolding, or when no game code / tests changed.
if (!existsSync('package.json')) process.exit(0);

let changes = '';
try {
  changes = execSync('git status --porcelain -- src tests data', { encoding: 'utf8' });
} catch {
  process.exit(0); // not a git repo or git unavailable: don't block
}
if (changes.trim() === '') process.exit(0);

// 3. Run the fast gate.
const result = spawnSync('npm run verify:fast', {
  shell: true,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
if (result.status === 0) process.exit(0);

const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
const tail = output.trimEnd().split(/\r?\n/).slice(-40).join('\n');
process.stderr.write(`npm run verify:fast failed. Fix it before stopping.\n\n${tail}\n`);
process.exit(2);
