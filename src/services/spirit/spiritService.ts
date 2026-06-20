/**
 * Spirit Service — main orchestrator for the Spirit AI Expert System.
 *
 * Replaces the old generateLocalSpiritResponse in apiClient.ts.
 * Pipeline: classify intent → extract entities → enrich from knowledge → build response.
 */

import { UserProfile, SpiritChatMessage, SpiritAnswer } from '../../types';
import { classifyIntent } from './intentClassifier';
import { extractEntities } from './entityExtractor';
import { buildResponse, ResponseContext } from './responseBuilder';
import { isCosingLoaded, loadCosingData } from '../cosingLoader';

export type { SpiritAnswer };

export type { SpiritChatMessage };

/**
 * Process a Spirit AI question using the local expert system.
 *
 * @param question - User's question
 * @param profile - User profile (skin type, concerns, etc.)
 * @param history - Previous chat messages
 * @param cosmeticBag - User's cosmetic products
 * @param seasonalNotes - User's seasonal notes
 * @param routineAnalysis - Optional routine analysis data
 */
export async function askSpirit(
  question: string,
  profile: UserProfile,
  _history: SpiritChatMessage[] = [],
  cosmeticBag: any[] = [],
  seasonalNotes: string[] = [],
  _routineAnalysis: any = null,
): Promise<SpiritAnswer> {
  const normalized = question.trim();
  if (!normalized) {
    return {
      answer: buildEmptyResponse(),
      cached: false,
      source: 'local-expert',
    };
  }

  // Ensure the ingredient database is ready so entity extraction can resolve names
  if (!isCosingLoaded()) {
    await loadCosingData();
  }

  // 1. Classify intent
  const intent = classifyIntent(normalized);

  // 2. Extract entities (ingredients, product types, concerns)
  const entities = await extractEntities(normalized);

  // 3. Build response context from profile + cosmetic bag
  const context: ResponseContext = {
    cosmeticBag: mapCosmeticBag(cosmeticBag),
    profile: mapProfile(profile),
    seasonalNotes,
  };

  // 4. Build formatted response
  const response = await buildResponse(intent, entities, context);

  return {
    answer: response,
    cached: false,
    source: 'local-expert',
  };
}

// ─── Context mappers ───────────────────────────────────────────────────────────

function mapProfile(profile: UserProfile): ResponseContext['profile'] {
  return {
    skinType: profile.skinType,
    concerns: profile.concerns ?? [],
    isPregnant: profile.pregnancy ?? false,
    isSensitive: profile.sensitivity === 'high',
  };
}

function mapCosmeticBag(bag: any[]): ResponseContext['cosmeticBag'] {
  if (!bag || bag.length === 0) return [];
  return bag.map(item => ({
    name: item.name ?? item.productName ?? 'Без названия',
    ingredients: item.ingredients ?? item.ingredientList ?? [],
  }));
}

function buildEmptyResponse(): string {
  return 'Напишите ваш вопрос — например, *«что такое ретинол?»* или *«анализ моей рутины»*. Напишите *«помощь»* для полного списка команд.';
}
