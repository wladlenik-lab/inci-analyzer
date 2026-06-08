import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// ⚠️ DEPRECATED — historical artifact. Real tier-1 data lives in Supabase (551+ entries).
// This file contains only 30 entries and is NOT the source of truth for production.
// Do not use for production seeding. Use bulk-import-ingredients.ts instead.
const supabase = createClient(
  process.env.VITE_SUPABASE_URL || '',
  process.env.SUPABASE_SERVICE_KEY || '',
  { auth: { persistSession: false } }
);

// 50 ключевых Tier 1 face-ингредиентов с полными dermatological filters
const FACE_TIER1 = [
  // Активы
  { name: 'Niacinamide', cat: 'active', rate: 'good', ps: true, com: 0, func: ['brightening','barrier_repair','sebum_control','anti_inflammatory'], fit: {oily:1,dry:1,sensitive:1,acne:1}, min: 2, max: 10, conc: '2-10%', desc: 'Vitamin B3 — универсальный актив для всех типов кожи', notes: 'Оптимальная концентрация 2-5%', alias: ['Nicotinamide','Vitamin B3'] },
  { name: 'Retinol', cat: 'active', rate: 'warning', ps: false, com: 0, func: ['anti_aging','cell_renewal','acne_treatment','collagen_boost'], fit: {oily:1,dry:0,sensitive:-1,acne:1}, min: 0.1, max: 1, conc: '0.3-1%', desc: 'Золотой стандарт антивозрастного ухода', notes: 'Начинайте с 0.1%, используйте ночью, SPF обязателен', conf: ['benzoyl peroxide','aha','bha'], sync: ['niacinamide','hyaluronic acid'], alias: ['Vitamin A'] },
  { name: 'Tretinoin', cat: 'active', rate: 'bad', ps: false, com: 0, func: ['acne_treatment','anti_aging','cell_renewal'], fit: {oily:1,dry:-1,sensitive:-1,acne:1}, min: 0.025, max: 0.1, conc: '0.025-0.1%', desc: 'Рецептурная ретиноиевая кислота — самый мощный ретиноид', notes: 'Только по рецепту, запрещён при беременности', conf: ['benzoyl peroxide','aha','bha'], alias: ['Retinoic Acid'] },
  { name: 'Adapalene', cat: 'active', rate: 'warning', ps: false, com: 0, func: ['acne_treatment','cell_renewal'], fit: {oily:1,dry:-1,sensitive:-1,acne:1}, min: 0.1, max: 0.3, conc: '0.1-0.3%', desc: 'Синтетический ретиноид третьего поколения', notes: 'Более стабилен к свету чем третиноин', alias: ['Differin'] },
  
  // Витамин C
  { name: 'Ascorbic Acid', cat: 'active', rate: 'good', ps: true, com: 0, func: ['brightening','antioxidant','collagen_boost','sun_protection'], fit: {oily:1,dry:1,sensitive:-1,acne:1}, min: 8, max: 20, conc: '10-20%', desc: 'L-Ascorbic Acid — чистая форма витамина C', notes: 'Нестабилен, окисляется. Лучше работает при pH < 3.5', conf: ['copper peptide'], sync: ['vitamin e','ferulic acid'], alias: ['L-Ascorbic Acid','Vitamin C'] },
  { name: 'Sodium Ascorbyl Phosphate', cat: 'active', rate: 'good', ps: true, com: 0, func: ['brightening','antioxidant','acne_treatment'], fit: {oily:1,dry:1,sensitive:1,acne:1}, min: 1, max: 5, conc: '2-5%', desc: 'Стабильная водорастворимая форма витамина C', notes: 'Менее раздражающая чем L-AA, подходит для чувствительной кожи', alias: ['SAP'] },
  { name: 'Ascorbyl Tetraisopalmitate', cat: 'active', rate: 'good', ps: true, com: 0, func: ['brightening','antioxidant'], fit: {oily:0,dry:1,sensitive:1,acne:0}, min: 1, max: 3, conc: '1-3%', desc: 'Маслорастворимая форма витамина C', notes: 'Проникает глубже, не раздражает, идеален для сухой кожи', alias: ['VC-IP'] },
  
  // Кислоты
  { name: 'Salicylic Acid', cat: 'active', rate: 'good', ps: false, com: 0, func: ['exfoliation','pore_cleansing','acne_treatment','anti_inflammatory'], fit: {oily:1,dry:-1,sensitive:-1,acne:1}, min: 0.5, max: 2, conc: '0.5-2%', desc: 'BHA — жирорастворимый эксфолиант, проникает в поры', notes: 'Идеален для жирной и проблемной кожи. Запрещён при беременности в высоких концентрациях', alias: ['BHA','Beta Hydroxy Acid'] },
  { name: 'Glycolic Acid', cat: 'active', rate: 'warning', ps: true, com: 0, func: ['exfoliation','cell_renewal','brightening','collagen_boost'], fit: {oily:1,dry:0,sensitive:-1,acne:0}, min: 4, max: 10, conc: '5-10%', desc: 'AHA из сахарного тростника — малый молекулярный вес', notes: 'Мощный эксфолиант, может раздражать. Требуется SPF', alias: ['AHA'] },
  { name: 'Lactic Acid', cat: 'active', rate: 'good', ps: true, com: 0, func: ['exfoliation','hydration','brightening','ph_balance'], fit: {oily:0,dry:1,sensitive:0,acne:0}, min: 3, max: 10, conc: '5-10%', desc: 'AHA из молочных продуктов — более мягкая чем гликолевая', notes: 'Увлажняет и эксфолиирует. Подходит для сухой кожи', alias: ['Milk Acid','AHA'] },
  { name: 'Azelaic Acid', cat: 'active', rate: 'good', ps: true, com: 0, func: ['brightening','anti_inflammatory','acne_treatment','rosacea_treatment'], fit: {oily:1,dry:1,sensitive:1,acne:1}, min: 10, max: 20, conc: '10-20%', desc: 'Дикарбоновая кислота — осветляет пост-акне, лечит розацеа', notes: 'Безопасна во время беременности. Может щипать', alias: ['Azelaic'] },
  { name: 'Mandelic Acid', cat: 'active', rate: 'good', ps: true, com: 0, func: ['exfoliation','brightening','anti_aging'], fit: {oily:1,dry:0,sensitive:1,acne:0}, min: 5, max: 15, conc: '5-10%', desc: 'AHA с миндального ореха — крупная молекула, не раздражает', notes: 'Идеальна для чувствительной кожи и пигментации', alias: ['Amygdalic Acid'] },
  
  // Антибактериальные
  { name: 'Benzoyl Peroxide', cat: 'active', rate: 'warning', ps: false, com: 0, func: ['acne_treatment','antimicrobial','pore_cleansing'], fit: {oily:1,dry:-1,sensitive:-1,acne:1}, min: 2.5, max: 10, conc: '2.5-5%', desc: 'Мощный антибактериальный агент для лечения акне', notes: 'Может сушить и раздражать. Отбеливает ткани', conf: ['tretinoin','adapalene'], alias: ['BPO'] },
  { name: 'Clindamycin', cat: 'active', rate: 'good', ps: true, com: 0, func: ['acne_treatment','antimicrobial','anti_inflammatory'], fit: {oily:1,dry:0,sensitive:0,acne:1}, min: 1, max: 1, conc: '1%', desc: 'Рецептурный антибиотик для наружного применения против акне', notes: 'Не более 3-4 месяцев для избежания резистентности', alias: ['Cleocin T'] },
  
  // Увлажнение
  { name: 'Hyaluronic Acid', cat: 'humectant', rate: 'good', ps: true, com: 0, func: ['hydration','plumping','barrier_support'], fit: {oily:1,dry:1,sensitive:1,acne:1}, min: 0.1, max: 2, conc: '0.1-2%', desc: 'Природный увлажнитель, удерживает в 1000 раз больше веса в воде', notes: 'Универсальный ингредиент. Наносить на влажную кожу', alias: ['HA','Sodium Hyaluronate'] },
  { name: 'Ceramide', cat: 'emollient', rate: 'good', ps: true, com: 0, func: ['barrier_repair','hydration','skin_protection'], fit: {oily:0,dry:1,sensitive:1,acne:0}, min: 1, max: 5, conc: '1-5%', desc: 'Липиды, составляющие 50% кожного барьера', notes: 'Эссенциальны для сухой и чувствительной кожи', alias: ['Ceramides'] },
  { name: 'Squalane', cat: 'emollient', rate: 'good', ps: true, com: 0, func: ['hydration','emollient','barrier_support','antioxidant'], fit: {oily:0,dry:1,sensitive:1,acne:0}, min: 1, max: 100, conc: '1-10%', desc: 'Стабильная форма сквалена — натуральный компонент кожного сала', notes: 'Лёгкий, не забивает поры. Подходит для всех типов кожи', alias: ['Olive Squalane'] },
  { name: 'Glycerin', cat: 'humectant', rate: 'good', ps: true, com: 0, func: ['hydration','humectant','barrier_support'], fit: {oily:1,dry:1,sensitive:1,acne:1}, min: 2, max: 20, conc: '2-10%', desc: 'Классический увлажнитель, притягивает влагу из воздуха', notes: 'Золотой стандарт увлажнения. Работает с окклюзивами', alias: ['Glycerol'] },
  
  // Антиоксиданты
  { name: 'Tocopherol', cat: 'antioxidant', rate: 'good', ps: true, com: 2, func: ['antioxidant','skin_protection','moisturizing'], fit: {oily:0,dry:1,sensitive:0,acne:0}, min: 0.5, max: 2, conc: '0.5-2%', desc: 'Vitamin E — мощный липидорастворимый антиоксидант', notes: 'Смягчает. Высокие концентрации могут аллергизировать', sync: ['ascorbic acid'], alias: ['Vitamin E'] },
  { name: 'Ferulic Acid', cat: 'antioxidant', rate: 'good', ps: true, com: 0, func: ['antioxidant','sun_protection','stabilizer'], fit: {oily:1,dry:1,sensitive:1,acne:0}, min: 0.5, max: 1, conc: '0.5-1%', desc: 'Стабилизирует витамины C и E, усиливает SPF', notes: 'Увеличивает фотозащиту в 8 раз', sync: ['ascorbic acid','tocopherol'], alias: ['Ferulate'] },
  { name: 'Green Tea Extract', cat: 'antioxidant', rate: 'good', ps: true, com: 0, func: ['antioxidant','anti_inflammatory','sebum_control','sun_protection'], fit: {oily:1,dry:0,sensitive:1,acne:1}, min: 2, max: 10, conc: '2-5%', desc: 'Экстракт зелёного чая, богатый EGCG', notes: 'Снижает выработку себума. Отличен для жирной кожи', alias: ['Camellia Sinensis','EGCG'] },
  { name: 'Resveratrol', cat: 'antioxidant', rate: 'good', ps: true, com: 0, func: ['antioxidant','anti_aging','anti_inflammatory','brightening'], fit: {oily:1,dry:1,sensitive:1,acne:0}, min: 0.5, max: 2, conc: '0.5-1%', desc: 'Полифенол из винограда — мощный антиоксидант', notes: 'Нестабилен к свету. Ищите микроинкапсулированную форму', alias: ['Trans-Resveratrol'] },
  
  // Пептиды
  { name: 'Matrixyl', cat: 'peptide', rate: 'good', ps: true, com: 0, func: ['anti_aging','collagen_boost','wrinkle_reduction'], fit: {oily:1,dry:1,sensitive:0,acne:0}, min: 2, max: 10, conc: '2-8%', desc: 'Пальмитоил пентапептид-4 — стимулирует синтез коллагена', notes: 'Одно из лучших доказательств для антивозрастного ухода', alias: ['Palmitoyl Pentapeptide-4'] },
  { name: 'Argireline', cat: 'peptide', rate: 'good', ps: true, com: 0, func: ['anti_aging','wrinkle_reduction','botox_alternative'], fit: {oily:1,dry:1,sensitive:1,acne:0}, min: 5, max: 20, conc: '5-10%', desc: 'Ацетил гексапептид-8 — «топический ботокс»', notes: 'Уменьшает глубину мимических морщин', alias: ['Acetyl Hexapeptide-8'] },
  { name: 'Copper Peptide', cat: 'peptide', rate: 'good', ps: true, com: 0, func: ['anti_aging','healing','collagen_boost','skin_repair'], fit: {oily:0,dry:1,sensitive:1,acne:0}, min: 0.5, max: 2, conc: '0.5-2%', desc: 'GHK-Cu — ускоряет заживление и омоложение', notes: 'Не совместим с чистой формой витамина C', conf: ['ascorbic acid'], alias: ['GHK-Cu'] },
  
  // Успокаивающие
  { name: 'Centella Asiatica', cat: 'soothing', rate: 'good', ps: true, com: 0, func: ['healing','anti_inflammatory','collagen_boost','circulation'], fit: {oily:1,dry:1,sensitive:1,acne:1}, min: 2, max: 10, conc: '2-5%', desc: 'Готу кола — стимулирует заживление, снимает воспаление', notes: 'Идеальна для чувствительной и проблемной кожи', alias: ['Cica','Tiger Grass'] },
  { name: 'Aloe Vera', cat: 'soothing', rate: 'good', ps: true, com: 0, func: ['soothing','hydration','healing','anti_inflammatory'], fit: {oily:1,dry:1,sensitive:1,acne:1}, min: 10, max: 100, conc: '10-40%', desc: 'Гель алоэ — природный успокаивающий и увлажняющий агент', notes: 'Успокаивает солнечные ожоги и раздражение', alias: ['Aloe Barbadensis'] },
  { name: 'Allantoin', cat: 'soothing', rate: 'good', ps: true, com: 0, func: ['soothing','healing','keratolytic'], fit: {oily:0,dry:1,sensitive:1,acne:0}, min: 0.5, max: 2, conc: '0.5-2%', desc: 'Успокаивает, ускоряет регенерацию, смягчает кожу', notes: 'Безопасен, не раздражает. Подходит для всех типов', alias: ['Comfrey Root'] },
  { name: 'Bisabolol', cat: 'soothing', rate: 'good', ps: true, com: 0, func: ['soothing','anti_inflammatory','brightening'], fit: {oily:0,dry:1,sensitive:1,acne:0}, min: 0.1, max: 1, conc: '0.1-0.5%', desc: 'Активный компонент ромашки — мощный противовоспалительный', notes: 'Осветляет пигментацию. Усиливает проникновение других активов', alias: ['Alpha-Bisabolol'] },
  
  // Прочие важные
  { name: 'Zinc PCA', cat: 'active', rate: 'good', ps: true, com: 0, func: ['sebum_control','hydration','anti_inflammatory','antimicrobial'], fit: {oily:1,dry:0,sensitive:0,acne:1}, min: 1, max: 5, conc: '1-3%', desc: 'Цинковая соль PCA — натуральный компонент NMF', notes: 'Отлично сочетается с ниацинамидом', sync: ['niacinamide'], alias: ['Zinc Pyrrolidone Carboxylic Acid'] },
  { name: 'Beta Glucan', cat: 'soothing', rate: 'good', ps: true, com: 0, func: ['soothing','barrier_repair','antioxidant'], fit: {oily:0,dry:1,sensitive:1,acne:0}, min: 1, max: 5, conc: '1-3%', desc: 'Полисахарид из дрожжей или овса — иммуномодулятор', notes: 'Успокаивает и восстанавливает. Альтернатива гиалуроновой кислоте', alias: ['Oat Beta Glucan'] },
  { name: 'Urea', cat: 'humectant', rate: 'good', ps: true, com: 0, func: ['hydration','exfoliation','barrier_repair'], fit: {oily:0,dry:1,sensitive:0,acne:0}, min: 5, max: 10, conc: '5-10%', desc: 'Компонент NMF — увлажняет и смягчает', notes: '10% увлажняет, >10% эксфолиирует. Подходит для сухой кожи', alias: ['Carbamide'] },
  { name: 'Panthenol', cat: 'humectant', rate: 'good', ps: true, com: 0, func: ['hydration','barrier_repair','soothing','healing'], fit: {oily:0,dry:1,sensitive:1,acne:0}, min: 1, max: 5, conc: '1-5%', desc: 'Провитамин B5 — увлажняет и восстанавливает барьер', notes: 'Превращается в пантотеновую кислоту в коже. Универсальный', alias: ['Pro-Vitamin B5'] },
];

