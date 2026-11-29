import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const html = (): string => readFileSync(path.resolve(process.cwd(), 'dist/index.html'), 'utf8');

test('AC-7: dist/index.html references assets with relative paths', () => {
  expect(html()).toContain('src="./assets/');
});

test('AC-7: dist/index.html has no root-absolute asset paths', () => {
  const h = html();
  expect(h).not.toContain('src="/assets/');
  expect(h).not.toContain('href="/assets/');
});
