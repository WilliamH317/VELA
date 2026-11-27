/**
 * Pure TS cache-key computation for the LIGHTHOUSE response cache.
 * Zero Convex imports. djb2 hash is fast, deterministic, and good enough
 * for cache-key disambiguation (not a cryptographic primitive).
 *
 * Key inputs:
 *   - Normalized query (trimmed, lowercased)
 *   - Sorted document descriptors (id:contentHash) — order-invariant
 *   - Model name
 *   - maxTokens
 *
 * Content-addressed: if a document's content changes, its contentHash
 * changes, so old cache entries become unreachable by definition.
 */

export interface CacheKeyDoc {
  id: string;
  contentHash: string | undefined;
}

export interface CacheKeyInput {
  query: string;
  documents: CacheKeyDoc[];
  model: string;
  maxTokens: number;
}

/**
 * Classic djb2: hash = 33 * hash + c. Produces a 32-bit unsigned value
 * rendered as hex. Not collision-free, but the probability of a
 * meaningful collision within a single user's cache is negligible.
 */
export function djb2(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    // hash * 33 + c, forced to 32-bit
    hash = ((hash << 5) + hash + input.charCodeAt(i)) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

export function computeCacheKey(input: CacheKeyInput): string {
  const docPart = [...input.documents]
    .map((d) => `${d.id}:${d.contentHash ?? "nohash"}`)
    .sort()
    .join("|");

  const serialized = [
    normalizeQuery(input.query),
    docPart,
    input.model,
    String(input.maxTokens),
  ].join("::");

  return djb2(serialized);
}
