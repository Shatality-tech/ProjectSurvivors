import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const RNG_MESSAGE = 'Use the seeded RNG in src/util/rng.ts.';
const bannedPhaserRandom = [
  ['Math', 'RND'],
  ['Math', 'Between'],
  ['Math', 'FloatBetween'],
  ['Math', 'RandomXY'],
  ['Utils.Array', 'Shuffle'],
  ['Utils.Array', 'GetRandom'],
].map(([ns, name]) => {
  const object =
    ns === 'Math'
      ? "object.type='MemberExpression'][object.object.name='Phaser'][object.property.name='Math'"
      : "object.type='MemberExpression'][object.object.type='MemberExpression'][object.object.object.name='Phaser'][object.object.property.name='Utils'][object.property.name='Array'";
  return {
    selector: `MemberExpression[${object}][property.name='${name}']`,
    message: `Phaser.${ns}.${name} is not seeded. ${RNG_MESSAGE}`,
  };
});

/** Game code reads state for debug tools; it never imports them. */
const NO_DEBUG = {
  group: ['**/debug/*'],
  message: 'Game code must not import debug/ (docs/code-rules.md §3).',
};
const NO_PHASER = {
  group: ['phaser', 'phaser/*'],
  message: 'Pure code (rules/, data/, shared/) must not import Phaser.',
};
const NO_DATA = {
  group: ['**/data/*'],
  message: 'rules/ takes numbers as arguments; it must not import data/.',
};
/** Folders that must stay plain TypeScript (unit tested without a browser). */
const PURE_FOLDERS = ['src/data/**/*.ts', 'src/shared/**/*.ts'];
/** Game-rule folders: pure and independent of the content tables. `src/logic/` until refactor R2. */
const RULES_FOLDERS = ['src/**/rules/**/*.ts', 'src/logic/**/*.ts'];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'playwright-report', 'test-results', 'coverage'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: `Math.random is not seeded. ${RNG_MESSAGE}`,
        },
      ],
      'no-restricted-syntax': [
        'error',
        ...bannedPhaserRandom,
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Use named exports (docs/code-rules.md §5).',
        },
      ],
    },
  },
  // Import boundaries (docs/code-rules.md §3). Later blocks replace the rule for the files they
  // match, so each block repeats the bans of the blocks before it.
  {
    files: ['src/**/*.ts'],
    ignores: ['src/debug/**', 'src/main.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_DEBUG] }] },
  },
  {
    files: PURE_FOLDERS,
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_DEBUG, NO_PHASER] }] },
  },
  {
    files: RULES_FOLDERS,
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_DEBUG, NO_PHASER, NO_DATA] }] },
  },
  prettier,
);
