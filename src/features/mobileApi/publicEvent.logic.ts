/**
 * Public event view → app response. Pure (unit-tested). The input is already the
 * allowlisted PublicEventDto (no access codes, guest lists, meeting passwords or private
 * promo codes); this only drops deprecated/web-only fields and adds absolute URLs.
 */
import type { PublicEventDto } from "@/src/features/events";

type ViewLike =
  | { kind: "unavailable" }
  | { kind: "gated"; title: string; eventId: string; reason: string }
  | { kind: "full"; dto: PublicEventDto; preview: boolean; gate?: { reason: string } };

export type AppPublicEvent =
  | { notFound: true }
  | {
      notFound?: false;
      /** `gated`: show an access-code / invite screen; call again with ?code= or ?invite=. */
      access: "gated";
      reason: string;
      eventId: string;
      title: string;
    }
  | {
      notFound?: false;
      access: "open";
      /** Organizer/staff preview of an unpublished event: never show a Register button. */
      preview: boolean;
      event: Omit<PublicEventDto, "registerState" | "registerOpensAt" | "sharePath"> & {
        webUrl: string;
      };
    };

export function toAppPublicEvent(view: ViewLike, origin: string): AppPublicEvent {
  if (view.kind === "unavailable") return { notFound: true };
  if (view.kind === "gated") {
    return {
      access: "gated",
      reason: view.reason,
      eventId: view.eventId,
      title: view.title,
    };
  }
  const { registerState, registerOpensAt, sharePath, ...rest } = view.dto;
  void registerState;
  void registerOpensAt;
  const base = origin.replace(/\/$/, "");
  const path = sharePath || `/events/${rest.id}`;
  return {
    access: "open",
    preview: view.preview,
    event: {
      ...rest,
      // A preview must never look registrable in the app.
      registration: view.preview
        ? { ...rest.registration, canRegister: false, ctaLabel: null }
        : rest.registration,
      webUrl: path.startsWith("http") ? path : `${base}${path.startsWith("/") ? "" : "/"}${path}`,
    },
  };
}
