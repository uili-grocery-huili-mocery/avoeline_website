import "server-only";

/**
 * One place for the Gemini model and endpoint (doc 30 §8).
 * gemini-2.0-flash was shut down on 1 June 2026; 3.5 Flash-Lite is the current stable
 * Flash-Lite (ai.google.dev/gemini-api/docs/deprecations, checked 27 Dec 2026).
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

/** Models Google has turned off. A server still configured with one falls back to the default. */
const SHUT_DOWN_MODELS = /^gemini-(1\.|2\.0-)/i;

export function geminiModel(): string {
  const configured = (process.env.GEMINI_MODEL || "").trim();
  if (!configured || SHUT_DOWN_MODELS.test(configured)) return DEFAULT_GEMINI_MODEL;
  return configured;
}

/** API key for Gemini. Sent only in the x-goog-api-key header, never in a URL. */
export function geminiApiKey(): string | null {
  return (process.env.GEMINI_API_KEY || process.env.AI_API_KEY || "").trim() || null;
}

export function geminiGenerateUrl(model: string = geminiModel()): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
}
