import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY || '';

if (!supabaseUrl || !supabaseServiceKey) {
  console.error("Missing Supabase credentials!");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { persistSession: false }
});

// Группы ключевых слов для автоматического определения категорий волос
const KEYWORDS = {
  sulfates: ['sulfate', 'сульфат', 'sulfoacetate', 'sulfosuccinate'],
  mild_surfactants: ['betaine', 'glucoside', 'isethionate', 'taurate', 'sarcosinate', 'amphoacetate', 'sultaine'],
  cationic: ['trimonium', 'dimonium', 'quaternium', 'polyquaternium', 'amine', 'chloride', 'methosulfate', 'bromide'],
  silicones: ['dimethicone', 'siloxane', 'silicone', 'methicone', 'dimethiconol', 'copolyol'],
  proteins: ['protein', 'keratin', 'collagen', 'silk', 'elastin', 'wheat', 'amino acid', 'quinoa', 'soy', 'rice', 'oat'],
  oils: ['oil', 'butter', 'seed oil', 'kernel oil', 'masla', 'масло'],
  actives: ['caffeine', 'biotin', 'niacinamide', 'panthenol', 'tocopherol', 'allantoin', 'zinc', 'salicylic acid', 'extract', 'экстракт'],
  antidandruff: ['pyrithione', 'ketoconazole', 'selenium', 'climbazole', 'olamine', 'coal tar', 'sulfur']
};

interface RawScrapedEntry {
  name: string;
  category?: string;
  functions?: string[];
  description?: string;
  rating?: string;
}

