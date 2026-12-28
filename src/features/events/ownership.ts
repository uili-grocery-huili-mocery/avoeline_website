import { AuthService } from "@/src/features/auth/server";
import { UserService } from "@/src/services/user.service";
import { accountIsLive } from "@/src/features/admin";
import { EventService } from "@/src/services/event.service";
import type { EventModel } from "@/src/services/models/event.model";
import { getCollaboratingEventIds } from "@/src/features/organizations/server";
import { staffCanAct, staffMayCheckIn } from "@/src/features/hackathon/server";
import { getRegistrationById } from "@/src/features/registration/server";
import type { Registration } from "@/src/services/models/reg.type";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { EVENT_TAB_GATES } from "@/src/lib/eventTabGates.generated";
import { canManageOrg } from "@/src/features/department/server";
import {
  isServerActionRequest,
  isSupportPreviewPath,
  isSupportViewer,
} from "@/src/features/admin/server";

/**
 * "May the signed-in user act on this event as owner/manager?" — organizer,
 * collaborator with full access, department admin, club president, or platform
 * admin. Event staff are NOT admitted here; use `assertEventActor` with a tab.
 *
 * A Server Action is a public HTTP endpoint. Route params are attacker-chosen,
 * and `proxy.ts` only proves the caller is *an* organizer, not *this* one — so
 * an action that trusts an `organizer_id` from the path lets any organizer act
 * on any event whose URL they know.
 *
 * Returns the event on success and null on every failure, deliberately: the
 * caller renders one refusal either way, and distinguishing "no such event"
 * from "not yours" tells a prober which event ids exist.
 */
export async function assertOwnedEvent(eventId: string): Promise<EventModel | null> {
  if (!eventId) return null;

  const current = await AuthService.getCurrentUser();
  if (!current?.userId) return null;

  const asAdmin =
    current.role === "platform_admin" || String(current.userType).trim().toLowerCase() === "admin";
  const asOrganizer = String(current.userType).trim().toLowerCase() === "organizer";
  const asDept = current.role === "department_admin";
  const asPresident = (current.presidentOfOrgIds?.length ?? 0) > 0;

  const event = await EventService.getEventByID(eventId);
  if (!event) return null;

  // Platform admins may view tenant dashboards (support preview), but Server
  // Action mutations while previewing another account are refused (S9).
  if (asAdmin) {
    if (
      isSupportViewer(current) &&
      (await isServerActionRequest()) &&
      (await isSupportPreviewPath(current.userId))
    ) {
      console.warn("[assertOwnedEvent] refused support-preview mutation", {
        eventId,
        caller: current.userId,
      });
      return null;
    }
    return event;
  }

  // The person who created the event can open every hackathon tab even if their
  // session is still typed attendee (club presidents).
  if (String(event.organizerId) === current.userId) {
    if (!accountIsLive((await UserService.getUserById(current.userId)).accountStatus)) {
      console.warn("[assertOwnedEvent] refused a suspended organizer", { caller: current.userId });
      return null;
    }
    return event;
  }

  if (!asOrganizer && !asDept && !asPresident) {
    return null;
  }

  // Spec 9.3: suspended organizers must not mutate via stale action tabs.
  if (!accountIsLive((await UserService.getUserById(current.userId)).accountStatus)) {
    console.warn("[assertOwnedEvent] refused a suspended organizer", { caller: current.userId });
    return null;
  }

  if (asDept) {
    const { data: profile } = await supabaseAdmin
      .from(TABLES.ORGANIZER_PROFILES)
      .select("org_id")
      .eq("user_id", event.organizerId)
      .maybeSingle();
    const orgId = String(profile?.org_id || "");
    if (orgId && (await canManageOrg(current, orgId))) return event;
    if (await canManageOrg(current, event.organizerId)) return event;
  }

  // Spec 5.2: invited collaborator with full access.
  const collaborating = await getCollaboratingEventIds(current.userId);
  if (collaborating.includes(eventId)) return event;

  console.warn("[assertOwnedEvent] refused", { eventId, caller: current.userId });
  return null;
}

/**
 * Owner/manager path, or event staff with a grant for `tab` (see STAFF_PAGE_KEYS).
 * Pass a tab for staff-capable mutations (e.g. "attendees", "competitions").
 * Omit `tab` only when the call should stay owner-only (same as assertOwnedEvent).
 */
