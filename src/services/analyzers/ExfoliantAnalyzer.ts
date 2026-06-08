/**
 * Exfoliant Analyzer — специфичный анализатор для кислотных и энзимных эксфолиантов
 * 
 * Проверяет:
 * 1. Тип эксфолианта (AHA/BHA/PHA/энзимы/механика)
 * 2. Концентрацию и pH-совместимость
 * 3. Комбинации кислот (синергия/конфликты)
 * 4. Охлаждающие/успокаивающие агенты
 * 5. Фотосенсибилизацию
 * 6. Совместимость с ретинолом и другими активами
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { 
  ExfoliantProfile, 
  RedFlag, 
  DetailedProductAnalysis,
  ProductDimension 
} from "../../types/productAnalysis";

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

// AHA кислоты
const AHA_ACIDS = [
  { name: 'glycolic acid', type: 'AHA', strength: 'strong', minPh: 3.5, maxPh: 4.0, idealConc: '5-10%' },
  { name: 'lactic acid', type: 'AHA', strength: 'medium', minPh: 3.5, maxPh: 4.0, idealConc: '5-10%' },
  { name: 'mandelic acid', type: 'AHA', strength: 'gentle', minPh: 3.5, maxPh: 4.5, idealConc: '10-15%' },
  { name: 'tartaric acid', type: 'AHA', strength: 'gentle', minPh: 3.5, maxPh: 4.5, idealConc: '3-5%' },
  { name: 'malic acid', type: 'AHA', strength: 'gentle', minPh: 3.5, maxPh: 4.5, idealConc: '2-5%' },
  { name: 'citric acid', type: 'AHA', strength: 'gentle', minPh: 3.0, maxPh: 4.0, idealConc: '2-8%' },
];

// BHA кислоты
const BHA_ACIDS = [
  { name: 'salicylic acid', type: 'BHA', strength: 'medium', minPh: 3.0, maxPh: 4.0, idealConc: '0.5-2%', bannedIn: ['EU for leave-on >0.5%'] },
  { name: 'betaine salicylate', type: 'BHA', strength: 'gentle', minPh: 3.5, maxPh: 4.5, idealConc: '1-5%' },
];

// PHA кислоты
const PHA_ACIDS = [
  { name: 'gluconolactone', type: 'PHA', strength: 'very_gentle', minPh: 3.5, maxPh: 4.5, idealConc: '5-15%' },
  { name: 'lactobionic acid', type: 'PHA', strength: 'very_gentle', minPh: 3.5, maxPh: 4.5, idealConc: '5-15%' },
];

// Энзимы
const ENZYMES = [
  { name: 'bromelain', source: 'pineapple', strength: 'gentle' },
  { name: 'papain', source: 'papaya', strength: 'gentle' },
  { name: 'subtilisin', source: 'bacterial', strength: 'medium' },
  { name: 'actinidin', source: 'kiwi', strength: 'gentle' },
];

// Механические эксфолианты
const PHYSICAL_SCRUBS = [
  'microbeads', 'sugar', 'salt', 'jojoba beads', 'apricot kernel', 'walnut shell',
  'pumice', 'bamboo powder', 'rice powder', 'oatmeal'
];

// pH буферы и индикаторы
const PH_ADJUSTERS = [
  { name: 'sodium hydroxide', raises: true },
  { name: 'triethanolamine', raises: true },
  { name: 'tromethamine', raises: true },
  { name: 'arginine', raises: true },
  { name: 'citric acid', raises: false },
  { name: 'lactic acid', raises: false },
];

// Успокаивающие агенты (must-have для кислот)
const SOOTHING_AGENTS = [
  'allantoin', 'bisabolol', 'panthenol', 'centella asiatica', 'madecassoside',
  'asiaticoside', 'aloe vera', 'aloe barbadensis', 'beta-glucan', 'oat extract',
  'avena sativa', 'green tea', 'camellia sinensis'
];

// Увлажняющие добавки
const HYDRATION_BOOSTERS = [
  'hyaluronic acid', 'glycerin', 'sorbitol', 'sodium pca', 'urea'
];

// Конфликтующие ингредиенты
const CONFLICTING_ACTIVES = [
  { name: 'retinol', reason: 'Photosensitization stack - alternate nights' },
  { name: 'retinal', reason: 'Photosensitization stack - alternate nights' },
  { name: 'tretinoin', reason: 'Over-exfoliation risk - alternate nights' },
  { name: 'adapalene', reason: 'Over-exfoliation risk - alternate nights' },
  { name: 'benzoyl peroxide', reason: 'Severe dryness - separate routines' },
  { name: 'vitamin c', reason: 'pH conflict - use AM/PM split' },
  { name: 'l-ascorbic acid', reason: 'pH conflict - use AM/PM split' },
];

// Фотосенсибилизаторы
const PHOTOSENSITIZERS = [
  'citrus', 'lemon', 'lime', 'grapefruit', 'bergamot', 'angelica'
];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface ExfoliantAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  claimedPh?: number; // Если производитель указал pH
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeExfoliant(input: ExfoliantAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, productName, claimedPh } = input;

  // 1. Классификация типа эксфолианта
  const exfoliantType = classifyExfoliantType(ingredients);
  
  // 2. Анализ кислот
  const acidAnalysis = analyzeAcids(ingredients);
  
  // 3. Оценка pH
  const phAnalysis = analyzePH(ingredients, claimedPh, acidAnalysis);
  
  // 4. Проверка успокаивающих компонентов
  const soothingAnalysis = analyzeSoothingAgents(ingredients);
  
  // 5. Проверка увлажнения
  const hydrationAnalysis = analyzeHydration(ingredients);
  
  // 6. Конфликты с другими активами
  const conflicts = analyzeConflicts(ingredients);
  
  // 7. Проверка фотосенсибилизаторов
  const photosensCheck = checkPhotosensitizers(ingredients);
  
  // 8. Оценка концентрации
  const concentrationScore = estimateConcentration(ingredients, acidAnalysis);

  // 9. Red flags
  const redFlags = collectExfoliantRedFlags(
    exfoliantType,
    acidAnalysis,
    phAnalysis,
    conflicts,
    photosensCheck,
    ingredients
  );

  // 10. Измерения (dimensions)
  const dimensions: ProductDimension[] = [
    {
      id: "exfoliant_strength",
      name: "Сила эксфолиации",
      score: calculateStrengthScore(acidAnalysis, exfoliantType),
      maxScore: 100,
      description: getStrengthDescription(acidAnalysis, exfoliantType),
      impact: acidAnalysis.totalAcidConc === 'high' ? "negative" : "positive",
    },
    {
      id: "ph_optimization",
      name: "pH оптимизация",
      score: phAnalysis.score,
      maxScore: 100,
      description: phAnalysis.summary,
      impact: phAnalysis.isOptimal ? "positive" : "negative",
    },
    {
      id: "safety_profile",
      name: "Профиль безопасности",
      score: calculateSafetyScore(soothingAnalysis, hydrationAnalysis, conflicts),
      maxScore: 100,
      description: getSafetySummary(soothingAnalysis, hydrationAnalysis, conflicts),
      impact: conflicts.found.length > 0 ? "negative" : "positive",
    },
    {
      id: "gentleness",
      name: "Мягкость формулы",
      score: soothingAnalysis.score,
      maxScore: 100,
      description: `${soothingAgentsText(soothingAnalysis.found.length)} успокаивающих агентов`,
      impact: soothingAnalysis.score > 60 ? "positive" : "neutral",
    },
  ];

  // 11. Общий score
  const overallScore = Math.round(
    dimensions[0].score * 0.25 + // Сила
    dimensions[1].score * 0.30 +   // pH (критично!)
    dimensions[2].score * 0.25 + // Безопасность
    dimensions[3].score * 0.20    // Мягкость
  );

  // 12. Формируем профиль
  const typeSpecificProfile: ExfoliantProfile = {
    exfoliationType: {
      type: exfoliantType.primary.toLowerCase() as 'aha' | 'bha' | 'pha' | 'enzyme' | 'physical' | 'mixed',
      acidsFound: acidAnalysis.found.map(a => a.name),
      enzymesFound: [], // TODO: отслеживать энзимы отдельно
      physicalParticles: exfoliantType.isPhysical,
    },
    acidProfile: {
      acidsFound: acidAnalysis.found,
      totalConcentration: acidAnalysis.totalAcidConc,
      estimatedPh: phAnalysis.estimatedPh,
      phScore: phAnalysis.score,
      isOptimalPh: phAnalysis.isOptimal,
      ahaPercentage: acidAnalysis.ahaPercentage,
      bhaPercentage: acidAnalysis.bhaPercentage,
      phaPercentage: acidAnalysis.phaPercentage,
    },
    soothingBalance: {
      score: soothingAnalysis.score,
      soothingAgentsFound: soothingAnalysis.found,
      hasAntiInflammatory: soothingAnalysis.hasAntiInflammatory,
    },
    usageRecommendations: {
      maxFrequency: calculateMaxFrequency(acidAnalysis, profile),
      bestTime: photosensCheck.hasPhotosensitizers ? "PM only" : "AM or PM",
      requiresSunscreen: true, // Всегда для кислот
      waitTime: acidAnalysis.strongestAcid?.strength === 'strong' ? "20-30 min" : "10-15 min",
    },
  };

  // 13. Вердикт
  const verdict = generateExfoliantVerdict(exfoliantType, acidAnalysis, phAnalysis, soothingAnalysis);
  
  // 14. Рекомендации
  const nextSteps = generateExfoliantRecommendations(
    exfoliantType,
    acidAnalysis,
    phAnalysis,
    conflicts,
    profile
  );

  return {
    productType: "exfoliant",
    overallScore,
    dimensions,
    redFlags,
    typeSpecificProfile,
    verdict,
    nextSteps,
  };
}

// ═══════════════════════════════════════════════════════════════
//  АНАЛИЗАТОРЫ
// ═══════════════════════════════════════════════════════════════

function classifyExfoliantType(ingredients: Ingredient[]): {
  primary: 'AHA' | 'BHA' | 'PHA' | 'enzyme' | 'physical' | 'mixed' | 'unknown';
  secondary: string[];
  isPhysical: boolean;
  isChemical: boolean;
  isEnzyme: boolean;
} {
  const foundAha = [];
  const foundBha = [];
  const foundPha = [];
  const foundEnzymes = [];
  const foundPhysical = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    
    // AHA
    for (const acid of AHA_ACIDS) {
      if (name.includes(acid.name)) foundAha.push(acid.name);
    }
    
    // BHA
    for (const acid of BHA_ACIDS) {
      if (name.includes(acid.name)) foundBha.push(acid.name);
    }
    
    // PHA
    for (const acid of PHA_ACIDS) {
      if (name.includes(acid.name)) foundPha.push(acid.name);
    }
    
    // Enzymes
    for (const enzyme of ENZYMES) {
      if (name.includes(enzyme.name)) foundEnzymes.push(enzyme.name);
    }
    
    // Physical
    for (const physical of PHYSICAL_SCRUBS) {
      if (name.includes(physical)) foundPhysical.push(physical);
    }
  }
  
  const isChemical = foundAha.length > 0 || foundBha.length > 0 || foundPha.length > 0;
  const isEnzyme = foundEnzymes.length > 0;
  const isPhysical = foundPhysical.length > 0;
  
  // Определяем primary type
  type PrimaryType = 'AHA' | 'BHA' | 'PHA' | 'enzyme' | 'physical' | 'mixed' | 'unknown';
  let primary: PrimaryType = 'unknown';
  
  if (foundAha.length > 0 && foundBha.length > 0) {
    primary = 'mixed';
  } else if (foundBha.length > 0) {
    primary = 'BHA';
  } else if (foundAha.length > 0) {
    primary = 'AHA';
  } else if (foundPha.length > 0) {
    primary = 'PHA';
  } else if (foundEnzymes.length > 0) {
    primary = 'enzyme';
  } else if (foundPhysical.length > 0) {
    primary = 'physical';
  }
  
  const secondary = [...foundAha, ...foundBha, ...foundPha, ...foundEnzymes]
    .filter((v, i, a) => a.indexOf(v) === i);
  
  return {
    primary,
    secondary,
    isPhysical,
    isChemical,
    isEnzyme,
  };
}

function analyzeAcids(ingredients: Ingredient[]): {
  found: { name: string; type: string; strength: string; position: number }[];
  totalAcidConc: 'low' | 'medium' | 'high' | 'very_high';
  ahaPercentage: number;
  bhaPercentage: number;
  phaPercentage: number;
  strongestAcid: { name: string; strength: string } | null;
} {
  const found: { name: string; type: string; strength: string; position: number }[] = [];
  let ahaCount = 0, bhaCount = 0, phaCount = 0;
  let strongestAcid: { name: string; strength: string } | null = null;
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    
    // Check all acid types
    for (const acid of [...AHA_ACIDS, ...BHA_ACIDS, ...PHA_ACIDS]) {
      if (name.includes(acid.name)) {
        found.push({
          name: acid.name,
          type: acid.type,
          strength: acid.strength,
          position: ing.position,
        });
        
        if (acid.type === 'AHA') ahaCount++;
        if (acid.type === 'BHA') bhaCount++;
        if (acid.type === 'PHA') phaCount++;
        
        // Track strongest
        const strengthRank = { 'very_gentle': 1, 'gentle': 2, 'medium': 3, 'strong': 4 };
        if (!strongestAcid || strengthRank[acid.strength as keyof typeof strengthRank] > strengthRank[strongestAcid.strength as keyof typeof strengthRank]) {
          strongestAcid = { name: acid.name, strength: acid.strength };
        }
      }
    }
  }
  
  // Estimate concentration by position of strongest acid
  let totalAcidConc: 'low' | 'medium' | 'high' | 'very_high';
  if (found.length === 0) {
    totalAcidConc = 'low';
  } else {
    const strongestPos = Math.min(...found.map(a => a.position));
    if (strongestPos <= 3) totalAcidConc = 'very_high';
    else if (strongestPos <= 6) totalAcidConc = 'high';
    else if (strongestPos <= 10) totalAcidConc = 'medium';
    else totalAcidConc = 'low';
  }
  
  const total = ahaCount + bhaCount + phaCount;
  
  return {
    found,
    totalAcidConc,
    ahaPercentage: total > 0 ? (ahaCount / total) * 100 : 0,
    bhaPercentage: total > 0 ? (bhaCount / total) * 100 : 0,
    phaPercentage: total > 0 ? (phaCount / total) * 100 : 0,
    strongestAcid,
  };
}

function analyzePH(
  ingredients: Ingredient[],
  claimedPh: number | undefined,
  acidAnalysis: ReturnType<typeof analyzeAcids>
): {
  score: number;
  estimatedPh: number | null;
  isOptimal: boolean;
  summary: string;
} {
  // Если заявлен pH производителем — используем его
  if (claimedPh !== undefined) {
    const isOptimal = claimedPh >= 3.0 && claimedPh <= 4.0;
    const score = isOptimal ? 100 : claimedPh < 3.0 ? 60 : claimedPh > 5.0 ? 30 : 70;
    return {
      score,
      estimatedPh: claimedPh,
      isOptimal,
      summary: `Заявленный pH: ${claimedPh} — ${isOptimal ? 'оптимальный' : claimedPh < 3.0 ? 'слишком низкий (раздражение)' : 'высокий (снижена эффективность)'}`,
    };
  }
  
  // Оцениваем по ингредиентам
  const hasBuffers = ingredients.some(ing => 
    PH_ADJUSTERS.some(adj => ing.name.toLowerCase().includes(adj.name))
  );
  
  // Проверяем наличие кислот в высокой концентрации
  if (acidAnalysis.totalAcidConc === 'very_high') {
    return {
      score: 85,
      estimatedPh: 3.2,
      isOptimal: true,
      summary: "Высокая концентрация кислот — предполагаемый pH ~3.0-3.5 (оптимальный)",
    };
  } else if (acidAnalysis.totalAcidConc === 'high') {
    return {
      score: 90,
      estimatedPh: 3.5,
      isOptimal: true,
      summary: "Хорошая концентрация кислот — предполагаемый pH ~3.5-4.0 (оптимальный)",
    };
  } else if (acidAnalysis.totalAcidConc === 'medium') {
    return {
      score: 75,
      estimatedPh: 4.0,
      isOptimal: true,
      summary: "Средняя концентрация — предполагаемый pH ~4.0-4.5 (приемлемый)",
    };
  }
  
  return {
    score: 50,
    estimatedPh: null,
    isOptimal: false,
    summary: "Невозможно оценить pH без данных производителя или лабораторного теста",
  };
}

function analyzeSoothingAgents(ingredients: Ingredient[]): {
  score: number;
  found: string[];
  hasAntiInflammatory: boolean;
} {
  const found: string[] = [];
  const antiInflammatory = ['centella', 'bisabolol', 'allantoin', 'green tea'];
  let hasAntiInflammatory = false;
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const agent of SOOTHING_AGENTS) {
      if (name.includes(agent) && !found.includes(agent)) {
        found.push(agent);
        if (antiInflammatory.some(ai => name.includes(ai))) {
          hasAntiInflammatory = true;
        }
      }
    }
  }
  
  // Score: 0 agents = 30, 1-2 = 50, 3-4 = 75, 5+ = 100
  let score: number;
  if (found.length === 0) score = 30;
  else if (found.length <= 2) score = 50;
  else if (found.length <= 4) score = 75;
  else score = 100;
  
  return { score, found, hasAntiInflammatory };
}

function analyzeHydration(ingredients: Ingredient[]): {
  hasHumectants: boolean;
  hasOcclusives: boolean;
  score: number;
} {
  const foundHumectants = ingredients.filter(ing => 
    HYDRATION_BOOSTERS.some(h => ing.name.toLowerCase().includes(h))
  );
  
  const hasHumectants = foundHumectants.length > 0;
  
  // Проверяем окклюзивы
  const occlusives = ['petrolatum', 'mineral oil', 'dimethicone', 'shea butter'];
  const hasOcclusives = ingredients.some(ing => 
    occlusives.some(o => ing.name.toLowerCase().includes(o))
  );
  
  const score = (hasHumectants ? 50 : 0) + (hasOcclusives ? 30 : 0) + 20; // base score
  
  return { hasHumectants, hasOcclusives, score: Math.min(100, score) };
}

function analyzeConflicts(ingredients: Ingredient[]): {
  found: { name: string; reason: string }[];
  score: number;
  summary: string;
} {
  const found: { name: string; reason: string }[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const conflict of CONFLICTING_ACTIVES) {
      if (name.includes(conflict.name) && !found.some(f => f.name === conflict.name)) {
        found.push({ name: conflict.name, reason: conflict.reason });
      }
    }
  }
  
  const score = Math.max(0, 100 - found.length * 25);
  
  const summary = found.length === 0
    ? "Нет конфликтующих активов"
    : `${found.length} конфликт(ов): ${found.slice(0, 2).map(f => f.name).join(', ')}`;
  
  return { found, score, summary };
}

function checkPhotosensitizers(ingredients: Ingredient[]): {
  hasPhotosensitizers: boolean;
  found: string[];
} {
  const found: string[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const ps of PHOTOSENSITIZERS) {
      if (name.includes(ps) && !found.includes(ps)) {
        found.push(ps);
      }
    }
  }
  
  return { hasPhotosensitizers: found.length > 0, found };
}

function estimateConcentration(
  ingredients: Ingredient[],
  acidAnalysis: ReturnType<typeof analyzeAcids>
): 'low' | 'medium' | 'high' | 'very_high' {
  return acidAnalysis.totalAcidConc;
}

// ═══════════════════════════════════════════════════════════════
//  ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ДЛЯ SCORING
// ═══════════════════════════════════════════════════════════════

function calculateStrengthScore(
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  exfoliantType: ReturnType<typeof classifyExfoliantType>
): number {
  if (exfoliantType.isPhysical) return 70; // Механика всегда moderate
  if (exfoliantType.isEnzyme) return 60; // Энзимы gentle
  
  // Для кислот — зависит от концентрации
  const scores = { low: 40, medium: 70, high: 90, very_high: 100 };
  return scores[acidAnalysis.totalAcidConc] || 50;
}

function getStrengthDescription(
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  exfoliantType: ReturnType<typeof classifyExfoliantType>
): string {
  const parts: string[] = [];
  
  if (acidAnalysis.found.length > 0) {
    parts.push(`${acidAnalysis.found.length} кислот`);
    if (acidAnalysis.strongestAcid) {
      parts.push(`(сильнейшая: ${acidAnalysis.strongestAcid.name})`);
    }
  }
  
  if (exfoliantType.isPhysical) {
    parts.push("механическая эксфолиация");
  }
  
  if (exfoliantType.isEnzyme) {
    parts.push("энзимная эксфолиация");
  }
  
  return parts.join(" + ") || "Тип эксфолианта не определен";
}

function calculateSafetyScore(
  soothing: ReturnType<typeof analyzeSoothingAgents>,
  hydration: ReturnType<typeof analyzeHydration>,
  conflicts: ReturnType<typeof analyzeConflicts>
): number {
  let score = 50; // база
  score += soothing.score * 0.3;
  score += hydration.score * 0.2;
  score -= conflicts.found.length * 15;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function getSafetySummary(
  soothing: ReturnType<typeof analyzeSoothingAgents>,
  hydration: ReturnType<typeof analyzeHydration>,
  conflicts: ReturnType<typeof analyzeConflicts>
): string {
  const parts: string[] = [];
  
  if (soothing.found.length > 0) {
    parts.push(`${soothing.found.length} успокаивающих агента`);
  }
  
  if (hydration.hasHumectants) {
    parts.push("увлажнение");
  }
  
  if (conflicts.found.length > 0) {
    parts.push(`${conflicts.found.length} конфликтов`);
  }
  
  return parts.join(" | ") || "Стандартный профиль безопасности";
}

function soothingAgentsText(count: number): string {
  if (count === 0) return "Нет";
  if (count === 1) return "1";
  if (count < 5) return `${count}`;
  return "Отличный набор:";
}

function calculateMaxFrequency(
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  profile: UserProfile
): string {
  const base = acidAnalysis.totalAcidConc === 'very_high' ? '1-2x неделю' :
               acidAnalysis.totalAcidConc === 'high' ? '2-3x неделю' :
               acidAnalysis.totalAcidConc === 'medium' ? '3-4x неделю' :
               'ежедневно';
  
  // Корректировка по типу кожи
  if (profile.skinType === 'sensitive') {
    if (acidAnalysis.totalAcidConc === 'high' || acidAnalysis.totalAcidConc === 'very_high') {
      return '1x неделю';
    }
  }
  
  return base;
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectExfoliantRedFlags(
  exfoliantType: ReturnType<typeof classifyExfoliantType>,
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  phAnalysis: ReturnType<typeof analyzePH>,
  conflicts: ReturnType<typeof analyzeConflicts>,
  photosensCheck: ReturnType<typeof checkPhotosensitizers>,
  ingredients: Ingredient[]
): RedFlag[] {
  const flags: RedFlag[] = [];
  
  // Нет эксфолианта вообще
  if (!exfoliantType.isChemical && !exfoliantType.isPhysical && !exfoliantType.isEnzyme) {
    flags.push({
      id: "no_exfoliant",
      severity: "critical",
      message: "Не обнаружены эксфолиирующие компоненты",
      recommendation: "Это не эксфолиант. Для эффекта добавьте AHA/BHA/PHA или энзимы.",
    });
    return flags;
  }
  
  // pH слишком высокий
  if (phAnalysis.estimatedPh && phAnalysis.estimatedPh > 4.5) {
    flags.push({
      id: "high_ph",
      severity: "warning",
      message: `pH ${phAnalysis.estimatedPh} выше оптимального (3.0-4.0)`,
      recommendation: "Кислоты менее эффективны при pH > 4.5. Используйте на ночь для лучшего результата.",
    });
  }
  
  // pH слишком низкий
  if (phAnalysis.estimatedPh && phAnalysis.estimatedPh < 3.0) {
    flags.push({
      id: "low_ph",
      severity: "warning",
      message: `pH ${phAnalysis.estimatedPh} очень низкий`,
      recommendation: "Риск раздражения. Начните с короткого времени контакта (5 мин).",
    });
  }
  
  // Много кислот без успокаивающих
  if (acidAnalysis.found.length >= 3) {
    const soothingCount = ingredients.filter(i => 
      SOOTHING_AGENTS.some(s => i.name.toLowerCase().includes(s))
    ).length;
    
    if (soothingCount < 2) {
      flags.push({
        id: "many_acids_no_soothing",
        severity: "warning",
        message: `${acidAnalysis.found.length} кислот без достаточного ухода`,
        recommendation: "Используйте с успокаивающей сывороткой. Не комбинируйте с другими активами.",
      });
    }
  }
  
  // Конфликты
  if (conflicts.found.length > 0) {
    const critical = conflicts.found.filter(c => 
      c.name.includes('tretinoin') || c.name.includes('benzoyl')
    );
    
    if (critical.length > 0) {
      flags.push({
        id: "critical_conflict",
        severity: "critical",
        message: `Критический конфликт: ${critical[0].name}`,
        recommendation: "НЕ используйте вместе. Чередуйте: кислоты вечером, ретиноиды через день.",
      });
    }
  }
  
  // Фотосенсибилизаторы
  if (photosensCheck.hasPhotosensitizers && exfoliantType.isChemical) {
    flags.push({
      id: "photosensitizer",
      severity: "warning",
      message: `Фотосенсибилизаторы: ${photosensCheck.found.slice(0, 2).join(', ')}`,
      recommendation: "Только вечернее использование + SPF 50+ обязательно!",
    });
  }
  
  // BHA + беременность
  const hasBha = acidAnalysis.found.some(a => a.type === 'BHA');
  if (hasBha) {
    flags.push({
      id: "bha_pregnancy",
      severity: "warning",
      message: "Салициловая кислота (BHA) при беременности",
      recommendation: "Консультируйтесь с врачом. В leave-on продуктах >2% может быть не рекомендована.",
    });
  }
  
  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateExfoliantVerdict(
  exfoliantType: ReturnType<typeof classifyExfoliantType>,
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  phAnalysis: ReturnType<typeof analyzePH>,
  soothingAnalysis: ReturnType<typeof analyzeSoothingAgents>
): DetailedProductAnalysis["verdict"] {
  
  let category: string;
  let oneLiner: string;
  
  // Определяем категорию
  if (exfoliantType.isPhysical) {
    category = "Механический эксфолиант";
    oneLiner = "Физическое отшелушивание мертвых клеток";
  } else if (exfoliantType.isEnzyme) {
    category = "Энзимный эксфолиант";
    oneLiner = "Мягкое отшелушивание без раздражения";
  } else if (exfoliantType.primary === 'PHA') {
    category = "PHA эксфолиант";
    oneLiner = "Очень мягкое обновление для чувствительной кожи";
  } else if (exfoliantType.primary === 'BHA') {
    category = "BHA эксфолиант";
    oneLiner = "Проникает в поры, лучше для жирной/акне кожи";
  } else if (exfoliantType.primary === 'AHA') {
    const strength = acidAnalysis.strongestAcid?.strength;
    category = strength === 'strong' ? "AHA эксфолиант (сильный)" :
               strength === 'gentle' ? "AHA эксфолиант (мягкий)" :
               "AHA эксфолиант";
    oneLiner = `Альфа-гидроксикислоты — поверхностное обновление`;
  } else {
    category = "Комбинированный эксфолиант";
    oneLiner = "Смешанные формы кислот";
  }
  
  // Детальное описание
  const parts: string[] = [];
  
  if (acidAnalysis.found.length > 0) {
    parts.push(`Содержит ${acidAnalysis.found.length} кислот(ы).`);
  }
  
  if (phAnalysis.isOptimal) {
    parts.push(`Оптимальный pH для эффективности.`);
  } else if (phAnalysis.estimatedPh) {
    parts.push(`pH ${phAnalysis.estimatedPh} — ${phAnalysis.estimatedPh > 4.0 ? 'эффективность может быть снижена' : 'риск раздражения'}.`);
  }
  
  if (soothingAnalysis.found.length > 0) {
    parts.push(`${soothingAnalysis.found.length} успокаивающих компонента снижают риск раздражения.`);
  }
  
  return {
    category,
    oneLiner,
    detailedExplanation: parts.join(" ") || "Эксфолиант для обновления кожи.",
    bestFor: [
      exfoliantType.primary === 'BHA' ? "Жирная кожа, черные точки, акне" :
      exfoliantType.primary === 'AHA' ? "Сухая/нормальная кожа, тусклость" :
      exfoliantType.primary === 'PHA' ? "Чувствительная кожа, розацеа" :
      "Все типы кожи",
      "Неровная текстура",
      "Тусклый цвет лица",
    ].filter(Boolean),
    avoidIf: [
      "Открытые раны, экзема",
      "Активное солнечное ожог",
      exfoliantType.primary === 'BHA' ? "Аллергия на аспирин" : "",
      phAnalysis.estimatedPh && phAnalysis.estimatedPh < 3.2 ? "Очень чувствительная кожа (низкий pH)" : "",
    ].filter(Boolean),
  };
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateExfoliantRecommendations(
  exfoliantType: ReturnType<typeof classifyExfoliantType>,
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  phAnalysis: ReturnType<typeof analyzePH>,
  conflicts: ReturnType<typeof analyzeConflicts>,
  profile: UserProfile
): string[] {
  const recs: string[] = [];
  
  // Базовые рекомендации
  recs.push("Используйте на ночь — кислоты повышают фоточувствительность");
  recs.push("Обязательно SPF 30+ на следующее утро");
  
  // Частота
  const frequency = calculateMaxFrequency(acidAnalysis, profile);
  recs.push(`Частота: ${frequency}`);
  
  // Время контакта
  if (acidAnalysis.totalAcidConc === 'high' || acidAnalysis.totalAcidConc === 'very_high') {
    recs.push("Начните с 5-10 минут, постепенно увеличивая до 20-30 мин");
  } else if (!exfoliantType.isPhysical) {
    recs.push("Можно оставить на ночь или смыть через 15-20 мин");
  }
  
  // Увлажнение
  recs.push("Всегда наносите увлажняющий крем после кислот");
  
  // Конфликты
  if (conflicts.found.length > 0) {
    const criticalConflicts = conflicts.found.filter(c => 
      c.name.includes('retinol') || c.name.includes('tretinoin')
    );
    if (criticalConflicts.length > 0) {
      recs.push(`Не используйте с ${criticalConflicts.map(c => c.name).join(', ')} — чередуйте вечерами`);
    }
  }
  
  // Для чувствительной кожи
  if (profile.skinType === 'sensitive') {
    recs.push("Для чувствительной кожи: наносите на влажную кожу, смешивая с увлажняющим кремом");
  }
  
  return recs;
}

// Экспорты для использования в других анализаторах
export {
  AHA_ACIDS,
  BHA_ACIDS,
  PHA_ACIDS,
  ENZYMES,
  CONFLICTING_ACTIVES,
  SOOTHING_AGENTS,
};
