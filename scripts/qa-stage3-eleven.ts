/**
 * Stage 3 verification probe — 11 формул из Блока 3 независимого аудита.
 * Прогон через production-пайплайн (autoDetect-тип задан явно, как в аудите):
 * analyzeProductWithRouter → buildNarrative. Каждый кейс проверяет ЧЕСТНЫЙ
 * исход, а не совпадение с прежним багованным выводом.
 *
 * Run: npx tsx scripts/qa-stage3-eleven.ts   (exit ≠ 0 при провале)
 */
import 'dotenv/config';
import { analyzeProductWithRouter } from '../src/services/ProductAnalyzerRouter';
import { buildNarrative } from '../src/services/narrative';
import { loadCosingData } from '../src/services/cosingLoader';
import { getProAnalysis } from '../src/services/proAnalysisService';
import type { Subcategory, UserProfile } from '../src/types';
import type { NarrativeModel } from '../src/services/narrative';

const profile = {
  skinType: 'combination',
  concerns: [],
  pregnancy: false,
  strictMode: false,
  sensitivity: 'medium',
  language: 'ru',
  hairType: 'wavy',
  curlType: '2b',
  scalpType: 'normal',
  hairThickness: 'medium',
  colorTreated: false,
  hairConcerns: [],
} as unknown as UserProfile;

const ctx = { pregnancy: false, strictMode: false };

function cat(id: string, type: 'face' | 'hair' = 'face'): Subcategory {
  return { id, title: id, type, icon: '', description: '' } as unknown as Subcategory;
}

