import { supabase } from "../lib/supabase";
import type { AnalysisResult } from "../types";

interface SharedAnalysisRow {
  share_id: string;
  analysis_data: AnalysisResult;
}

function isDuplicateKeyError(error: { code?: string } | null): boolean {
  return error?.code === "23505";
}

export async function saveSharedAnalysis(
  shareId: string,
  analysis: AnalysisResult,
): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return false;
  }

  const { error } = await supabase.from("shared_analysis").insert({
    share_id: shareId,
    created_by: user.id,
    analysis_data: analysis,
  });

  if (!error || isDuplicateKeyError(error)) {
    return true;
  }

  if (import.meta.env.DEV) {
    console.error("Failed to save shared analysis:", error);
  }

  return false;
}

export async function getSharedAnalysisById(
  shareId: string,
): Promise<AnalysisResult | null> {
  const { data, error } = await supabase
    .from("shared_analysis")
    .select("share_id, analysis_data")
    .eq("share_id", shareId)
    .maybeSingle();

  if (error) {
    if (import.meta.env.DEV) {
      console.error("Failed to fetch shared analysis:", error);
    }
    return null;
  }

  const row = data as SharedAnalysisRow | null;
  return row?.analysis_data ?? null;
}
