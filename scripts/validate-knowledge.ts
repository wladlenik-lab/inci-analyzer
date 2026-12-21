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
import { PREGNANCY_UNSAFE_PATTERNS } from '../src/services/retinoids';
import { checkProvenanceQuality, hasConcreteCitation } from './lib/provenanceQuality';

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

  // Факт-проверка (Волна 1): pregnancySafe:true не должен противоречить паттернам
  // небезопасности (ретиноиды/гидрохинон) — иначе курируемая запись опасна.
  if (entry.pregnancySafe === true && PREGNANCY_UNSAFE_PATTERNS.some((re) => re.test(key))) {
    errors.push(`${key}: pregnancySafe:true противоречит паттерну pregnancy-unsafe`);
  }

  if (entry.comedogenic !== undefined &&
      (!isNum(entry.comedogenic) || entry.comedogenic < 0 || entry.comedogenic > 5)) {
    errors.push(`${key}: comedogenic must be number 0..5`);
  }

  ['bestFor', 'avoidIf', 'alternatives', 'functions'].forEach((f) => {
    if (entry[f] !== undefined && !isStrArr(entry[f])) errors.push(`${key}: ${f} must be string[]`);
  });

  // Волна 1 (схема v2): provenance — необязательные, но типизированные поля.
  ['source', 'lastReviewed'].forEach(optStr);
  optBool('classInferred');
  if (
    entry.evidenceGrade !== undefined &&
    !(entry.evidenceGrade === 'A' || entry.evidenceGrade === 'B' || entry.evidenceGrade === 'C')
  ) {
    errors.push(`${key}: evidenceGrade must be 'A'|'B'|'C'`);
  }

  // Достоверность provenance (аудит 2026-09): self-citation запрещён; grade 'A' ⇒ конкретная ссылка.
  // Инварианты вынесены в scripts/lib/provenanceQuality.ts (тестируемо, переиспользуется аудитом).
  for (const problem of checkProvenanceQuality(key, entry)) {
    errors.push(problem);
  }

  const wc = entry.workingConcentrations as Entry | undefined;
  if (wc !== undefined) {
    if (typeof wc !== 'object' || wc === null) {
      errors.push(`${key}: workingConcentrations must be object`);
    } else {
      if (wc.min !== null && wc.min !== undefined && !isNum(wc.min)) errors.push(`${key}: wc.min must be number|null`);
      if (wc.max !== null && wc.max !== undefined && !isNum(wc.max)) errors.push(`${key}: wc.max must be number|null`);
      if (wc.typical !== undefined && !isStr(wc.typical)) errors.push(`${key}: wc.typical must be string`);
      // Факт-проверка: min не может превышать max (опечатки в дозах).
      if (isNum(wc.min) && isNum(wc.max) && Number(wc.min) > Number(wc.max)) {
        errors.push(`${key}: wc.min (${String(wc.min)}) > wc.max (${String(wc.max)})`);
      }
    }
  }

  if (entry.regulatoryLimits !== undefined) {
    if (!Array.isArray(entry.regulatoryLimits)) {
      errors.push(`${key}: regulatoryLimits must be array`);
    } else {
      entry.regulatoryLimits.forEach((value, i) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
          errors.push(`${key}: regulatoryLimits[${i}] must be object`);
          return;
        }
        const limit = value as Entry;
        if (limit.jurisdiction !== 'EU') errors.push(`${key}: regulatoryLimits[${i}].jurisdiction must be EU`);
        if (!['II', 'III', 'V', 'VI'].includes(String(limit.annex))) {
          errors.push(`${key}: regulatoryLimits[${i}].annex must be II|III|V|VI`);
        }
        for (const field of ['entry', 'maximumConcentration', 'productTypes', 'conditions', 'sourceId']) {
          if (!isStr(limit[field]) || !limit[field].trim()) {
            errors.push(`${key}: regulatoryLimits[${i}].${field} must be a non-empty string`);
          }
        }
        if (!isStr(limit.sourceId) || !hasConcreteCitation(limit.sourceId)) {
          errors.push(`${key}: regulatoryLimits[${i}].sourceId must contain a structured citation ID`);
        }
      });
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
      if (isStr(it.with) && it.with.trim().toLowerCase() === key) {
        errors.push(`${key}: ${f}[${i}] ссылается на сам себя`);
      }
      if (needSeverity && it.severity !== 'low' && it.severity !== 'medium' && it.severity !== 'high') {
        errors.push(`${key}: ${f}[${i}].severity must be low|medium|high`);
      }
    });
  };
  pairList('conflicts', true);
  pairList('synergies', false);
}

/**
 * Wave D: --strict-provenance — provenance обязателен для ВСЕХ записей +
 * class-применимые поля (workingConcentrations/mechanism/bestFor для active;
 * comedogenic для face-relevant). Использует общий классификатор + decode.
 * В D0 запускается вручную (оптика); в D6 подключается к `npm run validate:data`.
 */
async function strictCheck(data: Record<string, Entry>): Promise<void> {
  const { decodeAll } = await import('../src/services/cosingDecode');
  const { classifyIngredient, requiresActiveFields, isFaceRelevant } = await import(
    './lib/ingredientClass'
  );
  const compact = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'src/data/cosing-compiled.json'), 'utf-8'),
  );
  const entries = decodeAll(compact, data);
  const byName = new Map(entries.map((e) => [e.name.toLowerCase(), e]));

  for (const key of Object.keys(data)) {
    const e = data[key];
    const decoded = byName.get(key) ?? null;
    const cls = classifyIngredient({ key, overlay: e as never, decoded });

    const hasProv =
      isStr(e.source) && !!e.source &&
      (e.evidenceGrade === 'A' || e.evidenceGrade === 'B' || e.evidenceGrade === 'C') &&
      isStr(e.lastReviewed) && !!e.lastReviewed;
    if (!hasProv) errors.push(`${key}: [strict] missing provenance (source/evidenceGrade/lastReviewed)`);

    if (requiresActiveFields(cls)) {
      const wc = e.workingConcentrations as { min?: unknown; max?: unknown; typical?: unknown } | undefined;
      if (!wc || (wc.min == null && wc.max == null && !wc.typical)) {
        errors.push(`${key}: [strict] active missing workingConcentrations`);
      }
      // Mechanisms are optional: omitted mechanisms are safer than copied or inferred claims.
      if (!Array.isArray(e.bestFor) || e.bestFor.length === 0) {
        errors.push(`${key}: [strict] active missing bestFor`);
      }
    }
    if (isFaceRelevant(cls) && !isNum(e.comedogenic)) {
      errors.push(`${key}: [strict] face-relevant missing comedogenic`);
    }
  }
}

function report(): void {
  if (errors.length > 0) {
    console.error(`❌ Ошибок валидации: ${errors.length}`);
    errors.slice(0, 30).forEach((e) => console.error('  -', e));
    if (errors.length > 30) console.error(`  ... и ещё ${errors.length - 30}`);
    process.exit(1);
  }
  console.log('✅ Журнал знаний валиден');
}

async function run(): Promise<void> {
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

  if (process.argv.includes('--strict-provenance')) {
    await strictCheck(data);
  }

  report();
}

void run();