let failures = 0;
function check(name: string, ok: boolean, detail: string) {
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${name.padEnd(58)} ${detail.slice(0, 110)}`);
}

async function run(inci: string, id: string, type: 'face' | 'hair' = 'face', productName?: string) {
  const result = await analyzeProductWithRouter({
    rawComposition: inci,
    productType: cat(id, type),
    profile,
    profileContext: ctx,
    productName,
  });
  const narrative = buildNarrative(result, profile);
  return { result, narrative };
}

const attentionText = (n: NarrativeModel) =>
  n.attention.map((a) => `${a.title} ${a.body}`).join(' ').toLowerCase();
const heroText = (n: NarrativeModel) => `${n.headline} ${n.paragraph}`.toLowerCase();
const narrativeText = (n: NarrativeModel) =>
  [
    n.headline,
    n.paragraph,
    n.effectSummary,
    ...n.promises.flatMap((p) => [p.title, p.body]),
    ...n.attention.flatMap((a) => [a.title, a.body, a.action ?? '']),
  ]
    .join(' ')
    .toLowerCase();

async function main() {
  await loadCosingData();
  console.log('=== Stage 3 probe: 11 формул Блока 3 аудита ===\n');

  // 1. Glycolic 7% Toner — pH не фабрикуется, нет противоречия toner/exfoliant.
  console.log('1. Glycolic 7% Toner (The Ordinary)');
  {
    const inci =
      'Aqua, Glycolic Acid, Sodium Hydroxide, Triethanolamine, Propanediol, Glycerin, Polysorbate 20, Pentylene Glycol, Phenoxyethanol';
    const toner = await run(inci, 'toner', 'face', 'Glycolic Acid 7% Toning Solution');
    const exf = await run(inci, 'exfoliant', 'face', 'Glycolic Acid 7% Toning Solution');
    check('нет выдуманного числового pH в вердикте', !/pH\s*(looks|выглядит)?[^.]*\d\.\d/i.test(heroText(exf.narrative)), heroText(exf.narrative).slice(0, 80));
    check('один INCI → один балл (toner == exfoliant)', toner.result.overallScore === exf.result.overallScore, `${toner.result.overallScore} vs ${exf.result.overallScore}`);
    check('гликоли/полисорбат не «рабочие активы»', !toner.narrative.actives.some((a) => /polysorbate|propanediol|pentylene/i.test(a.name) && a.badge === 'working'), JSON.stringify(toner.narrative.actives.map((a) => `${a.name}:${a.badge}`)));
  }

  // 2. Retinol 0.5% in Squalane — без gentle-бонуса и без «без красных флагов».
  console.log('\n2. Retinol 0.5% in Squalane');
  {
    const inci = 'Squalane, Caprylic/Capric Triglyceride, Retinol, Simmondsia Chinensis Seed Oil, Tocopherol, BHT';
    const { result, narrative } = await run(inci, 'retinol', 'face', 'Retinol 0.5% in Squalane');
    check('BHT не рабочий актив', !narrative.actives.some((a) => /bht/i.test(a.name) && a.badge === 'working'), JSON.stringify(narrative.actives.map((a) => `${a.name}:${a.badge}`)));
    check('масляная база не считается рабочими активами', !narrative.actives.some((a) => /squalane|caprylic\/capric triglyceride/i.test(a.name) && a.badge === 'working'), JSON.stringify(narrative.actives.map((a) => `${a.name}:${a.badge}`)));
    check('нет «без красных флагов»', !attentionText(narrative).includes('без красных флагов'), attentionText(narrative).slice(0, 80));
    check('балл не завышен мягкостью (≤ 8)', result.overallScore <= 8, `score=${result.overallScore}`);
  }

  // 3. Chemical SPF50 — не 10/10, монотонность, UVB в безопасности.
  console.log('\n3. Chemical SPF50 (старые фильтры + Alcohol Denat.)');
  {
    const inci =
      'Aqua, Homosalate, Octisalate, Avobenzone, Octocrylene, Alcohol Denat., Glycerin, Dimethicone, Phenoxyethanol';
    const { result, narrative } = await run(inci, 'spf', 'face', 'Chemical SPF50');
    check('не 10/10 за старые фильтры со спиртом', result.overallScore < 10, `score=${result.overallScore}`);
    check('нет «фильтры современные и стабильные»', !heroText(narrative).includes('современные и стабильные'), narrative.headline);
    check('нет неподтверждённого обещания фотостабильности', !/stable in the sun|стабильн.{0,30}солнц/i.test(narrativeText(narrative)), narrativeText(narrative).slice(0, 95));
    const uvPart = result.scoreParts?.find((p) => p.id === 'uv');
    check('UV-бонус начислен (фильтры распознаны)', (uvPart?.points ?? 0) > 0, `uv=${uvPart?.points ?? 0}`);
  }

  // 4. Mineral SPF — не-нано ZnO, UV-бонус > 0.
  console.log('\n4. Mineral SPF (моно-ZnO)');
  {
    const inci =
      'Aqua, Zinc Oxide, Caprylic/Capric Triglyceride, Coco-Caprylate, Glycerin, Triethoxycaprylylsilane, Phenoxyethanol';
    const { result } = await run(inci, 'spf', 'face', 'Mineral SPF');
    const zinc = result.ingredients.find((i) => /zinc oxide/i.test(i.name));
    check('Zinc Oxide не подменён на (nano)', !!zinc && !/nano/i.test(zinc.name), zinc?.name ?? 'нет');
    const uvPart = result.scoreParts?.find((p) => p.id === 'uv');
    check('моно-ZnO получает UV-бонус', (uvPart?.points ?? 0) > 0, `uv=${uvPart?.points ?? 0}`);
  }

  // 5. Silicone primer — не «восстанавливающий» и не выше детской умывалки.
  console.log('\n5. Silicone primer');
  let primerScore = 0;
  {
    const inci = 'Cyclopentasiloxane, Dimethicone, Dimethicone Crosspolymer, Silica, Tocopheryl Acetate';
    const { result, narrative } = await run(inci, 'cream');
    primerScore = result.overallScore;
    check('силиконы не «рабочие активы»', !narrative.actives.some((a) => /methicone|siloxane/i.test(a.name) && a.badge === 'working'), JSON.stringify(narrative.actives.map((a) => `${a.name}:${a.badge}`)));
    check('нет обещания результата за 2–3 недели', !/2[–-]3 недели|2[–-]3 weeks/i.test(narrativeText(narrative)), narrative.headline);
  }

  // 6. SLS-шампунь — без «без красных флагов», один балл на тип.
  console.log('\n6. SLS/SLES/MCI/MI шампунь');
  {
    const inci =
      'Aqua, Sodium Laureth Sulfate, Sodium Lauryl Sulfate, Cocamidopropyl Betaine, Sodium Chloride, Parfum, Citric Acid, Methylchloroisothiazolinone, Methylisothiazolinone';
    const shampoo = await run(inci, 'shampoo', 'hair');
    const cleanser = await run(inci, 'cleanser');
    check('нет «без красных флагов»', !attentionText(shampoo.narrative).includes('без красных флагов'), attentionText(shampoo.narrative).slice(0, 80));
    check('есть предупреждающие карточки', shampoo.narrative.attention.some((a) => a.kind === 'warning'), `${shampoo.narrative.attention.length} карточек`);
    check('один INCI → один балл (shampoo == cleanser)', shampoo.result.overallScore === cleanser.result.overallScore, `${shampoo.result.overallScore} vs ${cleanser.result.overallScore}`);
  }

  // 7. Детское мягкое средство — не ниже силиконового праймера.
  console.log('\n7. Детское мягкое средство');
  {
    const inci =
      'Aqua, Coco-Glucoside, Glycerin, Glyceryl Oleate, Panthenol, Citric Acid, Sodium Benzoate';
    const { result } = await run(inci, 'cleanser', 'face', 'Baby Gentle Wash');
    check('балл ≥ силиконового праймера (без blanket ×0.82)', result.overallScore >= primerScore, `baby=${result.overallScore} primer=${primerScore}`);
  }

  // 8. Маркетинговая пустышка — активы после отдушки не «6 рабочих».
  console.log('\n8. Маркетинговая пустышка');
  {
    const inci =
      'Aqua, Glycerin, Paraffinum Liquidum, Cetearyl Alcohol, Dimethicone, Phenoxyethanol, Parfum, Niacinamide, Retinol, Hyaluronic Acid, Palmitoyl Tripeptide-1, Ascorbic Acid';
    const { result, narrative } = await run(inci, 'cream');
    const working = narrative.actives.filter((a) => a.badge === 'working').length;
    check('не «6 активов в рабочих дозах»', working <= 3, `working=${working}`);
    check('нет ложных pH-конфликтов внутри банки', !(result.phConflicts ?? []).some((c) => /niacinamide|hyaluronic|ceramide/i.test(`${c.ingredient1} ${c.ingredient2}`)), JSON.stringify((result.phConflicts ?? []).map((c) => `${c.ingredient1}+${c.ingredient2}`)));
    const proConflicts = getProAnalysis(result).synergiesConflicts.filter((item) => {
      if (item.type !== 'conflict') return false;
      const pair = item.ingredients.join(' ').toLowerCase();
      return (
        (pair.includes('niacinamide') && /acid|ascorbic|glycolic|lactic|salicylic/.test(pair)) ||
        (pair.includes('hyaluronic acid') && /ascorbic|glycolic|lactic|salicylic/.test(pair)) ||
        (pair.includes('ceramide') && /ascorbic|glycolic|lactic|salicylic/.test(pair))
      );
    });
    check(
      'PRO не выдумывает pH-конфликт в одном флаконе',
      proConflicts.length === 0,
      JSON.stringify(proConflicts.map((item) => item.ingredients.join('+'))),
    );
  }

  // 9. Крем с Annex II — стоп-сигнал, не похвала.
  console.log('\n9. Крем с запрещёнными Annex II');
  {
    const inci =
      'Aqua, Glycerin, Atranol, Butylphenyl Methylpropional, Zinc Pyrithione, Cetearyl Alcohol, Phenoxyethanol';
    const { result, narrative } = await run(inci, 'cream');
    check('балл ≤ 2 (красный бенд)', result.overallScore <= 2, `score=${result.overallScore}`);
    check('hero называет запрет, не хвалит', heroText(narrative).includes('запрещ') && !heroText(narrative).includes('хорошая формула'), narrative.headline);
    check('бейдж prohibited в списке', result.ingredients.some((i) => i.prohibited === true), `${result.prohibited?.length ?? 0} запрещённых`);
    check('Atranol явно отмечен как запрещённый', (result.prohibited ?? []).some((name) => /atranol/i.test(name)), (result.prohibited ?? []).join(', '));
    check('пояснение балла не говорит «найдено 0 проблем»', /annex ii|запрещ/i.test(result.scoreExplanation) && !/найдено 0 проблем/i.test(result.scoreExplanation), result.scoreExplanation);
  }

  // 10. Мусор/опечатки — отказ от балла.
  console.log('\n10. Мусор/опечатки');
  {
    const inci = 'Aqua, Glycerinn, Niacinamid, XYZ-123, Unknownium Extract, SuperMagicPeptide-999';
    const { result, narrative } = await run(inci, 'serum');
    check('балл скрыт (scoreWithheld)', result.scoreWithheld === true, `rate=${result.recognitionRate}`);
    check('пояснение прямо говорит, что балл скрыт', /скрыт|withheld/i.test(result.scoreExplanation), result.scoreExplanation);
    check('hero объясняет причину', narrative.headline.toLowerCase().includes('мало распознанных'), narrative.headline);
    check('неизвестные не «без риска»', !attentionText(narrative).includes('риска в них нет'), attentionText(narrative).slice(0, 80));
  }

  // 11. Русский INCI — распознавание, не похвала нераспознанному.
  console.log('\n11. Русский INCI');
  {
    const inci = 'Вода, глицерин, ниацинамид, гиалуроновая кислота, пантенол, феноксиэтанол, отдушка';
    const { result, narrative } = await run(inci, 'serum');
    const resolved = result.ingredients.filter((i) => i.rating !== 'unknown').length;
    check('распознано ≥ 5 из 7', resolved >= 5, `${resolved}/7`);
    check('нет похвалы «хорошая формула»', !heroText(narrative).includes('хорошая формула'), narrative.headline);
  }

  console.log(`\n${failures === 0 ? '✅ Stage 3 probe: ALL PASS' : `❌ провалено проверок: ${failures}`}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('PROBE CRASH:', err);
  process.exit(1);
});
