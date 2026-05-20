import {
  AnalysisResult,
  UserProfile,
  Subcategory,
  Ingredient,
  AnalysisScale,
  ScoreBreakdownItem,
  AlternativeBlueprint,
  ShelfAnalysisResult,
  ProgressEntry,
  SpiritChatMessage,
  SpiritAnswer,
} from "../types";

// FIX: Store access token in memory only — NOT in localStorage.
// localStorage is readable by any JS on the page (XSS vulnerability).
// The refresh token lives in an httpOnly cookie and is used to obtain
// a new access token on page reload via refreshAccessToken().
let accessToken: string | null = null;

/**
 * Set the in-memory access token (called by appStore on login/logout).
 * Never call localStorage.setItem("access_token", ...) — use this instead.
 */
export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};

/**
 * Get the in-memory access token.
 */
export const getAccessToken = (): string | null => {
  return accessToken;
};

// Helper to get cookie value by name
const getCookie = (name: string): string | null => {
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? match[2] : null;
};

// Get API base URL - use Vite proxy by default in dev, relative path in production
const getApiBaseUrl = (): string => {
  if (import.meta.env.DEV) {
    return import.meta.env.VITE_API_BASE_URL || "";
  }
  return "";
};

const MIN_WORDS_THRESHOLD = 5;

export const detectTextInImage = async (
  imageData: string,
): Promise<{ hasText: boolean; wordCount: number }> => {
  // Client-side OCR validation removed to reduce PWA bundle size.
  // Validation is fully handled on the backend via Tesseract/pytesseract.
  return { hasText: true, wordCount: MIN_WORDS_THRESHOLD };
};

export const refreshAccessToken = async (): Promise<string | null> => {
  try {
    const baseUrl = getApiBaseUrl();
    const response = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include", // отправляет refresh_token cookie
    });

    if (!response.ok) {
      localStorage.removeItem("user");
      accessToken = null;
      return null;
    }

    const data = await response.json();
    const newToken: string | null = data.access_token || null;
    // FIX: Store only in memory, never in localStorage
    accessToken = newToken;
    return newToken;
  } catch (error) {
    // Clear in-memory token on refresh failure
    accessToken = null;
    return null;
  }
};

export const fetchWithAuth = async (
  url: string,
  options: RequestInit = {},
): Promise<Response> => {
  // FIX: Use in-memory token only (no localStorage fallback)
  const token = accessToken;
  const csrfToken = getCookie("csrf_token");
  const baseUrl = getApiBaseUrl();
  const fullUrl = url.startsWith("http") ? url : `${baseUrl}${url}`;

  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(csrfToken &&
    ["POST", "PUT", "DELETE", "PATCH"].includes(options.method || "GET")
      ? { "X-CSRF-Token": csrfToken }
      : {}),
  };

  let response = await fetch(fullUrl, {
    ...options,
    headers,
    credentials: "include",
  });

  if (response.status === 401) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      const newHeaders: Record<string, string> = {
        ...((options.headers as Record<string, string>) || {}),
        Authorization: `Bearer ${newToken}`,
        ...(csrfToken &&
        ["POST", "PUT", "DELETE", "PATCH"].includes(options.method || "GET")
          ? { "X-CSRF-Token": csrfToken }
          : {}),
      };
      response = await fetch(fullUrl, {
        ...options,
        headers: newHeaders,
        credentials: "include",
      });
    }
  }

  return response;
};

export const compressImage = async (
  file: File,
  maxWidth = 1024,
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = (maxWidth * height) / width;
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);

        const base64 = canvas.toDataURL("image/jpeg", 0.8);
        resolve(base64);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};

