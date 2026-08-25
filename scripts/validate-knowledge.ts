/**
 * validate-knowledge.ts — валидатор журнала знаний (шаг 13).
 *
 * Проверяет src/data/ingredient-knowledge.json на целостность схемы,
 * чтобы расширение базы не деградировало анализ:
 *   npm run validate:data
 * Запускается в CI (job lint-and-test) — битая запись роняет пайплайн.
 */

import fs from 'fs';
import path from 'path';

type Entry = Record<string, unknown>;

const FILE = path.resolve(process.cwd(), 'src/data/ingredient-knowledge.json');

function isStr(v: unknown): v is string {
  return typeof v === 'string';
}
function isBool(v: unknown): v is boolean {
  return typeof v === 'boolean';
}
function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}
function isStrArr(v: unknown): v is string[] {
  return Array.isArray(v) && v.every(isStr);
}

const errors: string[] = [];

function check(key: string, entry: Entry): void {
  const optStr = (f: string) => {
    if (entry[f] !== undefined && !isStr(entry[f])) errors.push(`${key}: ${f} must be string`);
  };
  const optBool = (f: string) => {
    if (entry[f] !== undefined && !isBool(entry[f])) errors.push(`${key}: ${f} must be boolean`);
  };

  ['descriptionRu', 'descriptionEn', 'mechanismRu', 'mechanismEn', 'funFactRu', 'funFactEn',
   'usageTiming', 'foundInRu', 'foundInEn', 'actionRu', 'actionEn'].forEach(optStr);
  optBool('pregnancySafe');

  if (entry.comedogenic !== undefined &&
      (!isNum(entry.comedogenic) || entry.comedogenic < 0 || entry.comedogenic > 5)) {
    errors.push(`${key}: comedogenic must be number 0..5`);
  }

  ['bestFor', 'avoidIf', 'alternatives', 'functions'].forEach((f) => {
    if (entry[f] !== undefined && !isStrArr(entry[f])) errors.push(`${key}: ${f} must be string[]`);
  });

  const wc = entry.workingConcentrations as Entry | undefined;
  if (wc !== undefined) {
    if (typeof wc !== 'object' || wc === null) {
      errors.push(`${key}: workingConcentrations must be object`);
    } else {
      if (wc.min !== null && wc.min !== undefined && !isNum(wc.min)) errors.push(`${key}: wc.min must be number|null`);
      if (wc.max !== null && wc.max !== undefined && !isNum(wc.max)) errors.push(`${key}: wc.max must be number|null`);
      if (wc.typical !== undefined && !isStr(wc.typical)) errors.push(`${key}: wc.typical must be string`);
    }
  }

  const pairList = (f: string, needSeverity: boolean) => {
    const v = entry[f];
    if (v === undefined) return;
    if (!Array.isArray(v)) {
      errors.push(`${key}: ${f} must be array`);
      return;
    }
    v.forEach((item, i) => {
      if (typeof item !== 'object' || item === null) {
        errors.push(`${key}: ${f}[${i}] must be object`);
        return;
      }
      const it = item as Entry;
      if (!isStr(it.with)) errors.push(`${key}: ${f}[${i}].with must be string`);
      if (!isStr(it.reason)) errors.push(`${key}: ${f}[${i}].reason must be string`);
      if (needSeverity && it.severity !== 'low' && it.severity !== 'medium' && it.severity !== 'high') {
        errors.push(`${key}: ${f}[${i}].severity must be low|medium|high`);
      }
    });
  };
  pairList('conflicts', true);
  pairList('synergies', false);
}

function main(): void {
  const data = JSON.parse(fs.readFileSync(FILE, 'utf-8')) as Record<string, Entry>;
  const keys = Object.keys(data);
  console.log(`Записей в журнале знаний: ${keys.length}`);

  for (const key of keys) {
    const entry = data[key];
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      errors.push(`${key}: entry must be object`);
      continue;
    }
    if (key !== key.toLowerCase()) errors.push(`${key}: key must be lowercase`);
    check(key, entry);
  }

  if (errors.length > 0) {
    console.error(`❌ Ошибок валидации: ${errors.length}`);
    errors.slice(0, 30).forEach((e) => console.error('  -', e));
    process.exit(1);
  }
  console.log('✅ Журнал знаний валиден');
}

main();
