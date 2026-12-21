/**
 * Verification Script: Annex Cross-Checks
 * Verifies that COSING annexes (II-VI) are correctly mapped to ingredients
 *
 * Переписан 18.10.2026. Прежняя версия проверяла то, чего в данных нет: она
 * ожидала `annexes.json` в форме `{II: [{name, cas}]}` (на самом деле II — это
 * строки имён, а III/V/VI — словари), звала `resolveIngredients` без
 * инициализации кэша и читала поля `annexEntry`/`rating`, которых у записи
 * реестра нет. Каждая её проверка падала в ветку «NOT FOUND» и печатала
 * «MANY CHECKS FAILED» — то есть скрипт не проверял ничего, а шумел.
 *
 * Теперь проверяются три настоящих инварианта:
 *   1) размеры приложениев (обрезанная пересборка видна сразу);
 *   2) точечные попадания в нужный список (SALICYLIC ACID в III, PHENOXYETHANOL
 *      в V, фильтры в VI, гидрохинон в II);
 *   3) запрет не соседствует с «good»: любое имя из собранного списка
 *      Annex II, которое знает реестр, обязано быть помечено и не может иметь
 *      рейтинг `good`. Это и есть тот пропуск, из-за которого крем с
 *      гидрохиноном разбирался как «хороший».
 *
 * Запуск: npx tsx scripts/verify-annexes.ts (код возврата 1 — есть нарушение)
 */
import { normalizeIngredientName } from '../src/data/ingestRegistry';
import { loadCosingData } from '../src/services/cosingLoader';
import { getIngredientsCache } from '../src/services/cosingResolver';
import { isProhibitedName, shippedProhibitedNames } from '../src/data/prohibitedSubstances';
import { readGeneratedJson } from './lib/readGeneratedJson';

type AnnexShape = {
  II: string[];
  III: Record<string, { maxPct: string; warnings: string }>;
  IV: string[];
  V: Record<string, { maxPct: string }>;
  VI: Record<string, { maxPct: string }>;
};

const data = readGeneratedJson<AnnexShape>(
  'src/data/annexes.json',
  'Generate it from the official Annex CSV files with scripts/build-annexes-json.ts first.',
);
const keys = (o: Record<string, unknown>) => Object.keys(o);
const hasName = (list: string[], needle: string) =>
  list.some((x) => normalizeIngredientName(x) === normalizeIngredientName(needle));
const hasKey = (o: Record<string, unknown>, needle: string) =>
  keys(o).some((x) => normalizeIngredientName(x) === normalizeIngredientName(needle));

let violations = 0;
const check = (label: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✅' : '❌'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) violations += 1;
};

console.log('🔍 COSING Annex Verification\n');
console.log('='.repeat(80));

// ─── 1. размеры ─────────────────────────────────────────────────────────────
console.log('\n📊 Annex sizes (официальный экспорт 08.06.2026):\n');
console.log(`Annex II (Prohibited):        ${data.II.length}`);
console.log(`Annex III (Restricted):       ${keys(data.III).length}`);
console.log(`Annex IV (Colorants):         ${data.IV.length}`);
console.log(`Annex V (Preservatives):      ${keys(data.V).length}`);
console.log(`Annex VI (UV Filters):        ${keys(data.VI).length}`);

check('Annex II не обрезан', data.II.length > 2000, `${data.II.length} строк`);
check('Annex III не обрезан', keys(data.III).length > 900, `${keys(data.III).length} записей`);
check('Annex V не обрезан', keys(data.V).length > 150, `${keys(data.V).length} записей`);
check('Annex VI не обрезан', keys(data.VI).length > 30, `${keys(data.VI).length} записей`);

// ─── 2. точечные попадания ──────────────────────────────────────────────────
console.log('\n' + '='.repeat(80));
console.log('\n🎯 Spot Checks: известные регулированные вещества\n');

