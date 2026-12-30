"use server";

import { AuthService } from "@/src/features/auth/server";
import { hasModuleAccess } from "@/src/features/permissions/server";
import { logger } from "@/src/lib/logger";
import { rateLimit } from "@/src/lib/rateLimit";
import { geminiApiKey, geminiGenerateUrl } from "@/src/lib/gemini";
import { checkModuleQuota, recordAiAnswer } from "@/src/features/plans/server";
import { quotaLine } from "@/src/features/plans";
import { PLANNER_PROMPT } from "../prompt";
import { plannerPrompt } from "../eventContext.logic";
import { plannerEventSummary } from "../eventContext.service";
import { isUuid } from "@/src/lib/readableUrls.logic";

export type AskPlannerResult =
  | {
      ok: true;
      text: string;
      /** "14 of 20 AI Planner messages left this month" */ usage?: string | null;
    }
  | { ok: false; error: string };

const MAX_PROMPT = 4000;

/**
 * AI Planner (Phase E). Before this the chat called Gemini from an inline server
 * action with no session, plan or rate check — anyone holding the action id could
 * spend the platform key. Now: signed-in organizer, `ai_planner` module, 10 asks a
 * minute, bounded prompt.
 */
export async function askPlannerAction(
  prompt: string,
  eventId?: string | null,
): Promise<AskPlannerResult> {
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

  // Monthly messages (doc 30 §4.3): 20 free, 200 full, 1,000 on Campus. Only successful
  // answers count; the 10-per-minute limit above stays.
  const quota = await checkModuleQuota({ organizerId: user.userId, kind: "ai_messages" });
  if (!quota.allowed) return { ok: false, error: quota.message };

  const key = geminiApiKey();
  if (!key) return { ok: false, error: "The AI Planner is not configured." };

  // F12: an optional, PII-free summary of one of the organizer's own events. Ownership is
  // checked on the server; an event that is not theirs is simply left out.
  const summary =
    eventId && isUuid(eventId) ? await plannerEventSummary(user.userId, eventId) : null;
  if (eventId && !summary) return { ok: false, error: "Choose one of your own events." };

  try {
    // Key in the header only: a key in the URL ends up in proxy and error logs.
    const response = await fetch(geminiGenerateUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: plannerPrompt(PLANNER_PROMPT, text, summary) }] }],
      }),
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
    const answer = parts.join("\n\n");
    if (!answer) return { ok: false, error: "The AI Planner returned no answer. Try again." };
    const used = await recordAiAnswer(user.userId, quota.limit);
    const usage =
      quota.limit == null ? null : quotaLine(quota.quota.spec, quota.limit, used ?? quota.used + 1);
    return { ok: true, text: answer, usage };
  } catch (err) {
    logger.warn("[askPlanner] request failed", { err: String(err) });
    return { ok: false, error: "The AI Planner is unavailable right now. Try again shortly." };
  }
}
