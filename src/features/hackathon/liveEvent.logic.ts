import { registrationBoundInstant } from "@/src/lib/registrationState";

/**
 * Between the start of the first day and the end of the last day, in the event's
 * timezone. A live event keeps working even if the plan or pass ends (doc 30 §4.5).
 */
export function eventIsLiveNow(
  start: string | null | undefined,
  end: string | null | undefined,
  timeZone: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!start) return false;
  const from = registrationBoundInstant(String(start), "start", timeZone);
  const to = registrationBoundInstant(String(end || start), "end", timeZone);
  return Boolean(from && to && from.getTime() <= now && now <= to.getTime());
}
