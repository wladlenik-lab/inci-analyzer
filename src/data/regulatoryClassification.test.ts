import { describe, it, expect } from 'vitest';
import {
  classifyIngredientRegulatoryTier,
  isEcoRestricted,
  isHardHealthBanned,
  isRegionalEuBanned,
} from './regulatoryClassification';

describe('regulatoryClassification (4-Tier Regulatory Risk Model)', () => {
  it('classifies Cyclomethicone, D5, and D6 as eco_restricted with 0 dermal score cap', () => {
    const cyclo = classifyIngredientRegulatoryTier({
      name: 'CYCLOMETHICONE',
      prohibitedFlag: false,
    });
    expect(cyclo?.tier).toBe('eco_restricted');
    expect(cyclo?.scoreCap).toBeNull();
    expect(cyclo?.pregnancyOverride).toBe('caution');
    expect(cyclo?.triggersSensitiveSkin).toBe(false);
    expect(cyclo?.aerosolWarning).toBe(true);
    expect(isEcoRestricted(null, 'Cyclomethicone')).toBe(true);
    expect(isHardHealthBanned(null, 'Cyclomethicone')).toBe(false);

    for (const sil of ['Cyclopentasiloxane', 'Cyclohexasiloxane']) {
      const cls = classifyIngredientRegulatoryTier({ name: sil });
      expect(cls?.tier, sil).toBe('eco_restricted');
      expect(cls?.scoreCap, sil).toBeNull();
      expect(cls?.pregnancyOverride, sil).toBe('safe');
      expect(cls?.aerosolWarning, sil).toBe(true);
      expect(isEcoRestricted(null, sil), sil).toBe(true);
    }
  });

  it('classifies curated EU-only / legacy / OTC substances as regional_eu_ban', () => {
    const cases: Array<{
      name: string;
      pregnancy: 'safe' | 'caution' | 'unsafe';
      sensitive: boolean;
      hairHeroCap?: number;
    }> = [
      { name: 'Butylphenyl Methylpropional', pregnancy: 'unsafe', sensitive: true },
      { name: 'Hydroxyisohexyl 3-Cyclohexene Carboxaldehyde', pregnancy: 'safe', sensitive: true },
      { name: '4-Methylbenzylidene Camphor', pregnancy: 'caution', sensitive: false },
      { name: 'Pentasodium Pentetate', pregnancy: 'unsafe', sensitive: false },
      { name: 'Pentetic Acid', pregnancy: 'unsafe', sensitive: false },
      { name: 'Phytonadione', pregnancy: 'safe', sensitive: true },
      { name: 'Cholecalciferol', pregnancy: 'safe', sensitive: false },
      { name: 'Zinc Pyrithione', pregnancy: 'unsafe', sensitive: false, hairHeroCap: 75 },
      { name: 'Ketoconazole', pregnancy: 'unsafe', sensitive: false, hairHeroCap: 75 },
    ];

    for (const c of cases) {
      const cls = classifyIngredientRegulatoryTier({ name: c.name, prohibitedFlag: true });
      expect(cls?.tier, c.name).toBe('regional_eu_ban');
      expect(cls?.scoreCap, c.name).toBe(60);
      expect(cls?.pregnancyOverride, c.name).toBe(c.pregnancy);
      expect(cls?.triggersSensitiveSkin, c.name).toBe(c.sensitive);
      expect(cls?.hairHeroCap, c.name).toBe(c.hairHeroCap);
      expect(isRegionalEuBanned({ name: c.name, prohibitedFlag: true }), c.name).toBe(true);
      expect(isHardHealthBanned({ name: c.name, prohibitedFlag: true }), c.name).toBe(false);
    }
  });

  it('classifies genuine health/toxicology Annex II bans (including pure D4 & Hydroquinone) as banned_health', () => {
    for (const name of ['Mercury', 'Benzene', 'Cyclotetrasiloxane', 'Sodium Borate']) {
      const cls = classifyIngredientRegulatoryTier({ name, prohibitedFlag: true });
      expect(cls?.tier, name).toBe('banned_health');
      expect(cls?.scoreCap, name).toBe(20);
      expect(cls?.pregnancyOverride, name).toBe('unsafe');
      expect(isHardHealthBanned({ name, prohibitedFlag: true }), name).toBe(true);
    }

    // Hydroquinone: Annex II + professional nail Annex III exception -> banned_health for consumers.
    const hq = classifyIngredientRegulatoryTier({
      name: 'Hydroquinone',
      regulatoryRestrictions: [
        { annex: 'II', productTypes: '', conditions: '' },
        { annex: 'III', productTypes: 'Artificial nail systems', conditions: 'Professional use' },
      ],
    });
    expect(hq?.tier).toBe('banned_health');
    expect(hq?.scoreCap).toBe(20);
    expect(isHardHealthBanned(null, 'Benzene')).toBe(true);
  });

  it('classifies Annex III/V/VI restricted legal ingredients as concentration_restricted', () => {
    const sal = classifyIngredientRegulatoryTier({
      name: 'Salicylic Acid',
      regulatoryRestrictions: [{ annex: 'III', productTypes: 'Rinse-off', conditions: '' }],
    });
    expect(sal?.tier).toBe('concentration_restricted');
    expect(sal?.scoreCap).toBeNull();
  });

  it('returns null for clean unrestricted ingredients including purged false positives', () => {
    for (const name of ['Niacinamide', 'Acetic Acid', 'Melia Azadirachta Leaf Extract']) {
      expect(classifyIngredientRegulatoryTier({ name }), name).toBeNull();
      expect(isHardHealthBanned({ name }), name).toBe(false);
    }
  });
});
