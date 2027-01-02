/**
 * Балл состава и «Подходит мне?» для строки списка. Полный разбор одной карточки
 * занимает миллисекунды, но список из сотни средств подвесил бы слабый телефон:
 * считаем по одному, только для того, что на экране, и помним ответ.
 */
import type { CosmeticBagItem, UserProfile } from '../types';
import { analyzeProductLocally } from './localAnalysisService';
import { analyzeCatalogProduct } from './match/catalogAnalysis';
import { formulaView } from './scoring/formulaView';
import { evaluatePersonalFit, type FitStatus } from './scoring/personalFit';

export interface ProductGlance {
  /** null — состав распознан слишком плохо, чтобы ставить число. */
  score: number | null;
  fit: FitStatus;
  /** Самая важная причина, если ответ не «да». */
  because: string | null;
}

export type GlanceSubject =
  | { catalogId: string }
  | {
      item: Pick<
        CosmeticBagItem,
        'id' | 'name' | 'productType' | 'rawComposition' | 'compositionComplete'
      >;
    };

/** Всё, что меняет ответ. Имя и тема на него не влияют. */
export const glanceProfileKey = (p: UserProfile): string =>
  JSON.stringify([
    p.language,
    p.personalized,
    p.skinType,
    p.sensitivity,
    p.concerns,
    p.allergies,
    p.pregnancy,
    p.hairType,
    p.curlType,
    p.scalpType,
    p.colorTreated,
    p.hairConcerns,
  ]);

/** Меняется вместе с составом: правка средства на полке даёт новый ответ. */
export const subjectKey = (s: GlanceSubject): string =>
  'catalogId' in s
    ? s.catalogId
    : `own:${s.item.productType}:${s.item.compositionComplete}:${s.item.rawComposition}`;

let cacheProfile = '';
const cache = new Map<string, ProductGlance | null>();
const queue: Array<() => Promise<void>> = [];
let running = false;

async function drain(): Promise<void> {
  if (running) return;
  running = true;
  while (queue.length > 0) {
    await queue.shift()!();
    // Отдаём управление между разборами, иначе прокрутка дёргается.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  running = false;
}

async function compute(
  subject: GlanceSubject,
  profile: UserProfile,
): Promise<ProductGlance | null> {
  const lang = profile.language === 'en' ? 'en' : 'ru';
  let analysis;
  if ('catalogId' in subject) {
    const found = await analyzeCatalogProduct(subject.catalogId, profile);
    if (!found) return null;
    analysis = found.analysis;
  } else {
    const { item } = subject;
    if (!item.rawComposition?.trim()) return null;
    analysis = await analyzeProductLocally(
      item.rawComposition,
      item.productType,
      item.productType,
      profile,
      item.name,
    );
  }
  const fit = evaluatePersonalFit(analysis, profile, lang);
  // Неполный список ушедшего средства: «подходит» по нему не скажешь.
  if ('item' in subject && subject.item.compositionComplete === false && fit.status === 'good')
    return { score: null, fit: 'unknown', because: null };
  return {
    score: analysis.scoreWithheld ? null : formulaView(analysis).overallScore,
    fit: fit.status,
    because: fit.reasons.find((reason) => reason.verdict !== 'good')?.title ?? null,
  };
}

/** Готовый ответ, если его уже считали для этого профиля. */
export function peekGlance(subject: GlanceSubject, profile: UserProfile) {
  return cacheProfile === glanceProfileKey(profile) ? cache.get(subjectKey(subject)) : undefined;
}

export function requestGlance(
  subject: GlanceSubject,
  profile: UserProfile,
  isWanted: () => boolean = () => true,
): Promise<ProductGlance | null | undefined> {
  const profileKey = glanceProfileKey(profile);
  if (cacheProfile !== profileKey) {
    cache.clear();
    cacheProfile = profileKey;
  }
  const key = subjectKey(subject);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  return new Promise((resolve) => {
    queue.push(async () => {
      if (cache.has(key) && cacheProfile === profileKey) return resolve(cache.get(key));
      if (!isWanted()) return resolve(undefined);
      // Сбой (нет сети, не загрузилась база) не ответ: не запоминаем, спросят ещё раз.
      const answer = await compute(subject, profile).catch(() => undefined);
      if (answer !== undefined && cacheProfile === profileKey) cache.set(key, answer);
      resolve(answer);
    });
    void drain();
  });
}
