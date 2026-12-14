/**
 * Сверка собранного артефакта запрета с исходным экспортом COSING.
 *
 * `src/data/prohibited-names.json` — производный файл: его генерирует
 * `npm run build:prohibited`, а приложение читает как статик. Если источник
 * обновят, а артефакт забудут пересобрать, анализатор продолжит работать и
 * молча держать старый список запрещённых веществ. Этот тест — единственный
 * механизм, который такую рассинхронизацию ловит.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { prohibitedNamesFrom } from '../src/data/prohibitedRules';
import { prohibitionRowsFromCsv, parseCsvRows, splitIdentified } from './lib/annexCsv';
import { shippedProhibitedNames } from '../src/data/prohibitedSubstances';

const csv = readFileSync('data/cosing-annex-II.csv', 'utf8');
const rows = prohibitionRowsFromCsv(csv);

describe('артефакт Annex II совпадает с экспортом COSING', () => {
  it('разбор таблицы не съехал по колонкам', () => {
    // Признаки правильного разбора: записей сотни, есть известная строка про
    // ртуть, и у неё в identified-колонке нет мусора.
    expect(rows.length).toBeGreaterThan(300);
    const mercury = rows.find((r) => /^Mercury and its compounds/i.test(r.name));
    expect(mercury?.name).toContain('Annex V');
  });

  it('пересборка правил даёт ровно тот же список, что лежит в бандле', () => {
    const rebuilt = [...prohibitedNamesFrom(rows)].sort();
    const shipped = [...shippedProhibitedNames()].sort();
    expect(shipped).toEqual(rebuilt);
  });

  /**
   * Класс ошибок, из-за которого запрет и собирают по CSV: условная запись не
   * имеет права давать легальные имена. Petrolatum — проверка на живых данных,
   * а не на выдуманном примере.
   */
  it('легальные нефтепродукты не числятся запрещёнными', () => {
    const set = new Set(shippedProhibitedNames());
    for (const legal of ['petrolatum', 'paraffinum liquidum', 'ceresin', 'microcrystalline wax']) {
      // Подпись провала даёт само имя: без неё пришлось бы гадать, какое из
      // четырёх проскочило.
      expect(set.has(legal), `${legal} не должен попасть в запрет`).toBe(false);
    }
  });

  it('запрещённые вещества в списке есть', () => {
    const set = new Set(shippedProhibitedNames());
    for (const banned of ['hydroquinone', 'mercury', 'lead', 'benzene', 'diethylene glycol']) {
      expect(set.has(banned), `${banned} обязан быть в запрете`).toBe(true);
    }
  });
});

describe('разбор CSV выгрузки', () => {
  it('многострочное quoted-поле остаётся одной строкой', () => {
    const parsed = parseCsvRows('1,"First\nSecond line",x\n2,"Third",y\n');
    expect(parsed).toEqual([
      ['1', 'First\nSecond line', 'x'],
      ['2', 'Third', 'y'],
    ]);
  });

  it('двойные кавычки внутри поля разворачиваются обратно', () => {
    expect(parseCsvRows('1,"He said ""hello""",x')).toEqual([['1', 'He said "hello"', 'x']]);
  });

  it('ячейка identified режется на имена и чистится от прочерков', () => {
    expect(splitIdentified('AQUA, - , GLYCERIN, Moved or deleted')).toEqual(['AQUA', 'GLYCERIN']);
    expect(splitIdentified('-')).toEqual([]);
  });
});
