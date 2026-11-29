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
      'no-restricted-syntax': ['error', ...bannedPhaserRandom],
    },
  },
  {
    files: ['src/logic/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['phaser', 'phaser/*'], message: 'src/logic/ must stay pure TS: no Phaser.' },
          ],
        },
      ],
    },
  },
  prettier,
);