async function start() {
  const scrapedPath = path.resolve(process.cwd(), 'data/ingredients-scraped.json');
  if (!fs.existsSync(scrapedPath)) {
    console.error(`Scraped file not found at: ${scrapedPath}`);
    return;
  }

  console.log("Reading raw scraped ingredients...");
  const rawData = fs.readFileSync(scrapedPath, 'utf8');
  let rawIngredients: RawScrapedEntry[] = [];
  
  try {
    rawIngredients = JSON.parse(rawData);
  } catch (e) {
    console.error("Failed to parse scraped JSON!");
    return;
  }

  console.log(`Loaded ${rawIngredients.length} raw ingredients. Filtering hair-specific...`);

  const filtered = rawIngredients.filter(ing => {
    const name = ing.name.toLowerCase();
    return Object.values(KEYWORDS).some(list => list.some(kw => name.includes(cleanKw(kw))));
  });

  console.log(`Found ${filtered.length} candidate ingredients matching hair keywords.`);

  // Ограничиваемся 500 качественными ингредиентами
  const subset = filtered.slice(0, 500);
  console.log(`Selected ${subset.length} ingredients to enrich and seed.`);

  let insertedCount = 0;

  for (const ing of subset) {
    const name = ing.name;
    const cleanNameLower = name.toLowerCase();

    // Автоматическое обогащение на основе дерматологических правил
    let rating = 'good';
    let category = 'other';
    let hair_functions: string[] = [];
    let scalp_irritant = false;
    let hair_porosity_fit = { low: 0, medium: 0, high: 0 };
    let hair_type_fit = { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 };
    let scalp_type_fit = { dry: 0, oily: 0, sensitive: 0, dandruff: 0 };
    let sulfate_free = true;
    let water_soluble = true;
    let film_forming = false;
    let dht_blocker = false;
    let protein_sensitive = false;
    let fungal_scalp_safe = true;

    // 1. СУЛЬФАТЫ
    if (KEYWORDS.sulfates.some(kw => cleanNameLower.includes(kw))) {
      category = 'surfactant';
      rating = cleanNameLower.includes('lauryl') ? 'bad' : 'warning';
      sulfate_free = false;
      scalp_irritant = true;
      hair_functions = ['cleansing', 'clarifying'];
      hair_porosity_fit = { low: -1, medium: 0, high: 1 };
      hair_type_fit = { fine: 0, medium: 1, thick: 1, curly: -1, color_treated: -1, damaged: -1 };
      scalp_type_fit = { dry: -1, oily: 1, sensitive: -1, dandruff: 0 };
    }
    // 2. МЯГКИЕ ПАВ
    else if (KEYWORDS.mild_surfactants.some(kw => cleanNameLower.includes(kw))) {
      category = 'surfactant';
      rating = 'good';
      hair_functions = ['cleansing', 'mild_surfactant'];
      hair_porosity_fit = { low: 1, medium: 1, high: 1 };
      hair_type_fit = { fine: 1, medium: 1, thick: 1, curly: 1, color_treated: 1, damaged: 1 };
      scalp_type_fit = { dry: 1, oily: 1, sensitive: 1, dandruff: 1 };
    }
    // 3. КАТИОННЫЕ ВЕЩЕСТВА (Conditioning)
    else if (KEYWORDS.cationic.some(kw => cleanNameLower.includes(kw))) {
      category = 'conditioner';
      rating = 'good';
      water_soluble = cleanNameLower.includes('polyquaternium') || cleanNameLower.includes('chloride');
      film_forming = true;
      hair_functions = ['conditioning', 'detangling', 'frizz_control'];
      hair_porosity_fit = { low: 0, medium: 1, high: 1 };
      hair_type_fit = { fine: 1, medium: 1, thick: 1, curly: 1, color_treated: 1, damaged: 1 };
      scalp_type_fit = { dry: 0, oily: 0, sensitive: 0, dandruff: 0 };
    }
    // 4. СИЛИКОНЫ
    else if (KEYWORDS.silicones.some(kw => cleanNameLower.includes(kw))) {
      category = 'silicone';
      rating = cleanNameLower.includes('peg') ? 'good' : 'warning';
      water_soluble = cleanNameLower.includes('peg') || cleanNameLower.includes('copolyol');
      film_forming = true;
      hair_functions = ['smoothing', 'shine', 'heat_protection'];
      hair_porosity_fit = { low: -1, medium: 1, high: 1 };
      hair_type_fit = { fine: -1, medium: 1, thick: 1, curly: -1, color_treated: 1, damaged: 1 };
      scalp_type_fit = { dry: 0, oily: -1, sensitive: 0, dandruff: 0 };
    }
    // 5. ПРОТЕИНЫ
    else if (KEYWORDS.proteins.some(kw => cleanNameLower.includes(kw))) {
      category = 'active';
      rating = 'good';
      protein_sensitive = true;
      hair_functions = ['protein_treatment', 'strengthening', 'porosity_filler'];
      hair_porosity_fit = { low: -1, medium: 1, high: 1 };
      hair_type_fit = { fine: 1, medium: 1, thick: 0, curly: 1, color_treated: 1, damaged: 1 };
    }
    // 6. МАСЛА (Oils)
    else if (KEYWORDS.oils.some(kw => cleanNameLower.includes(kw))) {
      category = 'emollient';
      rating = 'good';
      water_soluble = false;
      film_forming = true;
      hair_functions = ['sealing', 'moisturizing', 'shine'];
      hair_porosity_fit = { low: -1, medium: 1, high: 1 };
      hair_type_fit = { fine: -1, medium: 1, thick: 1, curly: 1, color_treated: 1, damaged: 1 };
      scalp_type_fit = { dry: 1, oily: -1, sensitive: 0, dandruff: -1 };
      fungal_scalp_safe = false; // Масла обычно кормят грибок
    }
    // 7. АНТИГРИБКОВЫЕ / ПРОТИВ ПЕРХОТИ
    else if (KEYWORDS.antidandruff.some(kw => cleanNameLower.includes(kw))) {
      category = 'active';
      rating = 'good';
      hair_functions = ['anti_dandruff', 'scalp_soothing'];
      scalp_type_fit = { dry: 0, oily: 1, sensitive: 1, dandruff: 1 };
    }

    // Сохраняем в Supabase
    try {
      const { error } = await supabase
        .from('ingredients')
        .upsert({
          name: name,
          rating: rating as any,
          category: category,
          description: ing.description || `${name} — профессиональный компонент для ухода.`,
          functions: ing.functions || [category],
          typical_concentration: '0.5-2%',
          
          // Hair fields
          hair_functions,
          scalp_irritant,
          hair_porosity_fit,
          hair_type_fit,
          scalp_type_fit,
          sulfate_free,
          water_soluble,
          film_forming,
          dht_blocker,
          protein_sensitive,
          fungal_scalp_safe,
          
          tier: 1,
          verified: true,
          source: 'scraped_enriched_hair'
        }, {
          onConflict: 'name'
        });

      if (error) {
        console.error(`Failed to seed ${name}:`, error.message);
      } else {
        insertedCount++;
        if (insertedCount % 50 === 0) {
          console.log(`Enriched and seeded ${insertedCount} hair ingredients...`);
        }
      }
    } catch (e: any) {
      console.error(`Exception seeding ${name}:`, e.message || e);
    }
  }

  console.log(`SUCCESS: Enriched and seeded ${insertedCount} professional hair ingredients!`);
}

function cleanKw(kw: string): string {
  return kw.toLowerCase().trim();
}

start();
