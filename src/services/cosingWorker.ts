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
  applyAnnexIIProhibition,
  type CompactEntry,
  type KnowledgeOverlayEntry,
} from './cosingDecode';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { COSING_CACHE_VERSION } from '../data/cosing-cache-version';

const DB_NAME = 'inci-cosing-cache';
const STORE = 'decoded';
// The build/dev lifecycle hashes all decode inputs so data and logic changes
// automatically select a new IndexedDB record.
const CACHE_KEY = `sha256:${COSING_CACHE_VERSION}`;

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
    await cleanupStaleKeys(db);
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

async function cleanupStaleKeys(db: IDBDatabase): Promise<void> {
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.getAllKeys();
    req.onsuccess = () => {
      for (const key of req.result) {
        if (key !== CACHE_KEY) store.delete(key);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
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
  const cached = await idbGet();
  let entries = cached;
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
  } else {
    // Идемпотентный проход по записям ИЗ кэша: запрет взводится и на тех, чей
    // разбор был собран до того, как мы научились его ставить. Дешевле
    // пересборки, но важнее: safety-сигнал не должен теряться из-за кэша.
    applyAnnexIIProhibition(entries);
  }
  const { cache, index } = buildIndexes(entries);
  (self as unknown as Worker).postMessage({ cache, index });
}

main().catch(() => {
  (self as unknown as Worker).postMessage({ cache: null, index: null });
});
