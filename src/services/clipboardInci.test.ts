import { describe, expect, it } from 'vitest';
import { looksLikeComposition } from './clipboardInci';

describe('looksLikeComposition', () => {
  it.each([
    'Aqua, Glycerin, Niacinamide, Panthenol',
    'Состав: вода, глицерин, масло ши, токоферол',
    'Ingredients: Water • Butylene Glycol • Centella Asiatica Extract • Phenoxyethanol',
    'AQUA\nSODIUM LAURETH SULFATE\nCOCAMIDOPROPYL BETAINE\nPARFUM',
  ])('состав: %s', (text) => expect(looksLikeComposition(text)).toBe(true));

  it.each([
    '',
    'Aqua, Glycerin',
    'Привет, как дела, увидимся завтра',
    'https://example.com/serum?utm=1,2,3',
    'Купи, пожалуйста, хлеб, воду, масло, молоко',
    'Крем отличный, вода впиталась сразу и никакой липкости на лице за весь день не осталось, масло в составе мне тоже понравилось больше, чем в прошлом',
    'Aqua, Glycerin, '.repeat(2000),
  ])('не состав: %s', (text) => expect(looksLikeComposition(text)).toBe(false));
});
