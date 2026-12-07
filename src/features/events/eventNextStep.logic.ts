/**
 * S8 · One "what to do next" line on the event Overview, from where the event is
 * in its life. Null when there is nothing obvious to suggest.
 */

import type { EventLifecycle } from "@/src/lib/eventState";

export type EventNextStep = { text: string; cta: string; href: string } | null;

export function eventNextStep(input: {
  base: string; // /organizer/{id}/events/{eventId}
  lifecycle: EventLifecycle;
  takesRegistrations: boolean;
  registrations: number;
  checkedIn: number;
  certificatesIssued: number;
  certificatesAvailable: boolean;
}): EventNextStep {
  const { base, lifecycle } = input;
  if (lifecycle === "draft") {
    return {
      text: "This event is a draft — nobody can see it or register yet.",
      cta: "Publish from the top right",
      href: base,
    };
  }
  if (lifecycle === "cancelled" || lifecycle === "archived") return null;
  if (lifecycle === "completed") {
    if (input.certificatesAvailable && input.certificatesIssued === 0 && input.registrations > 0) {
      return {
        text:
          input.checkedIn > 0
            ? `It's over — ${input.checkedIn} people checked in. Send their certificates.`
            : "It's over. Send certificates to the people who attended.",
        cta: "Open certificates",
        href: `${base}/certificates`,
      };
    }
    return null;
  }
  if (lifecycle === "ongoing" && input.takesRegistrations && input.registrations > 0) {
    return {
      text: "It's happening now — check people in by ticket code on the Attendees tab.",
      cta: "Check people in",
      href: `${base}/attendees`,
    };
  }
  if (input.takesRegistrations && input.registrations === 0) {
    return {
      text: "No registrations yet. Share the registration link below to get your first sign-up.",
      cta: "Copy the link",
      href: `${base}#registration-link`,
    };
  }
  return null;
}
