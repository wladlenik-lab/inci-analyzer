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

export async function analyzeTextThroughAPI(
  text: string,
  productType: Subcategory,
  profile: UserProfile,
) {
  try {
    const response = await fetchWithAuth("/api/v1/analyze/text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ingredients_text: text,
        product_type_id: getProductTypeId(productType),
        skin_type: profile.skinType,
        is_pregnant: profile.pregnancy,
        strict_mode: profile.strictMode,
        sensitivity: profile.sensitivity,
        concerns: profile.concerns,
      }),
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
      } catch (e) {
        // Failed to parse json, keep status
      }

      throw new Error(errMsg);
    }

    const data = await response.json();
    return mapBackendResponseToAnalysisResult(data, text, productType, false);
  } catch (err: any) {
    throw err;
  }
}

export async function analyzePhotoThroughAPI(
  base64Image: string,
  productType: Subcategory,
  profile: UserProfile,
) {
  // Pre-filter: Check if image contains text before sending to server
  const textDetection = await detectTextInImage(base64Image);

  if (!textDetection.hasText) {
    throw new Error(
      "На фото не обнаружен текст. Пожалуйста, сфотографируйте этикетку с составом крупным планом.",
    );
  }

  const base64Data = base64Image.replace(
    /^data:image\/(png|jpeg|jpg);base64,/,
    "",
  );

  const formData = new FormData();
  // base64 to File
  const byteCharacters = atob(base64Data);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  const file = new File([byteArray], "image.jpg", { type: "image/jpeg" });

  formData.append("file", file);
  formData.append("product_type_id", getProductTypeId(productType).toString());
  if (profile.skinType) {
    formData.append("skin_type", profile.skinType);
  }
  formData.append("is_pregnant", profile.pregnancy.toString());
  formData.append("strict_mode", profile.strictMode.toString());
  formData.append("sensitivity", profile.sensitivity);
  for (const concern of profile.concerns) {
    formData.append("concerns", concern);
  }

  try {
    const response = await fetchWithAuth("/api/v1/analyze/photo", {
      method: "POST",
      body: formData,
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

    const data = await response.json();
    return mapBackendResponseToAnalysisResult(
      data,
      "Фотография",
      productType,
      true,
    );
  } catch (err: any) {
    throw err;
  }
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

export async function recognizeFrontPhotoObject(file: File) {
  try {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetchWithAuth("/api/v1/analyze/recognize_front", {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      let errMsg = `Server returned ${response.status}`;
      try {
        const errJson = await response.json();
        errMsg = errJson.detail || errMsg;
      } catch (e) {}
      throw new Error(errMsg);
    }
    const data = await response.json();
    return {
      brand: data.brand || "",
      productName: data.product_name || "",
      productTypeClue: data.product_type_clue || "",
      ingredientsText: data.ingredients_text || "",
    };
  } catch (err: any) {
    throw err;
  }
}

export async function analyzeRoutineThroughAPI(
  analysisIds: string[],
  profile: UserProfile,
) {
  try {
    const response = await fetchWithAuth("/api/v1/analyze/routine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        analysis_ids: analysisIds.map((id) => parseInt(id, 10)),
        skin_type: profile.skinType,
        is_pregnant: profile.pregnancy,
        strict_mode: profile.strictMode,
        sensitivity: profile.sensitivity,
        concerns: profile.concerns,
      }),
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

    const data = await response.json();
    return {
      overallCompatibility: data.overall_compatibility || 10,
      compatibilityLabel: data.compatibility_label || "Хорошая совместимость",
      conflicts: data.conflicts || [],
      synergies: data.synergies || [],
      aiConclusion: data.ai_conclusion || "",
      actionPlan: data.action_plan || [],
    };
  } catch (err: any) {
    throw err;
  }
}

export async function analyzeShelfThroughAPI(
  analysisIds: string[],
  profile: UserProfile,
): Promise<ShelfAnalysisResult> {
  const response = await fetchWithAuth("/api/v1/analyze/shelf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      analysis_ids: analysisIds.map((id) => parseInt(id, 10)),
      skin_type: profile.skinType,
      is_pregnant: profile.pregnancy,
      strict_mode: profile.strictMode,
      sensitivity: profile.sensitivity,
      concerns: profile.concerns,
    }),
  });
  if (!response.ok) {
    let errMsg = `Server returned ${response.status} ${response.statusText}`;
    try {
      const errJson = await response.json();
      if (errJson?.detail)
        errMsg =
          typeof errJson.detail === "string"
            ? errJson.detail
            : JSON.stringify(errJson.detail);
    } catch (e) {}
    throw new Error(errMsg);
  }
  const data = await response.json();
  return {
    shelfScore: data.shelf_score || 0,
    summary: data.summary || "",
    conflicts: data.conflicts || [],
    synergies: data.synergies || [],
    duplicateActives: data.duplicate_actives || [],
    missingSteps: data.missing_steps || [],
    recommendations: data.recommendations || [],
  };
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

export async function askSpiritAssistant(
  question: string,
  profile: UserProfile,
  history: SpiritChatMessage[] = [],
  onChunk?: (text: string) => void,
): Promise<SpiritAnswer> {
  const normalized = question.trim();

  // Prepare standard access token logic manually since fetchWithAuth doesn't easily support streams yet
  let token = localStorage.getItem("accessToken");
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
      include_history: true
    }),
  });

  if (response.status === 401) {
    // Attempt token refresh
    try {
      const refreshRes = await fetch("/api/v1/auth/refresh", { method: "POST" });
      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        localStorage.setItem("accessToken", refreshData.access_token);
        headers["Authorization"] = `Bearer ${refreshData.access_token}`;
        
        // Retry
        const retryResponse = await fetch("/api/v1/spirit/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({
            message: normalized,
            conversation_history: history
              .map((item) => ({ role: item.role, content: item.content }))
              .slice(-8),
            include_history: true
          }),
        });
        
        if (!retryResponse.ok) throw new Error("Retry failed");
        return await handleSpiritStream(retryResponse, onChunk);
      }
    } catch (e) {
      throw new Error("Authentication failed");
    }
  }

  if (!response.ok) {
    throw new Error(`Server returned ${response.status}`);
  }

  return await handleSpiritStream(response, onChunk);
}

