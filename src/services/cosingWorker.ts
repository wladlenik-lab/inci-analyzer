/**
 * cosingWorker.ts — builds the COSING cache OFF the main thread.
 *
 * On start: read decoded entries from IndexedDB if present; otherwise import
 * the JSON chunks, decode + overlay + precompute lowercase lookups, and persist
 * the decoded payload to IndexedDB. Then build the resolver lookup Maps and
 * post them back (structured clone) so the main thread only assigns them.
 */
import {
  decodeAll,
  buildIndexes,
  type CompactEntry,
  type KnowledgeOverlayEntry,
} from './cosingDecode';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';

const DB_NAME = 'inci-cosing-cache';
const STORE = 'decoded';
// v3: bumped to invalidate caches that pre-date evidence tiers (evidenceTier/
// verified), structured interactions и пересмотренный knowledge-overlay (Волна 0/1).
// v4: разворачивание UV-статуса из реестра (applyUvRegistryData: функция
// uv_protection + категория uv_filter там, где COSING молчит) меняет ВЫВОД
// decodeAll, а не только код. Дисциплина: любое изменение результата decodeAll
// обязано поднять этот ключ, иначе возвращающийся пользователь проигрывает
// старый разбор и правку не видит (localStorage.clear от этого не спасает —
// разобранная база живёт в IndexedDB).
const CACHE_KEY = 'v4';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(): Promise<IngredientDBEntry[] | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(CACHE_KEY);
      req.onsuccess = () => resolve((req.result as IngredientDBEntry[]) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbSet(entries: IngredientDBEntry[]): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(entries, CACHE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    /* caching is best-effort */
  }
}

async function main(): Promise<void> {
  let entries = await idbGet();
  if (!entries || entries.length === 0) {
    const [cosingMod, knowledgeMod] = await Promise.all([
      import('../data/cosing-compiled.json'),
      import('../data/ingredient-knowledge.json').catch(() => null),
    ]);
    const compact = (cosingMod.default ?? cosingMod) as unknown as CompactEntry[];
    const overlay = knowledgeMod
      ? ((knowledgeMod.default ?? knowledgeMod) as Record<string, KnowledgeOverlayEntry>)
      : null;
    entries = decodeAll(compact, overlay);
    await idbSet(entries);
  }
  const { cache, index } = buildIndexes(entries);
  (self as unknown as Worker).postMessage({ cache, index });
}

main().catch(() => {
  (self as unknown as Worker).postMessage({ cache: null, index: null });
});
