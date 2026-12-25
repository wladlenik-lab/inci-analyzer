import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import {
  decodeAll,
  applyAnnexIIProhibition,
  buildIndexes,
  type CompactEntry,
  type KnowledgeOverlayEntry,
} from './cosingDecode';
import { findUvFilter } from '../data/uvRegistry';

/** Минимальная компактная запись COSING (все поля обязательны в CompactEntry). */
function compactEntry(n: string, extra: Partial<CompactEntry> = {}): CompactEntry {
  return {
    n,
    a: [],
    c: 'active',
    r: 'good',
    p: null,
    d: null,
    f: [],
    x: [],
    s: [],
    u: null,
    g: null,
    t: '',
    ...extra,
  };
}

describe('cosingDecode — уровни достоверности (Волна 0)', () => {
  it('чистая COSING-запись → registry_only и verified:false (не «проверено экспертами»)', () => {
    const entries = decodeAll([compactEntry('Water')], null);
    const water = entries.find((e) => e.name === 'Water');
    expect(water).toBeDefined();
    expect(water?.evidenceTier).toBe('registry_only');
    expect(water?.verified).toBe(false);
  });

  it('прямое совпадение имени с overlay → expert и verified:true', () => {
    const overlay: Record<string, KnowledgeOverlayEntry> = {
      niacinamide: {
        pregnancySafe: true,
        comedogenic: 0,
        workingConcentrations: { min: 2, max: 5, typical: '2-5%' },
      },
    };
    const entries = decodeAll([compactEntry('Niacinamide')], overlay);
    const n = entries.find((e) => e.name === 'Niacinamide');
    expect(n?.evidenceTier).toBe('expert');
    expect(n?.verified).toBe(true);
    expect(n?.pregnancySafe).toBe(true);
    expect(n?.minEffectivePct).toBe(2);
  });

  it('наследование по семейству (пептид) → class_inferred и verified:false', () => {
    const overlay: Record<string, KnowledgeOverlayEntry> = {
      peptides: { pregnancySafe: true, comedogenic: 0 },
    };
    const entries = decodeAll([compactEntry('Acetyl Hexapeptide-8')], overlay);
    const p = entries.find((e) => e.name === 'Acetyl Hexapeptide-8');
    expect(p?.evidenceTier).toBe('class_inferred');
    expect(p?.verified).toBe(false);
    // Значение унаследовано от класса, но не выдаётся за экспертное.
    expect(p?.pregnancySafe).toBe(true);
  });
});