async function handleSpiritStream(response: Response, onChunk?: (text: string) => void): Promise<SpiritAnswer> {
  if (!response.body) throw new Error("No response body");
  
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullAnswer = "";
  let modelUsed: "fallback" | "groq" = "fallback";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    
    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split("\n\n");
    
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        try {
          const data = JSON.parse(line.substring(6));
          if (data.type === "meta") {
            modelUsed = data.model_used === "groq" ? "groq" : "fallback";
          } else if (data.type === "chunk") {
            fullAnswer += data.content;
            if (onChunk) onChunk(data.content);
          } else if (data.type === "error") {
            console.error("Stream error:", data.content);
          }
        } catch (e) {
          // ignore parse errors for partial chunks
        }
      }
    }
  }

  return {
    answer: fullAnswer,
    cached: false,
    source: modelUsed,
  };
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

// Cosmetic Bag API
export async function parseCosmeticBagComposition(
  rawComposition: string,
  productType?: string,
): Promise<{ ingredients: Ingredient[]; summary: any }> {
  const response = await fetchWithAuth("/api/v1/cosmeticbag/parse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      raw_composition: rawComposition,
      product_type: productType,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || "Failed to parse composition");
  }

  return response.json();
}

export interface CosmeticBagAnalysisRequest {
  items: {
    id: string;
    name: string;
    product_type: string;
    ingredients: Ingredient[];
    time_of_day: string;
  }[];
  skin_type?: string;
  concerns?: string[];
  is_pregnant?: boolean;
  strict_mode?: boolean;
}

export interface CosmeticBagAnalysisResponse {
  overall_score: number;
  compatibility_score: number;
  goal_coverage: number;
  conflicts: {
    severity: "critical" | "warning" | "info";
    products: string[];
    reason: string;
    recommendation: string;
  }[];
  synergies: {
    products: string[];
    benefit: string;
    mechanism: string;
  }[];
  missing_steps: {
    step: string;
    importance: "critical" | "recommended";
    reason: string;
    suggested_products: string[];
  }[];
  routine_order: {
    am: { product_id: string; step: number; wait_time?: number }[];
    pm: { product_id: string; step: number; wait_time?: number }[];
  };
  weekly_schedule: {
    day: string;
    am: string[];
    pm: string[];
    notes?: string;
  }[];
  skin_type_match: number;
  concerns_addressed: string[];
  concerns_missed: string[];
  recommendations: string[];
  ai_conclusion?: string;
  /** v2: routine intelligence overlay — overlap detection / layering /
   *  photostability / seasonal advice. Optional, missing on legacy
   *  responses. */
  intelligence?: {
    overlaps: {
      active_class: string;
      label_ru: string;
      products: string[];
      severity: "low" | "medium" | "high";
      advice_ru: string;
    }[];
    am_layering: {
      order: number;
      product_name: string;
      layer_label_ru: string;
      wait_seconds: number;
      note_ru?: string | null;
    }[];
    pm_layering: {
      order: number;
      product_name: string;
      layer_label_ru: string;
      wait_seconds: number;
      note_ru?: string | null;
    }[];
    photostability_warnings: {
      product_name: string;
      issue_ru: string;
      severity: "low" | "medium" | "high";
    }[];
    seasonal: {
      season: "winter" | "spring" | "summer" | "autumn";
      notes: string[];
    } | null;
  };
}

export async function analyzeCosmeticBag(
  request: CosmeticBagAnalysisRequest,
): Promise<CosmeticBagAnalysisResponse> {
  const response = await fetchWithAuth("/api/v1/cosmeticbag/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || "Failed to analyze cosmetic bag");
  }

  return response.json();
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
