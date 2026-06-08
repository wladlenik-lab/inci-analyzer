import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
// Use SERVICE_KEY for database management scripts to bypass RLS
const supabaseKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Please provide VITE_SUPABASE_URL and either SUPABASE_SERVICE_KEY or VITE_SUPABASE_ANON_KEY in .env");
  process.exit(1);
}

if (!process.env.SUPABASE_SERVICE_KEY) {
  console.warn("⚠️ Using ANON_KEY. This might fail if RLS is enabled. Consider using SUPABASE_SERVICE_KEY.");
}

const supabase = createClient(supabaseUrl, supabaseKey);

// 1. Tier 1 (Golden fund of actives)
const TIER_1_SEED = [
  {
    name: "Retinol",
    aliases: ["Vitamin A", "Retinolum"],
    rating: "good",
    category: "active",
    description: "Золотой стандарт антивозрастного ухода. Стимулирует выработку коллагена и ускоряет обновление клеток.",
    functions: ["anti_aging", "anti_acne"],
    pregnancy_safe: false,
    comedogenic: 0,
    conflicts: ["AHA/BHA Acids", "Benzoyl Peroxide"],
    synergies: ["Peptides", "Ceramides", "Hyaluronic Acid"],
    typical_concentration: "0.1% - 1%",
    notes: "Фоточувствителен, использовать только вечером. Обязателен SPF утром.",
    tier: 1,
    verified: true
  },
  {
    name: "Niacinamide",
    aliases: ["Vitamin B3", "Nicotinamide"],
    rating: "good",
    category: "active",
    description: "Универсальный солдат. Восстанавливает барьер, осветляет пигментацию, регулирует себум.",
    functions: ["barrier_repair", "brightening", "soothing"],
    pregnancy_safe: true,
    comedogenic: 0,
    conflicts: ["Pure L-Ascorbic Acid"],
    synergies: ["Hyaluronic Acid", "Retinol", "Ceramides"],
    typical_concentration: "2% - 10%",
    notes: "Отлично переносится большинством типов кожи.",
    tier: 1,
    verified: true
  },
  {
    name: "Salicylic Acid",
    aliases: ["BHA", "Beta Hydroxy Acid"],
    rating: "good",
    category: "active",
    description: "BHA-кислота. Растворяет жир, проникает в поры, борется с черными точками и акне.",
    functions: ["exfoliant", "anti_acne"],
    pregnancy_safe: false,
    comedogenic: 0,
    conflicts: ["Retinol", "Other Acids"],
    synergies: ["Hyaluronic Acid", "Centella Asiatica"],
    typical_concentration: "0.5% - 2%",
    notes: "Может сушить кожу. Обязательно увлажнение.",
    tier: 1,
    verified: true
  },
  {
    name: "Hyaluronic Acid",
    aliases: ["Sodium Hyaluronate", "Hyaluronan"],
    rating: "good",
    category: "humectant",
    description: "Мощный увлажнитель, удерживает влагу в коже. Делает кожу более гладкой и упругой.",
    functions: ["hydration", "soothing"],
    pregnancy_safe: true,
    comedogenic: 0,
    synergies: ["Vitamin C", "Niacinamide", "Retinol"],
    typical_concentration: "0.1% - 2%",
    tier: 1,
    verified: true
  },
  {
    name: "Ceramide NP",
    aliases: ["Ceramide 3"],
    rating: "good",
    category: "active",
    description: "Липид, идентичный кожному. Восстанавливает защитный барьер и удерживает влагу.",
    functions: ["barrier_repair", "hydration"],
    pregnancy_safe: true,
    comedogenic: 0,
    synergies: ["Cholesterol", "Fatty Acids", "Retinol"],
    tier: 1,
    verified: true
  },
  {
    name: "Ascorbic Acid",
    aliases: ["Vitamin C", "L-Ascorbic Acid"],
    rating: "good",
    category: "antioxidant",
    description: "Чистый витамин С. Мощный антиоксидант, осветляет кожу и стимулирует коллаген.",
    functions: ["antioxidant", "brightening", "anti_aging"],
    pregnancy_safe: true,
    comedogenic: 0,
    conflicts: ["Niacinamide (pure)", "Retinol", "Copper Peptides"],
    typical_concentration: "5% - 20%",
    tier: 1,
    verified: true
  },
  {
    name: "Sodium Laureth Sulfate",
    aliases: ["SLES"],
    rating: "warning",
    category: "surfactant",
    description: "Эффективный ПАВ для очищения. Может быть раздражающим для чувствительной кожи или кожи головы.",
    functions: ["cleansing", "foaming"],
    pregnancy_safe: true,
    comedogenic: 0,
    tier: 1,
    verified: true
  },
  {
    name: "Dimethicone",
    aliases: ["Polydimethylsiloxane"],
    rating: "good",
    category: "silicone",
    description: "Популярный силикон. Создает защитную пленку, смягчает кожу и придает блеск волосам.",
    functions: ["emollient", "film_forming", "hair_conditioning"],
    pregnancy_safe: true,
    comedogenic: 1,
    tier: 1,
    verified: true
  }
];

async function seedTier1() {
  console.log(`Seeding ${TIER_1_SEED.length} Tier 1 ingredients...`);
  
  for (const item of TIER_1_SEED) {
    const { error: insertError } = await supabase
      .from('ingredients')
      .upsert(item, { onConflict: 'name' });

    if (insertError) {
      console.error(`Failed to insert ${item.name}:`, insertError.message);
      continue;
    }

    console.log(`✅ Seeded ${item.name}`);
  }
  console.log("Done seeding Tier 1!");
}

seedTier1();