function mapBackendResponseToAnalysisResult(
  data: any,
  rawTextOrImage: string,
  productType: Subcategory,
  isPhoto: boolean,
): AnalysisResult {
  const getRating = (
    score: number | null,
  ): "good" | "warning" | "bad" | "unknown" => {
    if (score === null || score === undefined) return "unknown";
    if (score >= 8) return "good";
    if (score >= 4) return "warning";
    return "bad";
  };

  const ingredients: Ingredient[] = (data.parsed_ingredients || []).map(
    (ping: any) => ({
      name: ping.inci_name || ping.raw_text,
      rating: getRating(ping.safety_score),
      functions: ping.functions || [],
      concentration: ping.concentration_tier || "unknown",
      isMarketing: ping.concentration_tier === "trace",
      position: ping.position || 0,
    }),
  );

  const scales: AnalysisScale[] = [
    {
      id: "safety",
      name: "Безопасность",
      score: Number((data.safety_score || 0).toFixed(1)),
      maxScore: 10,
      inverted: false,
      description: "Отсутствие критичных ингредиентов",
    },
    {
      id: "efficacy",
      name: "Эффективность",
      score: Number((data.efficacy_score || 0).toFixed(1)),
      maxScore: 10,
      inverted: false,
      description: "Наличие рабочих активов",
    },
    {
      id: "quality",
      name: "Качество базы",
      score: Number((data.quality_score || 0).toFixed(1)),
      maxScore: 10,
      inverted: false,
      description: "Уровень компонентов основы",
    },
  ];
  if (typeof data.product_fit_score === "number") {
    scales.push({
      id: "product_fit",
      name: "Соответствие типу средства",
      score: Number(data.product_fit_score.toFixed(1)),
      maxScore: 10,
      inverted: false,
      description:
        "Насколько формула соответствует задачам выбранного типа продукта",
    });
  }

  const scoreBreakdown: ScoreBreakdownItem[] = (data.score_breakdown || []).map(
    (item: any) => ({
      id: item.id,
      title: item.title,
      score: Number((item.score || 0).toFixed(1)),
      impact: item.impact || "mixed",
      summary: item.summary || "",
    }),
  );

  const alternativeBlueprints: AlternativeBlueprint[] = (
    data.alternative_blueprints || []
  ).map((item: any) => ({
    title: item.title || "",
    why: item.why || "",
    traits: item.traits || [],
  }));

  // v2: Product profile (archetype/actions/flags) — null on legacy analyses.
  const pp = data.product_profile;
  const productProfile = pp
    ? {
        archetype: pp.archetype || "generic",
        archetypeLabelRu: pp.archetype_label_ru || "Общий уход",
        oneLiner: pp.one_liner || "",
        actions: (pp.actions || []).map((a: any) => ({
          axis: a.axis,
          labelRu: a.label_ru,
          strength: Math.max(0, Math.min(3, Number(a.strength || 0))) as 0 | 1 | 2 | 3,
          contributors: a.contributors || [],
        })),
        flags: (pp.flags || []).map((f: any) => ({
          code: f.code,
          labelRu: f.label_ru,
          tone: f.tone === "positive" || f.tone === "warning" ? f.tone : "neutral",
        })),
        bestFor: pp.best_for || [],
        avoidIf: pp.avoid_if || [],
        concentrationConfidence: Number(pp.concentration_confidence || 0),
      }
    : undefined;

  return {
    id: data.analysis_id?.toString() || Date.now().toString(),
    date: new Date().toISOString(),
    productType: productType.id,
    productTypeRu: productType.title,
    rawComposition: data.extracted_text || rawTextOrImage,
    overallScore: Number((data.final_score || 0).toFixed(1)),
    algorithmVerdict: data.score_label || "Анализ завершен",
    ingredients,
    scales,
    comedogenic: [],
    warnings: [
      ...(data.top_concerns || []),
      ...(data.product_fit_observations || []),
    ],
    conflicts: data.conflicts || [],
    synergies: data.synergies || [],
    hasMarketingDoses:
      (data.marketing_dose_count || 0) > 0 ||
      ingredients.some((i) => i.isMarketing),
    // Новые поля: маркетинговые дозы
    marketingIngredients: data.marketing_ingredients || [],
    marketingDoseCount: data.marketing_dose_count || 0,
    // Два формата заключения: legacy + новый структурированный
    aiConclusion: data.report_summary || "",
    structuredReport: data.structured_report || undefined,
    isFromPhoto: isPhoto,
    scoreBreakdown,
    nextSteps: data.next_steps || [],
    alternativeBlueprints,
    productProfile,
  };
}

// Ensure product category is purely matched to backend IDs (1 to 11 range in your default seed)
const getProductTypeId = (subcat: Subcategory): number => {
  // 1: Cleanser, 2: Toner, 3: Serum, 4: Moisturizer, 5: Sunscreen, 6: Mask, 7: Exfoliant, 8: Shampoo, 9: Conditioner, 10: Hair Treatment, 11: Other
  const map: Record<string, number> = {
    cleanser: 1,
    toner: 2,
    serum: 3,
    moisturizer: 4,
    sunscreen: 5,
    mask: 6,
    peeling: 7,
    shampoo: 8,
    conditioner: 9,
    mask_hair: 10,
    universal: 11,
  };
  return map[subcat.id] || 11;
};

import { analyzeProductLocally } from "./localAnalysisService";

