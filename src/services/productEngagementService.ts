/**
 * productEngagementService.ts — обезличенный отклик в «Мэтче» (миграция 014).
 *
 * ЗАЧЕМ. Сортировка «по популярности» строилась на синтетическом `pop`, и у 936
 * карточек из 1413 это было одно число — то есть порядок решался id каталога и
 * человек видел один и тот же список (фидбек 13.10.2026). Реальный балл
 * востребованности возможен только из наблюдений: открыл, положил в косметичку,
 * взял в рутину, скопировал название.
 *
 * ЧТО УЕЗЖАЕТ НА СЕРВЕР. Только (день, id карточки, тип действия, счётчик):
 * ни user_id, ни строки запроса, ни связи с аккаунтом — см. заголовок миграции
 * 014 и п. 2.3 «Оферты» (`src/constants/legal.ts`).
 *
 * МЕХАНИЗМ тот же, что у очереди средств: локальная агрегация работает и у
 * гостя, на сервер уходит один пакет после логина. Ошибки сети молча оставляют
 * агрегат до следующей попытки — счёт не должен теряться из-за офлайна.
 */

import { supabase } from '../lib/supabase';
import { useInterest, type InterestEvent } from './interest/interestStore';

const STORAGE_KEY = 'inci-product-engagement-v1';
/** Верх записей на устройстве: топ по частоте, остальное отсекается. */
const MAX_ENTRIES = 400;

export const ENGAGEMENT_EVENTS = [
  'card_view',
  'add_bag',
  'wishlist',
  'compare',
  'routine_pick',
  'copy_name',
] as const;

export type EngagementEvent = (typeof ENGAGEMENT_EVENTS)[number];

interface Entry {
  count: number;
  day: string;
  brand?: string;
}

type Map_ = Record<string, Entry>;

/** Чему то же действие учит личную подборку. Это остаётся на устройстве. */
const TASTE_OF: Record<EngagementEvent, InterestEvent> = {
  card_view: 'opened',
  compare: 'opened',
  copy_name: 'liked',
  wishlist: 'liked',
  add_bag: 'added',
  routine_pick: 'added',
};

const keyOf = (productKey: string, event: EngagementEvent): string => `${event}|${productKey}`;

/** ISO-дата без времени: день — минимальная гранулярность наблюдения. */
export function engagementDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function readEngagement(): Map_ {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Map_;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeEngagement(map: Map_): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* quota / private mode — счёт не критичен, молча пропускаем */
  }
}

/**
 * Заметить действие человека над карточкой.
 *
 * Вызывается из UI «Мэтча» там, где решение принято руками: открыть, в
 * косметичку, в избранное, в сравнение, в рутину, копировать название. Событие
 * НЕ отправляется сразу — только копится в агрегате, иначе разговор с сетью
 * случался бы на каждый тап.
 */
export function recordEngagement(productKey: string, event: EngagementEvent, brand?: string): void {
  const id = (productKey ?? '').trim();
  if (id.length < 3) return;
  useInterest.getState().note('products', id, TASTE_OF[event]);
  const map = readEngagement();
  const key = keyOf(id, event);
  const day = engagementDay();
  const prev = map[key];
  // Агрегат живёт в окне текущих 30 дней (сервер старше отбрасывает дату):
  // запись недельной давности не должна тихо превратиться во «вчерашний спрос».
  map[key] = {
    count: (prev?.count ?? 0) + 1,
    day,
    brand: brand ?? prev?.brand,
  };

  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => map[a].count - map[b].count)
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((k) => delete map[k]);
  }
  writeEngagement(map);
}

export function engagementSize(): number {
  return Object.keys(readEngagement()).length;
}

export function clearEngagement(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}

/**
 * Отправить накопленное (после логина, вместе с `flushProductQueue`).
 * Успех очищает агрегат; ошибка оставляет его — гостевой счёт не теряется.
 */
export async function flushEngagement(): Promise<boolean> {
  const map = readEngagement();
  const entries = Object.entries(map).map(([key, e]) => {
    const [event, ...rest] = key.split('|');
    return {
      productKey: rest.join('|'),
      event,
      count: e.count,
      day: e.day,
      brand: e.brand ?? null,
    };
  });
  if (entries.length === 0) return true;

  try {
    const { error } = await supabase.rpc('report_product_events', { entries });
    if (error) {
      if (import.meta.env.DEV) console.error('Product engagement flush failed:', error);
      return false;
    }
    clearEngagement();
    return true;
  } catch (err) {
    if (import.meta.env.DEV) console.error('Product engagement flush error:', err);
    return false;
  }
}
