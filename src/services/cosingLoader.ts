/**
 * cosingLoader.ts
 *
 * Loads the official COSING 2026 ingredient database and initializes the
 * resolver cache. Called once on app startup (scheduled on idle) and awaited
 * by analysis/search entry points via ensureCosingLoaded().
 *
 * Fast path: a Web Worker (cosingWorker.ts) decodes the compact payload,
 * applies the knowledge overlay, precomputes lowercase lookups and builds the
 * resolver Maps OFF the main thread, caching the decoded payload in IndexedDB
 * so repeat visits skip both the download and the CPU work.
 * Fallback: same transform on the main thread (no Worker / Worker failure).
 *
 * The pure transform lives in cosingDecode.ts so both paths are identical.
 */

import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { adoptIngredientsCache } from './cosingResolver';
import {
  decodeAll,
  buildIndexes,
  type CompactEntry,
  type KnowledgeOverlayEntry,
} from './cosingDecode';

let initialized = false;
let loadPromise: Promise<void> | null = null;

const WORKER_TIMEOUT_MS = 30000;

function loadInWorker(): Promise<void> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./cosingWorker.ts', import.meta.url), { type: 'module' });
    const timeout = setTimeout(() => {
      worker.terminate();
      reject(new Error('cosing worker timeout'));
    }, WORKER_TIMEOUT_MS);

    worker.onmessage = (e: MessageEvent) => {
      clearTimeout(timeout);
      const data = (e.data ?? {}) as {
        cache?: Map<string, IngredientDBEntry>;
        index?: Map<string, IngredientDBEntry>;
      };
      worker.terminate();
      if (!data.cache || !data.index) {
        reject(new Error('cosing worker returned empty cache'));
        return;
      }
      adoptIngredientsCache(data.cache, data.index);
      initialized = true;
      resolve();
    };
    worker.onerror = (err) => {
      clearTimeout(timeout);
      worker.terminate();
      reject(err);
    };
  });
}

async function loadOnMainThread(): Promise<void> {
  const [cosingMod, knowledgeMod] = await Promise.all([
    import('../data/cosing-compiled.json'),
    import('../data/ingredient-knowledge.json').catch(() => null),
  ]);
  const compact = (cosingMod.default ?? cosingMod) as unknown as CompactEntry[];
  const overlay = knowledgeMod
    ? ((knowledgeMod.default ?? knowledgeMod) as Record<string, KnowledgeOverlayEntry>)
    : null;
  const entries = decodeAll(compact, overlay);
  const { cache, index } = buildIndexes(entries);
  adoptIngredientsCache(cache, index);
  initialized = true;
}

/**
 * Load COSING data and initialize the resolver cache.
 * Safe to call multiple times — only initializes once.
 */
export function loadCosingData(): Promise<void> {
  if (initialized) return Promise.resolve();
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      if (typeof Worker !== 'undefined') {
        await loadInWorker();
        return;
      }
      throw new Error('Worker unavailable');
    } catch {
      await loadOnMainThread();
    }
  })();
  // FE-05: неудачная загрузка не должна кэшироваться навсегда — сбрасываем
  // loadPromise при ошибке, чтобы следующая попытка реально перезагрузила данные.
  loadPromise.catch(() => {
    loadPromise = null;
  });
  return loadPromise;
}

/** Await-able gate for analysis/search: resolves once the cache is ready. */
export function ensureCosingLoaded(): Promise<void> {
  return loadCosingData();
}

/** Whether the COSING cache has been initialized. */
export function isCosingLoaded(): boolean {
  return initialized;
}

// Имя базы/стора обязано совпадать с cosingWorker.ts (worker-скрипт нельзя
// импортировать на main thread — он сразу запускает main()).
const CACHE_DB_NAME = 'inci-cosing-cache';
const CACHE_STORE = 'decoded';

/**
 * FE-02: «Очистить кэш» — реальное удаление декодированного COSING-кэша
 * (ВСЕХ версионных ключей v1..vN, а не только текущего). Очищаем стор, а не
 * deleteDatabase: открытые соединения воркера блокировали бы удаление базы.
 * После очистки следующая загрузка пересоберёт кэш («загрузки будут медленнее»).
 */
export async function clearCosingCache(): Promise<void> {
  initialized = false;
  loadPromise = null;
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(CACHE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(CACHE_STORE)) d.createObjectStore(CACHE_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CACHE_STORE, 'readwrite');
      tx.objectStore(CACHE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
    db.close();
  } catch {
    /* private mode / quota — best effort */
  }
}
