import { CosmeticBagItem, UserProfile, RoutineConflict } from "../types";
import { IngredientDBEntry } from "../data/ingredientsDatabase";
import { analyzeProteinMoistureBalance, isHairProductType } from "./hair/curlAnalysisService";

export interface HairRoutineAnalysis {
  proteinMoistureBalance: {
    score: number;
    category: 'protein_heavy' | 'balanced' | 'moisture_heavy';
    risk: 'low' | 'medium' | 'high';
    explanation: string;
  };
  siliconeBuildupRisk: 'low' | 'medium' | 'high';
  sulfateIntensity: 'low' | 'medium' | 'high';
  conflicts: RoutineConflict[];
  recommendations: string[];
}

/**
 * Анализ рутины для волос
 */
export function analyzeHairRoutine(
  items: CosmeticBagItem[],
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>
): HairRoutineAnalysis {
  const hairItems = items.filter(i => isHairProductType(i.productType));
  
  // 1. Проверка на Protein Overload
  let totalProteinScore = 0;
  let proteinProducts: string[] = [];
  
  for (const item of hairItems) {
    const pm = analyzeProteinMoistureBalance(item.ingredients, dbMap);
    if (pm.category === 'protein_heavy' || pm.proteinScore > 40) {
      totalProteinScore += pm.proteinScore;
      proteinProducts.push(item.name);
    }
  }

  const proteinRisk = totalProteinScore > 100 ? 'high' : totalProteinScore > 60 ? 'medium' : 'low';
  
  // 2. Проверка на Silicone Buildup
  const productsWithInsolubleSilicones = hairItems.filter(item => 
    item.ingredients.some(ing => {
      const name = ing.name.toLowerCase();
      return (name.includes('dimethicone') || name.includes('cyclomethicone') || name.includes('amodimethicone')) && 
             !name.includes('peg-');
    })
  );
  
  const hasClarifyingShampoo = hairItems.some(item => 
    item.productType === 'shampoo' && 
    item.ingredients.some(ing => /sulfate|edta|citrate/i.test(ing.name))
  );

  const siliconeRisk = productsWithInsolubleSilicones.length > 0 && !hasClarifyingShampoo ? 'high' : 
                      productsWithInsolubleSilicones.length > 2 ? 'medium' : 'low';

  // 3. Проверка Sulfate Intensity
  const sulfateShampoos = hairItems.filter(item => 
    item.productType === 'shampoo' && 
    item.ingredients.some(ing => /lauryl sulfate|laureth sulfate/i.test(ing.name))
  );
  
  const sulfateIntensity = sulfateShampoos.length > 1 ? 'high' : sulfateShampoos.length === 1 ? 'medium' : 'low';

  // 4. Конфликты
  const conflicts: RoutineConflict[] = [];
  
  if (proteinRisk === 'high') {
    conflicts.push({
      severity: 'warning',
      products: proteinProducts,
      reason: 'Слишком много протеиновых продуктов в одной рутине.',
      recommendation: 'Используйте только один протеиновый продукт за раз (например, либо маску, либо несмываемый уход), чтобы избежать жесткости и ломкости волос.',
    });
  }

  if (siliconeRisk === 'high') {
    conflicts.push({
      severity: 'info',
      products: productsWithInsolubleSilicones.map(p => p.name),
      reason: 'Риск накопления силиконов.',
      recommendation: 'Ваша рутина содержит нерастворимые силиконы, но нет глубоко очищающего шампуня. Добавьте шампунь с сульфатами или хелатирующими агентами раз в 1-2 недели.',
    });
  }

  if (sulfateIntensity === 'high') {
    conflicts.push({
      severity: 'warning',
      products: sulfateShampoos.map(p => p.name),
      reason: 'Избыточное очищение (Over-stripping).',
      recommendation: 'Использование нескольких сульфатных средств может пересушить кожу головы и длину волос. Оставьте одно глубоко очищающее средство.',
    });
  }

  // 5. Рекомендации
  const recommendations: string[] = [];
  if (profile.hairPorosity === 'low' && proteinRisk !== 'low') {
    recommendations.push('При низкой пористости протеины могут быстро накапливаться. Будьте осторожны с частотой использования.');
  }
  if (profile.hairType === 'curly' && sulfateIntensity !== 'low') {
    recommendations.push('Для кудрей сульфаты могут быть слишком агрессивными. Попробуйте чередовать с ко-вошингом или бессульфатным шампунем.');
  }

  return {
    proteinMoistureBalance: {
      score: totalProteinScore,
      category: totalProteinScore > 60 ? 'protein_heavy' : totalProteinScore > 30 ? 'balanced' : 'moisture_heavy',
      risk: proteinRisk,
      explanation: proteinRisk === 'high' ? 'Высокий риск перегруза протеинами.' : 'Баланс в норме.',
    },
    siliconeBuildupRisk: siliconeRisk,
    sulfateIntensity,
    conflicts,
    recommendations,
  };
}
