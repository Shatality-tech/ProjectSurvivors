// Stop hook: runs `npm run verify:fast` when game code or tests changed.
// Exit 0 = let Claude stop. Exit 2 = stderr goes back to Claude, which keeps working.
// Written in Node (not bash) so it runs on Windows.
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The hook's cwd is whatever directory the session last cd'd into (e.g. node_modules/phaser),
// so anchor everything below (package.json check, git status, npm run) to the repo root.
process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), '..'));

function readStdin() {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

// 1. Avoid an endless loop: if this stop was already triggered by the hook, let it go.
/** @returns {{ stop_hook_active?: boolean }} */
function readInput() {
  try {
    return JSON.parse(readStdin() || '{}');
  } catch {
    return {};
  }
}
const input = readInput();
if (input.stop_hook_active) process.exit(0);

// 2. Nothing to check before scaffolding, or when only docs / Markdown changed.
//    Config files (package.json, tsconfig, eslint/vite/playwright configs, scripts/, public/assets)
//    count as code: they can break verify:fast just as well as src/ can.
if (!existsSync('package.json')) process.exit(0);

let status = '';
try {
  status = execSync('git status --porcelain', { encoding: 'utf8' });
} catch {
  process.exit(0); // not a git repo or git unavailable: don't block
}
/** @param {string} path */
const isDocsOnly = (path) => path.startsWith('docs/') || path.toLowerCase().endsWith('.md');
const codeChanges = status
  .split(/\r?\n/)
  .filter((line) => line.trim() !== '')
  .map((line) => {
    // Porcelain v1: "XY path" or "XY old -> new" for renames; paths may be quoted.
    const rest = line.slice(3);
    const path = rest.includes(' -> ') ? (rest.split(' -> ').pop() ?? rest) : rest;
    return path.replace(/^"|"$/g, '');
  })
  .filter((path) => !isDocsOnly(path));
if (codeChanges.length === 0) process.exit(0);

// 3. Run the fast gate at below-normal priority (inherited by tsc, eslint and Vitest) so it doesn't
//    lag the desktop while the user works in other apps.
try {
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
} catch {
  // Not permitted: run at normal priority.
}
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