export async function analyzeTextThroughAPI(
  text: string,
  productType: Subcategory,
  profile: UserProfile,
) {
  // Local analysis replaces backend AI
  return analyzeProductLocally(text, productType.id, productType.title, profile);
}

export async function analyzePhotoThroughAPI(
  base64Image: string,
  productType: Subcategory,
  profile: UserProfile,
) {
  // Local-only mode: photo OCR requires backend AI which has been removed.
  // Prompt user to type the composition manually.
  throw new Error(
    "Анализ фото временно недоступен без сервера. Пожалуйста, введите состав вручную или используйте сканер штрих-кода.",
  );
}

export async function fetchBarcodeProduct(barcode: string) {
  try {
    const response = await fetchWithAuth(`/api/v1/barcode/${barcode}`, {
      method: "GET",
    });

    if (!response.ok) {
      let errMsg = `Server returned ${response.status} ${response.statusText}`;
      try {
        const errJson = await response.json();
        if (errJson && errJson.detail) {
          errMsg =
            typeof errJson.detail === "string"
              ? errJson.detail
              : JSON.stringify(errJson.detail);
        }
      } catch (e) {}
      throw new Error(errMsg);
    }

    return await response.json();
  } catch (err: any) {
    throw err;
  }
}


const SPIRIT_CACHE_TTL_MS = 15 * 60 * 1000;
const SPIRIT_CLIENT_KEY = "inci-spirit-client-id";
const spiritCache = new Map<
  string,
  { expireAt: number; value: SpiritAnswer }
>();

