import fs from 'node:fs';
import path from 'node:path';
import { BLOCKED_SOURCE_RE, STRUCTURED_CITATION_RE } from './lib/provenanceQuality';
import { KNOWLEDGE_OVERLAY_ALIASES } from '../src/data/knowledgeOverlayAliases';

type Entry = Record<string, unknown>;
type RegulatoryLimit = {
  jurisdiction: 'EU';
  annex: 'II' | 'III' | 'V' | 'VI';
  entry: string;
  maximumConcentration: string;
  productTypes: string;
  conditions: string;
  sourceId: string;
};

const file = path.resolve(process.cwd(), 'src/data/ingredient-knowledge.json');
const knowledge = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, Entry>;
const report = { removedDuplicateMechanisms: 0, mergedAliases: 0, cleanedConflicts: 0, cleanedSources: 0, downgradedA: 0 };

const mechanismOwners = new Map<string, string[]>();
for (const [key, entry] of Object.entries(knowledge)) {
  if (typeof entry.mechanismRu !== 'string' || !entry.mechanismRu.trim()) continue;
  const owners = mechanismOwners.get(entry.mechanismRu) ?? [];
  owners.push(key);
  mechanismOwners.set(entry.mechanismRu, owners);
}
for (const owners of mechanismOwners.values()) {
  if (owners.length < 2) continue;
  for (const key of owners) {
    delete knowledge[key].mechanismRu;
    delete knowledge[key].mechanismEn;
    report.removedDuplicateMechanisms += 1;
  }
}

function normalizedTarget(value: string): string {
  const raw = value.trim().toLowerCase();
  const key = raw.replace(/\s*\([^)]*\)\s*$/, '').trim();
  if (/^vitamin c\b/.test(raw) || /l-ascorbic acid/.test(raw)) return 'l-ascorbic acid';
  return KNOWLEDGE_OVERLAY_ALIASES[key] ?? key;
}

