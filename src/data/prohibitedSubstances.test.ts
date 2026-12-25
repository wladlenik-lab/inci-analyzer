/**
 * prohibitedSubstances — список запрещённых в косметике ЕС (COSING Annex II).
 *
 * Зачем покрыт тестами: этот список решает, насколько «хорошим» будет назван
 * крем с гидрохиноном или ртутью. Ошибка в правилах стоит либо ложного запрета
 * на легальном ингредиенте (массово: 1 880 имён), либо молчаливого «good» на
 * запрещённом. Поэтому проверяются и правила отбора, и матчинг по собранному
 * артефакту.
 *
 * Сверка артефакта с исходным экспортом COSING живёт в
 * `scripts/prohibited-artifact.test.ts` — только там есть доступ к CSV. Здесь
 * всё чистое: `annexes.json` источником больше НЕ является (в нём теряется
 * условие записи, из-за чего легальный Petrolatum попадал в запрещённые —
 * проверено 18.10.2026).
 */
import { describe, it, expect } from 'vitest';
import {
  canonicalProhibitedName,
  isProhibitedName,
  isEuBannedForConsumerUse,
  prohibitedNamesFrom,
  shippedProhibitedCount,
} from './prohibitedSubstances';
import type { ProhibitionRow } from './prohibitedRules';

const row = (name: string, identified: string[] = []): ProhibitionRow => ({ name, identified });

describe('Annex II: матчинг по собранному списку', () => {
  // Попадания сверены с живым реестром и с таблицей COSING 18.10.2026.
  const BANNED = [
    'benzene',
    'mercury',
    'lead',
    '1,2-dibromoethane',
    'diethylene glycol',
    // Запись №416 «Cells, tissues or products of human origin»: колонка
    // «Identified INGREDIENTS» официально относит к ней эти пептиды.
    'rh-polypeptide-105',
  ];
  it.each(BANNED)('%s помечен запрещённым', (name) => {
    expect(isProhibitedName(name)).toBe(true);
  });

  const LEGAL = [
    'aqua',
    'glycerin',
    'niacinamide',
    'retinol',
    // Annex II entry 1339 explicitly excepts Annex III entry 14: professional nail use.
    'hydroquinone',
    'ascorbic acid',
    'salicylic acid',
    'benzyl alcohol',
    'phenoxyethanol',
    'titanium dioxide',
    'zinc oxide',
    'urea',
    'tocopherol',
    'panthenol',
    'sodium hyaluronate',
    'butylene glycol',
    'citric acid',
    'lactic acid',
    'alcohol denat',
    // Нефтепродукты: именно их плоский список приложениев делал
    // «запрещёнными», потому что оговорка «except if the full refining history
    // is known…» жила в строке, а имена уезжали из неё без хвоста.
    'petrolatum',
    'paraffinum liquidum',
    'ceresin',
    'microcrystalline wax',
    // Fixed false positives: chemical stem parenthetical & CAS-collision exclusions.
    'acetic acid',
    'cyclomethicone',
    'melia azadirachta leaf extract',
    'laurus nobilis leaf extract',
    'laurus nobilis leaf oil',
  ];
  it.each(LEGAL)('%s НЕ считается запрещённым', (name) => {
    expect(isProhibitedName(name)).toBe(false);
  });

  it('матчинг точный, а не по подстроке', () => {
    expect(isProhibitedName('retinol')).toBe(false);
    expect(isProhibitedName('hydroquinone cream')).toBe(false);
    expect(isProhibitedName('aqua')).toBe(false);
  });

  it('регистр, пунктуация по краям и лишние пробелы не ломают попадание', () => {
    expect(isProhibitedName('  BENZENE ')).toBe(true);
    expect(isProhibitedName('Benzene.')).toBe(true);
    expect(isProhibitedName('hydroquinone (ISO)')).toBe(false);
  });

  it('распознаёт запрещённый CAS как отдельный точный идентификатор', () => {
    expect(isProhibitedName('80-54-6')).toBe(true);
    expect(isProhibitedName('80-54-60')).toBe(false);
    // Raw D4 CAS remains backward-compatible for direct CAS lookups,
    // while umbrella Cyclomethicone and legal botanical plant-parts are never banned by CAS collision.
    expect(isProhibitedName('556-67-2')).toBe(true);
    expect(isProhibitedName('Cyclomethicone', ['556-67-2'])).toBe(false);
    expect(isProhibitedName('Cyclotetrasiloxane', ['556-67-2'])).toBe(true);
    expect(isProhibitedName('MELIA AZADIRACHTA LEAF EXTRACT', ['84696-25-3'])).toBe(false);
    expect(isProhibitedName('LAURUS NOBILIS LEAF EXTRACT', ['84603-73-6'])).toBe(false);
    expect(isProhibitedName('LAURUS NOBILIS LEAF OIL', ['84603-73-6'])).toBe(false);
  });

  it('список непустой — иначе все проверки выше повисли бы на пустоте', () => {
    expect(shippedProhibitedCount()).toBeGreaterThan(1000);
  });
});

