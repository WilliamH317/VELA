/**
 * Claude model used by LIGHTHOUSE (convex/ai.ts) and the LAMINAR graph
 * embedding signal (convex/laminar/graph.ts). The ANTHROPIC_MODEL env var
 * overrides it in both places.
 *
 * Claude Sonnet 5.6. The ID is fixed, with no date suffix:
 * https://platform.claude.com/docs/en/models/sonnet-5-6/migration-guide
 *
 * Thinking is always on for this model and counts toward max_tokens, so
 * callers leave headroom for it (see each call site).
 */
export const CLAUDE_MODEL = "claude-sonnet-5-6";