describe('cosingDecode — оверрайды функций', () => {
  it('глюконолактон получает отшелушивание, которое COSING не отдаёт', () => {
    // PHA-тонер без этой функции не показывал ось «Отшелушивание» вовсе.
    const entries = decodeAll(
      [compactEntry('Gluconolactone', { f: ['chelating', 'emollient'] })],
      null,
    );
    const entry = entries.find((e) => e.name === 'Gluconolactone');
    expect(entry?.functions).toContain('exfoliation');
    expect(entry?.functions).toContain('chelating');
  });

  it('бетаин-салицилат остаётся отшелушиванием (курируемое решение)', () => {
    const entries = decodeAll([compactEntry('Betaine Salicylate', { f: ['exfoliation'] })], null);
    const entry = entries.find((e) => e.name === 'Betaine Salicylate');
    expect(entry?.functions).toEqual(['exfoliation']);
  });

  it('натрия лактат — не отшелушивающий актив', () => {
    // Соль молочной кислоты в формуле буферизует и увлажняет; COSING приписывал
    // ей exfoliation, и это подтверждало «отшелушивание» кислотному тонеру.
    const entries = decodeAll(
      [compactEntry('Sodium Lactate', { f: ['buffering', 'hydration', 'exfoliation'] })],
      null,
    );
    const entry = entries.find((e) => e.name === 'Sodium Lactate');
    expect(entry?.functions).not.toContain('exfoliation');
    expect(entry?.functions).toContain('hydration');
  });

  it('мицеллярные ПАВ получают очищение, полимеры стайлинга — фиксацию', () => {
    const micellar = decodeAll(
      [compactEntry('PEG-6 Caprylic/Capric Glycerides', { f: ['emulsifying'] })],
      null,
    ).find((e) => e.name === 'PEG-6 Caprylic/Capric Glycerides');
    expect(micellar?.functions).toContain('cleansing');

    const polymer = decodeAll([compactEntry('VP/VA Copolymer', { f: [] })], null).find(
      (e) => e.name === 'VP/VA Copolymer',
    );
    expect(polymer?.functions).toContain('hold');
  });

  it('натрия цитрат — не ароматизатор', () => {
    // Иначе буфер попадал в «нюансы чувствительной кожи» и в pregnancy-unknown.
    const entries = decodeAll(
      [compactEntry('Sodium Citrate', { c: 'fragrance', f: ['fragrance', 'buffering'] })],
      null,
    );
    const entry = entries.find((e) => e.name === 'Sodium Citrate');
    expect(entry?.functions).not.toContain('fragrance');
    expect(entry?.category).toBe('additive');
  });

  it('4 новых функциональных оверрайда (Lactobionic Acid, Papain, 3-O-Ethyl Ascorbic Acid, Tranexamic Acid)', () => {
    const entries = decodeAll(
      [
        compactEntry('Lactobionic Acid', { f: ['buffering'] }),
        compactEntry('Papain', { f: ['conditioning'] }),
        compactEntry('3-O-Ethyl Ascorbic Acid', { f: ['emollient'] }),
        compactEntry('Tranexamic Acid', { f: ['astringent'] }),
      ],
      null,
    );
    expect(entries.find((e) => e.name === 'Lactobionic Acid')?.functions).toContain('exfoliation');
    expect(entries.find((e) => e.name === 'Papain')?.functions).toContain('exfoliation');
    expect(entries.find((e) => e.name === '3-O-Ethyl Ascorbic Acid')?.functions).toEqual(
      expect.arrayContaining(['brightening', 'antioxidant']),
    );
    expect(entries.find((e) => e.name === 'Tranexamic Acid')?.functions).toContain('brightening');
  });
});

describe('cosingDecode — структурированные взаимодействия (Волна 0)', () => {
  it('сохраняет reason/severity конфликтов и reason синергий (не схлопывает до имён)', () => {
    const overlay: Record<string, KnowledgeOverlayEntry> = {
      'l-ascorbic acid': {
        conflicts: [
          { with: 'Niacinamide', reason: 'Разный pH', reasonEn: 'pH mismatch', severity: 'medium' },
        ],
        synergies: [{ with: 'Tocopherol', reason: 'Стабилизация', reasonEn: 'Stabilizes' }],
      },
    };
    const entries = decodeAll([compactEntry('L-Ascorbic Acid')], overlay);
    const c = entries.find((e) => e.name === 'L-Ascorbic Acid');
    expect(c?.interactions?.conflicts[0]).toMatchObject({
      with: 'Niacinamide',
      reason: 'Разный pH',
      reasonEn: 'pH mismatch',
      severity: 'medium',
    });
    expect(c?.interactions?.synergies[0]).toMatchObject({
      with: 'Tocopherol',
      reason: 'Стабилизация',
    });
    // Back-compat проекция имён для анализаторов сохранена.
    expect(c?.conflicts).toContain('Niacinamide');
    expect(c?.synergies).toContain('Tocopherol');
  });
});