describe('Annex II: правила отбора строк', () => {
  /**
   * Регресс 18.10.2026: записанная с оговоркой строка «Petrolatum, except if…»
   * отдавала в плоский список чистое «PETROLATUM». Теперь оговорка считалась бы
   * по всему тексту, и имена такой записи не берутся вообще.
   */
  it('запись с оговоркой про способ получения не даёт имён', () => {
    const rows = [
      row(
        'Petrolatum, except if the full refining history is known and it can be shown that the substance from which it is produced is not a carcinogen',
        ['PETROLATUM'],
      ),
    ];
    expect(prohibitedNamesFrom(rows).has('petrolatum')).toBe(false);
  });

  it('identified-имена берёт только безусловная запись', () => {
    const set = prohibitedNamesFrom([
      row('Cells, tissues or products of human origin', ['RH-POLYPEPTIDE-105']),
      row(
        '1-((4-Phenylazo)phenylazo)-2-naphthol (Solvent Red 23; CI 26100) when used as a substance in hair dye products',
        ['CI 26100'],
      ),
    ]);
    expect(set.has('rh-polypeptide-105')).toBe(true);
    expect(set.has('ci 26100')).toBe(false);
  });

  /**
   * «Mercury and its compounds, except those special cases included in Annex V»
   * — единственная форма, в которой ртуть стоит в списке. Оговорка исключает
   * отдельные соединения, а не металл: без снятия головы ртуть осталась бы
   * «хорошей».
   */
  it('головное вещество снимается даже у строки с оговоркой про соединения', () => {
    const set = prohibitedNamesFrom([
      row('Mercury and its compounds, except those special cases included in Annex V'),
    ]);
    expect(set.has('mercury')).toBe(true);
    expect(set.has('mercury and its compounds')).toBe(false);
  });

  it('строки-номерации выгрузки, прочерки и обрывки в список не попадают', () => {
    expect([...prohibitedNamesFrom([row('1'), row('2'), row('abc'), row('—'), row('-')])]).toEqual(
      [],
    );
  });

  it('пустой вход и пустое имя не ломают разбор', () => {
    expect([...prohibitedNamesFrom([])]).toEqual([]);
    expect([...prohibitedNamesFrom([{ name: '' }])]).toEqual([]);
  });

  it('не переносит нано-запрет на обычный плёнкообразователь', () => {
    // Выгрузка Annex II держит «Styrene/Acrylates copolymer (nano)» в одной
    // строке с identified-именами; без проверки всей строки легальный
    // сополимер в санскрине получал потолок 3.5/10.
    const set = prohibitedNamesFrom([
      {
        name: 'Secondary alkyl- and alkanolamines and their salts',
        identified: [
          'Styrene/Acrylates copolymer (nano) [INCI]',
          'Sodium Styrene/Acrylates copolymer (nano) [INCI]',
        ],
      },
    ]);
    expect(set.has('styrene/acrylates copolymer')).toBe(false);
    expect(set.has('sodium styrene/acrylates copolymer')).toBe(false);
  });

  /**
   * Регресс 25.10.2026 (аудит корпуса, D-26): запись 358 «Furocoumarines …
   * except for normal content in natural essences used. In sun protection and in
   * bronzing products, furocoumarines shall be below 1 mg/kg» — количественное
   * ограничение, а не flat-запрет. Без оговорок в её identified-колонке лежали
   * CITRUS LIMON PEEL EXTRACT, CITRUS GRANDIS JUICE и RUTA GRAVEOLENS OIL, и
   * легальный скальп-уход Nioxin получал потолок 3.5/10 «запрещённое вещество».
   */
  it('условие про натуральные эссенции и санскрины не делает цитрусы запрещёнными', () => {
    const set = prohibitedNamesFrom([
      row(
        'Furocoumarines (e.g. trioxysalen (INN), 8-methoxypsoralen, 5-methoxypsoralen) except for normal content in natural essences used. In sun protection and in bronzing products, furocoumarines shall be below 1 mg/kg',
        [
          'CITRUS AURANTIFOLIA JUICE',
          'CITRUS LIMON PEEL EXTRACT',
          'CITRUS GRANDIS JUICE',
          'RUTA GRAVEOLENS OIL',
        ],
      ),
    ]);
    expect(set.has('citrus limon peel extract')).toBe(false);
    expect(set.has('citrus grandis juice')).toBe(false);
    expect(set.has('ruta graveolens oil')).toBe(false);
    expect(set.has('furocoumarines')).toBe(false);
  });

  it('нормализация снимает метки номенклатуры и пунктуацию по краям', () => {
    expect(canonicalProhibitedName(' 1,2-Dibromoethane (EC 200-581-1) ')).toBe('1,2-dibromoethane');
    expect(canonicalProhibitedName('Lead and its compounds')).toBe('lead and its compounds');
  });

  it('не вырезает химические фрагменты из приклеенных скобок вроде tetra(acetic acid)', () => {
    const set = prohibitedNamesFrom([
      row('[(carboxymethyl)imino]bis(ethylenenitrilo)tetra(acetic acid) (Pentetic Acid)'),
      row('Bis(2-ethylhexyl) phthalate (DEHP)'),
    ]);
    expect(set.has('acetic acid')).toBe(false);
    expect(set.has('ethylenenitrilo')).toBe(false);
    expect(set.has('2-ethylhexyl')).toBe(false);
    // Standalone whitespace-preceded parenthetical aliases are still extracted.
    expect(set.has('pentetic acid')).toBe(true);
    expect(set.has('dehp')).toBe(true);
  });
});