const SPOT: { name: string; annex: 'II' | 'III' | 'IV' | 'V' | 'VI' }[] = [
  { name: 'HYDROQUINONE', annex: 'II' },
  { name: 'BENZENE', annex: 'II' },
  { name: 'SALICYLIC ACID', annex: 'III' },
  { name: 'TITANIUM DIOXIDE/CI 77891', annex: 'IV' },
  { name: 'PHENOXYETHANOL', annex: 'V' },
  { name: 'METHYLPARABEN', annex: 'V' },
  { name: 'BENZOPHENONE-3', annex: 'VI' },
  { name: 'TITANIUM DIOXIDE', annex: 'VI' },
  { name: 'ZINC OXIDE', annex: 'VI' },
];

for (const spot of SPOT) {
  // II и IV — списки строк, III/V/VI — словари по имени с лимитами.
  const isList = spot.annex === 'II' || spot.annex === 'IV';
  const found = isList
    ? hasName(data[spot.annex] as string[], spot.name)
    : hasKey(data[spot.annex] as Record<string, unknown>, spot.name);
  check(`${spot.name} в Annex ${spot.annex}`, found);
}

// ─── 3. запрет против «good» в живом реестре ────────────────────────────────
console.log('\n' + '='.repeat(80));
console.log('\n⛔ Annex II в реестре: ничего из запрещённого не должно быть «good»\n');

await loadCosingData();
// Идём ПО РЕЕСТРУ, а не «резолвим» имена из списка: резолвер умеет
// подбирать запись по длиному имя-фрагменту, и тогда проверка ругалась бы на
// urea/аммоний, которых в списке запретов нет вообще (проверено 18.10.2026).
let known = 0;
const goodButBanned: string[] = [];
const unRated: string[] = [];
const seen = new Set<string>();
for (const entry of getIngredientsCache().values()) {
  if (seen.has(entry.name)) continue;
  seen.add(entry.name);
  const names = [entry.name, ...(entry.aliases ?? [])];
  if (!names.some((name) => isProhibitedName(name))) continue;
  known += 1;
  if (entry.rating === 'good') goodButBanned.push(entry.name);
  if (entry.prohibitedFlag !== true) unRated.push(entry.name);
}

console.log(`Запрещённых имён в собранном списке: ${shippedProhibitedNames().length}`);
console.log(`Записей реестра подпадает под запрет: ${known}`);
check('ни одна запрещённая запись не осталась с рейтингом good', goodButBanned.length === 0, goodButBanned.slice(0, 5).join(', '));
check('все запрещённые несут prohibitedFlag', unRated.length === 0, unRated.slice(0, 5).join(', '));

// Обратная сторона: легальные консерванты и фильтры не должны попасть под запрет.
console.log('\n' + '='.repeat(80));
console.log('\n✅ Легальные позиции не помечены запрещёнными\n');

const LEGAL = ['PHENOXYETHANOL', 'SALICYLIC ACID', 'NIACINAMIDE', 'TITANIUM DIOXIDE', 'ZINC OXIDE', 'PETROLATUM'];
const legalByName = new Map<string, { prohibitedFlag?: boolean; rating: string }>();
for (const entry of getIngredientsCache().values()) {
  legalByName.set(normalizeIngredientName(entry.name), entry);
}
for (const name of LEGAL) {
  const entry = legalByName.get(normalizeIngredientName(name));
  if (!entry) {
    console.log(`➖ ${name} — в реестре не найдено (проверка пропущена)`);
    continue;
  }
  check(`${name} не помечен запрещённым`, entry.prohibitedFlag !== true, `rating: ${entry.rating}`);
}

// ─── вердикт ────────────────────────────────────────────────────────────────
console.log('\n' + '='.repeat(80));
console.log(`\n📝 VERDICT: ${violations === 0 ? '✅ все проверки пройдены' : `❌ нарушений: ${violations}`}\n`);
if (violations > 0) process.exitCode = 1;
