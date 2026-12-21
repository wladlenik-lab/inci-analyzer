import { supabase } from '../lib/supabase';
import type { AnalysisResult } from '../types';

/**
 * Metadata-only row matching 001_consolidated_schema.
 * Full analysis data lives in the client's IndexedDB; Supabase
 * stores only a lightweight preview for share links.
 */
interface SharedAnalysisRow {
  share_id: string;
  product_name: string;
  product_type: string | null;
  overall_score: number | null;
  ingredient_count: number | null;
  created_at?: string | null;
}

function isDuplicateKeyError(error: { code?: string } | null): boolean {
  return error?.code === '23505';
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

  // SEC-10: запись только через RPC — created_by = auth.uid() и expires_at =
  // now() + 30 дней выставляет сервер, клиент не может создать вечную шару.
  // ENG-03: при низком распознавании балл не публикуем (null), а не вводим
  // получателя ссылки в заблуждение числом-гаданием.
  const { error } = await supabase.rpc('create_shared_analysis', {
    p_share_id: shareId,
    p_product_name: analysis.productTypeRu || analysis.productType || 'Product',
    p_product_type: analysis.productType || null,
    p_overall_score: analysis.scoreWithheld ? null : (analysis.overallScore ?? null),
    p_ingredient_count: analysis.ingredients?.length ?? null,
  });

  if (!error || isDuplicateKeyError(error)) {
    return true;
  }

  if (import.meta.env.DEV) {
    console.error('Failed to save shared analysis:', error);
  }

  return false;
}

/**
 * Fetches metadata-only shared analysis from Supabase.
 * Returns a partial AnalysisResult reconstructed from the stored
 * preview columns, or null if not found / expired.
 */
export async function getSharedAnalysisById(shareId: string): Promise<
  | (Pick<AnalysisResult, 'id' | 'productType' | 'productTypeRu'> & {
      /** null = балл не публиковался (низкое распознавание, ENG-03). */
      overallScore: number | null;
      /** Реальная дата создания шары (FE-01: не фабрикуем new Date()). */
      createdAt: string | null;
    })
  | null
> {
  // SEC-10: точечное чтение через RPC вместо SELECT-политики USING (true),
  // которая позволяла анониму сдампить всю таблицу с UUID авторов.
  const { data, error } = await supabase.rpc('get_shared_analysis', { p_share_id: shareId });

  if (error) {
    if (import.meta.env.DEV) {
      console.error('Failed to fetch shared analysis:', error);
    }
    return null;
  }

  const row = (Array.isArray(data) ? data[0] : data) as SharedAnalysisRow | null | undefined;
  if (!row) return null;

  return {
    id: row.share_id,
    productType: row.product_type ?? '',
    productTypeRu: row.product_name,
    overallScore: row.overall_score ?? null,
    createdAt: row.created_at ?? null,
  };
}
