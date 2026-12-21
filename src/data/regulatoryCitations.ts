/**
 * regulatoryCitations.ts — verified regulatory references (EUR-Lex Regulation
 * (EC) No 1223/2009 Annex II/III/V/VI, SCCS opinions, CIR) for ingredients
 * appearing in an analyzed INCI list.
 *
 * Every entry corresponds to an official legal act or scientific safety body
 * verified in `qa/corpus/safety-refs.json` — no retailer blogs or scraped copy.
 */
import { normalizeIngredientName } from './ingestRegistry';
import type { AnalysisResult } from '../types';

export type RegulatoryAuthority =
  | 'EU_ANNEX_II'
  | 'EU_ANNEX_III'
  | 'EU_ANNEX_V'
  | 'EU_ANNEX_VI'
  | 'SCCS'
  | 'CIR';

export interface RegulatoryCitation {
  /** Canonical normalized INCI key (exact match only — no substring guessing). */
  key: string;
  authority: RegulatoryAuthority;
  /** Short badge code shown next to the link, e.g. "EU Annex II" or "SCCS / EU Annex III". */
  code: string;
  noteRu: string;
  noteEn: string;
  url: string;
  /** Higher priority sorts first when capping the visible list. */
  priority: number;
}

export interface RegulatoryCitationMatch {
  ingredientName: string;
  authority: RegulatoryAuthority;
  code: string;
  noteRu: string;
  noteEn: string;
  url: string;
}

const EUR_LEX_COSMETICS = 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02009R1223';
const EUR_LEX_ALLERGENS_2023 = 'https://eur-lex.europa.eu/eli/reg/2023/1545/oj';
const EUR_LEX_RETINOL_2024 = 'https://eur-lex.europa.eu/eli/reg/2024/996/oj';
const SCCS_PORTAL =
  'https://health.ec.europa.eu/scientific-committees/scientific-committee-consumer-safety-sccs_en';

