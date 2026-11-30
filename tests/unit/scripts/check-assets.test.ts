import { describe, expect, it } from 'vitest';
import { findAssetProblems, parseAssetsTable } from '../../../scripts/check-assets.mjs';

const table = (...rows: string[]) =>
  [
    '# Assets',
    '',
    '| File | Source URL | Author | License | Date | Modifications |',
    '|---|---|---|---|---|---|',
    ...rows,
  ].join('\n');

const row = 'public/assets/art/hero.png';
const goodRow = `| \`${row}\` | https://kenney.nl | Kenney | CC0 | 2026-11-29 | none |`;

describe('parseAssetsTable', () => {
  it('skips the header and separator rows and strips backticks', () => {
    expect(parseAssetsTable(table(goodRow))).toEqual([
      { file: row, source: 'https://kenney.nl', author: 'Kenney', license: 'CC0' },
    ]);
  });

  it('returns no rows for an empty table', () => {
    expect(parseAssetsTable(table())).toEqual([]);
  });
});

describe('findAssetProblems', () => {
  it('reports nothing when files and rows match', () => {
    expect(findAssetProblems([row], parseAssetsTable(table(goodRow)))).toEqual([]);
  });

  it('reports a file with no row', () => {
    expect(findAssetProblems([row], [])).toEqual([`${row}: no row in ASSETS.md`]);
  });

  it('reports a row whose file is missing', () => {
    expect(findAssetProblems([], parseAssetsTable(table(goodRow)))).toEqual([
      `${row}: listed in ASSETS.md but the file is missing`,
    ]);
  });

  it('reports an empty license', () => {
    const noLicense = `| \`${row}\` | https://kenney.nl | Kenney |  | 2026-11-29 | none |`;
    expect(findAssetProblems([row], parseAssetsTable(table(noLicense)))).toEqual([
      `${row}: empty license in ASSETS.md`,
    ]);
  });
});
