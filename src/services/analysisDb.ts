/**
 * IndexedDB persistence layer for analysis history.
 *
 * Architecture:
 *   • Full AnalysisResult objects live in IndexedDB (lazy-loaded on demand).
 *   • Lightweight HistoryMeta summaries live in Zustand persist (localStorage).
 *   • This keeps the Zustand store ~5 KB instead of ~175 KB per user.
 *
 * Database: "inci-analyses" v1
 * Object store: "analyses" (keyPath: "id")
 * Index: "date" (for TTL-based pruning)
 */

import type { AnalysisResult } from "../types";

// ─── Public types ────────────────────────────────────────────────
export interface HistoryMeta {
  id: string;
  date: string;
  productType: string;
  productTypeRu: string;
  overallScore: number;
  algorithmVerdict: string;
  rawComposition: string;
}

// ─── Constants ───────────────────────────────────────────────────
const DB_NAME = "inci-analyses";
const DB_VERSION = 1;
const STORE_NAME = "analyses";
const DATE_INDEX = "date";

// ─── DB singleton ────────────────────────────────────────────────
let _db: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (_db) return Promise.resolve(_db);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex(DATE_INDEX, "date", { unique: false });
      }
    };

    request.onsuccess = () => {
      _db = request.result;
      // Handle connection close (e.g. DB deleted from DevTools)
      _db.onclose = () => {
        _db = null;
      };
      resolve(_db);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}

// ─── Helpers ─────────────────────────────────────────────────────
function tx(mode: IDBTransactionMode): IDBObjectStore {
  if (!_db) throw new Error("Unable to access saved analyses");
  const transaction = _db.transaction(STORE_NAME, mode);
  return transaction.objectStore(STORE_NAME);
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Extract lightweight metadata from a full AnalysisResult. */
export function toMeta(r: AnalysisResult): HistoryMeta {
  return {
    id: r.id,
    date: r.date,
    productType: r.productType,
    productTypeRu: r.productTypeRu,
    overallScore: r.overallScore,
    algorithmVerdict: r.algorithmVerdict ?? "",
    rawComposition: r.rawComposition ?? "",
  };
}

// ─── Public API ──────────────────────────────────────────────────

/** Must be called once before any other function. Safe to call multiple times. */
export async function initAnalysisDB(): Promise<void> {
  await openDB();
}

/** Save (or update) a full analysis record in IndexedDB. */
export async function saveAnalysis(result: AnalysisResult): Promise<void> {
  await openDB();
  const store = tx("readwrite");
  await promisify(store.put(result));
}

/** Load a single full analysis by ID. Returns null if not found. */
export async function getAnalysis(id: string): Promise<AnalysisResult | null> {
  await openDB();
  const store = tx("readonly");
  const result = await promisify(store.get(id));
  return (result as AnalysisResult) ?? null;
}

/**
 * Load metadata for ALL stored analyses (lightweight, for list rendering).
 * Reads full records from IDB but returns only HistoryMeta fields.
 */
export async function getAllMeta(): Promise<HistoryMeta[]> {
  await openDB();
  const store = tx("readonly");
  const all = await promisify(store.getAll());
  return (all as AnalysisResult[])
    .map(toMeta)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

/** Delete a single analysis by ID. */
export async function deleteAnalysis(id: string): Promise<void> {
  await openDB();
  const store = tx("readwrite");
  await promisify(store.delete(id));
}

/** Delete ALL analysis records (used by clearHistory). */
export async function deleteAllAnalyses(): Promise<void> {
  await openDB();
  const store = tx("readwrite");
  await promisify(store.clear());
}

/**
 * Prune entries older than `ttlDays` and beyond `maxEntries`.
 * Returns the list of IDs that were removed (for meta sync).
 */
export async function pruneEntries(
  maxEntries: number,
  ttlDays: number,
): Promise<string[]> {
  await openDB();
  const store = tx("readwrite");

  // 1. Collect all records sorted by date (via index)
  const dateIndex = store.index(DATE_INDEX);
  const all = await promisify(dateIndex.getAll());
  const records = all as AnalysisResult[];

  const cutoff = Date.now() - ttlDays * 24 * 60 * 60 * 1000;
  const idsToRemove: string[] = [];

  // 2. Mark entries that violate TTL
  for (const r of records) {
    if (new Date(r.date).getTime() <= cutoff) {
      idsToRemove.push(r.id);
    }
  }

  // 3. Among remaining, enforce maxEntries cap (keep newest)
  const surviving = records.filter((r) => !idsToRemove.includes(r.id));
  if (surviving.length > maxEntries) {
    // surviving is sorted by date ascending (from index); remove oldest
    const excess = surviving.length - maxEntries;
    for (let i = 0; i < excess; i++) {
      idsToRemove.push(surviving[i].id);
    }
  }

  // 4. Delete marked entries
  for (const id of idsToRemove) {
    await promisify(store.delete(id));
  }

  return idsToRemove;
}

/**
 * One-time migration: import an array of AnalysisResult from old localStorage
 * format into IndexedDB. Called during Zustand migrate() if old data exists.
 */
export async function migrateFromLocalStorage(
  oldHistory: AnalysisResult[],
): Promise<void> {
  await openDB();
  const store = tx("readwrite");
  for (const item of oldHistory) {
    await promisify(store.put(item));
  }
}

/**
 * Get the count of records in the store.
 * Useful for diagnostics and admin screen.
 */
export async function getAnalysisCount(): Promise<number> {
  await openDB();
  const store = tx("readonly");
  return promisify(store.count());
}
