/**
 * S8 · The organizer journey as a checklist on the dashboard: each step is done
 * from real data and links to the exact place to do it.
 */

export type GettingStartedEvent = {
  id: string;
  title: string;
  status: string;
  createdAt?: string | null;
};

export type GettingStartedState = {
  gmailConnected: boolean;
  events: GettingStartedEvent[];
  hasRegistration: boolean;
  hasCheckIn: boolean;
  hasCertificate: boolean;
};

export type GettingStartedStep = {
  key: "gmail" | "create" | "publish" | "share" | "checkin" | "certificates";
  label: string;
  hint: string;
  done: boolean;
  href: string;
  cta: string;
};

function newest(events: GettingStartedEvent[]): GettingStartedEvent | undefined {
  return [...events].sort((a, b) =>
    String(b.createdAt || "").localeCompare(String(a.createdAt || "")),
  )[0];
}

export function gettingStartedSteps(
  organizerId: string,
  s: GettingStartedState,
): GettingStartedStep[] {
  const base = `/organizer/${organizerId}`;
  const published = s.events.filter((e) => e.status === "published");
  const drafts = s.events.filter((e) => e.status === "draft");
  const live = newest(published);
  const draft = newest(drafts);
  const anyEvent = live || draft || newest(s.events);
  const eventHref = (e: GettingStartedEvent | undefined, tab = "") =>
    e ? `${base}/events/${e.id}${tab}` : `${base}/events`;

  return [
    {
      key: "gmail",
      label: "Connect Gmail",
      hint: "Tickets, certificates and invites go out from your own address.",
      done: s.gmailConnected,
      href: `${base}/settings/connections`,
      cta: "Connect",
    },
    {
      key: "create",
      label: "Create your first event",
      hint: "Details, tickets and the registration form — save it as a draft.",
      done: s.events.length > 0,
      href: `${base}/events/create`,
      cta: "Create event",
    },
    {
      key: "publish",
      label: "Publish it",
      hint: draft
        ? `“${draft.title || "Your draft"}” is still a draft.`
        : "Make the public page live.",
      done: published.length > 0,
      href: eventHref(draft || anyEvent),
      cta: "Open event",
    },
    {
      key: "share",
      label: "Share the registration link",
      hint: "Copy the link or QR from the event overview; your first sign-up ticks this off.",
      done: s.hasRegistration,
      href: eventHref(live || anyEvent),
      cta: "Get the link",
    },
    {
      key: "checkin",
      label: "Check people in",
      hint: "On the day, type or scan a ticket code on the Attendees tab.",
      done: s.hasCheckIn,
      href: eventHref(live || anyEvent, "/attendees"),
      cta: "Open attendees",
    },
    {
      key: "certificates",
      label: "Send certificates",
      hint: "Design once, then issue to everyone who attended.",
      done: s.hasCertificate,
      href: eventHref(live || anyEvent, "/certificates"),
      cta: "Open certificates",
    },
  ];
}

/** The card hides once every step is done. */
export function gettingStartedComplete(steps: GettingStartedStep[]): boolean {
  return steps.every((s) => s.done);
}
