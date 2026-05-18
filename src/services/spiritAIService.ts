import { CosmeticBagItem, RoutineType, ProductType } from "../types";
import { fetchWithAuth } from "./apiClient";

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

const getErrorMessage = async (response: Response, fallback: string): Promise<string> => {
  try {
    const payload = await response.json();
    if (payload?.detail) {
      return typeof payload.detail === "string" ? payload.detail : JSON.stringify(payload.detail);
    }
  } catch {}
  return fallback;
};

class SpiritAIService {
  constructor() {
    // Endpoints shifted to /api/v1/routine-ai/
  }

  async analyzeRoutine(
    products: CosmeticBagItem[],
    routineType: RoutineType,
  ): Promise<RoutineAnalysis> {
    const response = await fetchWithAuth("/api/v1/routine-ai/routine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ products, routineType }),
    });
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, `Failed to analyze routine: ${response.status}`));
    }
    return await response.json();
  }

  async getPersonalizedAdvice(
    products: CosmeticBagItem[],
    skinType?: string,
    concerns?: string[],
  ): Promise<PersonalizedAdvice> {
    const response = await fetchWithAuth("/api/v1/routine-ai/personalization", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ products, skinType, concerns }),
    });
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, `Failed to get personalization: ${response.status}`));
    }
    return await response.json();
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
    const response = await fetchWithAuth("/api/v1/routine-ai/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentProducts, goal, budget }),
    });
    if (!response.ok) {
      throw new Error(await getErrorMessage(response, `Failed to get recommendations: ${response.status}`));
    }
    return await response.json();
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
}

export const spiritAIService = new SpiritAIService();
