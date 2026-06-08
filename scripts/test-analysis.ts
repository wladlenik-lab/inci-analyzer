import { analyzeProductWithRouter } from '../src/services/ProductAnalyzerRouter';
import { UserProfile, Subcategory } from '../src/types';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const mockProfile: UserProfile = {
  id: 'test-user',
  skinType: 'oily',
  sensitivity: 'high',
  concerns: ['acne', 'pore_care'],
  hairType: 'straight',
  scalpType: 'normal',
  subscriptionTier: 'free',
  onboardingCompleted: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'light',
  notificationsEnabled: true
} as any;

const products = [
  {
    name: "The Ordinary Niacinamide 10% + Zinc 1%",
    type: { id: 'serum', title: 'Serum', type: 'face' } as Subcategory,
    composition: "Aqua (Water), Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin."
  },
  {
    name: "CeraVe Hydrating Cleanser",
    type: { id: 'cleanser', title: 'Cleanser', type: 'face' } as Subcategory,
    composition: "Aqua / Water / Eau, Glycerin, Cetearyl Alcohol, Peg-40 Stearate, Stearyl Alcohol, Potassium Phosphate, Ceramide Np, Ceramide Ap, Ceramide Eop, Carbomer, Glyceryl Stearate, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Disodium Edta, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin."
  },
  {
    name: "Simple Test (Water + Niacinamide)",
    type: { id: 'serum', title: 'Serum', type: 'face' } as Subcategory,
    composition: "Water, Niacinamide"
  },
  {
    name: "La Roche-Posay Anthelios SPF 50+",
    type: { id: 'spf', title: 'SPF', type: 'face' } as Subcategory,
    composition: "Aqua, Diisopropyl Sebacate, Alcohol Denat., Ethylhexyl Salicylate, Ethylhexyl Triazone, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Diisopropyl Adipate, Glycerin, Niacinamide, Drometrizole Trisiloxane, Aluminum Starch Octenylsuccinate, Butyl Methoxydibenzoylmethane."
  },
  {
    name: "Shea Moisture Raw Shea Butter Restorative Conditioner",
    type: { id: 'conditioner', title: 'Conditioner', type: 'hair' } as Subcategory,
    composition: "Water, Stearyl Alcohol, Cetyl Alcohol, Butyrospermum Parkii (Shea) Butter, Cocos Nucifera (Coconut) Oil, Panthenol, Behentrimonium Chloride, Argania Spinosa Kernel Oil, Glycerin (Vegetable), Adansonia Digitata Seed Oil."
  }
];

async function runTests() {
  console.log("🚀 Starting Real Product Analysis Tests...\n");

  for (const p of products) {
    console.log(`=== Testing: ${p.name} ===`);
    try {
      const result = await analyzeProductWithRouter({
        rawComposition: p.composition,
        productType: p.type,
        profile: mockProfile
      });

      if (!result) {
        console.log("❌ No result returned from analyzer");
        continue;
      }

      const report = result.structuredReport;
      const profile = result.productProfile;

      if (!report) {
        console.log("❌ No structuredReport generated (possibly DB timeout or no matches)");
        console.log("Ingredients count:", result.ingredients.length);
        console.log("Matched in DB:", result.ingredients.filter(i => i.rating !== 'unknown').length);
        if (result.ingredients.length > 0) {
            console.log("First 5 ingredients:", result.ingredients.slice(0, 5).map(i => `${i.name} (${i.rating})`).join(", "));
        }
        continue;
      }

      console.log(`Verdict: ${report.flash_verdict}`);
      console.log(`Findings:`);
      report.findings.forEach(f => console.log(`  ${f.icon} ${f.name}: ${f.note}`));
      
      console.log(`Skin Match:`);
      report.skin_match.forEach(m => console.log(`  ${m.type}: ${m.verdict} (${m.reason})`));

      if (profile && profile.actions && profile.actions.length > 0) {
        console.log(`Actions:`);
        profile.actions.forEach(a => console.log(`  - ${a.labelRu}: Strength ${a.strength}`));
      }

      if (profile && profile.flags) {
        profile.flags.forEach(f => {
            if (f.tone === 'warning') console.log(`⚠️ Flag: ${f.labelRu}`);
            else console.log(`💡 Flag: ${f.labelRu}`);
        });
      }

      console.log("\n-----------------------------------\n");
    } catch (e) {
      console.error(`Error analyzing ${p.name}:`, e);
    }
  }
}

runTests().catch(console.error);