describe('cosingDecode — инвариант честности на реальных данных (Волна 0)', () => {
  it('verified:true ⟺ evidenceTier:expert для всех записей COSING+overlay', () => {
    const compact = JSON.parse(
      readFileSync('src/data/cosing-compiled.json', 'utf8'),
    ) as CompactEntry[];
    const overlay = JSON.parse(
      readFileSync('src/data/ingredient-knowledge.json', 'utf8'),
    ) as Record<string, KnowledgeOverlayEntry>;
    const entries = decodeAll(compact, overlay);

    let verifiedButNotExpert = 0;
    let expertButNotVerified = 0;
    let registryVerified = 0;
    for (const e of entries) {
      if (e.verified && e.evidenceTier !== 'expert') verifiedButNotExpert++;
      if (!e.verified && e.evidenceTier === 'expert') expertButNotVerified++;
      if (e.verified && e.evidenceTier === 'registry_only') registryVerified++;
    }
    // Ни одна реестровая/класс-запись не выдаётся за экспертно-проверенную.
    expect(verifiedButNotExpert).toBe(0);
    expect(expertButNotVerified).toBe(0);
    expect(registryVerified).toBe(0);
    // Ступень 4: safety-поля больше не мёртвые (заполнены из safetyFlagRegistry).
    let endocrine = 0;
    let carcinogen = 0;
    let fungal = 0;
    for (const e of entries) {
      if (e.endocrineDisruptor != null) endocrine++;
      if (e.carcinogenFlag != null) carcinogen++;
      if (e.fungalAcneSafe != null) fungal++;
    }
    expect(endocrine).toBeGreaterThan(0);
    expect(carcinogen).toBeGreaterThan(0);
    expect(fungal).toBeGreaterThan(0);
    // Ступень 5: UV-фильтры из uvRegistry получили курируемые safety-данные.
    const zinc = entries.find((e) => e.name.toLowerCase() === 'zinc oxide');
    expect(zinc?.pregnancySafe).toBe(true);
    expect(zinc?.evidenceTier).toBe('expert');
    const oxy = entries.find((e) => e.name.toLowerCase() === 'benzophenone-3');
    expect(oxy?.endocrineDisruptor).toBe(true);
    expect(oxy?.pregnancySafe).toBe(false);
    expect(entries.length).toBeGreaterThan(36000);
  });

  /**
   * Реестр UV-фильтров и отображение должны говорить об одном составе одинаково.
   * Раньше фильтр, у которого COSING не дал ни одной функции (имя — химический
   * синоним, канонический INCI после «/»: «… / Bisoctrizole»), молчал в полном
   * списке ингредиентов, хотя блок «Защита от солнца» его показывал.
   *
   * Граница правила сознательно узкая: дополняется только запись, о которой
   * COSING молчит (пустые функции и категория `other`). Подстрочный поиск реестра
   * находит и пигменты/смеси («ALUMINUM ZINC OXIDE», «TITANIUM/TITANIUM
   * DIOXIDE»), и гибриды вроде BUTYLOCTYL SALICYLATE — у них есть собственные
   * функции, и навязывать им «УФ-защиту» нельзя: это верный способ начать
   * показывать защиту там, где её никто не обещал.
   */
  it('UV-реестр доводит функцию до «молчащей» записи — и только до неё', () => {
    const cases: Array<[string, CompactEntry, 'uv' | 'plain' | 'pigment']> = [
      [
        'фильтр без функций (c=other, f=[])',
        compactEntry('Ethylhexyl Triazone', { c: 'other', f: [] }),
        'uv',
      ],
      [
        'то же под химическим синонимом («… / Bisoctrizole»)',
        compactEntry("2,2'-Methylene bis(6-(2H-benzotriazol-2-yl)…) / Bisoctrizole", {
          c: 'other',
          f: [],
          a: ['Bisoctrizole', 'Methylene Bis-Benzotriazolyl Tetramethylbutylphenol'],
        }),
        'uv',
      ],
      [
        // Имя осталось «блобом»: единственный канонический INCI-алиас слишком
        // длинный и проходит как blob (decodeCompact его не выберет), так что
        // реестр обязан достать запись по алиасу, а не только по имени.
        'блоб-имя с каноническим INCI в алиасах',
        compactEntry("2,4,6-Trianilino-(p-carbo-2'-ethylhexyl-1'-oxy)-1,3,5-triazine", {
          c: 'other',
          f: [],
          a: ['Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine', '187355-90-0'],
        }),
        'uv',
      ],
      [
        'пигмент со своими функциями',
        compactEntry('ALUMINUM ZINC OXIDE', {
          c: 'additive',
          f: ['binding', 'bulking', 'deodorant', 'opacifying'],
        }),
        'pigment',
      ],
      [
        'гибрид: реестр знает, но COSING назвал функции сам',
        compactEntry('BUTYLOCTYL SALICYLATE', {
          c: 'emollient',
          f: ['conditioning', 'emollient', 'solvent'],
        }),
        'plain',
      ],
    ];

    for (const [title, raw, expectation] of cases) {
      const [e] = decodeAll([raw], {});
      const tagged = e.category === 'uv_filter' && (e.functions ?? []).includes('uv_protection');
      if (expectation === 'uv') {
        expect(tagged, title).toBe(true);
      } else {
        expect((e.functions ?? []).includes('uv_protection'), title).toBe(false);
        expect(e.category, title).not.toBe('uv_filter');
      }
    }
  });

  it('на реальных данных: молчаливые фильтры получили тег, пигменты — нет', () => {
    const compact = JSON.parse(
      readFileSync('src/data/cosing-compiled.json', 'utf8'),
    ) as CompactEntry[];
    const overlay = JSON.parse(
      readFileSync('src/data/ingredient-knowledge.json', 'utf8'),
    ) as Record<string, KnowledgeOverlayEntry>;
    const entries = decodeAll(compact, overlay);
    const byName = (needle: string) =>
      entries.filter((e) => e.name.toLowerCase().includes(needle.toLowerCase()));

    // Настоящие фильтры, у которых COSING не дал функций (оба — из состава,
    // который прислал пользователь: Tinosorb M и Tinosorb S).
    for (const needle of ['Bisoctrizole', 'Bemotrizinol']) {
      const found = byName(needle).filter((e) => findUvFilter(e.name));
      expect(found.length, needle).toBeGreaterThan(0);
      for (const e of found) {
        expect(e.functions ?? [], `${needle}: ${e.name}`).toContain('uv_protection');
        expect(e.category, `${needle}: ${e.name}`).toBe('uv_filter');
      }
    }

    // Пигменты/смеси, найденные реестром по подстроке, UV-статус не получили.
    for (const name of ['aluminum zinc oxide', 'silicon/titanium/cerium/zinc oxides']) {
      for (const e of entries.filter((x) => x.name.toLowerCase() === name)) {
        expect(e.functions ?? [], name).not.toContain('uv_protection');
        expect(e.category, name).not.toBe('uv_filter');
      }
    }
  });
});

