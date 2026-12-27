/**
 * Readable URLs (no database ids in the address bar) — pure path parsing, no I/O.
 *
 * Visitors see   /organizer/aroxes-events/events/codestorm-2027/attendees
 * Pages receive  /organizer/<user uuid>/events/<event uuid>/attendees
 *
 * The proxy rewrites readable paths to id paths (pages and server actions keep working
 * with ids) and redirects id paths to readable ones, so old links and emails still open.
 */

export type SlotKind = "user" | "event" | "track";

export type PathSlot = {
  /** Index in the segment list (segments exclude the leading empty string). */
  index: number;
  kind: SlotKind;
  value: string;
  /** Track slugs are unique per event: the event slot index this one belongs to. */
  parentIndex?: number;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  return UUID_RE.test(String(value ?? ""));
}

/** Static route names that sit where an id/slug would (never treated as a slug). */
const STATIC_CHILDREN = new Set(["create"]);

/** Readable slug shape stored in the DB (see url_slug_base in the migration). */
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

export function isSlug(value: string | null | undefined): boolean {
  const v = String(value ?? "");
  return SLUG_RE.test(v) && !isUuid(v) && !STATIC_CHILDREN.has(v);
}

function slotOk(value: string | undefined): value is string {
  return Boolean(value) && (isUuid(value) || isSlug(value));
}

/** Which path segments name a user, an event or a competition. */
export function findSlots(pathname: string): PathSlot[] {
  const seg = pathname.split("/").filter(Boolean);
  const slots: PathSlot[] = [];
  const [root] = seg;
  if (root === "organizer" || root === "vendor" || root === "attendee") {
    if (slotOk(seg[1])) slots.push({ index: 1, kind: "user", value: seg[1] });
    if (root === "organizer" && (seg[2] === "events" || seg[2] === "hackathon") && slotOk(seg[3])) {
      slots.push({ index: 3, kind: "event", value: seg[3] });
    }
  } else if (root === "events" || root === "e") {
    if (slotOk(seg[1])) {
      slots.push({ index: 1, kind: "event", value: seg[1] });
      if (root === "events" && seg[2] === "tracks" && slotOk(seg[3])) {
        slots.push({ index: 3, kind: "track", value: seg[3], parentIndex: 1 });
      }
    }
  }
  return slots;
}

/** True when the path names something by its database id (it should be redirected). */
export function hasIdSlot(slots: PathSlot[]): boolean {
  return slots.some((s) => isUuid(s.value));
}

/** True when the path names something by slug (it must be rewritten to ids). */
export function hasSlugSlot(slots: PathSlot[]): boolean {
  return slots.some((s) => !isUuid(s.value));
}

/** Replace slot values (by segment index) and rebuild the path. */
export function replaceSlots(pathname: string, values: Map<number, string>): string {
  const trailing = pathname.length > 1 && pathname.endsWith("/");
  const seg = pathname.split("/").filter(Boolean);
  for (const [index, value] of values) {
    if (index < seg.length) seg[index] = value;
  }
  let out = "/" + seg.join("/");
  // /e/{event} is only a short alias: the readable form is the full /events/{slug}.
  if (seg[0] === "e") out = "/events/" + seg.slice(1).join("/");
  return trailing ? `${out}/` : out;
}

/** Only plain page loads are redirected; posts (server actions) are rewritten in place. */
export function mayRedirect(method: string): boolean {
  const m = method.toUpperCase();
  return m === "GET" || m === "HEAD";
}
