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
import { supabase } from "../lib/supabase";
import { INGREDIENTS_DB } from "../data/ingredientsDatabase";

const MIN_WORDS_THRESHOLD = 5;

export const detectTextInImage = async (
  imageData: string,
): Promise<{ hasText: boolean; wordCount: number }> => {
  // Client-side OCR validation removed to reduce PWA bundle size.
  // Validation is fully handled on the backend via Tesseract/pytesseract.
  return { hasText: true, wordCount: MIN_WORDS_THRESHOLD };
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
    const response = await fetch(
      `https://world.openbeautyfacts.org/api/v2/product/${barcode}.json`,
    );
    if (!response.ok) {
      throw new Error(`Open Beauty Facts returned ${response.status}`);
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

function generateLocalSpiritResponse(question: string): string {
  const lower = question.toLowerCase();
  // Try to find ingredient mentions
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

export async function askSpiritAssistant(
  question: string,
  profile: UserProfile,
  history: SpiritChatMessage[] = [],
  onChunk?: (text: string) => void,
): Promise<SpiritAnswer> {
  const normalized = question.trim();

  // Local fallback only (backend removed)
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
  const { data, error } = await supabase
    .from("progress_entries")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Cannot fetch progress: ${error.message}`);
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
  const { data, error } = await supabase
    .from("progress_entries")
    .insert({
      client_id: getProgressClientId(),
      analysis_id: payload.analysisId ?? null,
      mood_score: payload.moodScore,
      symptom_level: payload.symptomLevel,
      note: payload.note || "",
    })
    .select()
    .single();
  if (error) throw new Error(`Cannot save progress: ${error.message}`);
  return {
    id: data.id,
    clientId: data.client_id,
    analysisId: data.analysis_id ?? undefined,
    moodScore: data.mood_score,
    symptomLevel: data.symptom_level,
    note: data.note || "",
    createdAt: data.created_at,
  };
}

export async function deleteProgressEntries(): Promise<number> {
  const { data, error } = await supabase
    .from("progress_entries")
    .delete()
    .neq("id", 0); // delete all rows for current user (RLS handles scope)
  if (error) throw new Error(`Cannot delete progress: ${error.message}`);
  return 0; // Supabase delete does not return rows count directly
}

// ===== GDPR / Account self-service (Section 2 PR-J) =====

export interface DeleteAccountPayload {
  /** Kept for API compatibility; no longer required with Supabase Auth. */
  password?: string;
  emailConfirmation?: string;
}

/**
 * Delete the authenticated user's account via Supabase Edge Function.
 * The caller is responsible for tearing down local state afterwards.
 */
export async function deleteMyAccount(
  _payload: DeleteAccountPayload,
): Promise<void> {
  // Call the secure delete-user Edge Function which handles full GDPR deletion
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const response = await fetch(`${supabaseUrl}/functions/v1/delete-user`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || `Delete failed: ${response.status}`);
  }

  // Sign out after successful deletion
  await supabase.auth.signOut({ scope: "global" });
}

/**
 * Trigger a download of the authenticated user's data export.
 * Gathers local state + Supabase data and downloads as JSON.
 */
export async function exportMyData(): Promise<void> {
  // Gather local + Supabase data for GDPR export
  const localState = {
    history: JSON.parse(localStorage.getItem("inci-analyzer-storage") || "{}"),
    user: JSON.parse(localStorage.getItem("user") || "null"),
  };
  const { data: progressData, error: progressError } = await supabase
    .from("progress_entries")
    .select("*");
  if (progressError) throw new Error(`Failed to fetch progress: ${progressError.message}`);

  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("*");
  if (profileError) throw new Error(`Failed to fetch profile: ${profileError.message}`);

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    localState,
    progressEntries: progressData || [],
    profiles: profileData || [],
  };

  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `inci-export-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