describe('cosingDecode — частотно-курируемые safety-записи (Ступень 5, ongoing)', () => {
  // Эти записи добавлены при частотном курировании и сверены с реальными
  // данными (CIR/EWG/EU CosIng/дерматология). Гард фиксирует safety-критичные
  // значения против будущих регрессий overlay.
  const compact = JSON.parse(
    readFileSync('src/data/cosing-compiled.json', 'utf8'),
  ) as CompactEntry[];
  const overlay = JSON.parse(readFileSync('src/data/ingredient-knowledge.json', 'utf8')) as Record<
    string,
    KnowledgeOverlayEntry
  >;
  const entries = decodeAll(compact, overlay);
  const find = (n: string) => entries.find((e) => e.name.toLowerCase() === n);

  it('retinyl palmitate → expert и pregnancy-unsafe (ретиноид: избегать при беременности)', () => {
    const e = find('retinyl palmitate');
    expect(e?.evidenceTier).toBe('expert');
    expect(e?.pregnancySafe).toBe(false);
  });

  it('myristyl myristate → expert и comedogenic 5 (высокая комедогенность)', () => {
    const e = find('myristyl myristate');
    expect(e?.evidenceTier).toBe('expert');
    expect(e?.comedogenic).toBe(5);
  });

  it('propylparaben → expert и endocrineDisruptor true (из safetyFlagRegistry)', () => {
    const e = find('propylparaben');
    expect(e?.evidenceTier).toBe('expert');
    expect(e?.endocrineDisruptor).toBe(true);
  });

  it('не-safety курируемые записи тоже expert (positive-control: saccharide isomerate, ci 77499)', () => {
    expect(find('saccharide isomerate')?.evidenceTier).toBe('expert');
    expect(find('ci 77499')?.evidenceTier).toBe('expert');
    expect(find('hippophae rhamnoides fruit/seed oil')?.comedogenic).toBe(2);
  });

  it('butylphenyl methylpropional (Lilial) → expert и pregnancy-unsafe (запрещён в EU, CMR 1B)', () => {
    const e = find('butylphenyl methylpropional');
    expect(e?.evidenceTier).toBe('expert');
    expect(e?.pregnancySafe).toBe(false);
  });

  it('частотная партия E: ключевые записи резолвятся как expert (spot-check)', () => {
    for (const n of [
      'terpineol',
      'chlorhexidine digluconate',
      'ricinus communis seed oil',
      'caprylic/capric glycerides',
    ]) {
      expect(find(n)?.evidenceTier, n).toBe('expert');
    }
    expect(find('tartaric acid')?.pregnancySafe).toBe(true);
  });
});

