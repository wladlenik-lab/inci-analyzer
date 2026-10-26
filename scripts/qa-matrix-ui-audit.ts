/**
 * Сверка UI-захвата с headless-вердиктом: «что увидел браузер» против
 * «что посчитал харнесс».
 *
 * `qa-matrix-ui.ts` доказывает, что экран открылся и не упал. Этот скрипт
 * доказывает более сильное утверждение — что числам на экране можно верить:
 *  - балл «Итог для вас» == score из analysis.json (артефакт харнесса);
 *  - «N компонентов» == числу позиций разбора;
 *  - счётчик нераспознанных на экране == расчёту проверки `resolution`;
 *  - «Стоп-лист»/«Осторожно» стоят только там, где их требует реестр
 *    (ретиноид или запрещённое вещество), и не исчезают там, где должны быть;
 *  - каждый раскрытый брендом процент (актив или UV-фильтр) виден в тексте;
 *  - скриншоты обеих вьюпорт-сеток на месте и не пустые;
 *  - в тексте нет следов сломанного рендера (undefined/NaN/[object]/теги).
 *
 * Запуск (после `npx tsx scripts/qa-matrix-ui.ts`):
 *   npx tsx scripts/qa-matrix-ui-audit.ts [--only=id]
 * Код возврата 1 — есть расхождение либо missing-артефакт.
 */

import { existsSync, readFileSync, statSync } from 'fs';
import path from 'path';
import { QA_MATRIX, type MatrixProduct } from '../src/data/qaBrandMatrix';

const ROOT = path.resolve('qa/matrix');

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9а-я]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

/** Артефакт харнесса: { product, checks, score, analysis }. */
interface HarnessArtifact {
  score?: number;
  checks?: Array<{ id: string; status: string; detail?: string }>;
  analysis?: { overallScore?: number; ingredients?: unknown[] };
}

/**
 * Балл из текстового дампа: заголовка «ИТОГ ДЛЯ ВАС», ниже вердикт, ниже число,
 * ниже «/10». По строкам, а не по многострочному регэкспу: переносы в дампе
 * меняются вместе с вёрсткой, а структура секции — нет.
 */
export function scoreFromText(text: string): number | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const at = lines.findIndex((line) => line.toUpperCase().includes('ИТОГ ДЛЯ ВАС'));
  if (at < 0) return null;
  for (let i = at + 1; i < Math.min(lines.length, at + 6); i += 1) {
    if (/^\/\s*10$/.test(lines[i])) return null;
    const match = /^(\d+(?:[.,]\d+)?)$/.exec(lines[i]);
    if (match) return Number(match[1].replace(',', '.'));
  }
  return null;
}

/** Сколько компонентов «без открытых данных» обещает экран; null — блок не найден. */
export function unknownCountFromText(text: string): number | null {
  // `\\w` в JS покрывает только ASCII: окончание кириллического слова снимается
  // через `\\S`, иначе регуляр молча не срабатывает на «4 компонента …».
  const counted = /(\d+)\s+\S*\s+без открытых данных/.exec(text);
  if (counted) return Number(counted[1]);
  return /Все компоненты опознаны базой/.test(text) ? 0 : null;
}

/**
 * Сколько нераспознанных позиций обещает харнесс: либо «неизвестно K/N: …»,
 * либо нулевая форма «все N компонентов распознаны». Третья формулировка —
 * не молчаливый ноль, а ошибка чтения (NaN), чтобы сверка не стала сговорчивее.
 */
export function unknownCountFromCheck(detail: string): number {
  const counted = /неизвестно (\d+)\//.exec(detail);
  if (counted) return Number(counted[1]);
  if (/^все \d+ компонентов распознаны/.test(detail)) return 0;
  return Number.NaN;
}

