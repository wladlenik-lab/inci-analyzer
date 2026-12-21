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

import type { AnalysisResult } from '../types';

// ─── Public types ────────────────────────────────────────────────
export interface HistoryMeta {
  id: string;
  date: string;
  productType: string;
  productTypeRu: string;
  /** Имя средства, если пользователь указал его при разборе. */
  name?: string;
  overallScore: number;
  /** Числовой балл скрыт, если распознано меньше половины состава. */
  scoreWithheld?: boolean;
  algorithmVerdict: string;
  rawComposition: string;
}

// ─── Constants ───────────────────────────────────────────────────
const DB_NAME = 'inci-analyses';
const DB_VERSION = 1;
const STORE_NAME = 'analyses';
const DATE_INDEX = 'date';
const GUEST_OWNER = 'guest';
let currentOwner = GUEST_OWNER;

/** Local history is scoped to the signed-in account; guest data stays separate. */
export function setAnalysisOwner(ownerId?: string | null): void {
  currentOwner = ownerId?.trim() || GUEST_OWNER;
}

export function getAnalysisOwner(): string {
  return currentOwner;
}

function belongsToCurrentOwner(record: AnalysisResult): boolean {
  return (record.ownerKey ?? GUEST_OWNER) === currentOwner;
}

// ─── DB singleton ────────────────────────────────────────────────
let _db: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (_db) return Promise.resolve(_db);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex(DATE_INDEX, 'date', { unique: false });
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
  if (!_db) throw new Error('Unable to access saved analyses');
  const transaction = _db.transaction(STORE_NAME, mode);
  return transaction.objectStore(STORE_NAME);
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Resolve only when the whole write transaction commits (not just one request). */
function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('Analysis storage transaction aborted'));
  });
}