async function seedFaceIngredients() {
  console.log(`Seeding ${FACE_TIER1.length} Tier 1 face ingredients...`);
  
  let successCount = 0;
  
  for (const ing of FACE_TIER1) {
    try {
      const { error } = await supabase.from('ingredients').upsert({
        name: ing.name,
        category: ing.cat,
        rating: ing.rate,
        pregnancy_safe: ing.ps,
        comedogenic: ing.com,
        functions: ing.func,
        skin_type_fit: ing.fit,
        min_effective_pct: ing.min,
        max_safe_pct: ing.max,
        typical_concentration: ing.conc,
        description: ing.desc,
        notes: ing.notes || '',
        conflicts: ing.conf || [],
        synergies: ing.sync || [],
        aliases: ing.alias || [],
        tier: 1,
        verified: true,
        source: 'tier1_face_curated',
        // Face ingredients don't have hair functions by default
        hair_functions: [],
        scalp_irritant: false,
        sulfate_free: true,
        fungal_scalp_safe: true
      }, { onConflict: 'name' });
      
      if (error) {
        console.error(`❌ ${ing.name}: ${error.message}`);
      } else {
        successCount++;
        console.log(`✅ ${ing.name}`);
      }
    } catch (e: any) {
      console.error(`❌ ${ing.name}: ${e.message}`);
    }
  }
  
  console.log(`\n🎉 Successfully seeded ${successCount}/${FACE_TIER1.length} Tier 1 face ingredients`);
}

seedFaceIngredients();
