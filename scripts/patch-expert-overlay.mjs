/**
 * Одноразовое обогащение knowledge-overlay экспертными полями (шаг 10-1):
 * alternatives / foundInRu|En / actionRu|En для ключевых ингредиентов.
 * Идемпотентен: поля просто перезаписываются.
 */
import fs from 'fs';
import path from 'path';

const file = path.resolve(process.cwd(), 'src/data/ingredient-knowledge.json');
const data = JSON.parse(fs.readFileSync(file, 'utf-8'));

const patch = {
  retinol: {
    foundInRu: 'ночные anti-age сыворотки и кремы, пилинги',
    foundInEn: 'night anti-age serums and creams, peels',
    actionRu: 'При беременности и ГВ замените на бакучиол или пептиды. В остальном вводите постепенно: 2–3 вечера в неделю, только вечером, утром — обязательный SPF.',
    actionEn: 'During pregnancy/breastfeeding switch to bakuchiol or peptides. Otherwise introduce gradually: 2–3 evenings a week, evenings only, mandatory SPF in the morning.',
  },
  'salicylic acid': {
    alternatives: ['Azelaic Acid', 'Niacinamide', 'Gluconolactone (PHA)'],
    foundInRu: 'средства против акне, очищающие тоники и гели, пилинги',
    foundInEn: 'anti-acne products, clarifying toners and gels, peels',
    actionRu: 'При беременности используйте точечно и в низких концентрациях (до 2%); для ежедневного ухода мягче азелаиновая кислота или PHA.',
    actionEn: 'During pregnancy use spot-wise and at low concentrations (up to 2%); azelaic acid or PHA are gentler for daily care.',
  },
  'glycolic acid': {
    alternatives: ['Lactic Acid', 'Mandelic Acid', 'Gluconolactone (PHA)'],
    foundInRu: 'пилинги, тоники-эксфолианты, обновляющие кремы',
    foundInEn: 'peels, exfoliating toners, resurfacing creams',
    actionRu: 'Используйте 1–2 раза в неделю вечером; при беременности и чувствительной коже замените на молочную кислоту или PHA и не забывайте SPF.',
    actionEn: 'Use 1–2 times a week in the evening; during pregnancy or with sensitive skin switch to lactic acid or PHA and keep SPF on.',
  },
  'benzoyl peroxide': {
    alternatives: ['Azelaic Acid', 'Niacinamide', 'Tea Tree Oil'],
    foundInRu: 'точечные средства от воспалений, умывалки против акне',
    foundInEn: 'spot treatments, anti-acne washes',
    actionRu: 'Наносите точечно на воспаления 1–2 раза в день; при беременности обсудите с врачом, безопасная альтернатива — азелаиновая кислота.',
    actionEn: 'Apply spot-wise on breakouts 1–2 times a day; during pregnancy consult your doctor — azelaic acid is a safer alternative.',
  },
  oxybenzone: {
    alternatives: ['Zinc Oxide', 'Titanium Dioxide'],
    foundInRu: 'химические SPF-фильтры в солнцезащитных кремах',
    foundInEn: 'chemical UV filters in sunscreens',
    actionRu: 'При беременности и для чувствительной кожи выбирайте минеральные SPF (цинк/титан) — они не проникают в кожу.',
    actionEn: 'During pregnancy or for sensitive skin choose mineral SPF (zinc/titanium) — they do not penetrate the skin.',
  },
  fragrance: {
    alternatives: ['Fragrance-free формулы'],
    foundInRu: 'парфюмированные кремы, тоники, маски — большинство средств масс-маркета',
    foundInEn: 'perfumed creams, toners, masks — most mass-market products',
    actionRu: 'При чувствительной коже и розацеа ищите маркировку fragrance-free: отдушка — частая причина раздражения без пользы для кожи.',
    actionEn: 'With sensitive skin or rosacea look for fragrance-free: parfum is a common irritant with no skin benefit.',
  },
  niacinamide: {
    foundInRu: 'сыворотки для выравнивания тона, увлажняющие кремы, средства против акне',
    foundInEn: 'brightening serums, moisturisers, anti-acne products',
    actionRu: 'Рабочая концентрация 2–5%; сочетайте с увлажнителями и используйте утром и вечером — хорошо переносится даже при беременности.',
    actionEn: 'Working concentration is 2–5%; pair with humectants and use morning and evening — well tolerated even during pregnancy.',
  },
  'vitamin c': {
    foundInRu: 'антиоксидантные сыворотки, дневные кремы, средства для сияния',
    foundInEn: 'antioxidant serums, day creams, brightening products',
    actionRu: 'Используйте утром под SPF — усиливает защиту от фотостарения; храните в тёмном месте, при пожелтении — замените.',
    actionEn: 'Use in the morning under SPF — boosts photoprotection; store away from light and replace once it turns yellow.',
  },
  bakuchiol: {
    foundInRu: '«мягкие» anti-age сыворотки, средства для беременных',
    foundInEn: 'gentle anti-age serums, pregnancy-safe products',
    actionRu: 'Безопасная альтернатива ретинолу при беременности; применяйте утром и/или вечером, совместим с ниацинамидом и пептидами.',
    actionEn: 'A pregnancy-safe retinol alternative; use morning and/or evening, compatible with niacinamide and peptides.',
  },
};

let touched = 0;
for (const [key, fields] of Object.entries(patch)) {
  if (!data[key]) {
    console.warn(`  [skip] ${key}: нет записи в overlay`);
    continue;
  }
  Object.assign(data[key], fields);
  touched++;
}

fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf-8');
console.log(`✅ Обогащено записей: ${touched}`);
