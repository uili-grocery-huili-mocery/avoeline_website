"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertOwnedEvent } from "@/src/features/events/ownership";
import { EventService } from "@/src/services/event.service";
import { formatTime } from "@/src/lib/datetime";
import { registrationBoundIso } from "@/src/lib/registrationState";
import { isValidMapsUrl } from "@/src/lib/mapsUrl";
import { safeAction, safeFail, safeOk } from "@/src/lib/safeAction";
import { supabaseAdmin } from "@/data/supabase";
import { TABLES } from "@/data/collections";
import { recalcEventPass } from "@/src/features/plans/server";

type StoredTier = {
  name?: string;
  price?: number;
  availableUntil?: string;
  seats?: number;
  description?: string;
};
const isGeneral = (name: unknown) => /^\s*general\s*$/i.test(String(name ?? ""));

/**
 * The edit form's "Ticket price" is the base (General) fee. It used to overwrite
 * the first tier, so editing an event with an Early Bird tier changed the Early
 * Bird price. Now only the General tier follows it; other tiers are untouched.
 */
function tiersWithBase(tiers: StoredTier[], price: number, seats: number): StoredTier[] {
  if (tiers.some((t) => isGeneral(t.name))) {
    return tiers.map((t) => (isGeneral(t.name) ? { ...t, price } : t));
  }
  // A single open-ended tier is the base ticket under another name.
  if (tiers.length === 1 && !tiers[0]!.availableUntil) return [{ ...tiers[0]!, price }];
  if (!(price > 0)) return tiers;
  return [{ name: "General", price, seats, availableUntil: "", description: "" }, ...tiers];
}

/**
 * "Free" on this form: the General ticket becomes 0. Other ticket types with a price that
 * are still on sale would keep charging, so the change is refused with their names.
 */
async function pricedTicketTypesBesidesGeneral(eventId: string): Promise<string[]> {
  const { data } = await supabaseAdmin
    .from(TABLES.TICKET_TIERS)
    .select("name, price, active, available_until")
    .eq("event_id", eventId);
  const rows = (data ?? []) as {
    name: string | null;
    price: number | string | null;
    active: boolean | null;
    available_until: string | null;
  }[];
  // The lone open-ended tier is the base ticket under another name (as in syncGeneralSku).
  const base =
    rows.find((r) => isGeneral(r.name)) ??
    (rows.length === 1 && !rows[0]!.available_until ? rows[0] : null);
  return rows
    .filter((r) => r !== base && r.active !== false && Number(r.price ?? 0) > 0)
    .map((r) => String(r.name || "Unnamed"));
}

/** Keep the sellable General SKU (ticket_tiers) in step with the base fee. */
async function syncGeneralSku(eventId: string, price: number): Promise<void> {
  const { data: rows } = await supabaseAdmin
    .from(TABLES.TICKET_TIERS)
    .select("id, name, available_until")
    .eq("event_id", eventId);
  const list = (rows ?? []) as {
    id: string;
    name: string | null;
    available_until: string | null;
  }[];
  if (!list.length) return; // no SKUs yet: registration falls back to pricing
  const general =
    list.find((r) => isGeneral(r.name)) ??
    (list.length === 1 && !list[0]!.available_until ? list[0] : null);
  if (general) {
    await supabaseAdmin.from(TABLES.TICKET_TIERS).update({ price }).eq("id", general.id);
  } else if (price > 0) {
    await supabaseAdmin
      .from(TABLES.TICKET_TIERS)
      .insert({ event_id: eventId, name: "General", price, active: true } as never);
  }
}

const schema = z.object({
  eventId: z.string().uuid(),
  title: z.string().trim().min(1, "Title is required.").max(200),
  description: z.string().max(50000).optional().default(""),
  shortDescription: z.string().max(500).optional().default(""),
  startDate: z.string().optional().default(""),
  endDate: z.string().optional().default(""),
  startTime: z.string().optional().default(""),
  endTime: z.string().optional().default(""),
  bannerImage: z.string().optional().default(""),
  galleryImages: z.array(z.string()).optional().default([]),
  totalSeats: z.number().int().min(0).max(1_000_000),
  unlimitedSeats: z.boolean().optional().default(false),
  ticketType: z.enum(["free", "paid"]),
  venueName: z.string().trim().max(200).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  city: z.string().trim().max(120).optional().default(""),
  mapsUrl: z.string().trim().max(2000).optional().default(""),
  registrationOpens: z.string().trim().max(40).optional().default(""),
  registrationCloses: z.string().trim().max(40).optional().default(""),
  ticketPrice: z.number().min(0).max(10_000_000).optional().default(0),
  paymentInstructions: z.string().max(4000).optional().default(""),
});

