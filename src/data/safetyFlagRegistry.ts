/**
 * Safety Flag Registry (Ступень 4) — курируемый источник «мёртвых» safety-полей:
 * endocrineDisruptor, carcinogenFlag, fungalAcneSafe. Эти поля были пустыми у всех
 * ~36 530 записей, из-за чего анализ грибкового акне работал на 6 хардкод-триггерах,
 * а эндокринные/канцерогенные ветки UI были мёртвым кодом.
 *
 * Принцип (как в uvRegistry/irritantDoseRegistry): только КОНСЕРВАТИВНЫЕ,
 * хорошо установленные факты с явным источником и уровнем доказательности.
 * Спорные/«под наблюдением» вещества намеренно НЕ помечены, чтобы не пугать
 * пользователей без градации уверенности в UI.
 *
 * Поля применяются в cosingDecode.applySafetyFlags только если ещё не заданы
 * (null), поэтому будущая курируемая запись в ingredient-knowledge.json имеет
 * приоритет. Провенанс пишется в entry.provenance.
 */

import { normalizeIngredientName } from './ingestRegistry';

export interface SafetyFlagEntry {
  /** Каноническое отображаемое имя. */
  name: string;
  /** Lowercase-подстроки; совпадение любой (после нормализации) выбирает запись. */
  match: string[];
  /** Подстроки, отменяющие совпадение. */
  exclude?: string[];
  endocrineDisruptor?: boolean;
  carcinogenFlag?: boolean;
  fungalAcneSafe?: boolean;
  /** Источник данных (провенанс). */
  source: string;
  /** Уровень доказательности: A — сильный, B — признанный, C — консенсус/ограниченный. */
  evidenceGrade: 'A' | 'B' | 'C';
}

