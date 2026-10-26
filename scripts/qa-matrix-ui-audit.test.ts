import { describe, expect, it } from 'vitest';
import { scoreFromText, unknownCountFromCheck, unknownCountFromText } from './qa-matrix-ui-audit';

/**
 * Позитивный и негативный контроль самой сверки UI ↔ харнесс.
 *
 * «Расхождений нет» стоит ровно столько, сколько стоит способность проверки
 * их найти. Здесь фикстуры, по которым парсер обязан выдать и верное значение,
 * и null, когда блок на экране выглядит иначе.
 */
describe('сверка экранного дампа', () => {
  const block = (score: string) =>
    ['РАЗБОР СОСТАВА', '43 КОМПОНЕНТОВ', 'ИТОГ ДЛЯ ВАС', 'Достойная формула', score, '/10', 'ВЗВЕШЕННО'].join('\n');

  it('читает балл из блока «Итог для вас»', () => {
    expect(scoreFromText(block('7'))).toBe(7);
    expect(scoreFromText(block('8,5'))).toBe(8.5);
  });

  it('не выдаёт балл, если блок обрезан или «/10» идёт до числа', () => {
    expect(scoreFromText('ИТОГ ДЛЯ ВАС\n/10')).toBeNull();
    expect(scoreFromText('РАЗБОР СОСТАВА\n43 КОМПОНЕНТОВ')).toBeNull();
  });

  it('считает нераспознанные компоненты по-русски, включая кириллическое окончание', () => {
    // `\w` в JS — только ASCII: без `\S` окончание «компонентА» ломало регуляр.
    expect(unknownCountFromText('Прозрачность состава\n8\n4 компонента без открытых данных')).toBe(4);
    expect(unknownCountFromText('1 компонент без открытых данных')).toBe(1);
    expect(unknownCountFromText('30 компонентов без открытых данных')).toBe(30);
  });

  it('ноль — это отдельная формулировка, а не отсутствие строки', () => {
    expect(unknownCountFromText('Все компоненты опознаны базой')).toBe(0);
    expect(unknownCountFromText('что-то другое')).toBeNull();
  });

  it('читает обе формы вердикта resolution и не выдумывает третью', () => {
    expect(unknownCountFromCheck('неизвестно 3/31: octisalate, violet 2, blue 1')).toBe(3);
    expect(unknownCountFromCheck('все 16 компонентов распознаны')).toBe(0);
    // Неизвестный текст — NaN, а не ноль: сверка не имеет права становиться
    // сговорчивее только потому, что формулировку не распознали.
    expect(Number.isNaN(unknownCountFromCheck('расхождение источников'))).toBe(true);
  });
});