export type UpdateEventBasicsInput = z.infer<typeof schema>;

export const updateEventBasics = safeAction({
  input: schema,
  auth: async () => ({ label: "updateEventBasics" }),
  run: async (input) => {
    const event = await assertOwnedEvent(input.eventId);
    if (!event) return safeFail("FORBIDDEN", "You cannot edit this event.");

    if (input.mapsUrl && !isValidMapsUrl(input.mapsUrl)) {
      return safeFail("VALIDATION", "Maps link must be an https:// URL.");
    }
    const tz = event.schedule?.timezone;
    const opensIso = registrationBoundIso(input.registrationOpens, "start", tz);
    const closesIso = registrationBoundIso(input.registrationCloses, "end", tz);
    if (opensIso && closesIso && closesIso <= opensIso) {
      return safeFail("VALIDATION", "Registration must close after it opens.");
    }
    const seats = input.unlimitedSeats ? 0 : input.totalSeats;
    const isFree = input.ticketType === "free";
    if (isFree) {
      const priced = await pricedTicketTypesBesidesGeneral(input.eventId);
      if (priced.length) {
        return safeFail(
          "VALIDATION",
          `These ticket tiers still have a price: ${priced.join(", ")}. Set them to 0 or turn them off in Access → Ticket tiers, then make the event free.`,
        );
      }
    }
    const price = isFree ? 0 : Math.max(0, Number(input.ticketPrice) || 0);
    const existingPricing =
      event.pricing && typeof event.pricing === "object"
        ? { ...event.pricing }
        : { currency: "PKR", tiers: [] };
    const pricing = {
      ...existingPricing,
      isFree,
      currency: existingPricing.currency || "PKR",
      basePrice: price,
      tiers: isFree
        ? []
        : tiersWithBase(
            Array.isArray(existingPricing.tiers) ? (existingPricing.tiers as StoredTier[]) : [],
            price,
            seats,
          ),
    };

    try {
      await EventService.update_event(input.eventId, {
        title: input.title,
        description: input.description,
        shortDescription: input.shortDescription,
        startDate: input.startDate,
        endDate: input.endDate || input.startDate,
        startTime: input.startTime ? formatTime(input.startTime) : event.schedule?.startTime || "",
        endTime: input.endTime ? formatTime(input.endTime) : event.schedule?.endTime || "",
        bannerImage: input.bannerImage || "",
        galleryImages: (input.galleryImages ?? []).filter(
          (u) => typeof u === "string" && u.length > 0,
        ),
        totalSeats: seats,
        available_seats: seats > 0 ? Math.max(0, seats - (event.capacity?.reservedSeats ?? 0)) : 0,
        isFree,
        pricing,
        paymentInstructions: isFree ? "" : String(input.paymentInstructions || "").trim(),
        venue_name: input.venueName,
        address: input.address,
        city: input.city,
        maps_url: input.mapsUrl,
        registration_open_date: opensIso,
        registration_close_date: closesIso,
      });
      // Free → the General ticket costs 0 too (the database then marks the event free).
      await syncGeneralSku(input.eventId, price);
    } catch (err) {
      console.error("[updateEventBasics]", err);
      return safeFail("WRITE", "Could not save event changes.");
    }

    // Dates may have moved: an active Event Pass follows them (doc 30 §5).
    await recalcEventPass(input.eventId).catch(() => undefined);
    // F9: more seats (or unlimited) — give them to the waitlist, in order.
    const prevSeats = Number(event.capacityCount ?? event.capacity?.totalSeats) || 0;
    if (seats !== prevSeats && (seats === 0 || seats > prevSeats)) {
      const { fillOpenSeats } = await import("@/src/features/registration/server");
      await fillOpenSeats(input.eventId).catch((err) =>
        console.error("[updateEventBasics] fillOpenSeats", err),
      );
    }
    revalidatePath(`/organizer/${event.organizerId}/events`);
    revalidatePath(`/organizer/${event.organizerId}/events/${input.eventId}`);
    revalidatePath(`/organizer/${event.organizerId}/events/${input.eventId}/edit`);
    revalidatePath(`/events/${input.eventId}`);
    revalidatePath(`/e/${input.eventId}`);
    return safeOk({ eventId: input.eventId });
  },
});
