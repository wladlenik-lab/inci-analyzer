import { supabase } from '../lib/supabase';
import type { ProductRating } from '../types';

/**
 * Service to handle community ratings for analyzed products.
 * Uses a deterministic SHA-256 hash of (rawComposition + productType) as product identifier.
 *
 * Design rationale:
 * - Hashing the RAW (unnormalized) composition ensures "Water, SLES" vs "Aqua, SLES"
 *   produce different hashes — they are different brand products.
 * - Including productType prevents cross-category collisions (same INCI in shampoo vs cream).
 * - Trimming + lowercasing eliminates trivial differences (trailing spaces, casing).
 */

/**
 * Generate a deterministic SHA-256 hash for a product.
 * Identical raw composition + product type → same hash (ratings aggregate).
 * Different raw text or product type → different hash (no collisions).
 */
export async function hashProduct(rawComposition: string, productType: string): Promise<string> {
  const input = `${rawComposition.trim().toLowerCase()}::${productType.trim().toLowerCase()}`;
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getProductRating(hash: string): Promise<ProductRating> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Fetch aggregate stats
    const { data: stats, error: statsError } = await supabase
      .from('product_ratings')
      .select('rating')
      .eq('product_hash', hash);

    if (statsError) throw statsError;

    const totalVotes = stats?.length || 0;
    const averageRating =
      totalVotes > 0 ? stats.reduce((acc, curr) => acc + curr.rating, 0) / totalVotes : 0;

    // Fetch user's own rating if authenticated
    let userVote: number | undefined;
    if (user) {
      const { data: userRating, error: userError } = await supabase
        .from('product_ratings')
        .select('rating')
        .eq('product_hash', hash)
        .eq('user_id', user.id)
        .maybeSingle();

      if (!userError && userRating) {
        userVote = userRating.rating;
      }
    }

    return {
      id: hash,
      averageRating: Number(averageRating.toFixed(1)),
      totalVotes,
      userVote,
    };
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('Failed to fetch product rating:', err);
    }
    return { id: hash, averageRating: 0, totalVotes: 0 };
  }
}

export async function rateProduct(hash: string, rating: number): Promise<boolean> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;

    const { error } = await supabase.from('product_ratings').upsert(
      {
        product_hash: hash,
        user_id: user.id,
        rating: rating,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'product_hash,user_id',
      },
    );

    if (error) throw error;
    return true;
  } catch (err) {
    if (import.meta.env.DEV) {
      console.error('Failed to save product rating:', err);
    }
    return false;
  }
}
