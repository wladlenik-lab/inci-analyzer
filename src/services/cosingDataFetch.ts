/**
 * cosingDataFetch.ts — unified zero-duplication loader for the large COSING
 * and ingredient-knowledge JSON datasets.
 *
 * In browsers and Web Workers, fetches pre-compressed `.json.gz` files from
 * `/data/` (emitted by `scripts/update-cosing-cache-version.ts`) instead of
 * `new URL('../data/...', import.meta.url)` so Vite does NOT emit uncompressed
 * 8 MB assets into `dist/assets/`. Checks gzip magic bytes (`0x1f 0x8b`) and
 * decompresses via `DecompressionStream('gzip')` (or parses directly if a
 * proxy/CDN already decompressed the response).
 *
 * In Vitest or Node CLI (`tsx`), `!import.meta.env?.PROD` keeps the dynamic
 * import fallback so `vi.mock('../data/...')` and local scripts work without
 * an HTTP server; Rollup dead-code-eliminates that branch in production builds.
 */

import { DATASET_VERSIONS } from '../data/dataset-versions';
import type { CardsFile } from './ingredients/types';
import type { CompactEntry, KnowledgeOverlayEntry } from './cosingDecode';

const GZIP_MAGIC_0 = 0x1f;
const GZIP_MAGIC_1 = 0x8b;

let knowledgeIndexCache: Record<string, KnowledgeOverlayEntry> | null = null;
let knowledgePromise: Promise<Record<string, KnowledgeOverlayEntry>> | null = null;

export function isNodeOrVitest(): boolean {
  const env = import.meta.env as { PROD?: boolean; VITEST?: unknown } | undefined;
  return Boolean(env?.VITEST || (typeof window === 'undefined' && typeof self === 'undefined'));
}

/**
 * Адрес набора данных с версией содержимого.
 *
 * Service worker хранит эти файлы 30 дней (CacheFirst). Пока адрес был
 * постоянным, исправления в запретах и безопасности доходили до людей с
 * задержкой до месяца. Новый хэш — новый адрес, и файл скачивается сразу.
 */
export function datasetUrl(name: keyof typeof DATASET_VERSIONS): string {
  return `/data/${name}?v=${DATASET_VERSIONS[name]}`;
}

export async function fetchJsonWithGzipFallback<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const isGzip = buf.length >= 2 && buf[0] === GZIP_MAGIC_0 && buf[1] === GZIP_MAGIC_1;
  if (isGzip) {
    if (typeof DecompressionStream !== 'undefined') {
      const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
      return (await new Response(stream).json()) as T;
    }
    throw new Error(`Gzip decompression is unavailable in this environment for ${url}`);
  }
  return JSON.parse(new TextDecoder().decode(buf)) as T;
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
  return fetchJsonWithGzipFallback<CompactEntry[]>(datasetUrl('cosing-compiled.json.gz'));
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
      data = await fetchJsonWithGzipFallback<Record<string, KnowledgeOverlayEntry>>(
        datasetUrl('ingredient-knowledge.json.gz'),
      );
    }
    knowledgeIndexCache = data;
    return data;
  })();
  knowledgePromise.catch(() => {
    knowledgePromise = null;
  });
  return knowledgePromise;
}

let cardsPromise: Promise<CardsFile> | null = null;
/** Карточки компонентов: тексты об активах и короткие справки об основе. */
export function fetchIngredientCards(): Promise<CardsFile> {
  cardsPromise ??= (
    !import.meta.env?.PROD && isNodeOrVitest()
      ? import('../data/ingredient-cards.json').then(
          (mod) => (mod.default ?? mod) as unknown as CardsFile,
        )
      : fetchJsonWithGzipFallback<CardsFile>(datasetUrl('ingredient-cards.json.gz'))
  ).catch((error: unknown) => {
    cardsPromise = null; // сеть вернётся — попробуем снова
    throw error;
  });
  return cardsPromise;
}