function getSpiritClientId() {
  let id = localStorage.getItem(SPIRIT_CLIENT_KEY);
  if (!id) {
    id = `spirit_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    localStorage.setItem(SPIRIT_CLIENT_KEY, id);
  }
  return id;
}

<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
function buildSpiritPrompt(question: string, history: SpiritChatMessage[]): string {
  const systemPrompt = `Ты — Spirit, эксперт по косметическим ингредиентам INCI. Твоя задача — отвечать кратко, понятно и по существу на вопросы о составах косметики. Если пользователь спрашивает об ингредиенте — опиши его действие, безопасность и с чем совместим. Если о беременности — чётко укажи, безопасен ли компонент. Не давай медицинских диагнозов. Отвечай на русском языке.`;
  const recentHistory = history.slice(-4).map((h) => `${h.role === "user" ? "Пользователь" : "Spirit"}: ${h.content}`).join("\n");
  return `${systemPrompt}\n\n${recentHistory ? recentHistory + "\n\n" : ""}Пользователь: ${question}\n\nSpirit:`;
}

=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
function generateLocalSpiritResponse(question: string): string {
  const lower = question.toLowerCase();
  // Try to find ingredient mentions
  const { INGREDIENTS_DB } = require("../data/ingredientsDatabase");
  for (const ing of INGREDIENTS_DB) {
    const names = [ing.name, ...(ing.aliases || [])];
    if (names.some((n) => lower.includes(n.toLowerCase()))) {
      const safe = ing.pregnancySafe ? "✅ Безопасен при беременности" : "❌ Не рекомендуется при беременности";
      return `${ing.name}: ${ing.description}\n\nРейтинг: ${ing.rating === "good" ? "👍 Хороший" : ing.rating === "warning" ? "⚠️ Требует внимания" : "👎 Проблемный"}.\n${safe}.\nТипичная концентрация: ${ing.typicalConcentration}.\n\n${ing.notes}`;
    }
  }

  // Generic responses for common patterns
  if (lower.includes("ретинол") || lower.includes("retinol")) {
    return "Ретинол (витамин A) — золотой стандарт анти-эйджа. Стимулирует коллаген, ускоряет обновление клеток, борется с акне.\n\n⚠️ Важно:\n• Только вечером (фоточувствителен)\n• Нельзя при беременности\n• Не смешивать с кислотами в одной рутине\n• Обязателен SPF 30+ днём\n• Начинайте с 0.1% 2–3 раза в неделю";
  }
  if (lower.includes("ниацинамид") || lower.includes("niacinamide")) {
    return "Ниацинамид (витамин B3) — универсальный актив.\n\n✅ Действие:\n• Укрепляет барьер кожи\n• Регулирует сало\n• Сужает поры\n• Выравнивает тон\n• Антиоксидант\n\n💡 Совместим почти со всем. Не смешивать только с чистой L-Ascorbic Acid в одном продукте. Безопасен при беременности.";
  }
  if (lower.includes("кислот") || lower.includes("glycolic") || lower.includes("salicylic")) {
    return "Кислоты в косметике делятся на:\n\n• AHA (гликолевая, молочная) — отшелушивают поверхность, осветляют. Только вечером.\n• BHA (салициловая) — растворяет в поре, противовоспалительная. Для жирной кожи.\n• PHA (глюконолактон) — самые мягкие, подходят для чувствительной.\n\n⚠️ Не смешивать с ретиноидами в одной рутине. Обязателен SPF.";
  }
  if (lower.includes("беремен") || lower.includes("pregnanc")) {
    return "При беременности избегайте:\n\n❌ Ретиноиды (ретинол, третиноин, адапален)\n❌ Салициловая кислота в высоких концентрациях\n❌ Гидрохинон\n❌ Эфирные масла (особенно розмарин, лаванда)\n\n✅ Безопасны:\n• Ниацинамид\n• Азелаиновая кислота\n• Гиалуроновая кислота\n• Керамиды\n• Витамин C\n• Цинк оксид (физический SPF)";
  }
  if (lower.includes("порядок") || lower.includes("слои") || lower.includes("layer")) {
    return "Правильный порядок нанесения (от жидкого к плотному):\n\n1. Очищение\n2. Тонер / Эссенция\n3. Сыворотка (активы)\n4. Крем (увлажнение)\n5. Масло / SPF (утром)\n\n💡 Подождите 1–2 минуты между слоями. Не смешивайте ретинол и кислоты в одном уходе.";
  }

  return `Привет! Я Spirit — твой помощник по косметическим ингредиентам.\n\nСейчас я работаю в локальном режиме без подключения к ИИ-серверу. Могу ответить на вопросы о популярных компонентах (ретинол, ниацинамид, кислоты, SPF и др.).\n\nЗадай конкретный вопрос — например, «что такое ниацинамид» или «можно ли ретинол при беременности».`;
}

<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
async function tryGeminiAPI(question: string, history: SpiritChatMessage[]): Promise<SpiritAnswer | null> {
  const apiKey = localStorage.getItem("gemini_api_key");
  if (!apiKey) return null;

  try {
    const prompt = buildSpiritPrompt(question, history);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 512 },
        }),
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    if (!text) return null;
    return { answer: text.trim(), cached: false, source: "gemini" };
  } catch {
    return null;
  }
}

=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
export async function askSpiritAssistant(
  question: string,
  profile: UserProfile,
  history: SpiritChatMessage[] = [],
  onChunk?: (text: string) => void,
): Promise<SpiritAnswer> {
  const normalized = question.trim();

  // 1. Try backend (if user has Ollama configured on their backend)
  try {
    const token = getAccessToken();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const response = await fetch("/api/v1/spirit/chat", {
      method: "POST",
      headers,
      body: JSON.stringify({
        message: normalized,
        conversation_history: history
          .map((item) => ({ role: item.role, content: item.content }))
          .slice(-8),
        include_history: true,
      }),
    });

    if (response.ok) {
      // Backend streaming
      if (response.body && onChunk) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullAnswer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split("\n\n");
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.substring(6));
                if (data.type === "chunk") {
                  fullAnswer += data.content;
                  onChunk(data.content);
                }
              } catch {}
            }
          }
        }
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
        return { answer: fullAnswer, cached: false, source: "ollama" };
      }
      const data = await response.json();
      return { answer: data.answer || "", cached: false, source: "ollama" };
=======
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
        return { answer: fullAnswer, cached: false, source: "backend" };
      }
      const data = await response.json();
      return { answer: data.answer || "", cached: false, source: "backend" };
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
        return { answer: fullAnswer, cached: false, source: "backend" };
      }
      const data = await response.json();
      return { answer: data.answer || "", cached: false, source: "backend" };
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
    }
  } catch {
    // Backend unavailable — proceed to fallback
  }

<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/services/apiClient.ts
  // 2. Try Gemini API directly
  const geminiResult = await tryGeminiAPI(normalized, history);
  if (geminiResult) {
    if (onChunk) onChunk(geminiResult.answer);
    return geminiResult;
  }

  // 3. Local fallback
=======
  // 2. Local fallback
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
  // 2. Local fallback
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
  // 2. Local fallback
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
=======
  // 2. Local fallback
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/services/apiClient.ts
  const localAnswer = generateLocalSpiritResponse(normalized);
  if (onChunk) onChunk(localAnswer);
  return { answer: localAnswer, cached: false, source: "fallback" };
}

const PROGRESS_CLIENT_KEY = "inci-progress-client-id";
function getProgressClientId() {
  let id = localStorage.getItem(PROGRESS_CLIENT_KEY);
  if (!id) {
    id = `client_${Math.random().toString(36).slice(2)}_${Date.now()}`;
    localStorage.setItem(PROGRESS_CLIENT_KEY, id);
  }
  return id;
}

export async function fetchProgressEntries(): Promise<ProgressEntry[]> {
  const clientId = getProgressClientId();
  const response = await fetchWithAuth(`/api/v1/progress/${clientId}`);
  if (!response.ok)
    throw new Error(`Cannot fetch progress: ${response.status}`);
  const data = await response.json();
  return (data || []).map((item: any) => ({
    id: item.id,
    clientId: item.client_id,
    analysisId: item.analysis_id ?? undefined,
    moodScore: item.mood_score,
    symptomLevel: item.symptom_level,
    note: item.note || "",
    createdAt: item.created_at,
  }));
}

export async function createProgressEntry(payload: {
  moodScore: number;
  symptomLevel: number;
  note?: string;
  analysisId?: number;
}): Promise<ProgressEntry> {
  const response = await fetchWithAuth("/api/v1/progress/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: getProgressClientId(),
      analysis_id: payload.analysisId ?? null,
      mood_score: payload.moodScore,
      symptom_level: payload.symptomLevel,
      note: payload.note || "",
    }),
  });
  if (!response.ok) throw new Error(`Cannot save progress: ${response.status}`);
  const item = await response.json();
  return {
    id: item.id,
    clientId: item.client_id,
    analysisId: item.analysis_id ?? undefined,
    moodScore: item.mood_score,
    symptomLevel: item.symptom_level,
    note: item.note || "",
    createdAt: item.created_at,
  };
}

export async function deleteProgressEntries(): Promise<number> {
  const clientId = getProgressClientId();
  const response = await fetchWithAuth(`/api/v1/progress/${clientId}`, {
    method: "DELETE",
  });
  if (!response.ok)
    throw new Error(`Cannot delete progress: ${response.status}`);
  const data = await response.json();
  return Number(data?.deleted || 0);
}

// ===== GDPR / Account self-service (Section 2 PR-J) =====

export interface DeleteAccountPayload {
  /** Required for ``email`` auth users — the account password. */
  password?: string;
  /** Required for OAuth/Telegram users — the account e-mail (case-insensitive). */
  emailConfirmation?: string;
}

/**
 * Irreversibly delete the authenticated user's account.
 *
 * Backend endpoint: ``DELETE /api/v1/users/me/account`` (PR-F).  Throws
 * an ``Error`` with the backend's ``detail`` message on non-2xx, and
 * resolves to ``void`` on success — the caller is responsible for
 * tearing down local state (logout, redirect to onboarding, …).
 */
export async function deleteMyAccount(
  payload: DeleteAccountPayload,
): Promise<void> {
  const response = await fetchWithAuth("/api/v1/users/me/account", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      password: payload.password ?? null,
      email_confirmation: payload.emailConfirmation ?? null,
    }),
  });

  if (!response.ok && response.status !== 204) {
    let errMsg = `Failed to delete account (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.detail) {
        errMsg =
          typeof errJson.detail === "string"
            ? errJson.detail
            : JSON.stringify(errJson.detail);
      }
    } catch {
      /* Body was empty or non-JSON — keep the status-based message. */
    }
    throw new Error(errMsg);
  }
}

/**
 * Trigger a download of the authenticated user's data export.
 *
 * Backend endpoint: ``GET /api/v1/users/me/export`` (PR-G) returns a
 * JSON document with ``Content-Disposition: attachment``.  We materialise
 * it into a ``Blob`` and click an anchor so the file ends up in the
 * user's Downloads folder rather than rendering in-browser.
 */
export async function exportMyData(): Promise<void> {
  const response = await fetchWithAuth("/api/v1/users/me/export", {
    method: "GET",
  });

  if (!response.ok) {
    let errMsg = `Failed to export data (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.detail) {
        errMsg =
          typeof errJson.detail === "string"
            ? errJson.detail
            : JSON.stringify(errJson.detail);
      }
    } catch {
      /* Keep status-based message. */
    }
    throw new Error(errMsg);
  }

  // Honour the server-provided filename (the backend includes the user
  // id and a timestamp in it) when one is set; otherwise synthesise a
  // sensible default.
  const disposition = response.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1] || `inci-export-${Date.now()}.json`;

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
