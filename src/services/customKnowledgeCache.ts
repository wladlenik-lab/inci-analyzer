export interface CustomKnowledgeRow {
  name: string;
  data: unknown;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
let cached: Map<string, Record<string, unknown>> | null = null;
let cachedUntil = 0;
let pending: Promise<Map<string, Record<string, unknown>>> | null = null;
let generation = 0;

/** Load the runtime knowledge table once for every consumer in this tab. */
export function getCustomKnowledgeCache(
  loadRows: () => Promise<CustomKnowledgeRow[]>,
): Promise<Map<string, Record<string, unknown>>> {
  if (cached && Date.now() < cachedUntil) return Promise.resolve(cached);
  if (pending) return pending;

  const requestGeneration = generation;
  const request = (async () => {
    let rows: CustomKnowledgeRow[] = [];
    try {
      rows = await loadRows();
    } catch {
      // Offline or table unavailable: keep the static JSON overlay as fallback.
    }
    const result = new Map<string, Record<string, unknown>>();
    for (const row of rows) {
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
    if (requestGeneration === generation) {
      cached = result;
      cachedUntil = Date.now() + CACHE_TTL_MS;
    }
    return result;
  })();
  const tracked = request.finally(() => {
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
}