/**
 * Ступень 6: запрет по COSING Annex II.
 *
 * Без неё реестр отдаёт запрещённые в ЕС вещества как обычные: рейтинг
 * выводится из присутствия в COSING, а COSING — полный инвентарь, включая
 * запрещённые списки. Замер 18.10.2026: 2 094 записи с `rating: 'good'`.
 */
describe('cosingDecode — запрещённые по Annex II', () => {
  it('сохраняет узкое исключение Hydroquinone и понижает безусловный «good»', () => {
    const [e] = decodeAll(
      [
        compactEntry('Hydroquinone', {
          v: [
            { a: 'II', r: '1339', ca: ['123-31-9'], ec: ['204-617-8'], m: '', p: '', c: '' },
            {
              a: 'III',
              r: '14',
              ca: ['123-31-9'],
              ec: ['204-617-8'],
              m: '0.02% (after mixing for use)',
              p: 'Artificial nail systems',
              c: 'Professional use',
            },
          ],
        }),
      ],
      null,
    );
    expect(e.prohibitedFlag).toBeUndefined();
    expect(e.rating).not.toBe('good');
    expect(e.regulatoryRestrictions?.map((restriction) => restriction.annex)).toEqual([
      'II',
      'III',
    ]);
  });

  it('ловит безусловный запрет по CAS при наличии Annex II на самой записи, но НЕ банит Annex III-only полимеры', () => {
    const [banned, pegCopolymer] = decodeAll(
      [
        compactEntry('Unlisted ingredient', {
          ca: ['7439-97-6'],
          v: [{ a: 'II', r: '221', ca: ['7439-97-6'], ec: [], m: '', p: '', c: '' }],
        }),
        compactEntry('PEG/PPG-18/6 DIMETHICONE', {
          ca: ['111-46-6'],
          v: [{ a: 'III', r: '186', ca: ['111-46-6'], ec: [], m: '0.1%', p: '', c: '' }],
        }),
      ],
      null,
    );
    expect(banned.prohibitedFlag).toBe(true);
    expect(banned.regulatoryTier).toBe('banned_health');
    expect(pegCopolymer.prohibitedFlag).toBeUndefined();
    expect(pegCopolymer.rating).toBe('good');
    expect(pegCopolymer.regulatoryTier).toBe('concentration_restricted');
  });

  it('не банит Cyclomethicone/D5/D6 (eco_restricted), Melia Azadirachta Leaf и Laurus Nobilis Leaf', () => {
    const entries = decodeAll(
      [
        compactEntry('CYCLOMETHICONE', {
          r: 'bad',
          ca: ['69430-24-6', '556-67-2'],
          v: [{ a: 'II', r: '1388', ca: ['556-67-2'], ec: [], m: '', p: '', c: '' }],
        }),
        compactEntry('CYCLOPENTASILOXANE', { ca: ['541-02-6'] }),
        compactEntry('CYCLOHEXASILOXANE', { ca: ['540-97-6'] }),
        compactEntry('MELIA AZADIRACHTA LEAF EXTRACT', {
          ca: ['84696-25-3'],
          v: [{ a: 'II', r: '1716', ca: ['84696-25-3'], ec: [], m: '', p: '', c: '' }],
        }),
        compactEntry('LAURUS NOBILIS LEAF EXTRACT', {
          ca: ['84603-73-6'],
          v: [
            { a: 'II', r: '359', ca: ['84603-73-6'], ec: [], m: '', p: '', c: '' },
            { a: 'III', r: '359', ca: ['84603-73-6'], ec: [], m: '', p: '', c: 'Labeling' },
          ],
        }),
        compactEntry('BUTYLPHENYL METHYLPROPIONAL', {
          ca: ['80-54-6'],
          v: [{ a: 'II', r: '1666', ca: ['80-54-6'], ec: [], m: '', p: '', c: '' }],
        }),
      ],
      null,
    );
    const byName = new Map(entries.map((e) => [e.name, e]));
    for (const sil of ['CYCLOMETHICONE', 'CYCLOPENTASILOXANE', 'CYCLOHEXASILOXANE']) {
      expect(byName.get(sil)?.prohibitedFlag, sil).toBe(false);
      expect(byName.get(sil)?.rating, sil).toBe('good');
      expect(byName.get(sil)?.regulatoryTier, sil).toBe('eco_restricted');
    }
    expect(byName.get('MELIA AZADIRACHTA LEAF EXTRACT')?.prohibitedFlag).toBeUndefined();
    expect(byName.get('MELIA AZADIRACHTA LEAF EXTRACT')?.rating).toBe('good');
    expect(byName.get('LAURUS NOBILIS LEAF EXTRACT')?.prohibitedFlag).toBeUndefined();
    expect(byName.get('LAURUS NOBILIS LEAF EXTRACT')?.regulatoryTier).toBe(
      'concentration_restricted',
    );
    expect(byName.get('BUTYLPHENYL METHYLPROPIONAL')?.regulatoryTier).toBe('regional_eu_ban');
  });

  it('легальный ингредиент остаётся без флага и со своим рейтингом', () => {
    const [e] = decodeAll([compactEntry('Niacinamide')], null);
    expect(e.prohibitedFlag).toBeUndefined();
    expect(e.rating).toBe('good');
  });

  it('не перекрашивает warning-рейтинг в «плохо»: флаг отдельно, рейтинг отдельно', () => {
    const [e] = decodeAll([compactEntry('Mercury', { r: 'warning' })], null);
    expect(e.prohibitedFlag).toBe(true);
    expect(e.rating).toBe('warning');
  });

  /**
   * Живая проверка приложения 19.10.2026 поймала именно это: разбирающий код уже
   * знал про запрет, а пользователь видел гидрохинон «хорошим активом», потому что
   * разбор в IndexedDB был собран до правки (ключ кэша не подняли). Воркер теперь
   * прогоняет флаг по записям и из кэша тоже — ниже тот самый случай.
   */
  it('спасает устаревший кэш: записи без флага получают флаг и теряют «good»', () => {
    const stale = decodeAll([compactEntry('Mercury')], null).map((e) => ({
      ...e,
      prohibitedFlag: undefined,
      rating: 'good' as const,
    }));
    expect(applyAnnexIIProhibition(stale)).toBe(1);
    expect(stale[0].prohibitedFlag).toBe(true);
    expect(stale[0].rating).not.toBe('good');
  });

  it('идемпотентен: второй проход ничего нового не меняет', () => {
    const entries = decodeAll([compactEntry('Hydroquinone'), compactEntry('Niacinamide')], null);
    const first = applyAnnexIIProhibition(entries);
    const snapshot = entries.map((e) => `${e.name}:${e.rating}:${e.prohibitedFlag === true}`);
    expect(applyAnnexIIProhibition(entries)).toBe(first);
    expect(entries.map((e) => `${e.name}:${e.rating}:${e.prohibitedFlag === true}`)).toEqual(
      snapshot,
    );
  });
});

