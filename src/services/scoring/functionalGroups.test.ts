import { describe, expect, it } from 'vitest';
import type { Ingredient } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  detectCleansingSystem,
  detectEmollientOrBarrierSystem,
  detectExfoliantSystem,
  detectHairConditioningSystem,
  detectHydratingOrSoothingOrActives,
  detectLipidOilSystem,
  detectRetinoidSystem,
  detectSpotActives,
  detectStylingSystem,
  detectUvSystem,
} from './functionalGroups';

function makeIngredients(names: string[], concentrations?: Record<number, string>): Ingredient[] {
  return names.map((name, index) => ({
    name,
    rating: 'good',
    functions: [],
    concentration: concentrations?.[index] ?? '',
    isMarketing: false,
    position: index,
  }));
}

function makeMisclassifiedSurfactantDb(names: string[]): Map<string, IngredientDBEntry> {
  const map = new Map<string, IngredientDBEntry>();
  for (const name of names) {
    map.set(name.toLowerCase(), {
      name,
      aliases: [],
      category: 'surfactant',
      rating: 'good',
      pregnancySafe: true,
      comedogenic: 0,
      functions: ['surfactant'],
      conflicts: [],
      synergies: [],
    } as unknown as IngredientDBEntry);
  }
  return map;
}

describe('functionalGroups — detectCleansingSystem', () => {
  it('excludes CosIng surfactant false positives (beeswax, cera alba, lanolin, bentonite, acrylates crosspolymer, O/W cream emulsifiers)', () => {
    const names = [
      'Aqua',
      'Beeswax',
      'Cera Alba',
      'Lanolin',
      'Bentonite',
      'Acrylates/C10-30 Alkyl Acrylate Crosspolymer',
      'Glyceryl Stearate',
      'Cetearyl Olivate',
      'Sorbitan Olivate',
      'PEG-100 Stearate',
      'Carbomer',
      'Xanthan Gum',
      'Cetearyl Alcohol',
      'Polysorbate 20',
    ];
    const db = makeMisclassifiedSurfactantDb(names);
    const res = detectCleansingSystem(makeIngredients(names), db);

    expect(res.hasCleansingSurfactants).toBe(false);
    expect(res.hasCleansingSystem).toBe(false);
    expect(res.isHarshWashOffDominant).toBe(false);
    expect(res.harshSulfates).toEqual([]);
    expect(res.mildSyndets).toEqual([]);
    expect(res.micellarOrOilEmulsifiers).toEqual([]);
  });

  it('detects harsh sulfates and marks isHarshWashOffDominant when in top 5', () => {
    const res = detectCleansingSystem(
      makeIngredients([
        'Aqua',
        'Sodium Laureth Sulfate',
        'Cocamidopropyl Betaine',
        'Glycerin',
        'Sodium Chloride',
      ]),
    );
    expect(res.harshSulfates).toEqual(['Sodium Laureth Sulfate']);
    expect(res.mildSyndets).toEqual(['Cocamidopropyl Betaine']);
    expect(res.hasCleansingSurfactants).toBe(true);
    expect(res.hasHarshSulfatesInTop5).toBe(true);
    expect(res.isHarshWashOffDominant).toBe(true);
  });

  it('detects mild syndets, alkaline soaps, micellar waters, and hydrophilic cleansing oils', () => {
    const syndet = detectCleansingSystem(
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Cocamidopropyl Hydroxysultaine',
        'Sodium Lauroyl Lactylate',
      ]),
    );
    expect(syndet.hasCleansingSurfactants).toBe(true);
    expect(syndet.mildSyndets.length).toBe(2);
    expect(syndet.hasHarshSulfatesInTop5).toBe(false);

    const soap = detectCleansingSystem(
      makeIngredients(['Aqua', 'Myristic Acid', 'Glycerin', 'Potassium Hydroxide', 'Lauric Acid']),
    );
    expect(soap.alkalineSoaps.length).toBeGreaterThan(0);
    expect(soap.isHarshWashOffDominant).toBe(true);

    const micellar = detectCleansingSystem(
      makeIngredients([
        'Aqua',
        'PEG-6 Caprylic/Capric Glycerides',
        'Glycerin',
        'Cucumis Sativus Extract',
      ]),
    );
    expect(micellar.micellarOrOilEmulsifiers).toEqual(['PEG-6 Caprylic/Capric Glycerides']);
    expect(micellar.isHarshWashOffDominant).toBe(false);

    const oilCleanser = detectCleansingSystem(
      makeIngredients([
        'Helianthus Annuus Seed Oil',
        'Caprylic/Capric Triglyceride',
        'Polysorbate 80',
        'Tocopherol',
      ]),
    );
    expect(oilCleanser.micellarOrOilEmulsifiers).toEqual(['Polysorbate 80']);
    expect(oilCleanser.hasCleansingSurfactants).toBe(true);
  });

  it('detects hydrophilic cleansing oils, gel-to-milk, and gentle milky cleansers without false positives on creams', () => {
    const shiseidoOil = detectCleansingSystem(
      makeIngredients(['PEG-8 Glyceryl Isostearate', 'Cetyl Ethylhexanoate', 'Isododecane']),
    );
    expect(shiseidoOil.hasCleansingSystem).toBe(true);
    expect(shiseidoOil.isHarshWashOffDominant).toBe(false);

    const sorbethOil = detectCleansingSystem(
      makeIngredients([
        'Carthamus Tinctorius Seed Oil',
        'C9-12 Alkane',
        'Sorbeth-30 Tetraisostearate',
      ]),
    );
    expect(sorbethOil.hasCleansingSystem).toBe(true);

    const gelToMilk = detectCleansingSystem(
      makeIngredients(['Caprylic/Capric Triglyceride', 'Glycerin', 'Water', 'Sucrose Laurate']),
    );
    expect(gelToMilk.hasCleansingSystem).toBe(true);

    const milkyCleanser = detectCleansingSystem(
      makeIngredients([
        'Water',
        'Cetearyl Alcohol',
        'Polyglyceryl-10 Laurate',
        'Ethylhexylglycerin',
      ]),
    );
    expect(milkyCleanser.hasCleansingSystem).toBe(true);
    expect(milkyCleanser.isHarshWashOffDominant).toBe(false);

    const enzymeGel = detectCleansingSystem(
      makeIngredients(['Aqua', 'Glycerin', 'PPG-2 Hydroxyethyl Cocamide', 'Carbomer']),
    );
    expect(enzymeGel.hasCleansingSystem).toBe(true);

    const plainCreamWithTailSucrose = detectCleansingSystem(
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Cetearyl Alcohol',
        'Glyceryl Stearate',
        'Caprylic/Capric Triglyceride',
        'Butyrospermum Parkii Butter',
        'Sucrose Laurate',
        'Tocopherol',
      ]),
    );
    expect(plainCreamWithTailSucrose.hasCleansingSystem).toBe(false);
  });
});

