/**
 * verify:ingredient — проверка, что курированная запись действительно работает.
 *
 * Зачем отдельный инструмент: «я добавил ингредиент в базу» ничего не значит,
 * пока не видно, что (1) имя резолвится из реестра, (2) категория и функции
 * честные, а не дефолт-догадка, (3) уровень достоверности поднялся до expert
 * (иначе позиция так и остаётся «thin» в очереди верификации), (4) подписи
 * категорий и функций переводятся, а не сырым ключом, и (5) реальный разбор
 * состава с этим именем перестаёт жаловаться на нераспознанный компонент.
 *
 * Запуск:
 *   npx tsx scripts/verify-ingredient.ts "camellia sinensis leaf water"
 *   npx tsx scripts/verify-ingredient.ts "rice amino acids" "dextrin"
 */
import * as dotenv from 'dotenv';
import knowledgeOverlay from '../src/data/ingredient-knowledge.json';
import type { UserProfile } from '../src/types';
import { normalizeIngredientName } from '../src/data/ingestRegistry';
import { loadCosingData } from '../src/services/cosingLoader';
import { resolveIngredientsByNamesSync } from '../src/services/ingredientDbService';
import { getEnrichedIngredient } from '../src/services/knowledgeOverlay';
import { ingredientFunctionLabel, ingredientCategoryLabel } from '../src/i18n';
import { analyzeProductLocally } from '../src/services/localAnalysisService';
import { classifyIngredient } from './lib/ingredientClass';

dotenv.config();

const PROFILE = {
  id: 'verify-ingredient',
  skinType: 'combination',
  sensitivity: 'medium',
  concerns: [],
  allergies: [],
  hairType: 'straight',
  scalpType: 'normal',
  subscriptionTier: 'free',
  onboardingCompleted: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
} as unknown as UserProfile;

const overlay = knowledgeOverlay as Record<string, { [k: string]: unknown }>;

async function checkOne(rawName: string): Promise<boolean> {
  const key = normalizeIngredientName(rawName);
  const entry = resolveIngredientsByNamesSync([rawName]).get(key);
  const problems: string[] = [];

  if (!entry) {
    console.log(`❌ ${rawName}\n   не резолвится ни по имени, ни по алиасу`);
    return false;
  }

  const cls = classifyIngredient({ key, overlay: overlay[key] as never, decoded: entry });
  const catLabel = ingredientCategoryLabel('ru', entry.category);
  const fnLabels = entry.functions.map((f) => ingredientFunctionLabel('ru', f));
  /**
   * «Сырой ключ» = перевод вернул сам токен (или его вариант с пробелами):
   * значит в словаре подписи нет и пользователь увидел бы `skin_conditioning`.
   */
  const rawFn = entry.functions.filter((f, i) => fnLabels[i] === f || fnLabels[i] === f.replace(/_/g, ' '));

  console.log(`\n${entry.name}  (ключ: ${key})`);
  console.log(
    `   категория=${entry.category} («${catLabel}»)  класс валидатора=${cls}  достоверность=${entry.evidenceTier}`,
  );
  console.log(
    `   функции=${entry.functions.join(', ') || '—'}  →  «${fnLabels.join(', ')}»`,
  );
  console.log(
    `   дозы: min=${entry.minEffectivePct ?? '—'} max=${entry.maxSafePct ?? '—'} typical=«${entry.typicalConcentration || '—'}»`,
  );
  console.log(
    `   comedogenic=${entry.comedogenic ?? '—'}  pregnancy=${String(entry.pregnancySafe)}  доказательность=${entry.provenance?.evidenceGrade ?? '—'}  источник=${entry.provenance?.source ?? entry.source}`,
  );
  console.log(`   описание: ${(entry.description || '—').slice(0, 120)}`);

  // Что реально видит интерфейс: карточка ингредиента строится через
  // getEnrichedIngredient (оверлей + семейное досье), а не через поля реестра.
  const enriched = await getEnrichedIngredient(key, 'ru');
  const enrichedEn = await getEnrichedIngredient(key, 'en');
  console.log(
    `   карточка: описание=${enriched?.description ? `«${enriched.description.slice(0, 60)}…»` : 'НЕТ'}  источник=${enriched?.overlay?.source ?? '—'}  доказательность=${enriched?.overlay?.evidenceGrade ?? '—'}`,
  );

  if (entry.evidenceTier !== 'expert') problems.push('evidenceTier не expert → останется thin');
  if (!enriched?.description) problems.push('карточка без описания (пустой текст для пользователя)');
  if (!enrichedEn?.description) problems.push('EN-карточка без описания');
  if (!enriched?.overlay?.source) problems.push('у карточки нет источника (бейдж «проверено» будет ложью)');
  if (!enriched?.overlay?.evidenceGrade) problems.push('у карточки нет evidenceGrade');
  if (!enriched?.overlay?.lastReviewed) problems.push('у карточки нет lastReviewed');
  if (catLabel === entry.category && entry.category !== 'other') problems.push('категория без перевода');
  if (rawFn.length) problems.push(`функция рендерится сырым ключом: ${rawFn.join(', ')}`);

  // Реальный разбор: состав, где это имя стоит вторым.
  const analysis = await analyzeProductLocally(
    `Aqua, ${rawName}, Glycerin, Panthenol`,
    'serum',
    'Сыворотка',
    PROFILE,
  );
  // Алиас в составе («2-phenoxyethanol») отображается в разборе каноническим
  // именем записи («PHENOXYETHANOL»), поэтому ищем по обоим ключам.
  const canonicalKey = normalizeIngredientName(entry.name);
  const ing = analysis.ingredients.find((i) => {
    const k = normalizeIngredientName(i.name);
    return k === key || k === canonicalKey;
  });
  const unknown = analysis.ingredients.filter((i) => i.rating === 'unknown').map((i) => i.name);
  console.log(
    `   разбор «Aqua, ${rawName}, Glycerin, Panthenol»: балл=${analysis.overallScore}/10, рейтинг=${ing?.rating ?? 'нет в списке'}, неизвестных=${unknown.length ? unknown.join(', ') : 'нет'}`,
  );
  if (!ing) problems.push('в разборе состава ингредиент не найден');
  if (ing?.rating === 'unknown') problems.push('в разборе всё ещё unknown');

  if (problems.length) {
    console.log(`   ⚠️  ${problems.join(' | ')}`);
    return false;
  }
  console.log('   ✅ всё чисто');
  return true;
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error('нужно хотя бы одно имя ингредиента');
  process.exit(2);
}

await loadCosingData();
let allOk = true;
for (const n of args) allOk = (await checkOne(n)) && allOk;
console.log(`\nИтог: ${allOk ? 'все проверки пройдены' : 'есть замечания'}`);
if (!allOk) process.exitCode = 1;
