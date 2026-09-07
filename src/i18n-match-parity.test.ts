/**
 * i18n-match-parity.test.ts — the «Мэтч» i18n namespace must be RU/EN symmetric
 * (plan Step 5). The global parity script (scripts/check-i18n-parity.ts) also
 * reports pre-existing debt outside match.*; this test scopes acceptance to the
 * feature being shipped.
 */
import { describe, expect, it } from 'vitest';
import { translations } from './i18n';

type Tree = Record<string, unknown>;

function collectKeys(node: Tree, prefix: string, out: Set<string>): void {
  for (const [k, v] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') collectKeys(v as Tree, path, out);
    else out.add(path);
  }
}

function keysUnder(locale: Tree, ns: string): Set<string> {
  const all = new Set<string>();
  collectKeys(locale, '', all);
  const out = new Set<string>();
  for (const k of all) if (k === ns || k.startsWith(ns + '.')) out.add(k);
  return out;
}

describe('i18n match namespace parity', () => {
  it('match.* keys are identical in RU and EN', () => {
    const ru = keysUnder(translations.ru as Tree, 'match');
    const en = keysUnder(translations.en as Tree, 'match');
    const missingInEn = [...ru].filter((k) => !en.has(k));
    const missingInRu = [...en].filter((k) => !ru.has(k));
    expect(missingInEn).toEqual([]);
    expect(missingInRu).toEqual([]);
    expect(ru.size).toBeGreaterThan(0);
  });

  it('tabs.match present in both locales', () => {
    expect((translations.ru as any).tabs.match).toBeTruthy();
    expect((translations.en as any).tabs.match).toBeTruthy();
  });
});