/** Extract lightweight metadata from a full AnalysisResult. */
export function toMeta(r: AnalysisResult): HistoryMeta {
  return {
    id: r.id,
    date: r.date,
    productType: r.productType,
    productTypeRu: r.productTypeRu,
    name: r.productName,
    overallScore: r.overallScore,
    scoreWithheld: r.scoreWithheld === true,
    algorithmVerdict: r.algorithmVerdict ?? '',
    rawComposition: r.rawComposition ?? '',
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
  const store = tx('readwrite');
  store.put({ ...result, ownerKey: currentOwner });
  await transactionComplete(store.transaction);
}

/** Load a single full analysis by ID. Returns null if not found. */
export async function getAnalysis(id: string): Promise<AnalysisResult | null> {
  await openDB();
  const store = tx('readonly');
  const result = await promisify(store.get(id));
  const analysis = (result as AnalysisResult) ?? null;
  if (!analysis || !belongsToCurrentOwner(analysis)) return null;

  // Migrate old analysis records on-the-fly when loaded
  if (analysis && needsMigration(analysis)) {
    return migrateAnalysis(analysis);
  }

  return analysis;
}

/**
 * Load metadata for ALL stored analyses (lightweight, for list rendering).
 * Reads full records from IDB but returns only HistoryMeta fields.
 */
export async function getAllMeta(): Promise<HistoryMeta[]> {
  await openDB();
  const store = tx('readonly');
  const all = await promisify(store.getAll());
  return (all as AnalysisResult[])
    .filter(belongsToCurrentOwner)
    .map(toMeta)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

/** Delete a single analysis by ID. */
export async function deleteAnalysis(id: string): Promise<void> {
  await openDB();
  const readStore = tx('readonly');
  const record = (await promisify(readStore.get(id))) as AnalysisResult | undefined;
  if (!record || !belongsToCurrentOwner(record)) return;
  const store = tx('readwrite');
  store.delete(id);
  await transactionComplete(store.transaction);
}

/** Delete ALL analysis records owned by the current account/guest context. */
export async function deleteAllAnalyses(): Promise<void> {
  await openDB();
  const readStore = tx('readonly');
  const records = (await promisify(readStore.getAll())) as AnalysisResult[];
  const store = tx('readwrite');
  for (const record of records.filter(belongsToCurrentOwner)) {
    store.delete(record.id);
  }
  await transactionComplete(store.transaction);
}

/** Device-wide erase, used only by the explicit shared-device logout flow. */
export async function deleteAllAnalysesForAllOwners(): Promise<void> {
  await openDB();
  const store = tx('readwrite');
  await promisify(store.clear());
}

/**
 * Prune entries older than `ttlDays` and beyond `maxEntries`.
 * Returns the list of IDs that were removed (for meta sync).
 */
export async function pruneEntries(maxEntries: number, ttlDays: number): Promise<string[]> {
  await openDB();
  const readStore = tx('readonly');

  // 1. Collect all records sorted by date (via index)
  const dateIndex = readStore.index(DATE_INDEX);
  const all = await promisify(dateIndex.getAll());
  const records = (all as AnalysisResult[]).filter(belongsToCurrentOwner);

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

  // 4. Delete marked entries in one committed transaction.
  const store = tx('readwrite');
  for (const id of idsToRemove) {
    store.delete(id);
  }
  await transactionComplete(store.transaction);

  return idsToRemove;
}

/**
 * One-time adoption of pre-owner records (no ownerKey) into the current account.
 * Explicit guest records are NOT adopted: shared-device guest data must stay
 * separate from the signed-in account.
 */
export async function adoptUnownedAnalyses(): Promise<number> {
  if (currentOwner === GUEST_OWNER) return 0;
  await openDB();
  const readStore = tx('readonly');
  const records = (await promisify(readStore.getAll())) as AnalysisResult[];
  const legacy = records.filter((record) => record.ownerKey == null);
  if (legacy.length === 0) return 0;
  const store = tx('readwrite');
  for (const record of legacy) {
    store.put({ ...record, ownerKey: currentOwner });
  }
  await transactionComplete(store.transaction);
  return legacy.length;
}

/**
 * One-time migration: import an array of AnalysisResult from old localStorage
 * format into IndexedDB. Called during Zustand migrate() if old data exists.
 */
export async function migrateFromLocalStorage(oldHistory: AnalysisResult[]): Promise<void> {
  await openDB();
  const store = tx('readwrite');
  for (const item of oldHistory) {
    // Preserve any existing owner marker; pre-owner records stay unowned so the
    // first authenticated hydration can adopt them into the account bucket.
    store.put(item);
  }
  await transactionComplete(store.transaction);
}

/**
 * Get the count of records in the store.
 * Useful for diagnostics and admin screen.
 */
export async function getAnalysisCount(): Promise<number> {
  await openDB();
  const store = tx('readonly');
  const records = (await promisify(store.getAll())) as AnalysisResult[];
  return records.filter(belongsToCurrentOwner).length;
}

// ─── Migration helpers ───────────────────────────────────────────

/** Check if an analysis record needs migration (missing new fields). */
function needsMigration(analysis: AnalysisResult): boolean {
  // Check if structured fields are missing or incomplete
  return (
    !analysis.skinTypeFit ||
    !analysis.comedogenicAnalysis ||
    !analysis.uvProtection ||
    !analysis.fungalAcne ||
    !analysis.endocrine ||
    !analysis.concentrationAnalysis
  );
}

/**
 * Migrate an old analysis record by filling MISSING structured sections only.
 *
 * Важно: сохранённые overallScore / algorithmVerdict / ingredients / scales
 * НЕ пересчитываются — повторный прогон анализатора текущей версией меняет
 * оценку и ломает пользовательскую историю. Дописываются только секции,
 * которых не было на момент сохранения.
 */
async function migrateAnalysis(analysis: AnalysisResult): Promise<AnalysisResult> {
  try {
    // Import analyzer functions dynamically to avoid circular deps
    const { analyzeProductWithRouter } = await import('./ProductAnalyzerRouter');

    // Re-run analysis to obtain the missing structured sections
    const updatedAnalysis = await analyzeProductWithRouter({
      rawComposition: analysis.rawComposition,
      productType: {
        id: analysis.productType,
        title: analysis.productTypeRu || analysis.productType,
        description: '',
        icon: '',
        type: 'face' as const,
      },
      profile: {
        skinType: 'normal',
        sensitivity: 'low',
        concerns: [],
        allergies: [],
        pregnancy: false,
        strictMode: false,
        language: 'ru',
        showUnknownIngredients: true,
        concentrationUnit: 'percent',
        showConflicts: true,
      } as unknown as Parameters<typeof analyzeProductWithRouter>[0]['profile'],
    });

    // Preserve stored scores/ingredients; only add missing sections
    const migrated = {
      ...analysis,
      skinTypeFit: analysis.skinTypeFit ?? updatedAnalysis.skinTypeFit,
      comedogenicAnalysis: analysis.comedogenicAnalysis ?? updatedAnalysis.comedogenicAnalysis,
      uvProtection: analysis.uvProtection ?? updatedAnalysis.uvProtection,
      fungalAcne: analysis.fungalAcne ?? updatedAnalysis.fungalAcne,
      endocrine: analysis.endocrine ?? updatedAnalysis.endocrine,
      concentrationAnalysis:
        analysis.concentrationAnalysis ?? updatedAnalysis.concentrationAnalysis,
      analysisConfidence: analysis.analysisConfidence ?? updatedAnalysis.analysisConfidence,
      phConflicts: analysis.phConflicts ?? updatedAnalysis.phConflicts,
      routineAnalysis: analysis.routineAnalysis ?? updatedAnalysis.routineAnalysis,
      structuredReport: analysis.structuredReport ?? updatedAnalysis.structuredReport,
      productProfile: analysis.productProfile ?? updatedAnalysis.productProfile,
      scoreBreakdown: analysis.scoreBreakdown ?? updatedAnalysis.scoreBreakdown,
    } as AnalysisResult;

    // Save migrated version back to IndexedDB
    await saveAnalysis(migrated);

    return migrated;
  } catch (error) {
    // If migration fails, return original analysis
    console.warn('Failed to migrate analysis:', error);
    return analysis;
  }
}