function displayTarget(value: string): string {
  const key = value.trim().toLowerCase();
  const canonical = KNOWLEDGE_OVERLAY_ALIASES[key];
  if (!canonical) return value.trim();
  return canonical.replace(/(^|[\s/-])([a-z])/g, (_match, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`);
}

function mergeUniqueStrings(primary: unknown, secondary: unknown): string[] | undefined {
  const values = [...(Array.isArray(primary) ? primary : []), ...(Array.isArray(secondary) ? secondary : [])]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
  const unique = new Map(values.map((value) => [value.trim().toLowerCase(), value.trim()]));
  return unique.size > 0 ? [...unique.values()] : undefined;
}

function mergePairs(primary: unknown, secondary: unknown, canonicalKey: string): unknown[] | undefined {
  const values = [...(Array.isArray(primary) ? primary : []), ...(Array.isArray(secondary) ? secondary : [])];
  const result = new Map<string, unknown>();
  for (const value of values) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const pair = { ...(value as Record<string, unknown>) };
    if (typeof pair.with === 'string') pair.with = displayTarget(pair.with);
    if (typeof pair.with === 'string' && normalizedTarget(pair.with) === canonicalKey) continue;
    const identity = typeof pair.with === 'string' ? pair.with.toLowerCase() : JSON.stringify(pair);
    if (!result.has(identity)) result.set(identity, pair);
  }
  return result.size > 0 ? [...result.values()] : undefined;
}

for (const [alias, canonical] of Object.entries(KNOWLEDGE_OVERLAY_ALIASES)) {
  if (alias === canonical || !knowledge[alias]) continue;
  const source = knowledge[alias];
  const destination = knowledge[canonical] ?? {};
  const merged: Entry = { ...source, ...destination };
  for (const field of ['bestFor', 'avoidIf', 'alternatives', 'functions'] as const) {
    const values = mergeUniqueStrings(destination[field], source[field]);
    if (values) merged[field] = values;
  }
  for (const field of ['conflicts', 'synergies'] as const) {
    const pairs = mergePairs(destination[field], source[field], canonical);
    if (pairs) merged[field] = pairs;
    else delete merged[field];
  }
  if (!destination.workingConcentrations && source.workingConcentrations) {
    merged.workingConcentrations = source.workingConcentrations;
  }
  knowledge[canonical] = merged;
  delete knowledge[alias];
  report.mergedAliases += 1;
}

const invalidConflictTargets: Record<string, Set<string>> = {
  retinol: new Set(['vitamin c', 'l-ascorbic acid']),
  'l-ascorbic acid': new Set(['vitamin c', 'retinol', 'niacinamide']),
  niacinamide: new Set(['vitamin c', 'l-ascorbic acid']),
  'alcohol denat': new Set(['retinol', 'glycolic acid']),
};
for (const [key, entry] of Object.entries(knowledge)) {
  for (const field of ['conflicts', 'synergies'] as const) {
    const pairs = Array.isArray(entry[field]) ? (entry[field] as unknown[]) : [];
    const filtered = pairs.filter((value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const pair = value as Record<string, unknown>;
      if (typeof pair.with !== 'string') return false;
      const target = normalizedTarget(pair.with);
      pair.with = displayTarget(pair.with);
      const retinoidVitaminCPhConflict =
        field === 'conflicts' &&
        target === 'l-ascorbic acid' &&
        /^(retinol|retinal|retinyl retinoate|hydroxypinacolone retinoate|adapalene)$/.test(key) &&
        /pH/i.test(String(pair.reason ?? ''));
      const remove =
        target === key ||
        retinoidVitaminCPhConflict ||
        (field === 'conflicts' && invalidConflictTargets[key]?.has(target));
      if (remove) report.cleanedConflicts += 1;
      return !remove;
    });
    if (filtered.length > 0) entry[field] = filtered;
    else delete entry[field];
  }
}

const legalLimit = (
  annex: RegulatoryLimit['annex'],
  entry: string,
  maximumConcentration: string,
  productTypes: string,
  conditions: string,
  sourceId: string,
): RegulatoryLimit => ({
  jurisdiction: 'EU', annex, entry, maximumConcentration, productTypes, conditions, sourceId,
});

const retinol = knowledge.retinol;
if (retinol) {
  const wc = (retinol.workingConcentrations as Entry | undefined) ?? {};
  retinol.workingConcentrations = {
    min: typeof wc.min === 'number' ? wc.min : null,
    max: 0.3,
    typical: 'EU maximum: 0.05% RE in body lotions; 0.3% RE in other leave-on and rinse-off products.',
  };
  retinol.regulatoryLimits = [
    legalLimit('III', '376', '0.05% RE', 'Body lotions', 'Retinol and its esters; label: “Contains Vitamin A. Consider your daily intake before use”.', 'CELEX:32024R0996; CELEX:02009R1223'),
    legalLimit('III', '376', '0.3% RE', 'Other leave-on and rinse-off products', 'Retinol and its esters; label: “Contains Vitamin A. Consider your daily intake before use”.', 'CELEX:32024R0996; CELEX:02009R1223'),
  ];
  retinol.source = 'CIR Final Report on Retinol; Fisher et al. (1996) PMC2699641; CELEX:32024R0996 (Annex III, entry 376)';
  retinol.evidenceGrade = 'A';
  retinol.lastReviewed = '2026-12';
}

const kojic = knowledge['kojic acid'];
if (kojic) {
  const wc = (kojic.workingConcentrations as Entry | undefined) ?? {};
  kojic.workingConcentrations = {
    min: typeof wc.min === 'number' ? wc.min : 1,
    max: 1,
    typical: 'EU maximum: 1% in face and hand products.',
  };
  kojic.regulatoryLimits = [legalLimit('III', '375', '1%', 'Face and hand products', 'Kojic Acid.', 'CELEX:32024R0996; CELEX:02009R1223')];
  kojic.source = 'CIR Final Report on Kojic Acid; PMC8944748; CELEX:32024R0996 (Annex III, entry 375)';
  kojic.evidenceGrade = 'A';
  kojic.lastReviewed = '2026-12';
}

knowledge.homosalate = {
  ...(knowledge.homosalate ?? {}),
  workingConcentrations: { min: null, max: 7.34, typical: 'EU maximum 7.34% in face products, excluding propellent spray products.' },
  regulatoryLimits: [legalLimit('VI', '3', '7.34%', 'Face products, excluding propellent spray products', 'The consolidated Annex VI entry sets 7.34%; applicable transition dates have passed.', 'CELEX:02009R1223')],
  source: 'CELEX:02009R1223 (Annex VI, entry 3); Regulation (EU) 2022/2195',
  evidenceGrade: 'A',
  lastReviewed: '2026-12',
};

const mit = knowledge.methylisothiazolinone;
if (mit) {
  mit.regulatoryLimits = [legalLimit('V', '57', '0.0015%', 'Rinse-off products only', 'Not allowed in leave-on products.', 'CELEX:02009R1223; CELEX:32017R1224')];
  mit.source = 'CELEX:02009R1223 (Annex V, entry 57); CELEX:32017R1224';
  mit.evidenceGrade = 'A';
  mit.lastReviewed = '2026-12';
}

for (const [key, entry] of Object.entries(knowledge)) {
  const original = typeof entry.source === 'string' ? entry.source : '';
  const parts = original.split(/\s*;\s*/).filter((part) => !BLOCKED_SOURCE_RE.test(part));
  let source = parts.join('; ').trim();
  source = source.replace(/\bPubMed\s+(\d{5,})\b/gi, 'PMID: $1');
  if (source !== original) report.cleanedSources += 1;
  if (source) entry.source = source;
  if (entry.evidenceGrade === 'A' && !STRUCTURED_CITATION_RE.test(source)) {
    entry.evidenceGrade = 'B';
    report.downgradedA += 1;
  }
  if (typeof entry.source === 'string' && BLOCKED_SOURCE_RE.test(entry.source)) {
    throw new Error(`${key}: blocked source survived cleanup: ${entry.source}`);
  }
}

fs.writeFileSync(file, `${JSON.stringify(knowledge, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ entries: Object.keys(knowledge).length, ...report }, null, 2));