const CITATIONS_LIST: RegulatoryCitation[] = [
  // ── EU Annex II — Prohibited ──────────────────────────────────────────────
  {
    key: 'hydroquinone',
    authority: 'EU_ANNEX_II',
    code: 'EU Annex II · #1339',
    noteRu: 'Запрещён в косметике в ЕС (кроме систем для ногтей)',
    noteEn: 'Prohibited in EU cosmetics (except professional nail systems)',
    url: EUR_LEX_COSMETICS,
    priority: 100,
  },
  {
    key: 'butylphenyl methylpropional',
    authority: 'EU_ANNEX_II',
    code: 'EU Annex II · #1666',
    noteRu: 'Лилиаль запрещён в ЕС с 2022 г. (CMR репротоксикант)',
    noteEn: 'Lilial prohibited in EU since 2022 (CMR reprotoxicant)',
    url: EUR_LEX_COSMETICS,
    priority: 100,
  },
  {
    key: 'hydroxyisohexyl 3 cyclohexene carboxaldehyde',
    authority: 'EU_ANNEX_II',
    code: 'EU Annex II · #1380',
    noteRu: 'HICC (Lyral) запрещён в косметике в ЕС',
    noteEn: 'HICC (Lyral) prohibited in EU cosmetics',
    url: EUR_LEX_COSMETICS,
    priority: 100,
  },
  {
    key: 'formaldehyde',
    authority: 'EU_ANNEX_II',
    code: 'EU Annex II · #1577',
    noteRu: 'Запрещён как прямой ингредиент косметики в ЕС',
    noteEn: 'Prohibited as a direct cosmetic ingredient in the EU',
    url: EUR_LEX_COSMETICS,
    priority: 100,
  },
  {
    key: 'cyclotetrasiloxane',
    authority: 'EU_ANNEX_II',
    code: 'EU Annex II · #1388',
    noteRu: 'Силоксан D4 запрещён в косметике в ЕС',
    noteEn: 'Cyclotetrasiloxane (D4) prohibited in EU cosmetics',
    url: EUR_LEX_COSMETICS,
    priority: 100,
  },
  {
    key: 'atranol',
    authority: 'EU_ANNEX_II',
    code: 'EU Annex II · #1381',
    noteRu: 'Запрещён в косметике в ЕС (сильный контактный аллерген)',
    noteEn: 'Prohibited in EU cosmetics (potent contact allergen)',
    url: EUR_LEX_COSMETICS,
    priority: 100,
  },
  {
    key: 'chloroatranol',
    authority: 'EU_ANNEX_II',
    code: 'EU Annex II · #1382',
    noteRu: 'Запрещён в косметике в ЕС (сильный контактный аллерген)',
    noteEn: 'Prohibited in EU cosmetics (potent contact allergen)',
    url: EUR_LEX_COSMETICS,
    priority: 100,
  },
  {
    key: 'benzoyl peroxide',
    authority: 'EU_ANNEX_II',
    code: 'EU Annex II · #382',
    noteRu: 'Запрещён в косметике в ЕС (в ЕС — рецептурный/аптечный препарат)',
    noteEn: 'Prohibited in EU cosmetics (regulated as medicinal product in the EU)',
    url: EUR_LEX_COSMETICS,
    priority: 100,
  },

  // ── EU Annex III — Restricted Actives & SCCS 2024/996 ─────────────────────
  {
    key: 'retinol',
    authority: 'EU_ANNEX_III',
    code: 'EU 2024/996 · Annex III',
    noteRu: 'Лимит ЕС: до 0,3% RE (лицо/руки) и 0,05% RE (лосьоны для тела)',
    noteEn: 'EU limit: up to 0.3% RE (face/hands) and 0.05% RE (body lotions)',
    url: EUR_LEX_RETINOL_2024,
    priority: 85,
  },
  {
    key: 'retinyl palmitate',
    authority: 'EU_ANNEX_III',
    code: 'EU 2024/996 · Annex III',
    noteRu: 'Эфир витамина A: ограничен в ЕС в пересчёте на эквивалент ретинола (0,3% / 0,05%)',
    noteEn: 'Vitamin A ester limited in EU by retinol equivalents (0.3% / 0.05%)',
    url: EUR_LEX_RETINOL_2024,
    priority: 80,
  },
  {
    key: 'retinyl acetate',
    authority: 'EU_ANNEX_III',
    code: 'EU 2024/996 · Annex III',
    noteRu: 'Эфир витамина A: ограничен в ЕС по эквиваленту ретинола',
    noteEn: 'Vitamin A ester limited in EU by retinol equivalents',
    url: EUR_LEX_RETINOL_2024,
    priority: 80,
  },
  {
    key: 'kojic acid',
    authority: 'EU_ANNEX_III',
    code: 'EU 2024/996 · Annex III',
    noteRu: 'Койевая кислота: предел ЕС 1% только для средств для лица и рук',
    noteEn: 'Kojic acid: EU max 1% in face and hand products only',
    url: EUR_LEX_RETINOL_2024,
    priority: 85,
  },
  {
    key: 'alpha arbutin',
    authority: 'EU_ANNEX_III',
    code: 'EU 2024/996 · Annex III',
    noteRu: 'Альфа-арбутин: лимит ЕС 2% (крем для лица) / 0,5% (лосьон для тела)',
    noteEn: 'Alpha-arbutin: EU limit 2% (face cream) / 0.5% (body lotion)',
    url: EUR_LEX_RETINOL_2024,
    priority: 85,
  },
  {
    key: 'arbutin',
    authority: 'EU_ANNEX_III',
    code: 'EU 2024/996 · Annex III',
    noteRu: 'Бета-арбутин: лимит ЕС 7% в кремах для лица (контроль следов гидрохинона)',
    noteEn: 'Beta-arbutin: EU limit 7% in face creams (hydroquinone trace control)',
    url: EUR_LEX_RETINOL_2024,
    priority: 80,
  },
  {
    key: 'salicylic acid',
    authority: 'EU_ANNEX_III',
    code: 'EU Annex III · #98',
    noteRu: 'Салициловая кислота: до 2% в несмываемом уходе, до 3% в смываемом для волос',
    noteEn: 'Salicylic acid: up to 2% leave-on skin, up to 3% rinse-off hair',
    url: EUR_LEX_COSMETICS,
    priority: 80,
  },

  // ── EU Annex V — Preservatives ────────────────────────────────────────────
  {
    key: 'methylisothiazolinone',
    authority: 'EU_ANNEX_V',
    code: 'EU Annex V · #57',
    noteRu: 'MIT запрещён в несмываемых средствах ЕС; в смываемых до 0,0015%',
    noteEn: 'MIT banned in EU leave-on products; max 0.0015% in rinse-off only',
    url: EUR_LEX_COSMETICS,
    priority: 90,
  },
  {
    key: 'methylchloroisothiazolinone',
    authority: 'EU_ANNEX_V',
    code: 'EU Annex V · #39',
    noteRu: 'Смесь MCI/MI разрешена в ЕС только в смываемых средствах (до 0,0015%)',
    noteEn: 'MCI/MI mixture permitted in EU rinse-off products only (max 0.0015%)',
    url: EUR_LEX_COSMETICS,
    priority: 90,
  },
  {
    key: 'phenoxyethanol',
    authority: 'EU_ANNEX_V',
    code: 'EU Annex V · #29',
    noteRu: 'Разрешённый консервант в ЕС с верхним пределом 1%',
    noteEn: 'Permitted EU preservative with a 1% maximum concentration',
    url: EUR_LEX_COSMETICS,
    priority: 55,
  },
  {
    key: 'triclosan',
    authority: 'EU_ANNEX_V',
    code: 'EU Annex V · #25',
    noteRu: 'Ограничен в ЕС до 0,3% в отдельных категориях (оценка SCCS)',
    noteEn: 'Restricted in EU to 0.3% in specific categories (SCCS assessment)',
    url: SCCS_PORTAL,
    priority: 85,
  },
  {
    key: 'propylparaben',
    authority: 'EU_ANNEX_V',
    code: 'EU Annex V · #12a',
    noteRu: 'Ограничен в ЕС до 0,14% (в пересчёте на кислоту), запрещён в зоне подгузника <3 лет',
    noteEn: 'EU max 0.14% (as acid), prohibited in nappy-area leave-on products under 3 years',
    url: EUR_LEX_COSMETICS,
    priority: 75,
  },
  {
    key: 'butylparaben',
    authority: 'EU_ANNEX_V',
    code: 'EU Annex V · #12a',
    noteRu: 'Ограничен в ЕС до 0,14% (в пересчёте на кислоту), запрещён в зоне подгузника <3 лет',
    noteEn: 'EU max 0.14% (as acid), prohibited in nappy-area leave-on products under 3 years',
    url: EUR_LEX_COSMETICS,
    priority: 75,
  },

  // ── EU Annex VI — UV Filters & SCCS Limits ────────────────────────────────
  {
    key: 'homosalate',
    authority: 'EU_ANNEX_VI',
    code: 'EU Annex VI · #3',
    noteRu: 'УФ-фильтр: поправка ЕС снизила лимит до 7,34% (только средства для лица)',
    noteEn: 'UV filter: EU amendment lowered max to 7.34% (face products only)',
    url: SCCS_PORTAL,
    priority: 80,
  },
  {
    key: 'benzophenone 3',
    authority: 'EU_ANNEX_VI',
    code: 'EU Annex VI · #4',
    noteRu: 'Оксибензон: сниженный лимит ЕС (до 6% лицо / 2,2% тело, оценка SCCS)',
    noteEn: 'Oxybenzone: reduced EU max (6% face / 2.2% body, SCCS opinion)',
    url: SCCS_PORTAL,
    priority: 85,
  },
  {
    key: 'oxybenzone',
    authority: 'EU_ANNEX_VI',
    code: 'EU Annex VI · #4',
    noteRu: 'Оксибензон (Benzophenone-3): сниженный лимит ЕС и оценка SCCS',
    noteEn: 'Oxybenzone (Benzophenone-3): reduced EU max & SCCS safety review',
    url: SCCS_PORTAL,
    priority: 85,
  },
  {
    key: 'octocrylene',
    authority: 'EU_ANNEX_VI',
    code: 'EU Annex VI · #10',
    noteRu: 'УФ-фильтр: лимит ЕС 10% (9% в аэрозолях; оценка SCCS по бензофенону)',
    noteEn: 'UV filter: EU limit 10% (9% propellant sprays; SCCS benzophenone review)',
    url: SCCS_PORTAL,
    priority: 75,
  },
  {
    key: 'ethylhexyl methoxycinnamate',
    authority: 'EU_ANNEX_VI',
    code: 'EU Annex VI · #12',
    noteRu: 'Октиноксат: разрешён в ЕС до 10% (Annex VI)',
    noteEn: 'Octinoxate: permitted in EU up to 10% (Annex VI)',
    url: EUR_LEX_COSMETICS,
    priority: 70,
  },
  {
    key: 'bis ethylhexyloxyphenol methoxyphenyl triazine',
    authority: 'EU_ANNEX_VI',
    code: 'EU Annex VI · #25',
    noteRu: 'Tinosorb S: фотостабильный фильтр широкого спектра, лимит ЕС до 10%',
    noteEn: 'Tinosorb S: photostable broad-spectrum filter, EU limit up to 10%',
    url: EUR_LEX_COSMETICS,
    priority: 60,
  },
  {
    key: 'diethylamino hydroxybenzoyl hexyl benzoate',
    authority: 'EU_ANNEX_VI',
    code: 'EU Annex VI · #28',
    noteRu: 'Uvinul A Plus: фотостабильный UVA-фильтр, лимит ЕС до 10%',
    noteEn: 'Uvinul A Plus: photostable UVA filter, EU limit up to 10%',
    url: EUR_LEX_COSMETICS,
    priority: 60,
  },
  {
    key: 'zinc oxide',
    authority: 'EU_ANNEX_VI',
    code: 'EU Annex VI · #30',
    noteRu: 'Минеральный UV-фильтр широкого спектра, лимит ЕС до 25%',
    noteEn: 'Mineral broad-spectrum UV filter, EU limit up to 25%',
    url: EUR_LEX_COSMETICS,
    priority: 60,
  },

  // ── EU Fragrance Allergens (Reg. (EU) 2023/1545 amending Annex III) ───────
  ...[
    'limonene',
    'linalool',
    'citronellol',
    'geraniol',
    'hexyl cinnamal',
    'citral',
    'benzyl salicylate',
    'benzyl alcohol',
    'hydroxycitronellal',
    'farnesol',
    'alpha isomethyl ionone',
    'benzyl benzoate',
    'coumarin',
    'eugenol',
    'cinnamal',
    'cinnamyl alcohol',
  ].map(
    (key): RegulatoryCitation => ({
      key,
      authority: 'EU_ANNEX_III',
      code: 'EU 2023/1545 · Annex III',
      noteRu:
        'Ароматический аллерген ЕС: обязательная маркировка >0,001% (несмываемые) / >0,01% (смываемые)',
      noteEn: 'EU fragrance allergen: mandatory labelling >0.001% (leave-on) / >0.01% (rinse-off)',
      url: EUR_LEX_ALLERGENS_2023,
      priority: 65,
    }),
  ),
];

