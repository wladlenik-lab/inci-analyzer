import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseArticles } from '../src/services/articles/articleSource';
import type { ArticleMeta } from '../src/services/articles/types';

const root = resolve(import.meta.dirname, '..');
const dir = resolve(root, 'data/articles');

describe('статьи ленты', () => {
  it('проходят проверку фактов и оформления', () => {
    const out = execFileSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/build-articles.ts', '--check'],
      { cwd: root, encoding: 'utf8' },
    );
    expect(out).toMatch(/^Статей \d+/);
  });

  it('собранный список не отстал от исходников', () => {
    const sources = readdirSync(dir)
      .filter((file) => file.endsWith('.md'))
      .flatMap((file) => parseArticles(readFileSync(resolve(dir, file), 'utf8'), file));
    const index = JSON.parse(
      readFileSync(resolve(root, 'src/data/articles/index.json'), 'utf8'),
    ) as ArticleMeta[];
    const clean = (text: string) => text.replaceAll('~', '');
    expect(new Map(index.map(({ id, title }) => [id, title]))).toEqual(
      new Map(sources.map(({ kind, key, title }) => [`${kind}:${key}`, clean(title)])),
    );
  });
});