export function auditProduct(product: MatrixProduct): { problems: string[]; compared: number } | null {
  const dir = path.join(ROOT, slug(product.brand), slug(product.name));
  const uiFile = path.join(dir, 'visible-text-ui.md');
  const analysisFile = path.join(dir, 'analysis.json');
  const problems: string[] = [];

  if (!existsSync(analysisFile)) return { problems: [`${product.id}: нет analysis.json — харнесс не оставил артефакт`], compared: 0 };
  if (!existsSync(uiFile)) return { problems: [`${product.id}: нет visible-text-ui.md — захвата браузера не было`], compared: 0 };

  const ui = readFileSync(uiFile, 'utf8');
  if (ui.length < 1500) problems.push(`${product.id}: экранного текста всего ${ui.length} символов`);

  let compared = 0;
  for (const shot of ['screenshot-desktop.png', 'screenshot-mobile.png']) {
    const p = path.join(dir, shot);
    if (!existsSync(p)) problems.push(`${product.id}: ${shot} отсутствует`);
    else if (statSync(p).size < 20_000) problems.push(`${product.id}: ${shot} весит ${statSync(p).size} Б — подозрительно пусто`);
    else compared += 1;
  }

  const artifact = JSON.parse(readFileSync(analysisFile, 'utf8')) as HarnessArtifact;

  // 1. Балл на экране против балла харнесса.
  const onScreen = scoreFromText(ui);
  const fromHarness = artifact.score ?? artifact.analysis?.overallScore;
  if (onScreen === null) problems.push(`${product.id}: балл с экрана не прочитан`);
  else if (fromHarness === undefined) problems.push(`${product.id}: в analysis.json нет балла — сверять не с чем`);
  else if (onScreen !== fromHarness) problems.push(`${product.id}: на экране ${onScreen}, харнесс посчитал ${fromHarness}`);
  else compared += 1;

  // 2. Число компонентов.
  const compsScreen = Number(/(\d+)\s*КОМПОНЕНТОВ/i.exec(ui)?.[1]);
  const comps = (artifact.analysis?.ingredients ?? []).length;
  if (!Number.isFinite(compsScreen)) problems.push(`${product.id}: счётчика «N компонентов» на экране нет`);
  else if (!comps) problems.push(`${product.id}: в артефакте харнесса 0 позиций разбора — сверять не с чем`);
  else if (compsScreen !== comps) problems.push(`${product.id}: «${compsScreen} компонентов» на экране, разбор дал ${comps}`);
  else compared += 1;

  // 3. Нераспознанные компоненты.
  const unknownScreen = unknownCountFromText(ui);
  const unknownDetail = artifact.checks?.find((c) => c.id === 'resolution')?.detail ?? '';
  const unknownHarness = unknownCountFromCheck(unknownDetail);
  if (unknownScreen === null) problems.push(`${product.id}: нет ни счётчика неизвестных, ни строки «опознаны базой»`);
  else if (!Number.isFinite(unknownHarness)) problems.push(`${product.id}: проверка resolution не вернула число неизвестных`);
  else if (unknownScreen !== unknownHarness) problems.push(`${product.id}: неизвестных на экране ${unknownScreen}, харнесс: ${unknownHarness}`);
  else compared += 1;

  // 4. Безопасность: экран против реестра и против вердикта харнесса.
  const stop = /БЕРЕМЕННОСТЬ\s*\n+\s*Стоп-лист/.test(ui);
  const caution = /БЕРЕМЕННОСТЬ\s*\n+\s*Осторожно/.test(ui);
  const retinoid = /retinol|retinal|retinyl|tretinoin|adapalene/i.test(product.inci);
  const banned = /butylphenyl methylpropional|lilial|hydroquinone/i.test(product.inci);
  if (retinoid && !stop && !caution) problems.push(`${product.id}: ретиноид в составе, но на экране ни «Стоп-лист», ни «Осторожно»`);
  if (stop && !retinoid && !banned) problems.push(`${product.id}: «Стоп-лист» без ретиноида/запрещённого вещества в составе`);
  if (stop || caution) compared += 1;

  // 5. Каждая раскрытая цифра обязана быть видна.
  const disclosed = [
    ...product.keyActives.filter((a) => a.declaredPct !== null).map((a) => `${a.inci} ${a.declaredPct}`),
    ...(product.uvFilters ?? []).filter((f) => f.declaredPct !== null).map((f) => `${f.name} ${f.declaredPct}`),
  ];
  for (const row of disclosed) {
    const value = row.split(' ').pop() as string;
    if (!ui.includes(value) && !ui.includes(value.replace('.', ','))) {
      problems.push(`${product.id}: число ${value}% (${row}) не найдено в экранном тексте`);
    } else compared += 1;
  }

  // 6. Следы сломанного рендера.
  for (const marker of ['undefined', 'NaN', '[object Object]', '</div>', '{{']) {
    if (ui.includes(marker)) problems.push(`${product.id}: в экранном тексте маркер «${marker}»`);
  }

  return { problems, compared };
}

function main(): void {
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const only = onlyArg ? onlyArg.slice('--only='.length) : null;
  const products = only ? QA_MATRIX.filter((p) => p.id === only) : QA_MATRIX;
  if (products.length === 0) {
    console.error(`средство «${only}» не найдено в матрице`);
    process.exitCode = 1;
    return;
  }

  const problems: string[] = [];
  let checked = 0;
  let comparisons = 0;

  for (const product of products) {
    const outcome = auditProduct(product);
    if (!outcome) continue;
    checked += 1;
    comparisons += outcome.compared;
    problems.push(...outcome.problems);
    process.stdout.write(`${outcome.problems.length ? '✗' : '✓'} ${product.id}\n`);
  }

  console.log(`\nсверено карточек: ${checked}/${products.length}, сравнений: ${comparisons}`);
  if (problems.length > 0) {
    console.error(`расхождений UI ↔ харнесс: ${problems.length}`);
    for (const problem of problems) console.error(`  ✗ ${problem}`);
    process.exitCode = 1;
  } else {
    console.log('расхождений UI ↔ харнесс нет');
  }
}

// Модуль импортируют тесты — запускаем сверку только при прямом запуске.
if (process.argv[1] && process.argv[1].includes('qa-matrix-ui-audit')) main();
