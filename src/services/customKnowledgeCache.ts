import { supabase } from '../lib/supabase';

export interface CustomKnowledgeRow {
  name: string;
  data: unknown;
}

type KnowledgeMap = Map<string, Record<string, unknown>>;

const CACHE_TTL_MS = 10 * 60 * 1000;
/** После неудачи пробуем снова скоро, а не через полный срок кэша. */
const RETRY_AFTER_MS = 30 * 1000;
/** Дольше этого разбор состава сервер не ждёт: сам анализ считается на устройстве. */
const MAX_WAIT_MS = 1500;
const STORAGE_KEY = 'inci-custom-knowledge';

let cached: KnowledgeMap | null = null;
let cachedUntil = 0;
let pending: Promise<KnowledgeMap> | null = null;
let generation = 0;

/** Правки ингредиентов из админки. Ошибка сервера — это ошибка, а не «правок нет». */
export async function fetchCustomKnowledgeRows(): Promise<CustomKnowledgeRow[]> {
  const { data, error } = await supabase.from('ingredient_knowledge_custom').select('name,data');
  if (error) throw error;
  return (data ?? []) as CustomKnowledgeRow[];
}

function toMap(rows: unknown): KnowledgeMap {
  const result: KnowledgeMap = new Map();
  if (!Array.isArray(rows)) return result;
  for (const row of rows as CustomKnowledgeRow[]) {
    if (
      !row ||
      typeof row.name !== 'string' ||
      !row.data ||
      typeof row.data !== 'object' ||
      Array.isArray(row.data)
    ) {
      continue;
    }
    result.set(row.name.toLowerCase(), row.data as Record<string, unknown>);
  }
  return result;
}

function readSaved(): KnowledgeMap {
  try {
    return toMap(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'));
  } catch {
    return new Map();
  }
}

function save(rows: CustomKnowledgeRow[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  } catch {
    // Нет места или хранилище закрыто: останемся с копией в памяти.
  }
}

/**
 * Правки из админки — общие для всех потребителей вкладки.
 *
 * Среди них есть исправления безопасности, поэтому без сети работает последняя
 * удачная копия, а не пустой список. И разбор не стоит на месте, пока сервер
 * молчит: ждём `MAX_WAIT_MS`, а поздний ответ подхватит следующий разбор.
 */
export function getCustomKnowledgeCache(
  loadRows: () => Promise<CustomKnowledgeRow[]> = fetchCustomKnowledgeRows,
): Promise<KnowledgeMap> {
  if (cached && Date.now() < cachedUntil) return Promise.resolve(cached);
  if (pending) return pending;

  const requestGeneration = generation;
  const keep = (map: KnowledgeMap, ttl: number): KnowledgeMap => {
    if (requestGeneration === generation) {
      cached = map;
      cachedUntil = Date.now() + ttl;
    }
    return map;
  };
  const useLastGood = () => keep(cached ?? readSaved(), RETRY_AFTER_MS);

  const request = loadRows().then(
    (rows) => {
      if (requestGeneration === generation) save(rows);
      return keep(toMap(rows), CACHE_TTL_MS);
    },
    () => useLastGood(),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<KnowledgeMap>((resolve) => {
    timer = setTimeout(() => resolve(useLastGood()), MAX_WAIT_MS);
  });
  const tracked = Promise.race([request, deadline]).finally(() => {
    clearTimeout(timer);
    if (pending === tracked) pending = null;
  });
  pending = tracked;
  return tracked;
}

export function invalidateCustomKnowledgeCache(): void {
  generation += 1;
  cached = null;
  cachedUntil = 0;
  pending = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Хранилище закрыто — сбрасывать нечего.
  }
}
