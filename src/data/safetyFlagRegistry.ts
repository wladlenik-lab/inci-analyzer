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
  /** Exact lowercase INCI/common-name aliases. */
  match: string[];
  /** Exact CAS identifiers from the corresponding official substance record. */
  casNumbers?: string[];
  endocrineDisruptor?: boolean;
  carcinogenFlag?: boolean;
  formaldehydeReleaser?: boolean;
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
    casNumbers: ['131-57-7'],
    endocrineDisruptor: true,
    source: 'EU EDC-список / SCCS; EDF',
    evidenceGrade: 'B',
  },
  {
    name: '4-Methylbenzylidene Camphor',
    match: ['4-methylbenzylidene camphor', 'enzacamene'],
    casNumbers: ['36861-47-9'],
    endocrineDisruptor: true,
    source: 'EU SCCS (эндокринный дизраптор)',
    evidenceGrade: 'B',
  },
  {
    name: 'Triclosan',
    match: ['triclosan'],
    casNumbers: ['3380-34-5'],
    endocrineDisruptor: true,
    source: 'EDC (щитовидная железа); ограничен в EU',
    evidenceGrade: 'B',
  },
  {
    name: 'Propylparaben',
    match: ['propylparaben', 'isopropylparaben'],
    casNumbers: ['94-13-3', '4191-73-5'],
    endocrineDisruptor: true,
    source: 'EU ограничен (эндокринные опасения)',
    evidenceGrade: 'B',
  },
  {
    name: 'Butylparaben',
    match: ['butylparaben', 'isobutylparaben'],
    casNumbers: ['94-26-8', '4247-02-3'],
    endocrineDisruptor: true,
    source: 'EU ограничен (эндокринные опасения)',
    evidenceGrade: 'B',
  },
  // EU Reg. 1004/2014 запретил длинноцепочечные парабены (эндокринные опасения).
  // Изоформы isopropylparaben/isobutylparaben уже ловятся подстроками propyl-/butylparaben.
  {
    name: 'Pentylparaben',
    match: ['pentylparaben'],
    casNumbers: ['6521-29-5'],
    endocrineDisruptor: true,
    source: 'EU Reg. 1004/2014 (запрещён); эндокринные опасения',
    evidenceGrade: 'B',
  },
  {
    name: 'Benzylparaben',
    match: ['benzylparaben'],
    casNumbers: ['94-18-8'],
    endocrineDisruptor: true,
    source: 'EU Reg. 1004/2014 (запрещён); эндокринные опасения',
    evidenceGrade: 'B',
  },
  {
    name: 'Phenylparaben',
    match: ['phenylparaben'],
    casNumbers: ['17696-62-7'],
    endocrineDisruptor: true,
    source: 'EU Reg. 1004/2014 (запрещён); эндокринные опасения',
    evidenceGrade: 'B',
  },

  // ── Канцерогены (IARC) ───────────────────────────────────────────────────
  {
    name: 'Formaldehyde',
    match: ['formaldehyde'],
    casNumbers: ['50-00-0'],
    carcinogenFlag: true,
    source: 'IARC Group 1 (канцероген для человека)',
    evidenceGrade: 'A',
  },
  // Formaldehyde releasers are irritant/sensitization considerations. They are
  // not automatically classified as carcinogens because they can release it.
  {
    name: 'DMDM Hydantoin',
    match: ['dmdm hydantoin'],
    casNumbers: ['6440-58-0'],
    formaldehydeReleaser: true,
    source: 'Formaldehyde-releasing preservative; CosIng identity record',
    evidenceGrade: 'B',
  },
  {
    name: 'Quaternium-15',
    match: ['quaternium-15'],
    casNumbers: ['4080-31-3'],
    formaldehydeReleaser: true,
    source: 'Formaldehyde-releasing preservative; CosIng identity record',
    evidenceGrade: 'B',
  },
  {
    name: 'Diazolidinyl Urea',
    match: ['diazolidinyl urea'],
    casNumbers: ['78491-02-8'],
    formaldehydeReleaser: true,
    source: 'Formaldehyde-releasing preservative; CosIng identity record',
    evidenceGrade: 'B',
  },
  {
    name: 'Imidazolidinyl Urea',
    match: ['imidazolidinyl urea'],
    casNumbers: ['39236-46-9'],
    formaldehydeReleaser: true,
    source: 'Formaldehyde-releasing preservative; CosIng identity record',
    evidenceGrade: 'B',
  },
  {
    name: 'Sodium Hydroxymethylglycinate',
    match: ['sodium hydroxymethylglycinate'],
    casNumbers: ['70161-44-3'],
    formaldehydeReleaser: true,
    source: 'Formaldehyde-releasing preservative; CosIng identity record',
    evidenceGrade: 'B',
  },
  {
    name: 'Bronopol (2-Bromo-2-nitropropane-1,3-diol)',
    match: ['bronopol', '2-bromo-2-nitropropane-1,3-diol'],
    casNumbers: ['52-51-7'],
    formaldehydeReleaser: true,
    source: 'Formaldehyde-releasing preservative; CosIng identity record',
    evidenceGrade: 'B',
  },

  // ── Грибковый акне (Malassezia): триггеры (питаются липидами C11–C24) ─────
  {
    name: 'Coconut Oil',
    match: ['cocos nucifera oil', 'coconut oil'],
    casNumbers: ['8001-31-8'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающий липид',
    evidenceGrade: 'C',
  },
  {
    name: 'Isopropyl Palmitate',
    match: ['isopropyl palmitate'],
    casNumbers: ['142-91-6'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающийся эфир',
    evidenceGrade: 'C',
  },
  {
    name: 'Isopropyl Myristate',
    match: ['isopropyl myristate'],
    casNumbers: ['110-27-0'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающийся эфир',
    evidenceGrade: 'C',
  },
  {
    name: 'Oleic Acid',
    match: ['oleic acid'],
    casNumbers: ['112-80-1'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота',
    evidenceGrade: 'C',
  },
  {
    name: 'Lauric Acid',
    match: ['lauric acid'],
    casNumbers: ['143-07-7'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота',
    evidenceGrade: 'C',
  },
  {
    name: 'Myristic Acid',
    match: ['myristic acid'],
    casNumbers: ['544-63-8'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота',
    evidenceGrade: 'C',
  },
  {
    name: 'Palmitic Acid',
    match: ['palmitic acid'],
    casNumbers: ['57-10-3'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота (C16)',
    evidenceGrade: 'C',
  },
  {
    name: 'Stearic Acid',
    match: ['stearic acid'],
    casNumbers: ['57-11-4'],
    fungalAcneSafe: false,
    source: 'Malassezia-питающаяся жирная кислота (C18)',
    evidenceGrade: 'C',
  },

  // ── Грибковый акне (Malassezia): безопасные (неферментируемые) ────────────
  {
    name: 'Mineral Oil',
    match: ['paraffinum liquidum', 'mineral oil'],
    casNumbers: ['8042-47-5'],
    fungalAcneSafe: true,
    source: 'Неферментируемый углеводород',
    evidenceGrade: 'C',
  },
  {
    name: 'Squalane',
    match: ['squalane'],
    casNumbers: ['111-01-3'],
    fungalAcneSafe: true,
    source: 'Насыщенный углеводород, Malassezia-безопасен',
    evidenceGrade: 'C',
  },
  {
    name: 'Dimethicone (silicones)',
    match: ['dimethicone'],
    casNumbers: ['9006-65-9'],
    fungalAcneSafe: true,
    source: 'Силикон, неферментируемый',
    evidenceGrade: 'C',
  },
];

/** Найти safety-флаги по точному INCI alias или CAS, без подстрочных совпадений. */
/** Имя или CAS → номер записи: реестр спрашивают на каждую из 30 тысяч строк базы. */
const ENTRY_BY_NAME = new Map<string, number>();
const ENTRY_BY_CAS = new Map<string, number>();
SAFETY_FLAG_REGISTRY.forEach((entry, index) => {
  for (const token of entry.match) {
    const name = normalizeIngredientName(token);
    if (!ENTRY_BY_NAME.has(name)) ENTRY_BY_NAME.set(name, index);
  }
  for (const cas of entry.casNumbers ?? []) {
    if (!ENTRY_BY_CAS.has(cas)) ENTRY_BY_CAS.set(cas, index);
  }
});

export function findSafetyFlags(
  rawName: string,
  casNumbers?: string | readonly string[],
): SafetyFlagEntry | undefined {
  const name = normalizeIngredientName(rawName);
  const suppliedCas = typeof casNumbers === 'string' ? [casNumbers] : (casNumbers ?? []);
  if (!name && suppliedCas.length === 0) return undefined;
  let first = ENTRY_BY_NAME.get(name) ?? Infinity;
  for (const cas of suppliedCas) first = Math.min(first, ENTRY_BY_CAS.get(cas.trim()) ?? Infinity);
  return SAFETY_FLAG_REGISTRY[first];
}
