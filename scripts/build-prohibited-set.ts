/**
 * Собирает `src/data/prohibited-names.json` — компактный список запрещённых по
 * COSING Annex II имён, который читает анализатор.
 *
 * Источник — `data/cosing-annex-II.csv` (официальный экспорт COSING), а НЕ
 * `src/data/annexes.json`: в JSON строки расплющены по именам, и условие записи
 * теряется — из-за этого легальной Petrolatum попадал в запрет (проверено
 * 18.10.2026). Правила отбора живут в `src/data/prohibitedRules.ts`: их же
 * использует тест-сверка `scripts/prohibited-artifact.test.ts`, поэтому
 * «артефакт разошёлся с источником» невозможно получить молча.
 *
 * Запуск: npm run build:prohibited
 */
import fs from 'fs';
import path from 'path';
import { prohibitedCasNumbersFrom, prohibitedNamesFrom } from '../src/data/prohibitedRules';
import { prohibitionRowsFromCsv } from './lib/annexCsv';

const SOURCE = path.join(process.cwd(), 'data', 'cosing-official-2026-12-21', 'annex-II.csv');
const OUTPUT = path.join(process.cwd(), 'src', 'data', 'prohibited-names.json');
const CAS_OUTPUT = path.join(process.cwd(), 'src', 'data', 'prohibited-cas-numbers.json');

if (!fs.existsSync(SOURCE)) {
  console.error(`Нет источника: ${SOURCE} — без него запрет строить нечем`);
  process.exit(1);
}

const rows = prohibitionRowsFromCsv(fs.readFileSync(SOURCE, 'utf8'));
if (rows.length < 300) {
  console.error(`Экспорт разобрался на странно: строк ${rows.length} (ожидалось > 300)`);
  process.exit(1);
}

const names = [...prohibitedNamesFrom(rows)].sort();
const casNumbers = [...prohibitedCasNumbersFrom(rows)].sort();
fs.writeFileSync(OUTPUT, JSON.stringify(names));
fs.writeFileSync(CAS_OUTPUT, `${JSON.stringify(casNumbers)}\n`);
const kb = (fs.statSync(OUTPUT).size / 1024).toFixed(1);
const has = (n: string) => names.includes(n);

console.log(`Строк Annex II: ${rows.length} → имён в списке запрета: ${names.length}`);
console.log(`${OUTPUT} (${kb} KB)`);
console.log(`CAS identifiers: ${casNumbers.length} → ${CAS_OUTPUT}`);
// Печатаем именно те проверки, на которых список либо растет, либо ломается:
// запрещённые должны быть, легальные — ни в коем случае.
console.log('запрещённые:', ['hydroquinone', 'mercury', 'lead', 'benzene', 'diethylene glycol'].map((n) => `${n}=${has(n)}`).join(' '));
console.log('легальные (должны быть false):', ['petrolatum', 'paraffinum liquidum', 'urea', 'glycerin', 'retinol', 'titanium dioxide'].map((n) => `${n}=${has(n)}`).join(' '));