describe('cosingDecode — F2: алиасы общих имён масел (common → INCI)', () => {
  it('навешивает общее имя как алиас на каноническую INCI-запись', () => {
    const entries = decodeAll([compactEntry('Cocos Nucifera Oil')], null);
    const coconut = entries.find((e) => e.name === 'Cocos Nucifera Oil');
    expect(coconut?.aliases).toContain('coconut oil');
  });

  it('покрывает все пять масел F2 (канон → общие алиасы)', () => {
    const entries = decodeAll(
      [
        compactEntry('Cocos Nucifera Oil'),
        compactEntry('Argania Spinosa Kernel Oil'),
        compactEntry('Helianthus Annuus Seed Oil'),
        compactEntry('Prunus Armeniaca Kernel Oil'),
        compactEntry('Simmondsia Chinensis Seed Oil'),
      ],
      null,
    );
    const byName = new Map(entries.map((e) => [e.name.toLowerCase(), e]));
    expect(byName.get('cocos nucifera oil')?.aliases).toContain('coconut oil');
    expect(byName.get('argania spinosa kernel oil')?.aliases).toEqual(
      expect.arrayContaining(['argan oil', 'moroccan argan oil']),
    );
    expect(byName.get('helianthus annuus seed oil')?.aliases).toContain('sunflower oil');
    expect(byName.get('prunus armeniaca kernel oil')?.aliases).toContain('apricot kernel oil');
    expect(byName.get('simmondsia chinensis seed oil')?.aliases).toContain('jojoba oil');
  });

  it('не трогает записи без курируемого общего имени', () => {
    const entries = decodeAll([compactEntry('Niacinamide')], null);
    expect(entries.find((e) => e.name === 'Niacinamide')?.aliases ?? []).not.toContain(
      'coconut oil',
    );
  });

  it('сохраняет существующие алиасы COSING (добавляет, не перезаписывает)', () => {
    const entries = decodeAll([compactEntry('Cocos Nucifera Oil', { a: ['Coconut'] })], null);
    const coconut = entries.find((e) => e.name === 'Cocos Nucifera Oil');
    expect(coconut?.aliases).toEqual(expect.arrayContaining(['Coconut', 'coconut oil']));
  });
});

