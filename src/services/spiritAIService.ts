import { CosmeticBagItem, RoutineType, ProductType } from "../types";

// AI Recommendation Types
export interface AIRecommendation {
  id: string;
  type: "conflict" | "synergy" | "missing_step" | "timing" | "order";
  severity: "critical" | "warning" | "info" | "success";
  title: string;
  description: string;
  products?: string[];
  recommendation: string;
  action?: {
    type: "add_product" | "remove_product" | "reorder" | "change_timing";
    productId?: string;
    productType?: ProductType;
    newTiming?: RoutineType;
    newPosition?: number;
  };
}

export interface RoutineAnalysis {
  overallScore: number; // 0-100
  strengths: string[];
  concerns: string[];
  recommendations: AIRecommendation[];
  optimalOrder: string[];
  missingSteps: {
    step: ProductType;
    importance: "critical" | "recommended" | "optional";
    reason: string;
  }[];
  conflicts: {
    products: string[];
    issue: string;
    solution: string;
  }[];
  synergies: {
    products: string[];
    benefit: string;
    mechanism: string;
  }[];
}

export interface PersonalizedAdvice {
  skinType?: string;
  concerns: string[];
  goals: string[];
  routineOptimizations: {
    timing: string;
    frequency: string;
    products: string[];
  }[];
  lifestyleTips: string[];
  seasonalAdjustments: {
    season: string;
    changes: string[];
  }[];
}

import { fetchWithAuth } from "./apiClient";

class SpiritAIService {
  constructor() {
    // Endpoints shifted to /api/v1/routine-ai/
  }

  async analyzeRoutine(
    products: CosmeticBagItem[],
    routineType: RoutineType,
  ): Promise<RoutineAnalysis> {
    try {
      const response = await fetchWithAuth("/api/v1/routine-ai/routine", {
        method: "POST",
        body: JSON.stringify({ products, routineType }),
      });
      return await response.json();
    } catch (error) {
      console.error("Failed to parse AI response:", error);
      return this.getFallbackAnalysis(products, routineType);
    }
  }

  async getPersonalizedAdvice(
    products: CosmeticBagItem[],
    skinType?: string,
    concerns?: string[],
  ): Promise<PersonalizedAdvice> {
    try {
      const response = await fetchWithAuth("/api/v1/routine-ai/personalization", {
        method: "POST",
        body: JSON.stringify({ products, skinType, concerns }),
      });
      return await response.json();
    } catch (error) {
      console.error("Failed to parse personalization response:", error);
      return this.getFallbackPersonalization();
    }
  }

  async getProductRecommendations(
    currentProducts: CosmeticBagItem[],
    goal: string,
    budget?: "low" | "medium" | "high",
  ): Promise<
    {
      productType: ProductType;
      reason: string;
      keyIngredients: string[];
      alternatives: string[];
    }[]
  > {
    try {
      const response = await fetchWithAuth("/api/v1/routine-ai/recommendations", {
        method: "POST",
        body: JSON.stringify({ currentProducts, goal, budget }),
      });
      return await response.json();
    } catch (error) {
      console.error("Failed to parse product recommendations:", error);
      return this.getFallbackProductRecommendations();
    }
  }

  private buildRoutineContext(
    products: CosmeticBagItem[],
    routineType: RoutineType,
  ): string {
    const routineName = routineType === "am" ? "Утренняя" : "Вечерняя";
    let context = `${routineName} рутина:\n\n`;

    products.forEach((product, index) => {
      context += `${index + 1}. ${product.name} (${product.productType})\n`;
      if (product.ingredients.length > 0) {
        context += `   Ключевые ингредиенты: ${product.ingredients
          .slice(0, 5)
          .map((i) => i.name)
          .join(", ")}\n`;
      }
      context += `   Время применения: ${product.timeOfDay === "both" ? "Утро и вечер" : routineType === "am" ? "Утро" : "Вечер"}\n\n`;
    });

    return context;
  }

  private buildPersonalizationContext(
    products: CosmeticBagItem[],
    skinType?: string,
    concerns?: string[],
  ): string {
    let context = "Косметическая рутина:\n";

    products.forEach((product) => {
      context += `- ${product.name} (${product.productType})\n`;
      if (product.ingredients.length > 0) {
        context += `  Ингредиенты: ${product.ingredients
          .slice(0, 3)
          .map((i) => i.name)
          .join(", ")}\n`;
      }
    });

    if (skinType) {
      context += `\nТип кожи: ${skinType}\n`;
    }

    if (concerns && concerns.length > 0) {
      context += `\nПроблемы кожи: ${concerns.join(", ")}\n`;
    }

    return context;
  }

  private buildProductContext(
    products: CosmeticBagItem[],
    goal: string,
    budget?: string,
  ): string {
    let context = `Текущие продукты: ${products.map((p) => `${p.name} (${p.productType})`).join(", ")}\n`;
    context += `Цель: ${goal}\n`;

    if (budget) {
      context += `Бюджет: ${budget}\n`;
    }

    return context;
  }

  private getFallbackAnalysis(
    products: CosmeticBagItem[],
    routineType: RoutineType,
  ): RoutineAnalysis {
    return {
      overallScore: 70,
      strengths: [
        "Хорошее базовое очищение",
        "Использование увлажняющих средств",
      ],
      concerns: [
        "Возможны пропущенные шаги в рутине",
        "Рекомендуется проверить совместимость продуктов",
      ],
      recommendations: [
        {
          id: "fallback_1",
          type: "missing_step",
          severity: "warning",
          title: "Добавьте тонер",
          description: "Тонер поможет сбалансировать pH кожи после очищения",
          recommendation:
            "Рекомендуется добавить тонер между очищением и сывороткой",
          action: {
            type: "add_product",
            productType: "toner",
          },
        },
      ],
      optimalOrder: products.map((p) => p.name),
      missingSteps: [
        {
          step: "toner",
          importance: "recommended",
          reason: "Балансирует pH и подготавливает кожу к последующему уходу",
        },
      ],
      conflicts: [],
      synergies: [],
    };
  }

  private getFallbackPersonalization(): PersonalizedAdvice {
    return {
      concerns: ["Сухость", "Тусклый цвет лица"],
      goals: ["Гидратация", "Сияние кожи"],
      routineOptimizations: [
        {
          timing: "Утро и вечер",
          frequency: "Ежедневно",
          products: ["Увлажняющий крем", "Сыворотка с гиалуроновой кислотой"],
        },
      ],
      lifestyleTips: [
        "Пейте достаточно воды в течение дня",
        "Используйте SPF каждый день",
        "Высыпайтесь не менее 7-8 часов",
      ],
      seasonalAdjustments: [
        {
          season: "Зима",
          changes: ["Увеличьте увлажнение", "Добавьте питательные масла"],
        },
      ],
    };
  }

  private getFallbackProductRecommendations(): {
    productType: ProductType;
    reason: string;
    keyIngredients: string[];
    alternatives: string[];
  }[] {
    return [
      {
        productType: "serum",
        reason:
          "Сыворотка обеспечивает концентрированное уход для конкретных проблем кожи",
        keyIngredients: ["Гиалуроновая кислота", "Витамин С", "Ниацинамид"],
        alternatives: [
          "Витаминная сыворотка",
          "Увлажняющая сыворотка",
          "Осветляющая сыворотка",
        ],
      },
    ];
  }
}

export const spiritAIService = new SpiritAIService();