describe('functionalGroups — detectUvSystem', () => {
  it('recognizes all newly added modern EU Annex VI Gen-3 UV filters and Padimate O INCI alias', () => {
    const res = detectUvSystem(
      makeIngredients([
        'Aqua',
        'Tris-Biphenyl Triazine',
        'Methoxypropylamino Cyclohexenylidene Ethoxyethylcyanoacetate',
        'Phenylene Bis-Diphenyltriazine',
        'Bis-(Diethylaminohydroxybenzoyl Benzoyl) Piperazine',
        'Disodium Phenyl Dibenzimidazole Tetrasulfonate',
        'Ethylhexyl Dimethyl PABA',
      ]),
    );

    const ids = res.allFilters.map((f) => f.id);
    expect(ids).toContain('tris_biphenyl_triazine');
    expect(ids).toContain('methoxypropylamino_cyclohexenylidene');
    expect(ids).toContain('phenylene_bis_diphenyltriazine');
    expect(ids).toContain('haa299');
    expect(ids).toContain('disodium_phenyl_dibenzimidazole_tetrasulfonate');
    expect(ids).toContain('padimate_o');
    expect(res.hasBroadSpectrum).toBe(true);
    expect(res.hasPrimaryPositionFilter).toBe(true);
  });

  it('flags lone trace Titanium Dioxide or Benzophenone-4 past 65% of >=10-ingredient INCI', () => {
    const traceTiO2 = detectUvSystem(
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Cetearyl Alcohol',
        'Caprylic/Capric Triglyceride',
        'Butyrospermum Parkii Butter',
        'Niacinamide',
        'Panthenol',
        'Carbomer',
        'Phenoxyethanol',
        'Parfum',
        'Titanium Dioxide',
      ]),
    );
    expect(traceTiO2.allFilters.length).toBe(1);
    expect(traceTiO2.hasPrimaryPositionFilter).toBe(false);

    const traceBp4 = detectUvSystem(
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Butylene Glycol',
        'Niacinamide',
        'Panthenol',
        'Allantoin',
        'Carbomer',
        'Phenoxyethanol',
        'Disodium EDTA',
        'Benzophenone-4',
      ]),
    );
    expect(traceBp4.allFilters.length).toBe(1);
    expect(traceBp4.hasPrimaryPositionFilter).toBe(false);
  });

  it('detects unstable avobenzone vs stabilized avobenzone', () => {
    const unstable = detectUvSystem(
      makeIngredients(['Aqua', 'Butyl Methoxydibenzoylmethane', 'Ethylhexyl Salicylate']),
    );
    expect(unstable.hasUnstableAvobenzone).toBe(true);

    const stabilized = detectUvSystem(
      makeIngredients([
        'Aqua',
        'Butyl Methoxydibenzoylmethane',
        'Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine',
      ]),
    );
    expect(stabilized.hasUnstableAvobenzone).toBe(false);
    expect(stabilized.stabilizersFound).toContain('Tinosorb S');
  });
});