describe('decodeAll — канонизация хим-синонима в entry.name', () => {
  it('блобовое имя → чистый INCI из алиасов; блоб остаётся в алиасах; nameLower чистый', () => {
    const [e] = decodeAll([compactEntry('2-Phenoxyethanol', { a: ['Phenoxyethanol'] })], null);
    expect(e.name).toBe('Phenoxyethanol');
    expect(e.aliases).toContain('2-Phenoxyethanol');
    expect(e.nameLower).toBe('phenoxyethanol');
  });

  it('IUPAC-блоб без пунктуации, но с цифрой в начале (2H-…) тоже канонизируется', () => {
    const [e] = decodeAll([compactEntry('2H-1-Benzopyran-2-one', { a: ['Coumarin'] })], null);
    expect(e.name).toBe('Coumarin');
  });

  it('чистое INCI остаётся как есть', () => {
    const [e] = decodeAll([compactEntry('NIACINAMIDE', { a: ['Niacinamide'] })], null);
    expect(e.name).toBe('NIACINAMIDE');
  });

  it('без чистого алиаса — блоб сохраняется (безопасный откат, имена не выдумываем)', () => {
    const [e] = decodeAll([compactEntry('Benzoic acid, 2-hydroxy-', { a: [] })], null);
    expect(e.name).toBe('Benzoic acid, 2-hydroxy-');
  });
});

/**
 * COSING пишет одно вещество дважды: строкой реестра и строкой приложения
 * Annex (без функций). Резолвер строил индекс «последний победил», и пустая
 * копия затирала настоящую:
 *   «2-Phenoxyethanol» (Annex V, без функций) → «Phenoxyethanol» с
 *   category='other' и без «консерванта» (замер 23.10.2026).
 */