export const SAFETY_FLAG_REGISTRY: SafetyFlagEntry[] = [
  // ── Эндокринные дизрапторы (признанные в косметике) ──────────────────────
  {
    name: 'Benzophenone-3 (Oxybenzone)',
    match: ['benzophenone-3', 'oxybenzone'],
    endocrineDisruptor: true,
    source: 'EU EDC-список / SCCS; EDF',
    evidenceGrade: 'B',
  },
  {
    name: '4-Methylbenzylidene Camphor',
    match: ['4-methylbenzylidene camphor', 'methylbenzylidene camphor', 'enzacamene'],
    endocrineDisruptor: true,
    source: 'EU SCCS (эндокринный дизраптор)',
    evidenceGrade: 'B',
  },
  {
    name: 'Triclosan',
    match: ['triclosan'],
    endocrineDisruptor: true,
    source: 'EDC (щитовидная железа); ограничен в EU',
    evidenceGrade: 'B',
  },
  {
    name: 'Propylparaben',
    match: ['propylparaben'],
    endocrineDisruptor: true,
    source: 'EU ограничен (эндокринные опасения)',
    evidenceGrade: 'B',
  },
  {
    name: 'Butylparaben',
    match: ['butylparaben'],
    endocrineDisruptor: true,
    source: 'EU ограничен (эндокринные опасения)',
    evidenceGrade: 'B',
  },
  // EU Reg. 1004/2014 запретил длинноцепочечные парабены (эндокринные опасения).
  // Изоформы isopropylparaben/isobutylparaben уже ловятся подстроками propyl-/butylparaben.
  {
    name: 'Pentylparaben',
    match: ['pentylparaben'],
    endocrineDisruptor: true,
    source: 'EU Reg. 1004/2014 (запрещён); эндокринные опасения',
    evidenceGrade: 'B',
  },
  {
    name: 'Benzylparaben',
    match: ['benzylparaben'],
    endocrineDisruptor: true,
    source: 'EU Reg. 1004/2014 (запрещён); эндокринные опасения',
    evidenceGrade: 'B',
  },
  {
    name: 'Phenylparaben',
    match: ['phenylparaben'],
    endocrineDisruptor: true,
    source: 'EU Reg. 1004/2014 (запрещён); эндокринные опасения',
    evidenceGrade: 'B',
  },

  // ── Канцерогены (IARC) ───────────────────────────────────────────────────
  {
    name: 'Formaldehyde',
    match: ['formaldehyde'],
    carcinogenFlag: true,
    source: 'IARC Group 1 (канцероген для человека)',
    evidenceGrade: 'A',
  },
  // Формальдегид-релизеры: расщепляются с высвобождением формальдегида (IARC Group 1).
  {
    name: 'DMDM Hydantoin',
    match: ['dmdm hydantoin'],
    carcinogenFlag: true,
    source: 'Формальдегид-релизер (IARC Group 1); CIR',
    evidenceGrade: 'B',
  },
  {
    name: 'Quaternium-15',
    match: ['quaternium-15'],
    carcinogenFlag: true,
    source: 'Формальдегид-релизер (IARC Group 1); CIR',
    evidenceGrade: 'B',
  },
  {
    name: 'Diazolidinyl Urea',
    match: ['diazolidinyl urea'],
    carcinogenFlag: true,
    source: 'Формальдегид-релизер (IARC Group 1); CIR',
    evidenceGrade: 'B',
  },
  {
    name: 'Imidazolidinyl Urea',
    match: ['imidazolidinyl urea'],
    carcinogenFlag: true,
    source: 'Формальдегид-релизер (IARC Group 1); CIR',
    evidenceGrade: 'B',
  },
  {
    name: 'Sodium Hydroxymethylglycinate',
    match: ['sodium hydroxymethylglycinate'],
    carcinogenFlag: true,
    source: 'Формальдегид-релизер (IARC Group 1); CIR',
    evidenceGrade: 'B',
  },
  {
    name: 'Bronopol (2-Bromo-2-nitropropane-1,3-diol)',
    match: ['bronopol', '2-bromo-2-nitropropane'],
    carcinogenFlag: true,
    source: 'Формальдегид-релизер (IARC Group 1); может образовывать нитрозамины',
    evidenceGrade: 'B',
  },

  // ── Грибковый акне (Malassezia): триггеры (питаются липидами C11–C24) ─────
  {
    name: 'Coconut Oil',
    match: ['cocos nucifera', 'coconut oil'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающий липид',
    evidenceGrade: 'C',
  },
  {
    name: 'Isopropyl Palmitate',
    match: ['isopropyl palmitate'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающийся эфир',
    evidenceGrade: 'C',
  },
  {
    name: 'Isopropyl Myristate',
    match: ['isopropyl myristate'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающийся эфир',
    evidenceGrade: 'C',
  },
  {
    name: 'Oleic Acid',
    match: ['oleic acid'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота',
    evidenceGrade: 'C',
  },
  {
    name: 'Lauric Acid',
    match: ['lauric acid'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота',
    evidenceGrade: 'C',
  },
  {
    name: 'Myristic Acid',
    match: ['myristic acid'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота',
    evidenceGrade: 'C',
  },
  {
    name: 'Palmitic Acid',
    match: ['palmitic acid'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота (C16)',
    evidenceGrade: 'C',
  },
  {
    name: 'Stearic Acid',
    match: ['stearic acid'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота (C18)',
    evidenceGrade: 'C',
  },

  // ── Грибковый акне (Malassezia): безопасные (неферментируемые) ────────────
  {
    name: 'Mineral Oil',
    match: ['paraffinum liquidum', 'mineral oil'],
    fungalAcneSafe: true,
    source: 'Неферментируемый углеводород',
    evidenceGrade: 'C',
  },
  {
    name: 'Squalane',
    match: ['squalane'],
    fungalAcneSafe: true,
    source: 'Насыщенный углеводород, Malassezia-безопасен',
    evidenceGrade: 'C',
  },
  {
    name: 'Dimethicone (silicones)',
    match: ['dimethicone'],
    fungalAcneSafe: true,
    source: 'Силикон, неферментируемый',
    evidenceGrade: 'C',
  },
];

/** Найти safety-флаги для ингредиента, или undefined. */
export function findSafetyFlags(rawName: string): SafetyFlagEntry | undefined {
  const name = normalizeIngredientName(rawName);
  if (!name) return undefined;
  return SAFETY_FLAG_REGISTRY.find((entry) => {
    const matches = entry.match.some((token) => name.includes(token));
    if (!matches) return false;
    if (entry.exclude?.some((token) => name.includes(token))) return false;
    return true;
  });
}
