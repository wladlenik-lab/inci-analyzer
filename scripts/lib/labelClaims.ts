/**
 * Название обещает актив, а на этикетке его нет: значит, текст этикетки обрезан
 * или списан с другого средства. Такой состав полным не считается.
 */
const CLAIMS: Array<{ name: string; title: RegExp; inci: RegExp }> = [
  { name: 'ниацинамид', title: /niacinamide|ниацинамид/i, inci: /niacinamide|nicotin/ },
  {
    name: 'ретинол',
    title: /\bretinol\b|\bretinal\b|ретинол|ретинал/i,
    inci: /retin|bakuchiol/,
  },
  {
    name: 'витамин C',
    title: /vitamin(?:e|a)?[\s-]?c\b|витамин\s?[cс]\b/i,
    inci: /ascorb|citrus|rosa canina|malpighia|hippophae|terminalia|acerola|myrciaria/,
  },
  {
    name: 'гиалуроновая кислота',
    title: /hyaluron|гиалурон/i,
    inci: /hyaluron/,
  },
  { name: 'салициловая кислота', title: /salicylic|салицил/i, inci: /salicyl|salix/ },
  { name: 'гликолевая кислота', title: /glycolic|гликол(?:ев|иев)/i, inci: /glycolic/ },
  { name: 'азелаиновая кислота', title: /azelaic|азелаин/i, inci: /azela/ },
  { name: 'мочевина', title: /\burea\b|мочевин/i, inci: /urea/ },
  { name: 'пантенол', title: /panthenol|пантенол/i, inci: /panthen|pantoth/ },
  { name: 'церамиды', title: /ceramide|церамид/i, inci: /ceramide|sphing/ },
  { name: 'кофеин', title: /caffeine|кофеин/i, inci: /caffeine|coffea|paullinia|camellia|guarana/ },
  { name: 'цинк', title: /\bzinc\b|\bцинк/i, inci: /zinc|ci 77947/ },
  { name: 'сквалан', title: /squalane|сквалан/i, inci: /squal/ },
];

export function missingClaim(title: string, ci: readonly string[]): string | null {
  // «Without retinol», «0 % Parfum»: название говорит, чего в составе нет.
  const said = title.replace(/(?:without|free of|ohne|sans|senza|sin|без)\s+[\p{L}-]+/giu, ' ');
  const miss = CLAIMS.find(
    ({ title: claimed, inci }) => claimed.test(said) && !ci.some((name) => inci.test(name)),
  );
  return miss?.name ?? null;
}