/**
 * Plan gate behind an event tab (Phase E): which tabs need which plan module comes
 * from the module manifests (`eventTabs[].gated`), generated into EVENT_TAB_GATES.
 *
 * write: the module must be fully on. read (S4): a module that lapsed within the
 * read-only window still opens, so organizers can see their data.
 */
export async function eventPassesModuleGate(
  event: Pick<EventModel, "organizerId"> & { id?: string | null },
  tab?: string,
  mode: "write" | "read" = "write",
): Promise<boolean> {
  if (!tab) return true;
  const keys = EVENT_TAB_GATES[tab];
  if (!keys?.length) return true;
  // Event-scoped: an active Event Pass on this event unlocks its modules (doc 30 §5).
  const { hasEventModuleAccess, getEventModuleAccessLevel } =
    await import("@/src/features/permissions/server");
  const eventId = event.id ?? null;
  for (const key of keys) {
    if (mode === "read") {
      if ((await getEventModuleAccessLevel(event.organizerId, eventId, key)) !== "none")
        return true;
    } else if (await hasEventModuleAccess(event.organizerId, eventId, key)) return true;
  }
  return false;
}

async function eventActor(
  eventId: string,
  tab: string | undefined,
  trackId: string | null | undefined,
  mode: "write" | "read",
): Promise<EventModel | null> {
  const owned = await assertOwnedEvent(eventId);
  if (owned) {
    if (!(await eventPassesModuleGate(owned, tab, mode))) return null;
    return owned;
  }
  if (!tab || !eventId) return null;
  if (!(await staffCanAct(eventId, tab, trackId))) return null;
  const event = await EventService.getEventByID(eventId);
  if (!event) return null;
  if (!(await eventPassesModuleGate(event, tab, mode))) return null;
  return event;
}

/** For mutations: the module behind `tab` must be fully on. */
export async function assertEventActor(
  eventId: string,
  tab?: string,
  trackId?: string | null,
): Promise<EventModel | null> {
  return eventActor(eventId, tab, trackId, "write");
}

/**
 * Check-in desk (web lookup, attendee toggle, mobile/API check-ins): event owners and
 * managers, staff with Attendees access, or staff/grantees holding `check_in`.
 */
export async function assertEventCheckInActor(eventId: string): Promise<EventModel | null> {
  const full = await assertEventActor(eventId, "attendees");
  if (full) return full;
  if (!eventId || !(await staffMayCheckIn(eventId))) return null;
  const event = await EventService.getEventByID(eventId);
  if (!event || !(await eventPassesModuleGate(event, "attendees", "write"))) return null;
  return event;
}

/** For pages that only read: also allowed while the module is read-only (S4). */
export async function assertEventViewer(
  eventId: string,
  tab?: string,
  trackId?: string | null,
): Promise<EventModel | null> {
  return eventActor(eventId, tab, trackId, "read");
}

/**
 * "Is this caller the participant they claim to be?" -- the other half of the
 * question `assertOwnedEvent` answers, for the surfaces an attendee acts on.
 *
 * There is no session to check. A public registration has no account at all
 * (`Registration.userId === ""`), and the app's answer to that is the ticket
 * link: the registration id is an unguessable UUID, and holding it is
 * what proves who you are. See the docstring on
 * `app/events/[eventId]/ticket/[registrationId]/page.tsx`.
 *
 * Returns null on every failure, deliberately: distinguishing "no such
 * registration" from "wrong event" would tell someone probing ids which of the
 * two they got right.
 */
export async function assertParticipant(
  eventId: string,
  registrationId: string,
): Promise<{ event: EventModel; registration: Registration } | null> {
  if (!eventId || !registrationId) return null;

  const [registration, event] = await Promise.all([
    getRegistrationById(registrationId).catch(() => null),
    EventService.getEventByID(eventId).catch(() => null),
  ]);

  if (!registration || !event) return null;
  if (String(registration.eventId) !== String(event.id)) {
    console.warn("[assertParticipant] refused a mismatched pair", { eventId, registrationId });
    return null;
  }

  // A withdrawn registration is not a participant. Waitlisted people are:
  // they hold no seat, but they can still tag their skills and look for a
  // team in case a place frees up, which is the whole point of the waitlist.
  if (registration.status === "cancelled" || registration.status === "rejected") return null;

  return { event, registration };
}
