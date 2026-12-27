"use server";

import { AuthService } from "@/src/features/auth/server";
import { hasModuleAccess } from "@/src/features/permissions/server";
import { logger } from "@/src/lib/logger";
import { rateLimit } from "@/src/lib/rateLimit";
import { geminiApiKey, geminiGenerateUrl } from "@/src/lib/gemini";
import { PLANNER_PROMPT } from "../prompt";

export type AskPlannerResult = { ok: true; text: string } | { ok: false; error: string };

const MAX_PROMPT = 4000;

/**
 * AI Planner (Phase E). Before this the chat called Gemini from an inline server
 * action with no session, plan or rate check — anyone holding the action id could
 * spend the platform key. Now: signed-in organizer, `ai_planner` module, 10 asks a
 * minute, bounded prompt.
 */
export async function askPlannerAction(prompt: string): Promise<AskPlannerResult> {
  const text = String(prompt ?? "").trim();
  if (!text) return { ok: false, error: "Type a question first." };
  if (text.length > MAX_PROMPT)
    return { ok: false, error: `Keep questions under ${MAX_PROMPT} characters.` };

  const user = await AuthService.getCurrentUser();
  if (!user) return { ok: false, error: "Sign in to use the AI Planner." };
  if (!(await hasModuleAccess(user.userId, "ai_planner")))
    return { ok: false, error: "The AI Planner is not included in your plan." };

  const rl = rateLimit(`ai-planner:${user.userId}`, 10, 60);
  if (!rl.ok)
    return { ok: false, error: `Too many questions — try again in ${rl.retryAfterSec}s.` };

  const key = geminiApiKey();
  if (!key) return { ok: false, error: "The AI Planner is not configured." };

  try {
    // Key in the header only: a key in the URL ends up in proxy and error logs.
    const response = await fetch(geminiGenerateUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: `${text}.\n${PLANNER_PROMPT}` }] }] }),
    });
    if (!response.ok) {
      logger.warn("[askPlanner] upstream error", { status: response.status });
      return { ok: false, error: "The AI Planner is unavailable right now. Try again shortly." };
    }
    const res = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const parts = (res.candidates ?? []).flatMap((c) =>
      (c.content?.parts ?? []).map((p) => p.text).filter((t): t is string => Boolean(t)),
    );
    return { ok: true, text: parts.join("\n\n") };
  } catch (err) {
    logger.warn("[askPlanner] request failed", { err: String(err) });
    return { ok: false, error: "The AI Planner is unavailable right now. Try again shortly." };
  }
}