describe('functionalGroups — detectRetinoidSystem', () => {
  it('distinguishes true retinoids, tail retinyl esters, and bakuchiol', () => {
    const trueRet = detectRetinoidSystem(
      makeIngredients(['Aqua', 'Glycerin', 'Retinol', 'Ceramide NP']),
    );
    expect(trueRet.trueRetinoids).toEqual(['Retinol']);
    expect(trueRet.gentleEstersOnly).toBe(false);

    const tailEster = detectRetinoidSystem(
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Caprylic/Capric Triglyceride',
        'Cetearyl Alcohol',
        'Niacinamide',
        'Panthenol',
        'Phenoxyethanol',
        'Tocopherol',
        'Retinyl Palmitate',
      ]),
    );
    expect(tailEster.trueRetinoids).toEqual([]);
    expect(tailEster.retinoidEsters).toEqual(['Retinyl Palmitate']);
    expect(tailEster.gentleEstersOnly).toBe(true);

    const bakuchiolOnly = detectRetinoidSystem(makeIngredients(['Aqua', 'Squalane', 'Bakuchiol']));
    expect(bakuchiolOnly.allRetinoids).toEqual([]);
    expect(bakuchiolOnly.hasBakuchiol).toBe(true);
  });
});

describe('functionalGroups — detectExfoliantSystem', () => {
  it('treats tail Citric Acid as buffer-only, but top-40% or >=1% Citric Acid as active AHA', () => {
    const bufferOnly = detectExfoliantSystem(
      makeIngredients([
        'Aqua',
        'Glycerin',
        'Niacinamide',
        'Panthenol',
        'Phenoxyethanol',
        'Citric Acid',
      ]),
    );
    expect(bufferOnly.citricAcidBufferOnly).toBe(true);
    expect(bufferOnly.hasAnyExfoliant).toBe(false);

    const topCitric = detectExfoliantSystem(
      makeIngredients(['Aqua', 'Citric Acid', 'Glycerin', 'Panthenol', 'Phenoxyethanol']),
    );
    expect(topCitric.citricAcidBufferOnly).toBe(false);
    expect(topCitric.aha).toEqual(['Citric Acid']);

    const declaredCitric = detectExfoliantSystem(
      makeIngredients(
        ['Aqua', 'Glycerin', 'Niacinamide', 'Panthenol', 'Phenoxyethanol', 'Citric Acid'],
        { 5: '5%' },
      ),
    );
    expect(declaredCitric.citricAcidBufferOnly).toBe(false);
    expect(declaredCitric.aha).toEqual(['Citric Acid']);
  });

  it('detects AHA, BHA, PHA, enzymes, and physical scrubs', () => {
    const res = detectExfoliantSystem(
      makeIngredients([
        'Aqua',
        'Glycolic Acid',
        'Salicylic Acid',
        'Gluconolactone',
        'Papain',
        'Charcoal Powder',
      ]),
    );
    expect(res.aha).toEqual(['Glycolic Acid']);
    expect(res.bha).toEqual(['Salicylic Acid']);
    expect(res.pha).toEqual(['Gluconolactone']);
    expect(res.enzymes).toEqual(['Papain']);
    expect(res.physicalScrubs).toEqual(['Charcoal Powder']);
    expect(res.hasChemicalExfoliant).toBe(true);
    expect(res.hasPhysicalScrub).toBe(true);
  });
});