describe('isEuBannedForConsumerUse: запрет для потребительской косметики', () => {
  const II = { annex: 'II', productTypes: '', conditions: '' };
  const III_PRO = {
    annex: 'III',
    productTypes: 'Artificial nail systems',
    conditions: 'Professional use',
  };
  const III_CONSUMER = {
    annex: 'III',
    productTypes: '',
    conditions: 'Labeling required above 0.001% in leave-on products',
  };

  it('безусловный Annex II-флаг — запрет', () => {
    expect(isEuBannedForConsumerUse({ prohibitedFlag: true })).toBe(true);
  });

  it('Annex II + профессиональное Annex III-исключение (гидрохинон) — запрет', () => {
    expect(isEuBannedForConsumerUse({ regulatoryRestrictions: [II, III_PRO] })).toBe(true);
  });

  it('голый Annex II без III-исключения — НЕ стоп-сигнал здесь (это зона prohibitedFlag)', () => {
    // Petrolatum 904, CI-пигменты и т.п. — условный/отсутствующий запрет для
    // косметики; безусловные запреты уже несут prohibitedFlag из курируемого
    // списка. Здесь важно НЕ флаговать легальные формулы (регресс QA-шкал).
    expect(isEuBannedForConsumerUse({ regulatoryRestrictions: [II] })).toBe(false);
  });

  it('Annex II + потребительское Annex III-исключение (verbena/balsam) — не запрет', () => {
    expect(isEuBannedForConsumerUse({ regulatoryRestrictions: [II, III_CONSUMER] })).toBe(false);
  });

  it('только Annex III — не запрет', () => {
    expect(isEuBannedForConsumerUse({ regulatoryRestrictions: [III_CONSUMER] })).toBe(false);
  });

  it('пустая запись — не запрет', () => {
    expect(isEuBannedForConsumerUse(undefined)).toBe(false);
    expect(isEuBannedForConsumerUse({})).toBe(false);
  });
});
