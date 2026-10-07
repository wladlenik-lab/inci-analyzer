/**
 * verificationQueueService.ts — очередь верификации неизвестных INCI (шаг 12).
 *
 * Поток данных:
 *  1. Парсер (parseRawCompositionLocally) сообщает имена, которых нет в базе;
 *  2. имена нормализуются (ingestRegistry) и агрегируются локально
 *     (localStorage) — работает и у гостей;
 *  3. при логине агрегат уезжает в Supabase через RPC
 *     report_unknown_ingredients (анонимных записей в БД нет — нет и спам-вектора);
 *  4. админ видит очередь через admin_list_verification_queue и копирует список.
 *
 * `reason` (миграция 013) различает два сигнала, которые раньше были неотличимы:
 * имени нет в реестре — надо искать INCI и категорию COSING; имя есть, но без
 * экспертных данных — надо только курировать характеристики. Прежняя версия
 * вела оба через один вызов, и админ чинил не то.
 */

import { normalizeIngredientName } from '../data/ingestRegistry';
import { supabase } from '../lib/supabase';

const STORAGE_KEY = 'inci-verification-queue-v1';
/** Защита от бесконечного роста: держим топ по счётчику. */
const MAX_ENTRIES = 500;

export type QueueReason = 'unknown' | 'thin';

export interface QueueEntry {
  count: number;
  lastSeen: string;
  example?: string;
  reason?: QueueReason;
}

export type QueueMap = Record<string, QueueEntry>;

export function readVerificationQueue(): QueueMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as QueueMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeVerificationQueue(map: QueueMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // quota/private mode — очередь не критична, молча пропускаем
  }
}

/**
 * Зарегистрировать неизвестные ингредиенты из разбора состава.
 * Пустые/короткие токены игнорируются; имена канонизируются, чтобы
 * «Aqua/Water» и «aqua» не плодили дубликаты.
 */
export function reportUnknownIngredients(names: string[]): void {
  enqueueNames(names, 'unknown');
}

/**
 * Волна 1: ингредиент распознан, но НЕ имеет экспертных данных
 * (evidenceTier !== 'expert'). Это сигнал к курированию по реальной
 * встречаемости. Использует ТОТ ЖЕ bounded-механизм (локальная агрегация +
 * cap + flush одним RPC на логине), поэтому рост таблицы ограничен числом
 * различных имён и не зависит от числа пользователей (free-tier safe).
 */
export function reportThinIngredients(names: string[]): void {
  enqueueNames(names, 'thin');
}

/** Общая агрегация имён в локальную очередь курирования (bounded, cap MAX_ENTRIES). */
function enqueueNames(names: string[], reason: QueueReason): void {
  if (!names.length) return;
  const map = readVerificationQueue();
  const now = new Date().toISOString();

  for (const raw of names) {
    const name = normalizeIngredientName(raw);
    if (!name || name.length < 3) continue;
    const prev = map[name];
    map[name] = {
      count: (prev?.count ?? 0) + 1,
      lastSeen: now,
      example: prev?.example ?? raw,
      // «нет в реестре» не перетирается «есть, но тоще»: первое важнее,
      // сервер держит то же правило (миграция 013).
      reason: prev?.reason === 'unknown' || reason === 'unknown' ? 'unknown' : reason,
    };
  }

  // Eviction: оставляем топ-MAX_ENTRIES по счётчику.
  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => map[a].count - map[b].count)
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((k) => delete map[k]);
  }

  writeVerificationQueue(map);
}

export function verificationQueueSize(): number {
  return Object.keys(readVerificationQueue()).length;
}

export function clearVerificationQueue(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}

/**
 * Отправить локальный агрегат в Supabase (вызывается после логина).
 * Успех очищает локальную очередь; ошибка оставляет её до следующей попытки.
 */
export async function flushVerificationQueue(): Promise<boolean> {
  const map = readVerificationQueue();
  const entries = Object.entries(map).map(([name, e]) => ({
    name,
    count: e.count,
    example: e.example ?? null,
    reason: e.reason ?? 'unknown',
  }));
  if (entries.length === 0) return true;

  try {
    // entries передаём массивом: PostgREST сам сериализует в jsonb.
    const { error } = await supabase.rpc('report_unknown_ingredients', { entries });
    if (error) {
      if (import.meta.env.DEV) console.error('Verification queue flush failed:', error);
      return false;
    }
    clearVerificationQueue();
    return true;
  } catch (err) {
    if (import.meta.env.DEV) console.error('Verification queue flush error:', err);
    return false;
  }
}