describe('cosingDecode — склейка дублей COSING', () => {
  const phenoxyDuo = () => [
    compactEntry('2-Phenoxyethanol', { a: ['Phenoxyethanol'], c: 'other', f: [] }),
    compactEntry('Phenoxyethanol', { c: 'preservative', f: ['PRESERVATIVE'] }),
  ];

  it('пустая копия Annex не затирает функции и категорию настоящей', () => {
    const hits = decodeAll(phenoxyDuo(), null).filter((e) => e.name === 'Phenoxyethanol');
    expect(hits).toHaveLength(1);
    expect(hits[0].category).toBe('preservative');
    expect(hits[0].functions).toContain('preservative');
  });

  it('алиас пустой копии остаётся в индексе и ведёт к полной записи', () => {
    const entries = decodeAll(phenoxyDuo(), null);
    const { index } = buildIndexes(entries);
    const full = entries.find((e) => e.name === 'Phenoxyethanol')!;
    expect(index.get('2-phenoxyethanol')).toBe(full);
    expect(index.get('phenoxyethanol')).toBe(full);
  });

  it('порядок строк в COSING не важен: база всегда — запись с функциями', () => {
    const reversed = [...phenoxyDuo()].reverse();
    const [e] = decodeAll(reversed, null).filter((x) => x.name === 'Phenoxyethanol');
    expect(e.category).toBe('preservative');
    expect(e.functions).toContain('preservative');
  });
});

describe('cosingDecode — класс действия вместо рецептурной функции (D-38, D-40)', () => {
  it('ретиналь и HPR из «emollient» становятся активами с anti_aging, бакучиол — нет', () => {
    // CosIng регистрирует ретиноиды по функции, заявленной в рецептуре: RETINAL
    // проходит как emollient, и у средства на ретинале антивозрастная ось
    // исчезала, хотя стоп-лист беременности на тот же компонент срабатывал.
    const entries = decodeAll(
      [
        compactEntry('RETINAL', { c: 'emollient', f: ['emollient'] }),
        compactEntry('HYDROXYPINACOLONE RETINOATE', { c: 'emollient', f: ['emollient'] }),
        compactEntry('BAKUCHIOL', { c: 'preservative', f: ['preservative', 'antioxidant'] }),
      ],
      null,
    );
    const retinal = entries.find((e) => e.name === 'RETINAL');
    expect(retinal?.functions).toContain('anti_aging');
    expect(retinal?.functions).toContain('cell_renewal');
    expect(retinal?.category).toBe('active');
    expect(entries.find((e) => e.name === 'HYDROXYPINACOLONE RETINOATE')?.functions).toContain(
      'anti_aging',
    );
    // Растительная альтернатива остаётся на стороне COSING (D-33 о ней же):
    // актив — да, ретиноид — нет.
    const bakuchiol = entries.find((e) => e.name === 'BAKUCHIOL');
    expect(bakuchiol?.functions).not.toContain('anti_aging');
    expect(bakuchiol?.category).toBe('active');
  });

  it('торговое имя UV-фильтра с упаковки резолвится в запись INCI', () => {
    // FDA печатает USAN-имя («Octisalate 5%»), COSING индексирует вещество под
    // INCI («Ethylhexyl Salicylate») — без моста фильтр оставался «неизвестным
    // компонентом» ровно там, где бренд раскрыл его долю.
    const entries = decodeAll(
      [
        compactEntry('ETHYLHEXYL SALICYLATE', { c: 'uv_filter', f: ['uv_protection'] }),
        compactEntry('ALUMINUM ZINC OXIDE', { c: 'colorant', f: ['colorant'] }),
      ],
      null,
    );
    const salicylate = entries.find((e) => e.name === 'ETHYLHEXYL SALICYLATE')!;
    expect((salicylate.aliases ?? []).map((a) => a.toLowerCase())).toContain('octisalate');
    const { index } = buildIndexes(entries);
    expect(index.get('octisalate')).toBe(salicylate);
    // Подстрочного совпадения («aluminum zinc oxide» содержит «zinc oxide») для
    // прикрепления алиасов мало: чужому веществу торговое имя не выдаём.
    const pigment = entries.find((e) => e.name === 'ALUMINUM ZINC OXIDE')!;
    expect((pigment.aliases ?? []).map((a) => a.toLowerCase())).not.toContain('octisalate');
  });
});
