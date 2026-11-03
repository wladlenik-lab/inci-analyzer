/**
 * Аудит автоопределения ФОРМЫ средства на живом каталоге (1411 реальных средств).
 *
 * Зачем: пользовательский фидбек — «все составы определялись как сыворотка».
 * Корпусный тест `autoDetectProductType.corpus.test.ts` проверяет 78 средств
 * С названием. Косметичка же часто получает только INCI, а волосяных средств
 * в корпусе два. Этот аудит меряет оба режима отдельно и на всём каталоге.
 *
 * Запуск: npx tsx scripts/audit-autodetect.ts
 */
import { readFileSync } from 'node:fs';
import type { ProductType } from '../src/types';
import { autoDetectProductType } from '../src/services/autoDetectProductType';

interface CompactProduct {
  i: string;
  b: string;
  n: string;
  c: string[];
  ci: string[];
  hc?: string;
  eye?: 1;
}

const products = JSON.parse(
  readFileSync('src/data/products-compiled.json', 'utf8'),
) as CompactProduct[];

console.log(
  'Подтипы волос в каталоге:',
  [...new Set(products.filter((p) => p.hc).map((p) => p.hc))].join(', ') || 'нет',
);

/** Категория каталога → какие ProductType считаем верным ответом. */
const ACCEPTS: Record<string, ProductType[]> = {
  toner: ['toner', 'essence', 'ampoule'],
  serum: ['serum', 'essence', 'ampoule'],
  essence: ['essence', 'toner', 'ampoule', 'serum'],
  cream: ['cream'],
  mask: ['mask'],
  cleanser: ['cleanser'],
  spf: ['spf'],
  pads: ['pads'],
  hair: [
    'shampoo',
    'conditioner',
    'hair_mask',
    'hair_oil',
    'hair_serum',
    'leave_in',
    'scalp_care',
    'scalp_scrub',
    'hair_spf',
    'styling',
  ],
};

/**
 * Подтип волос из каталога → конкретный ProductType (строгая проверка).
 * Значения HairSubCategory совпадают с ключами HAIR_SUB_TO_TYPE в routineBuilder.
 * ВАЖНО: сам `hc` выведен из названия средства, поэтому строгая проверка
 * честна только в режиме «ТОЛЬКО INCI»; в режиме с названием она была бы
 * круговой (детектор и разметка читают одно и то же слово).
 */
const HAIR_SUB: Record<string, ProductType> = {
  shampoo: 'shampoo',
  conditioner: 'conditioner',
  hair_mask: 'hair_mask',
  hair_oil: 'hair_oil',
  hair_serum: 'hair_serum',
  leave_in: 'leave_in',
  scalp: 'scalp_care',
  styling: 'styling',
};

type Mode = 'withName' | 'inciOnly';

interface Row {
  cat: string;
  mode: Mode;
  got: ProductType;
  ok: boolean;
  name: string;
}

const rows: Row[] = [];
for (const p of products) {
  const cat = p.c[0];
  const accepts = ACCEPTS[cat];
  if (!accepts) continue;
  const inci = p.ci.join(', ');

  for (const mode of ['withName', 'inciOnly'] as Mode[]) {
    let strict =
      cat === 'hair' && p.hc && HAIR_SUB[p.hc] && mode === 'inciOnly'
        ? [HAIR_SUB[p.hc]]
        : accepts;
    // Флаг `eye` каталог выводит из названия (deriveEyeUse); «Elf eye cream»
    // лежит в категории cream, но честный ответ детектора — eye_cream, и
    // засчитывать его как ошибку означало бы штрафовать правильное поведение.
    if (cat === 'cream' && p.eye) strict = ['cream', 'eye_cream'];
    const got = autoDetectProductType(inci, mode === 'withName' ? `${p.b} ${p.n}` : '');
    rows.push({ cat, mode, got, ok: strict.includes(got), name: `${p.b} ${p.n}` });
  }
}

function pct(n: number, d: number) {
  return d === 0 ? '  —  ' : `${((n / d) * 100).toFixed(0).padStart(3)}%`;
}

console.log(`Каталог: ${products.length} средств, проверок: ${rows.length}\n`);

for (const mode of ['withName', 'inciOnly'] as Mode[]) {
  const sub = rows.filter((r) => r.mode === mode);
  const cats = [...new Set(sub.map((r) => r.cat))];
  console.log(`═══ режим ${mode === 'withName' ? 'INCI + название' : 'ТОЛЬКО INCI (косметичка)'} ═══`);
  console.log('категория      │  n │ верно │ отказ │ что отвечает вместо (не отказываясь)');
  for (const cat of cats) {
    const rs = sub.filter((r) => r.cat === cat);
    const wrong = rs.filter((r) => !r.ok);
    const abstain = wrong.filter((r) => r.got === 'other').length;
    const confidentWrong = wrong.filter((r) => r.got !== 'other');
    const tally = new Map<string, number>();
    for (const w of confidentWrong) tally.set(w.got, (tally.get(w.got) ?? 0) + 1);
    const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    console.log(
      `${cat.padEnd(14)} │${String(rs.length).padStart(4)} │${pct(rs.length - wrong.length, rs.length)} │` +
        `${String(abstain).padStart(6)} │ ` + (top.length ? top.map(([g, n]) => `${g}×${n}`).join(', ') : '—'),
    );
  }
  const okAll = sub.filter((r) => r.ok).length;
  const abstAll = sub.filter((r) => r.got === 'other').length;
  const blind = sub.filter((r) => !r.ok && r.got !== 'other').length;
  console.log(
    `ИТОГО ${mode}: верно ${okAll}/${sub.length} = ${pct(okAll, sub.length)}, ` +
      `честный отказ ${abstAll} = ${pct(abstAll, sub.length)}, уверенная ошибка ${blind} = ${pct(blind, sub.length)}\n`,
  );
}

console.log('═══ Примеры ошибок «ТОЛЬКО INCI» (косметичка без названия) ═══');
for (const cat of [...new Set(rows.filter((r) => r.mode === 'inciOnly').map((r) => r.cat))]) {
  const wrong = rows.filter((r) => r.mode === 'inciOnly' && r.cat === cat && !r.ok).slice(0, 3);
  for (const w of wrong) console.log(`  ${cat.padEnd(10)} → ${String(w.got).padEnd(12)} ${w.name.slice(0, 70)}`);
}