describe('functionalGroups — lipids, emollients, hair conditioning, styling, spot, hydrating', () => {
  it('detects oil-based top 5 vs watery serums', () => {
    const oil = detectLipidOilSystem(
      makeIngredients(['Squalane', 'Rosa Canina Seed Oil', 'Tocopherol']),
    );
    expect(oil.isOilBasedTop5).toBe(true);

    const siliconeHairOil = detectLipidOilSystem(
      makeIngredients(['Cyclopentasiloxane', 'Dimethicone', 'Argania Spinosa Kernel Oil']),
    );
    expect(siliconeHairOil.isOilBasedTop5).toBe(true);

    const watery = detectLipidOilSystem(
      makeIngredients(['Aqua', 'Glycerin', 'Niacinamide', 'Melaleuca Alternifolia Leaf Oil']),
    );
    expect(watery.isOilBasedTop5).toBe(false);
    expect(watery.carrierOils).toEqual([]);
  });

  it('excludes pure water + glycerin + alcohol from emollients/barrier lipids', () => {
    const astringent = detectEmollientOrBarrierSystem(
      makeIngredients(['Aqua', 'Alcohol Denat', 'Glycerin', 'Phenoxyethanol']),
    );
    expect(astringent.hasEmollientOrBarrier).toBe(false);

    const cream = detectEmollientOrBarrierSystem(
      makeIngredients(['Aqua', 'Glycerin', 'Cetearyl Alcohol', 'Ceramide NP', 'Squalane']),
    );
    expect(cream.hasEmollientOrBarrier).toBe(true);
    expect(cream.barrierLipids).toContain('Ceramide NP');
  });

  it('detects hair conditioning, styling, spot actives, and hydrating/actives', () => {
    const cond = detectHairConditioningSystem(
      makeIngredients(['Aqua', 'Cetearyl Alcohol', 'Behentrimonium Chloride', 'Dimethicone']),
    );
    expect(cond.hasConditioningCore).toBe(true);
    expect(cond.cationics).toEqual(['Behentrimonium Chloride']);

    const styling = detectStylingSystem(makeIngredients(['Water', 'PVP', 'Sea Salt', 'Kaolin']));
    expect(styling.hasStylingAgents).toBe(true);
    expect(styling.holdPolymers).toEqual(['PVP']);
    expect(styling.textureSalts).toEqual(['Sea Salt']);
    expect(styling.waxesAndClays).toEqual(['Kaolin']);

    const spot = detectSpotActives(
      makeIngredients(['Aqua', 'Salicylic Acid', 'Zinc PCA', 'Panthenol']),
    );
    expect(spot.hasSpotActives).toBe(true);
    const panthenolOnly = detectSpotActives(makeIngredients(['Aqua', 'Glycerin', 'Panthenol']));
    expect(panthenolOnly.hasSpotActives).toBe(false);

    const empty = detectHydratingOrSoothingOrActives(
      makeIngredients(['Aqua', 'Phenoxyethanol', 'Parfum', 'Disodium EDTA']),
    );
    expect(empty.hasAnyFunctionalBenefit).toBe(false);
  });
});
