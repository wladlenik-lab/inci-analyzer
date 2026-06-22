import {
  UserProfile,
  Subcategory,
  ProgressEntry,
  SpiritChatMessage,
  SpiritAnswer,
} from "../types";
import { supabase } from "../lib/supabase";
import { askSpirit } from "./spirit/spiritService";
import { withRetry } from "../utils/retry";
import { analyzeProductWithRouter } from "./ProductAnalyzerRouter";

const MIN_WORDS_THRESHOLD = 5;

export const detectTextInImage = async (
  _imageData: string,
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

export async function analyzeTextThroughAPI(
  text: string,
  productType: Subcategory,
  profile: UserProfile,
) {
  // Phase 2+: Use specialized analyzers when available, fallback to legacy
  return analyzeProductWithRouter({
    rawComposition: text,
    productType,
    profile,
  });
}

// Photo OCR is handled locally in PhotoScannerModal.tsx via Tesseract.js.
// This function is kept as a no-op stub for backward compatibility.
export async function analyzePhotoThroughAPI(
  _base64Image: string,
  _productType: Subcategory,
  _profile: UserProfile,
) {
  throw new Error(
    "Photo analysis is handled locally via the camera scanner. Please use the photo scan button on the input screen.",
  );
}

export async function fetchBarcodeProduct(barcode: string) {
  try {
    const response = await fetch(
      `https://world.openbeautyfacts.org/api/v2/product/${barcode}.json`,
    );
    if (!response.ok) {
      throw new Error('Product not found');
    }
    return await response.json();
  } catch (err: any) {
    throw err;
  }
}


export async function askSpiritAssistant(
  question: string,
  profile: UserProfile,
  history: SpiritChatMessage[] = [],
  cosmeticBag: any[] = [],
  seasonalNotes: string[] = [],
  routineAnalysis: any = null,
  onChunk?: (text: string) => void,
): Promise<SpiritAnswer> {
  const normalized = question.trim();

  // Delegate to Spirit AI Expert System (rule-based, local)
  const result = await askSpirit(normalized, profile, history, cosmeticBag, seasonalNotes, routineAnalysis);
  if (onChunk) onChunk(result.answer);
  return result;
}

const PROGRESS_CLIENT_KEY = "inci-progress-client-id";
function getProgressClientId() {
  let id = localStorage.getItem(PROGRESS_CLIENT_KEY);
  if (!id) {
    id = `client_${crypto.randomUUID()}`;
    localStorage.setItem(PROGRESS_CLIENT_KEY, id);
  }
  return id;
}

export async function fetchProgressEntries(): Promise<ProgressEntry[]> {
  const { data, error } = await supabase
    .from("progress_entries")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error('Unable to load your progress');
  return (data || []).map((item: any) => ({
    id: item.id,
    clientId: item.client_id,
    analysisId: item.analysis_id ?? undefined,
    moodScore: item.mood_score,
    symptomLevel: item.symptom_level,
    note: item.note || "",
    photoUrl: item.photo_url || undefined,
    createdAt: item.created_at,
  }));
}

export async function createProgressEntry(payload: {
  moodScore: number;
  symptomLevel: number;
  note?: string;
  photoUrl?: string;
  analysisId?: string | number;
}): Promise<ProgressEntry> {
  const { data, error } = await supabase
    .from("progress_entries")
    .insert({
      client_id: getProgressClientId(),
      analysis_id: payload.analysisId ?? null,
      mood_score: payload.moodScore,
      symptom_level: payload.symptomLevel,
      note: payload.note || "",
      photo_url: payload.photoUrl || null,
    })
    .select()
    .single();
  if (error) throw new Error('Unable to save your progress');
  return {
    id: data.id,
    clientId: data.client_id,
    analysisId: data.analysis_id ?? undefined,
    moodScore: data.mood_score,
    symptomLevel: data.symptom_level,
    note: data.note || "",
    photoUrl: data.photo_url || undefined,
    createdAt: data.created_at,
  };
}

export async function deleteProgressEntries(): Promise<number> {
  const { data, error } = await supabase
    .from("progress_entries")
    .delete()
    .neq("id", 0); // delete all rows for current user (RLS handles scope)
  if (error) throw new Error('Unable to delete progress entries');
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
  const { data: sessionData } = await withRetry(() => Promise.resolve(supabase.auth.getSession()));
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) {
    throw new Error('Please sign in to continue');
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
    throw new Error(err.error || 'Unable to delete account');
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
  let localState: Record<string, unknown> = { history: [] };
  try {
    const raw = localStorage.getItem("inci-analyzer-storage");
    localState = raw ? JSON.parse(raw) : { history: [] };
  } catch {
    localState = { history: [], parseError: true };
  }
  const { data: progressData, error: progressError } = await supabase
    .from("progress_entries")
    .select("*");
  if (progressError) throw new Error('Unable to load your data');

  const { data: profileData, error: profileError } = await supabase
    .from("user_profiles")
    .select("*");
  if (profileError) throw new Error('Unable to load your profile');

  const exportPayload = {
    exportedAt: new Date().toISOString(),
    localState,
    progressEntries: progressData || [],
    userProfiles: profileData || [],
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
