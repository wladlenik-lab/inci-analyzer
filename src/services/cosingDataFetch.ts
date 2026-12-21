/**
 * cosingDataFetch.ts — unified zero-duplication loader for the large COSING
 * and ingredient-knowledge JSON datasets.
 *
 * Uses `new URL('...json', import.meta.url).href` + `fetch()` in browsers and
 * Web Workers so Vite emits ONE content-hashed `.json` asset shared by main,
 * worker, and Service Worker runtime cache (`CacheFirst`), parsed natively via
 * `Response.json()` instead of emitting two 8 MB JS copies.
 *
 * In Vitest or Node CLI (`tsx`), `!import.meta.env?.PROD` keeps the dynamic
 * import fallback so `vi.mock('../data/...')` and local scripts work without
 * an HTTP server; Rollup dead-code-eliminates that branch in production builds.
 */

import type { CompactEntry, KnowledgeOverlayEntry } from './cosingDecode';

let knowledgeIndexCache: Record<string, KnowledgeOverlayEntry> | null = null;
let knowledgePromise: Promise<Record<string, KnowledgeOverlayEntry>> | null = null;

function isNodeOrVitest(): boolean {
  const env = import.meta.env as { PROD?: boolean; VITEST?: unknown } | undefined;
  return Boolean(env?.VITEST || (typeof window === 'undefined' && typeof self === 'undefined'));
}

/** Synchronous read of the loaded knowledge overlay (populated by ensureCosingLoaded / fetchIngredientKnowledge). */
export function getKnowledgeIndexSync(): Record<string, KnowledgeOverlayEntry> {
  return knowledgeIndexCache ?? {};
}

export async function fetchCosingCompiled(): Promise<CompactEntry[]> {
  if (!import.meta.env?.PROD && isNodeOrVitest()) {
    const mod = await import('../data/cosing-compiled.json');
    return (mod.default ?? mod) as unknown as CompactEntry[];
  }
  const url = new URL('../data/cosing-compiled.json', import.meta.url).href;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch COSING data: HTTP ${res.status}`);
  return (await res.json()) as CompactEntry[];
}

export async function fetchIngredientKnowledge(): Promise<Record<string, KnowledgeOverlayEntry>> {
  if (knowledgeIndexCache) return knowledgeIndexCache;
  if (knowledgePromise) return knowledgePromise;
  knowledgePromise = (async () => {
    let data: Record<string, KnowledgeOverlayEntry>;
    if (!import.meta.env?.PROD && isNodeOrVitest()) {
      const mod = await import('../data/ingredient-knowledge.json');
      data = (mod.default ?? mod) as Record<string, KnowledgeOverlayEntry>;
    } else {
      const url = new URL('../data/ingredient-knowledge.json', import.meta.url).href;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch ingredient knowledge: HTTP ${res.status}`);
      data = (await res.json()) as Record<string, KnowledgeOverlayEntry>;
    }
    knowledgeIndexCache = data;
    return data;
  })();
  knowledgePromise.catch(() => {
    knowledgePromise = null;
  });
  return knowledgePromise;
}
