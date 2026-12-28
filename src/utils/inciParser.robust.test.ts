/**
 * Устойчивость разбора к реальным этикеткам: OCR, копипаст, корейские списки
 * без пробелов. Каждый случай раньше терял ингредиенты молча, то есть мог
 * спрятать ретинол от беременной или аллерген от аллергика.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { normalizeInci, registerInciNameLookup, splitInci } from './inciParser';

const TAIL = ['glycerin', 'niacinamide', 'retinol', 'panthenol'];

describe('splitInci — скобки', () => {
  it('незакрытая скобка не склеивает остаток состава', () => {
    expect(normalizeInci('Water (Aqua, Glycerin, Niacinamide, Retinol, Panthenol')).toEqual([
      'water',
      ...TAIL,
    ]);
  });

  it('лишняя закрывающая скобка не отключает разбиение', () => {
    expect(normalizeInci('Aqua, Glycerin), Niacinamide, Retinol, Panthenol')).toEqual([
      'aqua',
      ...TAIL,
    ]);
  });

  it('раскрывает аллергены, перечисленные внутри отдушки', () => {
    expect(normalizeInci('Aqua, Parfum (Linalool, Limonene), Glycerin')).toEqual([
      'aqua',
      'parfum',
      'linalool',
      'limonene',
      'glycerin',
    ]);
  });

  it('синонимы в скобках остаются одним ингредиентом', () => {
    expect(splitInci('Water (Aqua, Eau), Glycerin')).toEqual(['Water (Aqua, Eau)', 'Glycerin']);
  });
});

describe('splitInci — запятые рядом с цифрами', () => {
  it.each([
    [
      'Polysorbate 20,1,2-Hexanediol,Niacinamide',
      ['polysorbate 20', '1,2-hexanediol', 'niacinamide'],
    ],
    ['Ceteareth-20,3-O-Ethyl Ascorbic Acid', ['ceteareth-20', '3-o-ethyl ascorbic acid']],
    ['Polyglycerin-3,1,2-Hexanediol', ['polyglycerin-3', '1,2-hexanediol']],
    ['Palmitoyl Tripeptide-1,1,2-Hexanediol', ['palmitoyl tripeptide-1', '1,2-hexanediol']],
    ['Water, 1, 2-Hexanediol, Glycerin', ['water', '1,2-hexanediol', 'glycerin']],
    ['Mica, CI 77491,77492, 77499', ['mica', 'ci 77491', 'ci 77492', 'ci 77499']],
  ])('%s', (raw, expected) => {
    expect(normalizeInci(raw)).toEqual(expected);
  });

  it('десятичная запятая в дозе не рвёт ингредиент', () => {
    expect(splitInci('Ретинол 0,3%, Вода')).toEqual(['Ретинол 0,3%', 'Вода']);
    expect(splitInci('Extract 770,000ppm, Water')).toEqual(['Extract 770,000ppm', 'Water']);
  });
});

describe('splitInci — разделители и разметка', () => {
  const list = ['aqua', 'glycerin', 'niacinamide', 'panthenol'];
  it.each([
    'Aqua | Glycerin | Niacinamide | Panthenol',
    'Aqua. Glycerin. Niacinamide. Panthenol.',
    'Aqua - Glycerin - Niacinamide - Panthenol',
    'Aqua、Glycerin、Niacinamide、Panthenol',
    'Описание крема. Ingredients: Aqua, Glycerin, Niacinamide, Panthenol',
    '<p>Aqua</p>, Glycerin&nbsp;, <b>Niacinamide</b>, Panthenol',
    'Aqua, Glycerin*, Niacinamide, Panthenol. *Organic',
  ])('%s', (raw) => {
    expect(normalizeInci(raw)).toEqual(list);
  });

  it('разбирает «Active / Inactive Ingredients» и оттенки «+/-»', () => {
    expect(
      splitInci('Active Ingredients: Zinc Oxide 20%. Inactive Ingredients: Water, Dimethicone'),
    ).toEqual(['Zinc Oxide 20%', 'Water', 'Dimethicone']);
    expect(normalizeInci('Talc, Mica [+/- CI 77891, CI 77492]')).toEqual([
      'talc',
      'mica',
      'ci 77891',
      'ci 77492',
    ]);
  });
});

describe('splitInci — переносы строк, когда справочник загружен', () => {
  const known = new Set([
    ...['aqua', 'glycerin', 'niacinamide', 'panthenol', 'sodium hyaluronate', 'linalool'],
  ]);
  beforeAll(() => registerInciNameLookup((name) => known.has(name)));
  afterAll(() => registerInciNameLookup(() => false));

  it('название сверху и приписка снизу не съедают крайние ингредиенты', () => {
    const out = normalizeInci(
      'Крем для лица\nAqua, Glycerin, Niacinamide, Panthenol, Linalool\nОбъём 50 мл',
    );
    expect(out).toContain('aqua');
    expect(out).toContain('linalool');
  });

  it('имя, разорванное переносом, собирается', () => {
    expect(normalizeInci('Aqua, Glycerin, Sodium\nHyaluronate, Niacinamide, Panthenol')).toEqual([
      'aqua',
      'glycerin',
      'sodium hyaluronate',
      'niacinamide',
      'panthenol',
    ]);
  });

  it('звёздочка перед последним ингредиентом — пометка, а не сноска', () => {
    expect(normalizeInci('Aqua, Glycerin, *Linalool')).toContain('linalool');
    expect(normalizeInci('Aqua, Glycerin*, Niacinamide. *Organic')).toEqual([
      'aqua',
      'glycerin',
      'niacinamide',
    ]);
  });
});

describe('splitInci — весь каталог без потерь', () => {
  it('состав, склеенный любым разделителем, разбирается обратно в те же имена', () => {
    const catalog = JSON.parse(readFileSync('src/data/products-compiled.json', 'utf8')) as Array<{
      n: string;
      ci: string[];
    }>;
    const broken: string[] = [];
    for (const { n, ci } of catalog) {
      // «A; B» — склейка синонимов COSING, а не имя с этикетки.
      if (ci.some((name) => name.includes(';'))) continue;
      for (const sep of [', ', ',', ' • ', '; ']) {
        const out = splitInci(ci.join(sep));
        if (out.length !== ci.length || out.some((x, i) => x !== ci[i]))
          broken.push(`${n} [${sep}]`);
      }
    }
    expect(broken).toEqual([]);
  });
});
