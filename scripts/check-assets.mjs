// Checks that every file under public/assets has a row in ASSETS.md and vice versa.
// Usage: node scripts/check-assets.mjs   (exit 0 = ok, exit 1 = problems printed)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {{ file: string, source: string, author: string, license: string }} AssetRow
 */

const COLUMNS = 6; // file | source URL | author | license | date | modifications

/**
 * Parse the asset table rows out of ASSETS.md. Header and separator rows are skipped.
 * @param {string} markdown
 * @returns {AssetRow[]}
 */
export function parseAssetsTable(markdown) {
  /** @type {AssetRow[]} */
  const rows = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) continue;
    const cells = line
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((cell) => cell.trim());
    if (cells.length < COLUMNS) continue;
    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue; // separator row
    if (cells[0]?.toLowerCase() === 'file') continue; // header row
    rows.push({
      file: (cells[0] ?? '').replace(/^`|`$/g, ''),
      source: cells[1] ?? '',
      author: cells[2] ?? '',
      license: cells[3] ?? '',
    });
  }
  return rows;
}

/**
 * Compare the asset files on disk with the ASSETS.md rows.
 * @param {string[]} assetFiles repo-relative paths with forward slashes, e.g. public/assets/art/x.png
 * @param {AssetRow[]} rows
 * @returns {string[]} human-readable problems; empty means ok
 */
export function findAssetProblems(assetFiles, rows) {
  /** @type {string[]} */
  const problems = [];
  const listed = new Set(rows.map((row) => row.file));
  const onDisk = new Set(assetFiles);
  for (const file of assetFiles) {
    if (!listed.has(file)) problems.push(`${file}: no row in ASSETS.md`);
  }
  for (const row of rows) {
    if (!onDisk.has(row.file))
      problems.push(`${row.file}: listed in ASSETS.md but the file is missing`);
    for (const key of /** @type {const} */ (['source', 'author', 'license'])) {
      if (row[key] === '') problems.push(`${row.file}: empty ${key} in ASSETS.md`);
    }
  }
  return problems;
}

/**
 * @param {string} dir
 * @returns {string[]} absolute paths of all non-dot files under dir
 */
function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.')) return [];
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function main() {
  const root = process.cwd();
  const files = walk(join(root, 'public', 'assets')).map((f) =>
    relative(root, f).split(sep).join('/'),
  );
  const markdown = existsSync('ASSETS.md') ? readFileSync('ASSETS.md', 'utf8') : '';
  const problems = findAssetProblems(files, parseAssetsTable(markdown));
  if (problems.length > 0) {
    console.error(`check:assets found ${problems.length} problem(s):`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`check:assets ok (${files.length} file(s)).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
