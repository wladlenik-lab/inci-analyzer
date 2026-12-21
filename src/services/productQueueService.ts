/**
 * productQueueService.ts — очередь СРЕДСТВ, которых нет в каталоге (миграция 013).
 *
 * ЗАЧЕМ. Очередь ингредиентов (verificationQueueService) отвечает на вопрос
 * «какого ИМЕНИ не хватает в базе знаний», но не отвечает на «какого СРЕДСТВА
 * нет в каталоге». Пользовательский фидбек 07.10.2026 был именно про второе:
 * «не может предложить нормальное средство, а пишет, что не нашёл, хотя в базе
 * много чего есть». Пополнять каталог было нечем — админ не видел спрос.
 *
 * ЧТО ПОПАДАЕТ В ОЧЕРЕДЬ. Только честно незамеченный спрос:
 *   • поиск «Мэтча», который не дал ответа;
 *   • марка, написанная человеком, которой нет в каталоге (brandGuess).
 * Это не «введённые составы» и не история анализов: в БД уезжает строка поиска
 * и счётчик встреч, без связей с аккаунтом (см. п. 2.3 «Оферты»).
 *
 * МЕХАНИЗМ тот же, что у ингредиентной очереди, и по той же причине: локальная
 * агрегация работает и у гостя, а на сервер уходит один пакетный RPC после
 * логина. Рост таблицы ограничен числом различных строк (cap + evict by count),
 * а не числом пользователей — free-tier safe.
 */

import { supabase } from '../lib/supabase';

const STORAGE_KEY = 'inci-product-queue-v1';
/** Верх записей на устройстве: топ по частоте, остальное отсекается. */
const MAX_ENTRIES = 300;

export interface ProductQueueEntry {
  count: number;
  lastSeen: string;
  brand?: string;
}

export type ProductQueueMap = Record<string, ProductQueueEntry>;

/** Нормализация ключа строки: тот же смысл, что `trim + collapse` в RPC миграции 013. */
export function normalizeQueryKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function readProductQueue(): ProductQueueMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ProductQueueMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeProductQueue(map: ProductQueueMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // quota/private mode — очередь не критична, молча пропускаем
  }
}

/**
 * Записать спрос, на который каталог не ответил.
 * `query` — строка поиска целиком, `brand` — марка, если мы её узнали.
 */
export function reportUnmatchedSearch(query: string, brand?: string): void {
  const key = normalizeQueryKey(query);
  if (key.length < 3) return;

  const map = readProductQueue();
  const prev = map[key];
  map[key] = {
    count: (prev?.count ?? 0) + 1,
    lastSeen: new Date().toISOString(),
    brand: brand ? normalizeQueryKey(brand) || prev?.brand : prev?.brand,
  };

  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => map[a].count - map[b].count)
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((k) => delete map[k]);
  }

  writeProductQueue(map);
}

export function productQueueSize(): number {
  return Object.keys(readProductQueue()).length;
}

export function clearProductQueue(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}

/**
 * Отправить локальный агрегат в Supabase (вызывается после логина вместе с
 * flushVerificationQueue). Успех очищает очередь; ошибка оставляет её до
 * следующей попытки — гостевой счёт не должен теряться из-за сети.
 */
export async function flushProductQueue(): Promise<boolean> {
  const map = readProductQueue();
  const entries = Object.entries(map).map(([query, e]) => ({
    query,
    count: e.count,
    brand: e.brand ?? null,
  }));
  if (entries.length === 0) return true;

  try {
    const { error } = await supabase.rpc('report_unknown_products', { entries });
    if (error) {
      if (import.meta.env.DEV) console.error('Product queue flush failed:', error);
      return false;
    }
    clearProductQueue();
    return true;
  } catch (err) {
    if (import.meta.env.DEV) console.error('Product queue flush error:', err);
    return false;
  }
}

// ── 9.2: User-initiated error reports ("Сообщить об ошибке") ────────────────

export type IssueReason =
  | 'wrong_inci'
  | 'wrong_category'
  | 'wrong_ingredient'
  | 'outdated_formula'
  | 'other';

const ISSUE_RL_KEY = 'inci-issue-report-rl-v1';
const ISSUE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const ISSUE_MAX_PER_WINDOW = 5;
const ISSUE_DUPLICATE_COOLDOWN_MS = 30 * 1000;

interface IssueRateRecord {
  ts: number;
  target: string;
}

function readIssueRateLog(): IssueRateRecord[] {
  try {
    const raw = localStorage.getItem(ISSUE_RL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as IssueRateRecord[]) : [];
  } catch {
    return [];
  }
}

function writeIssueRateLog(records: IssueRateRecord[]): void {
  try {
    localStorage.setItem(ISSUE_RL_KEY, JSON.stringify(records));
  } catch {
    /* quota/private mode */
  }
}

export function resetIssueReportRateLimitForTests(): void {
  try {
    localStorage.removeItem(ISSUE_RL_KEY);
  } catch {
    /* noop */
  }
}

export interface ReportIssueInput {
  targetType: 'formula' | 'catalog';
  label: string;
  brand?: string;
  reason: IssueReason;
  details?: string;
  isAuthenticated?: boolean;
  now?: number;
}

export interface ReportIssueResult {
  ok: boolean;
  rateLimited?: boolean;
  reason?: 'quota' | 'duplicate' | 'invalid';
}

/**
 * Queue a structured formula/catalog error report into the existing
 * `product_verification_queue` pipeline with strict client-side rate limiting
 * (5/hour + 30s duplicate cooldown) and length capping to match DB CHECK limits.
 */
export function reportProductIssue(input: ReportIssueInput): ReportIssueResult {
  const cleanLabel = normalizeQueryKey(input.label);
  if (cleanLabel.length < 2) {
    return { ok: false, reason: 'invalid' };
  }

  const now = input.now ?? Date.now();
  const recent = readIssueRateLog().filter((r) => now - r.ts < ISSUE_WINDOW_MS);

  if (recent.length >= ISSUE_MAX_PER_WINDOW) {
    writeIssueRateLog(recent);
    return { ok: false, rateLimited: true, reason: 'quota' };
  }

  const targetSig = `${input.targetType}:${input.reason}:${cleanLabel.slice(0, 60)}`;
  if (recent.some((r) => r.target === targetSig && now - r.ts < ISSUE_DUPLICATE_COOLDOWN_MS)) {
    return { ok: false, rateLimited: true, reason: 'duplicate' };
  }

  const note = input.details ? normalizeQueryKey(input.details).slice(0, 48) : '';
  const encoded = note
    ? `issue:${input.reason}:${cleanLabel.slice(0, 48)} | ${note}`
    : `issue:${input.reason}:${cleanLabel.slice(0, 90)}`;

  reportUnmatchedSearch(encoded.slice(0, 118), input.brand);
  writeIssueRateLog([...recent, { ts: now, target: targetSig }]);

  if (input.isAuthenticated) {
    void flushProductQueue();
  }

  return { ok: true };
}