const CITATION_MAP = new Map<string, RegulatoryCitation>(CITATIONS_LIST.map((c) => [c.key, c]));

/**
 * Collect verified regulatory citations for ingredients actually present in
 * the analyzed formula. Deduplicated by ingredient + sorted by clinical/legal
 * priority (prohibited Annex II first, then restricted actives/UV, then allergens).
 */
export function collectFormulaCitations(
  analysis: Pick<AnalysisResult, 'ingredients' | 'prohibited' | 'uvProtection'>,
  limit = 6,
): RegulatoryCitationMatch[] {
  const seen = new Set<string>();
  const matches: Array<RegulatoryCitationMatch & { priority: number }> = [];

  for (const ing of analysis.ingredients ?? []) {
    const key = normalizeIngredientName(ing.name);
    if (!key || seen.has(key)) continue;

    const entry = CITATION_MAP.get(key);
    if (entry) {
      seen.add(key);
      matches.push({
        ingredientName: ing.name,
        authority: entry.authority,
        code: entry.code,
        noteRu: entry.noteRu,
        noteEn: entry.noteEn,
        url: entry.url,
        priority: entry.priority,
      });
    } else if (ing.prohibited === true) {
      seen.add(key);
      matches.push({
        ingredientName: ing.name,
        authority: 'EU_ANNEX_II',
        code: 'EU Annex II',
        noteRu: 'Запрещённое вещество по Приложению II Регламента (EC) 1223/2009',
        noteEn: 'Prohibited substance under Annex II of Regulation (EC) No 1223/2009',
        url: EUR_LEX_COSMETICS,
        priority: 100,
      });
    }
  }

  for (const bannedName of analysis.prohibited ?? []) {
    const key = normalizeIngredientName(bannedName);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const entry = CITATION_MAP.get(key);
    matches.push({
      ingredientName: bannedName,
      authority: 'EU_ANNEX_II',
      code: entry?.code ?? 'EU Annex II',
      noteRu: entry?.noteRu ?? 'Запрещённое вещество по Приложению II Регламента (EC) 1223/2009',
      noteEn:
        entry?.noteEn ?? 'Prohibited substance under Annex II of Regulation (EC) No 1223/2009',
      url: entry?.url ?? EUR_LEX_COSMETICS,
      priority: 100,
    });
  }

  matches.sort(
    (a, b) => b.priority - a.priority || a.ingredientName.localeCompare(b.ingredientName),
  );
  return matches.slice(0, limit).map(({ priority: _priority, ...rest }) => rest);
}
