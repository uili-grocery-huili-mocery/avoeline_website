import type { DbRow, DbValue } from "@/src/lib/dbRow";
import { eventAccessCodeColumns } from "@/src/lib/eventAccessCode";
import { cache } from "react";
import { randomUUID } from "crypto";
import { EventFormData, EventModel } from "./models/event.model";
import type { RecentRegistration } from "@/src/features/dashboard";
import { TABLES } from "@/data/collections";
import { supabaseAdmin } from "@/data/supabase";
import { formatDate, formatTime, resolveIanaTimeZone, toIsoDate } from "@/src/lib/datetime";
import { withGeneralTier } from "@/src/lib/ticketPricing";
import { registrationBoundIso } from "@/src/lib/registrationState";
import { ensureTemplateForEvent } from "@/src/features/certificates/server";
import { listTaxonomy } from "@/src/features/taxonomy/server";
import {
  missingRequired,
  resolveChecklist,
  selectable,
  type TaxonomyEntry,
} from "@/src/features/taxonomy";
import { CategoryEngineService } from "@/src/features/taxonomy/server";
import { seedEventTasksFromTemplate } from "@/src/features/taxonomy/actions";
import { parseHackathonKind } from "@/src/features/hackathon";
import { setEventModule } from "@/src/features/modules/server";
import { checkPlanLimit } from "@/src/features/plans/server";
import { isValidMapsUrl } from "@/src/lib/mapsUrl";
import { isUuid } from "@/src/lib/readableUrls.logic";
import {
  FormFieldsService,
  fieldsToCustomForm,
  listActiveFields,
} from "@/src/features/registration/server";
import type { FormFieldDraft, FormFieldType } from "@/src/features/registration";

const VISIBILITY = new Set(["public", "private", "invite_only", "hybrid", "vip_tiered"]);

function allowedVisibility(accessType: string, visibility: string): string {
  if (accessType === "vip_tiered" || visibility === "tiered") return "vip_tiered";
  if (VISIBILITY.has(accessType)) return accessType;
  if (VISIBILITY.has(visibility)) return visibility;
  return "public";
}

function asIsoDate(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  return toIsoDate(raw) || null;
}

/** Entry fee for Drive gate / emails: explicit PriceOfTicket, else min tier, else min hackathon track fee. */
function resolveWizardEntryPrice(formData: EventFormData): number {
  if (formData.ticketType === "free") return 0;
  const entry = Math.max(0, Number(formData.PriceOfTicket) || 0);
  if (entry > 0) return entry;
  if (formData.isHackathon) {
    const fees = (formData.wizardTracks ?? [])
      .map((t) => Math.max(0, Number(t.fee) || 0))
      .filter((n) => n > 0);
    return fees.length ? Math.min(...fees) : 0;
  }
  const tierPrices = (formData.ticketTiers ?? [])
    .map((t) => Math.max(0, Number(t.price) || 0))
    .filter((n) => n > 0);
  return tierPrices.length ? Math.min(...tierPrices) : 0;
}

function locationFormat(format: string): "physical" | "virtual" | "hybrid" {
  if (format === "virtual" || format === "hybrid") return format;
  return "physical";
}

function pgMessage(
  error: { message?: string; details?: string; hint?: string } | null | undefined,
): string {
  if (!error) return "The event could not be saved.";
  return [error.message, error.details, error.hint].filter(Boolean).join(" — ");
}

function mapAgendaItem(a: Record<string, unknown>) {
  const dateRaw = a.session_date ?? a.date ?? a.sessionDate;
  return {
    sessionId: String(a.id ?? a.sessionId ?? ""),
    title: String(a.title ?? ""),
    type: a.item_type ?? a.type,
    startTime: a.start_clock ?? a.startTime,
    endTime: a.end_clock ?? a.endTime,
    date: toIsoDate(dateRaw) || String(dateRaw ?? ""),
    speakerNames: Array.isArray(a.speaker_names)
      ? a.speaker_names
      : Array.isArray(a.speakerNames)
        ? a.speakerNames
        : [],
    location: a.location,
    description: a.description,
    tiers: Array.isArray(a.tiers) ? a.tiers : [],
  };
}

function mapFormDataToEventModel(formData: EventFormData): EventModel {
  // 1. Structure the schedule object.
  // Times stored as 12-hour ("10:00 AM"); dates stay DD/MM/YYYY.
  const schedule = {
    startDate: formData.startDate ? formatDate(formData.startDate) : "",
    endDate: formData.endDate ? formatDate(formData.endDate) : "",
    startTime: formatTime(formData.startTime),
    endTime: formatTime(formData.endTime),
    timezone: resolveIanaTimeZone(formData.timezone),
    isRecurring: formData.isRecurring,
    recurrencePattern: formData.isRecurring ? formData.recurrenceType : null,
  };

  // 2. Structure the location object (maps link only — no lat/lng)
  const location = {
    venueName: formData.venueName,
    address: formData.address,
    city: formData.city,
    country: formData.country || "",
    meetingPlatform: formData.locationType !== "physical" ? "Custom" : null,
    meetingLink:
      formData.locationType !== "physical" ? formData.meetingLink || formData.videoUrl : null,
    meetingId: null,
    meetingPassword: null,
    parkingInfo: "",
    accessibilityInfo: "",
    nearbyHotels: [],
    nearbyRestaurants: [],
  };

  // 3. Structure the capacity object
  const capacity = {
    totalSeats: formData.totalSeats,
    reservedSeats: formData.reservedSeats,
    availableSeats: Math.max(0, formData.totalSeats - formData.reservedSeats),
    waitingListEnabled: formData.enableWaitingList,
    waitingListCapacity: formData.enableWaitingList ? formData.waitingListCapacity : 0,
    maxRegistrationsPerUser: formData.maxTicketsPerPerson,
  };

  // 4. Transform CustomField frontend interface to backend customForm schema layout
  const customForm = (formData.customFields ?? []).map((field) => ({
    fieldId: field.id,
    label: field.label,
    type: field.type,
    options: (field.options || []).map((o) => String(o).trim()).filter(Boolean),
    required: field.required,
    askOnce: field.askOnce === "group" ? "group" : "member",
    helpText: "",
  }));

  // 5. Structure the registration limits and setups
  const registration = {
    // Event-local "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" (C-11). The UTC instant goes
    // into the registration_*_date columns; this keeps what the organizer typed.
    registrationOpenDate: String(formData.registrationOpenDate || "").trim(),
    registrationCloseDate: String(formData.registrationCloseDate || "").trim(),
    requiresApproval: formData.requiresApproval,
    customForm: customForm,
    groupRegistrationEnabled: !!formData.groupRegistration,
    groupRegistration: !!formData.groupRegistration,
    groupMinSize: Number(formData.groupMinSize) || 2,
    groupMaxSize: Number(formData.groupMaxSize) || 8,
    groupDiscountEnabled: formData.groupDiscount,
  };

  // 6. Map TicketTiers from form to the expected pricing structures
  const resolvedTicketPrice = resolveWizardEntryPrice(formData);
  const basePrice =
    formData.ticketType === "free" || formData.isHackathon
      ? 0
      : Math.max(0, Number(formData.PriceOfTicket) || 0);
  const pricingTiers =
    formData.ticketType === "free"
      ? []
      : (formData.ticketTiers ?? []).length > 0
        ? withGeneralTier(
            (formData.ticketTiers ?? []).map((tier) => ({
              name: tier.name,
              price: tier.price,
              availableUntil: tier.availableUntil ? formatDate(tier.availableUntil) : "",
              seats:
                tier.seatsAvailable == null || tier.seatsAvailable <= 0 ? 0 : tier.seatsAvailable,
              description: tier.description,
            })),
            basePrice,
            (price) => ({ name: "General", price, availableUntil: "", seats: 0, description: "" }),
          )
        : resolvedTicketPrice > 0 && !formData.isHackathon
          ? [
              {
                name: "General",
                price: resolvedTicketPrice,
                availableUntil: "",
                seats: 0,
                description: "",
              },
            ]
          : [];
  const pricing = {
    isFree: formData.ticketType === "free",
    currency: "PKR", // Default application currency
    basePrice,
    tiers: pricingTiers,
    studentDiscount: {
      enabled: formData.studentDiscount,
      percentage: formData.studentDiscountPercent,
      requiresVerification: true,
    },
    groupDiscount: {
      enabled: formData.groupDiscount,
      minGroupSize: formData.minSizeForGroupDiscounts,
      percentage: formData.groupDiscountPercent,
    },
  };

  // 7. Assemble raw object mirroring standard backend updates.
  // Event start/end are NOT stored as timestamps — they're derived from
  // `schedule` (DD/MM/YYYY + 12h) by the EventModel getters. createdAt/
  // updatedAt/publishedAt are Postgres timestamptz columns.
  const rawModelPayload = {
    eventId: "",
    organizerId: "",
    title: formData.eventTitle,
    description: formData.description,
    shortDescription: formData.shortDescription,
    category: formData.category,
    eventType: formData.eventType,
    superCategoryId: formData.superCategoryId || formData.categorySuperId || "",
    eventFormatId: formData.eventFormatId || formData.categoryFormatId || "",
    categorySuperId: formData.categorySuperId || formData.superCategoryId || "",
    categoryFormatId: formData.categoryFormatId || formData.eventFormatId || "",
    categoryFields: formData.categoryFields || formData.customFieldValues || {},
    customFieldValues: formData.customFieldValues || formData.categoryFields || {},
    // Filled in by create_event from the taxonomy templates; the form never
    // sends one, so there is nothing to map here.
    checklist: [],
    format: formData.isHackathon ? "hackathon" : formData.locationType,
    language: "en",
    schedule: schedule,
    location: location,
    bannerImage: formData.bannerImage || "",
    galleryImages: formData.galleryImages,
    promoVideoUrl: formData.videoUrl,
    capacity: capacity,
    registration: registration,
    pricing: pricing,
    speakers: [],
    agenda: [],
    vendorRequirements: [],
    teamMembers: [],
    status: formData.isDraft || !formData.publishImmediately ? "draft" : "published",
    accessType:
      formData.accessType ||
      ((formData.visibility as string) === "tiered" ? "vip_tiered" : formData.visibility) ||
      "public",
    visibility:
      formData.accessType === "vip_tiered"
        ? "vip_tiered"
        : formData.accessType || formData.visibility || "public",
    whitelistEmails: Array.isArray(formData.whitelistEmails) ? formData.whitelistEmails : [],
    accessCode: formData.accessCode ? formData.accessCode.trim() : null,
    capacityCount: formData.totalSeats || 0,
    // Wizard may set either the Review access flags or RegistrationStep checkboxes.
    waitlistEnabled: Boolean(formData.waitlistEnabled || formData.enableWaitingList),
    approvalRequired: Boolean(formData.approvalRequired || formData.requiresApproval),
    createdAt: new Date(),
    updatedAt: new Date(),
    publishedAt: formData.isDraft || !formData.publishImmediately ? null : new Date(),
    archivedAt: null,
    deletedAt: null,
    PriceOfTicket: resolvedTicketPrice,
    mapsUrl: formData.mapsUrl || formData.mapUrl || "",
    mapUrl: formData.mapsUrl || formData.mapUrl || "",
    requiresRegistration: formData.requiresRegistration !== false,
    showSponsors: !!formData.showSponsors,
    showCollaborators: !!formData.showCollaborators,
    showPartners: !!formData.showPartners,
  };

  // Return generated implementation via the class factory instance
  return EventModel.fromJson(rawModelPayload);
}

export type EventTitleRow = {
  id: string;
  title: string;
  category: string | null;
  eventType: string | null;
};

export const EventService = {
  /** Lightweight batch for dashboards that only need titles (no checklist/speakers/agenda). */
  async getEventTitlesByIds(ids: string[]): Promise<Map<string, EventTitleRow>> {
    const unique = [...new Set(ids.map((id) => String(id ?? "").trim()).filter(Boolean))];
    const map = new Map<string, EventTitleRow>();
    if (!unique.length) return map;
    const { data, error } = await supabaseAdmin
      .from(TABLES.EVENTS)
      .select("id, title, category, event_type")
      .in("id", unique);
    if (error) throw error;
    for (const row of data ?? []) {
      map.set(String(row.id), {
        id: String(row.id),
        title: String(row.title || row.id),
        category: row.category ? String(row.category) : null,
        eventType: row.event_type ? String(row.event_type) : null,
      });
    }
    return map;
  },

  /**
   * Event row only (no checklist / speakers / agenda / form fields).
   * Use for ACL, layout grants, and tab gates — prefer getEventByID for Overview UI.
   */
  getEventCore: cache(async (id: string) => {
    const eventId = String(id ?? "").trim();
    // A readable slug that matched nothing reaches here as-is: that is "not found".
    if (!eventId || !isUuid(eventId)) return null;
    try {
      const { data, error } = await supabaseAdmin
        .from(TABLES.EVENTS)
        .select("*")
        .eq("id", eventId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return EventModel.fromJson({
        ...data,
        id: data.id,
        eventId: data.id,
        pricing: data.pricing || {},
      });
    } catch (err) {
      console.error("[getEventCore] read failed", { id: eventId, err });
      throw new Error(`Failed to fetch event core ${eventId}`, { cause: err });
    }
  }),

  getEventByID: cache(async (id: string) => {
    const eventId = String(id ?? "").trim();
    if (!eventId) {
      console.warn("[getEventByID] called with empty id");
      return null;
    }
    // Unknown readable slug (or any non-id): not found, not a database error.
    if (!isUuid(eventId)) return null;
    try {
      const { data, error } = await supabaseAdmin
        .from(TABLES.EVENTS)
        .select("*")
        .eq("id", eventId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const [{ data: checklist }, { data: speakers }, { data: agenda }, formFields] =
        await Promise.all([
          supabaseAdmin.from(TABLES.EVENT_CHECKLIST_ITEMS).select("*").eq("event_id", eventId),
          supabaseAdmin.from(TABLES.EVENT_SPEAKERS).select("*").eq("event_id", eventId),
          supabaseAdmin.from(TABLES.EVENT_AGENDA_ITEMS).select("*").eq("event_id", eventId),
          listActiveFields(eventId).catch(() => []),
        ]);
      const extra =
        data.extra && typeof data.extra === "object" && !Array.isArray(data.extra)
          ? (data.extra as Record<string, unknown>)
          : {};
      const extraAgenda = Array.isArray(extra.agenda) ? extra.agenda : [];
      const tableAgenda = (agenda ?? [])
        .filter((a) => a && typeof a === "object")
        .map((a) => mapAgendaItem(a as Record<string, unknown>));
      const mappedAgenda =
        tableAgenda.length > 0
          ? tableAgenda
          : extraAgenda
              .filter((row) => row && typeof row === "object")
              .map((row) => mapAgendaItem(row as Record<string, unknown>));
      const customFormFromFields = formFields.length ? fieldsToCustomForm(formFields) : null;
      const payload = {
        ...data,
        id: data.id,
        eventId: data.id,
        checklist: (checklist ?? []).map((c) => ({ label: c.label, done: c.done })),
        speakers: (speakers ?? []).map((s) => ({
          speakerId: s.id,
          name: s.name,
          designation: s.designation || "",
          bio: s.bio || "",
          profileImage: s.profile_image || "",
          sessionTitle: s.session_title || "",
          purpose: s.purpose || "",
          start_time: s.start_time || "",
          end_time: s.end_time || "",
          email: s.email || "",
          phone: s.phone || "",
          isContactPublic: Boolean(s.is_contact_public),
          linkedin: s.linkedin || "",
          twitter: s.twitter || "",
          website: s.website || "",
          company: s.company || "",
        })),
        agenda: mappedAgenda,
        pricing: data.pricing || {},
        // Prefer event_form_fields; fall back to legacy custom_form JSON.
        custom_form: customFormFromFields ?? data.custom_form,
        allow_group_registration: data.allow_group_registration,
        group_min_size: data.group_min_size,
        group_max_size: data.group_max_size,
        formFields,
      };
      try {
        return EventModel.fromJson(payload);
      } catch (mapErr) {
        console.error("[getEventByID] map failed, returning core row", { id: eventId, mapErr });
        return EventModel.fromJson({
          ...data,
          id: data.id,
          eventId: data.id,
          pricing: data.pricing || {},
        });
      }
    } catch (err) {
      console.error("[getEventByID] read failed", { id: eventId, err });
      throw new Error(`Failed to fetch event ${eventId}`, { cause: err });
    }
  }),
  async getRecentRegEvents(event_id: string, organizerId?: string): Promise<RecentRegistration[]> {
    // Newest ten in SQL (was: read every row, capped at 1,000, then sort in memory).
    const { data: snap, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("*")
      .eq("event_id", event_id)
      .order("created_at", { ascending: false, nullsFirst: false })
      .limit(10);
    if (error) throw error;
    const top10 = (snap ?? []).map((row) => ({ row }));
    const statusMap: Record<string, RecentRegistration["status"]> = {
      registered: "CONFIRMED",
      checked_in: "CONFIRMED",
      pending_approval: "PENDING",
      awaiting_payment: "PENDING",
      cancelled: "CANCELLED",
      rejected: "CANCELLED",
      waitlisted: "PENDING",
    };
    const org = organizerId || "";
    return top10.map(({ row }) => {
      const name = String(row.attendee_name || "").trim();
      const email = String(row.attendee_email || "").trim();
      const attendeeName = name || (email ? email.split("@")[0] : "") || "Attendee";
      const oid = org || String(row.organizer_id || "");
      return {
        id: row.id,
        attendeeName,
        attendeeEmail: email || undefined,
        eventId: event_id,
        eventName: "—",
        amountPaid: Number(row.amount_paid ?? row.final_price ?? 0) || 0,
        status: statusMap[String(row.status || "").toLowerCase()] ?? "PENDING",
        href: oid ? `/organizer/${oid}/events/${event_id}/attendees` : `/events/${event_id}`,
      };
    });
  },
  async getAllEventsByOrganizer(organizer_id: string) {
    const { data, error } = await supabaseAdmin
      .from(TABLES.EVENTS)
      .select("*")
      .eq("organizer_id", organizer_id);
    if (error) throw error;
    return (data ?? []).map((row) => EventModel.fromJson(row));
  },
  async getRecentReg(event_id: string) {
    const { data, error } = await supabaseAdmin
      .from(TABLES.REGISTRATIONS)
      .select("*")
      .eq("event_id", event_id);
    if (error) throw error;
    return (data ?? []).map((row) => EventModel.fromJson(row));
  },
  async create_event(formdata: EventFormData, organizer_id: string) {
    const mapsLink = formdata.mapsUrl || formdata.mapUrl || "";
    if (mapsLink && !isValidMapsUrl(mapsLink)) {
      throw new Error("Maps link must be an https:// URL.");
    }
    const event_to_be_added: EventModel = mapFormDataToEventModel(formdata);
    event_to_be_added.organizerId = organizer_id;

    // P3: plan limit on active events (warn-only unless PLAN_LIMITS_MODE=enforce).
    const eventLimit = await checkPlanLimit({ organizerId: organizer_id, kind: "events" });
    if (!eventLimit.allowed) throw new Error(eventLimit.message);

    // O1 A6: require Drive only when publishing an event that collects files / paid proofs.
    const publishing =
      !formdata.isDraft &&
      !!formdata.publishImmediately &&
      event_to_be_added.status === "published";
    if (publishing) {
      const { formDataNeedsDrive } = await import("@/src/features/files/server");
      if (
        formDataNeedsDrive({
          PriceOfTicket: formdata.PriceOfTicket,
          isPaid: Number(formdata.PriceOfTicket) > 0,
        })
      ) {
        // P6: Drive no longer required (tenant storage); Gmail still sends confirmations.
        const { assertOrganizerGmail } = await import("@/src/features/connections/server");
        const gate = await assertOrganizerGmail(organizer_id);
        if (!gate.ok) {
          throw new Error(
            "This event is paid, so attendees get confirmation emails. Connect Gmail in Connections before publishing.",
          );
        }
      }
    }

    const targetSuperId = formdata.superCategoryId || formdata.categorySuperId || "";
    const targetFormatId = formdata.eventFormatId || formdata.categoryFormatId || "";

    const engineSuper = await CategoryEngineService.getSuperCategoryById(targetSuperId);
    const engineFormat = await CategoryEngineService.getEventFormatById(targetFormatId);

    const taxonomy = await listTaxonomy();
    let superCategory =
      engineSuper || selectable(taxonomy, "super").find((t) => t.id === targetSuperId);
    let eventFormat =
      engineFormat || selectable(taxonomy, "format").find((t) => t.id === targetFormatId);

    const wantsHackathon =
      String(targetFormatId || "").toLowerCase() === "hackathon" ||
      String(formdata.eventType || "")
        .toLowerCase()
        .includes("hackathon");
    if (wantsHackathon && !eventFormat) {
      eventFormat = selectable(taxonomy, "format").find((t) => {
        const id = String(t.id || "").toLowerCase();
        const name = String(t.name || "").toLowerCase();
        return (
          id === "hackathon" ||
          name === "hackathon" ||
          id.includes("hackathon") ||
          name.includes("hackathon")
        );
      });
    }
    if (wantsHackathon && eventFormat && !superCategory) {
      const supers = selectable(taxonomy, "super");
      superCategory = supers.find((t) => /tech/i.test(`${t.id} ${t.name}`)) || supers[0];
    }

    if (!superCategory || !eventFormat) {
      throw new Error("Choose a category and an event format before publishing.");
    }

    if ("fields" in superCategory && Array.isArray((superCategory as DbRow).fields)) {
      const missing = missingRequired(
        (superCategory as DbRow).fields,
        event_to_be_added.categoryFields,
      );
      if (missing.length) {
        throw new Error(`Please fill in: ${missing.join(", ")}.`);
      }
      const allowed = new Set(
        (superCategory as DbRow).fields.map((f: DbValue) => f.fieldId || f.key),
      );
      event_to_be_added.categoryFields = Object.fromEntries(
        Object.entries(event_to_be_added.categoryFields).filter(([k]) => allowed.has(k)),
      );
    }

    event_to_be_added.category = superCategory.name;
    event_to_be_added.eventType = eventFormat.name;
    event_to_be_added.superCategoryId = targetSuperId;
    event_to_be_added.categorySuperId = targetSuperId;
    event_to_be_added.eventFormatId = targetFormatId;
    event_to_be_added.categoryFormatId = targetFormatId;
    event_to_be_added.customFieldValues =
      formdata.customFieldValues || formdata.categoryFields || {};

    if ("checklist" in superCategory || "checklist" in eventFormat) {
      event_to_be_added.checklist = resolveChecklist(
        superCategory as TaxonomyEntry,
        eventFormat as TaxonomyEntry,
      ).map((label) => ({
        label,
        done: false,
      }));
    }

    if (formdata.isDraft) {
      event_to_be_added.status = "draft";
    }

    const { data: profile } = await supabaseAdmin
      .from(TABLES.ORGANIZER_PROFILES)
      .select("org_id")
      .eq("user_id", organizer_id)
      .maybeSingle();

    let orgId: string | null = profile?.org_id || null;
    let tenureId: string | null = null;
    if (orgId) {
      const { data: orgRow } = await supabaseAdmin
        .from(TABLES.ORGANIZATIONS)
        .select("id, org_type")
        .eq("id", orgId)
        .maybeSingle();
      if (!orgRow) orgId = null;
      else if (orgRow.org_type === "club") {
        const { data: tenure } = await supabaseAdmin
          .from(TABLES.ORG_TENURES)
          .select("id")
          .eq("org_id", orgId)
          .eq("is_current", true)
          .maybeSingle();
        tenureId = tenure?.id ?? null;
      }
    }

    const payload = {
      organizer_id,
      org_id: orgId,
      tenure_id: tenureId,
      title: event_to_be_added.title,
      short_description: event_to_be_added.shortDescription,
      description: event_to_be_added.description,
      super_category_id: targetSuperId || null,
      event_format_id: targetFormatId || null,
      custom_field_values: event_to_be_added.customFieldValues,
      event_type: event_to_be_added.eventType,
      category: event_to_be_added.category,
      format: locationFormat(
        String(event_to_be_added.format || formdata.locationType || "physical"),
      ),
      status: event_to_be_added.status === "published" ? "published" : "draft",
      visibility: allowedVisibility(event_to_be_added.accessType, event_to_be_added.visibility),
      // Hashed + encrypted at rest; the plain column stays empty (S7).
      ...eventAccessCodeColumns(event_to_be_added.accessCode),
      language: event_to_be_added.language,
      banner_image:
        typeof event_to_be_added.bannerImage === "string" ? event_to_be_added.bannerImage : "",
      gallery_images: (event_to_be_added.galleryImages ?? []).filter(
        (u): u is string => typeof u === "string" && u.length > 0,
      ),
      venue_name: event_to_be_added.location.venueName,
      address: event_to_be_added.location.address,
      city: event_to_be_added.location.city,
      country: event_to_be_added.location.country,
      meeting_link: event_to_be_added.location.meetingLink,
      maps_url: event_to_be_added.mapsUrl || formdata.mapsUrl || formdata.mapUrl || "",
      requires_registration: formdata.requiresRegistration !== false,
      show_sponsors: !!event_to_be_added.showSponsors || !!formdata.showSponsors,
      show_collaborators: !!event_to_be_added.showCollaborators || !!formdata.showCollaborators,
      show_partners: !!event_to_be_added.showPartners || !!formdata.showPartners,
      promo_video_url: event_to_be_added.promoVideoUrl || formdata.videoUrl || "",
      start_date: asIsoDate(formdata.startDate),
      end_date: asIsoDate(formdata.endDate || formdata.startDate),
      start_time: event_to_be_added.schedule.startTime,
      end_time: event_to_be_added.schedule.endTime,
      timezone: event_to_be_added.schedule.timezone,
      is_recurring: event_to_be_added.schedule.isRecurring,
      total_seats: event_to_be_added.capacity.totalSeats,
      reserved_seats: event_to_be_added.capacity.reservedSeats,
      available_seats: event_to_be_added.capacity.availableSeats,
      waitlist_enabled: event_to_be_added.waitlistEnabled,
      is_free: event_to_be_added.pricing.isFree,
      currency: event_to_be_added.pricing.currency,
      pricing: event_to_be_added.pricing,
      requires_approval: event_to_be_added.approvalRequired,
      // Access block from ReviewStep (gated tiers + flags). Columns above are source of truth
      // for visibility / waitlist / approval / access_code; extra.access is for hybrid gates.
      extra: {
        access: {
          accessType: event_to_be_added.accessType,
          gatedTiers: Array.isArray(formdata.gatedTiers) ? formdata.gatedTiers.map(String) : [],
          waitlistEnabled: event_to_be_added.waitlistEnabled,
          requiresApproval: event_to_be_added.approvalRequired,
        },
      },
      registration_open_date: registrationBoundIso(
        formdata.registrationOpenDate,
        "start",
        event_to_be_added.schedule.timezone,
      ),
      registration_close_date: registrationBoundIso(
        formdata.registrationCloseDate,
        "end",
        event_to_be_added.schedule.timezone,
      ),
      custom_form:
        formdata.requiresRegistration === false ? [] : event_to_be_added.registration.customForm,
      allow_group_registration:
        formdata.requiresRegistration !== false &&
        !!formdata.groupRegistration &&
        !formdata.isHackathon,
      group_min_size:
        formdata.requiresRegistration !== false &&
        formdata.groupRegistration &&
        !formdata.isHackathon
          ? Number(formdata.groupMinSize) || 2
          : null,
      group_max_size:
        formdata.requiresRegistration !== false &&
        formdata.groupRegistration &&
        !formdata.isHackathon
          ? Number(formdata.groupMaxSize) || 8
          : null,
      published_at: event_to_be_added.status === "published" ? new Date().toISOString() : null,
    };

    let { data: inserted, error } = await supabaseAdmin
      .from(TABLES.EVENTS)
      .insert(payload)
      .select("id")
      .single();
    if (error && orgId && /org_id|foreign key/i.test(`${error.message} ${error.details || ""}`)) {
      const retry = await supabaseAdmin
        .from(TABLES.EVENTS)
        .insert({ ...payload, org_id: null })
        .select("id")
        .single();
      inserted = retry.data;
      error = retry.error;
    }
    if (error || !inserted?.id) {
      console.error("[create_event] insert failed", error);
      throw new Error(pgMessage(error));
    }
    const id_generated = inserted.id;

    if (formdata.requiresRegistration !== false) {
      try {
        const drafts: FormFieldDraft[] = (formdata.customFields ?? []).map((field) => {
          const typeRaw = String(field.type || "text");
          const type: FormFieldType =
            typeRaw === "long_text"
              ? "textarea"
              : typeRaw === "checkboxes"
                ? "checkbox"
                : typeRaw === "image"
                  ? "file"
                  : typeRaw === "select"
                    ? "dropdown"
                    : (typeRaw as FormFieldType);
          return {
            key: String(field.id || "").replace(/^field-/, "field_") || `field_${Date.now()}`,
            label: field.label,
            type: [
              "text",
              "textarea",
              "number",
              "email",
              "phone",
              "url",
              "date",
              "dropdown",
              "radio",
              "checkbox",
              "file",
            ].includes(type)
              ? type
              : "text",
            required: !!field.required,
            options: (field.options || []).map((o) => String(o).trim()).filter(Boolean),
            scope: field.askOnce === "group" ? "per_group" : "per_member",
            isSystem: false,
          };
        });
        await FormFieldsService.replaceEventFieldsFromWizard(id_generated, drafts, {
          isFree: !!event_to_be_added.pricing.isFree,
        });
      } catch (formErr) {
        console.error("[create_event] form fields seed failed", formErr);
      }
    }

    if (event_to_be_added.checklist.length) {
      await supabaseAdmin.from(TABLES.EVENT_CHECKLIST_ITEMS).insert(
        event_to_be_added.checklist.map((c, i) => ({
          event_id: id_generated,
          label: c.label,
          done: c.done,
          sort_order: i,
        })),
      );
    }

    if (Array.isArray(formdata.eventTiers) && formdata.eventTiers.length > 0) {
      await supabaseAdmin.from(TABLES.EVENT_ACCESS_TIERS).insert(
        formdata.eventTiers.map((tier, idx) => ({
          event_id: id_generated,
          name: tier.name,
          description: tier.description || "",
          sort_order: typeof tier.order === "number" ? tier.order : idx + 1,
        })),
      );
    }

    // Paid SKUs for Access tab (pricing jsonb alone is not enough for TicketingService).
    // Entry fee alone (no custom tiers) seeds a General SKU so public register / Access match.
    if (
      formdata.requiresRegistration !== false &&
      formdata.ticketType === "paid" &&
      !formdata.isHackathon
    ) {
      const generalSku = (price: number) => ({
        name: "General",
        price,
        seatsAvailable: null as number | null,
        availableFrom: "",
        availableUntil: "",
        description: "",
        active: true,
        isEarlyBird: false,
      });
      const draftTiers =
        Array.isArray(formdata.ticketTiers) && formdata.ticketTiers.length > 0
          ? // Keep the base fee on sale next to Early Bird / VIP tiers.
            withGeneralTier<(typeof formdata.ticketTiers)[number] | ReturnType<typeof generalSku>>(
              formdata.ticketTiers,
              Math.max(0, Number(formdata.PriceOfTicket) || 0),
              generalSku,
            )
          : Number(event_to_be_added.PriceOfTicket) > 0
            ? [
                {
                  name: "General",
                  price: Number(event_to_be_added.PriceOfTicket),
                  seatsAvailable: null as number | null,
                  availableFrom: "",
                  availableUntil: "",
                  description: "",
                  active: true,
                  isEarlyBird: false,
                },
              ]
            : [];
      if (draftTiers.length > 0) {
        const { error: tierErr } = await supabaseAdmin.from(TABLES.TICKET_TIERS).insert(
          draftTiers.map((tier) => {
            const seatsRaw = "seatsAvailable" in tier ? tier.seatsAvailable : null;
            const seatsNum = seatsRaw == null ? NaN : Number(seatsRaw);
            return {
              event_id: id_generated,
              name:
                String(tier.name || "General")
                  .trim()
                  .slice(0, 120) || "General",
              description: String(tier.description || ""),
              price: Math.max(0, Number(tier.price) || 0),
              seats_available: Number.isFinite(seatsNum) && seatsNum > 0 ? seatsNum : null,
              available_from: asIsoDate("availableFrom" in tier ? tier.availableFrom : ""),
              available_until: asIsoDate("availableUntil" in tier ? tier.availableUntil : ""),
              is_early_bird: "isEarlyBird" in tier ? !!tier.isEarlyBird : false,
              active: "active" in tier ? tier.active !== false : true,
              student_discount_enabled: !!formdata.studentDiscount,
              student_discount_pct: Number(formdata.studentDiscountPercent) || 0,
              group_discount_enabled: !!formdata.groupDiscount,
              group_discount_pct: Number(formdata.groupDiscountPercent) || 0,
              group_min_size: Number(formdata.minSizeForGroupDiscounts) || null,
            };
          }),
        );
        if (tierErr) console.error("[create_event] ticket tiers failed", tierErr);
      }
    }

    // Wizard promo drafts → promo_codes (same columns as TicketingService.createPromo).
    if (formdata.requiresRegistration !== false && Array.isArray(formdata.promoCodes)) {
      const promoRows = formdata.promoCodes
        .map((p) => {
          const code = String(p.code || "")
            .trim()
            .toUpperCase();
          if (!code) return null;
          const usage = p.usageLimit == null ? null : Number(p.usageLimit);
          return {
            event_id: id_generated,
            code,
            discount_type: p.discountType === "flat" ? "flat" : "percent",
            value: Math.max(0, Number(p.value) || 0),
            usage_limit: usage != null && Number.isFinite(usage) && usage > 0 ? usage : null,
            track_id: p.trackId || null,
            expires_at: asIsoDate(p.expiresAt),
            active: p.active !== false,
          };
        })
        .filter((row): row is NonNullable<typeof row> => Boolean(row));
      if (promoRows.length) {
        const { error: promoErr } = await supabaseAdmin.from(TABLES.PROMO_CODES).insert(promoRows);
        if (promoErr) console.error("[create_event] promo codes failed", promoErr);
      }
    }

    // Whitelist / invite emails from ReviewStep AccessTypeSelector.
    const guestEmails: { email: string; kind: "whitelist" | "invite_link" }[] = [];
    const accessKind = String(event_to_be_added.accessType || "public");
    if (accessKind === "private" && Array.isArray(formdata.whitelistEmails)) {
      for (const raw of formdata.whitelistEmails) {
        const email = String(raw || "")
          .trim()
          .toLowerCase();
        if (email.includes("@")) guestEmails.push({ email, kind: "whitelist" });
      }
    }
    const inviteList = Array.isArray((formdata as { inviteEmails?: string[] }).inviteEmails)
      ? (formdata as { inviteEmails?: string[] }).inviteEmails!
      : [];
    if (accessKind === "invite_only" && inviteList.length) {
      for (const raw of inviteList) {
        const email = String(raw || "")
          .trim()
          .toLowerCase();
        if (email.includes("@")) guestEmails.push({ email, kind: "invite_link" });
      }
    }
    if (guestEmails.length) {
      const now = new Date().toISOString();
      const seen = new Set<string>();
      const rows = guestEmails
        .filter((g) => {
          if (seen.has(g.email)) return false;
          seen.add(g.email);
          return true;
        })
        .slice(0, 2000)
        .map((g) => ({
          event_id: id_generated,
          email: g.email,
          name: null as string | null,
          kind: g.kind,
          token:
            g.kind === "invite_link" ? `${randomUUID()}${randomUUID()}`.replace(/-/g, "") : null,
          tier: "",
          expires_at: null as string | null,
          single_use: g.kind === "invite_link",
          created_at: now,
          updated_at: now,
        }));
      if (rows.length) {
        const { error: guestErr } = await supabaseAdmin.from(TABLES.EVENT_INVITES).insert(rows);
        if (guestErr) console.error("[create_event] guest list seed failed", guestErr);
      }
    }

    try {
      await seedEventTasksFromTemplate(
        id_generated,
        targetSuperId,
        targetFormatId,
        formdata.startDate,
      );
    } catch (taskErr) {
      console.error("[create_event] Error seeding event tasks:", taskErr);
    }

    try {
      await ensureTemplateForEvent(id_generated, organizer_id);
    } catch (certErr) {
      console.error("[create_event] certificate template skipped", certErr);
    }

    const formatName = String(eventFormat.name || "").toLowerCase();
    const formatId = String(targetFormatId || "").toLowerCase();
    const isHackathonEvent =
      !!formdata.isHackathon ||
      formatId === "hackathon" ||
      formatName === "hackathon" ||
      formatId.includes("hackathon") ||
      formatName.includes("hackathon");
    if (isHackathonEvent) {
      // P2: record "this event runs the Hackathon module" explicitly (event_modules),
      // so later reads stop guessing from format/title strings.
      await setEventModule({
        eventId: id_generated,
        moduleKey: "hackathon_ops",
        enabled: true,
        actorId: organizer_id,
      });
      const drafts =
        Array.isArray(formdata.wizardTracks) && formdata.wizardTracks.length
          ? formdata.wizardTracks
          : [
              {
                name: "Main",
                description: "",
                imageUrl: "",
                fee: 0,
                discountPercent: 0,
                discountNote: "",
                discountExpiresAt: "",
                policies: "",
                instructions: "",
                minTeamSize: 1,
                maxTeamSize: 4,
              },
            ];
      const { error: trackError } = await supabaseAdmin.from(TABLES.HACKATHON_TRACKS).insert(
        drafts.map((track) => ({
          event_id: id_generated,
          organizer_id,
          name:
            String(track.name || "Main")
              .trim()
              .slice(0, 120) || "Main",
          description: String(track.description || "").slice(0, 4000),
          fee: Math.max(0, Number(track.fee) || 0),
          currency: "PKR",
          min_team_size: Math.max(1, Number(track.minTeamSize) || 1),
          max_team_size: Math.max(1, Number(track.maxTeamSize) || 4),
          image_url: track.imageUrl || "",
          policies: track.policies || "",
          instructions: track.instructions || "",
          discount_percent: Math.max(0, Number(track.discountPercent) || 0),
          discount_note: track.discountNote || "",
          discount_expires_at: asIsoDate(
            "discountExpiresAt" in track ? track.discountExpiresAt : "",
          ),
          status: "open",
          kind: parseHackathonKind("kind" in track ? track.kind : "other"),
          rules_text: String("rulesText" in track ? track.rulesText : ""),
          rubric: [],
          current_round: 1,
        })),
      );
      if (trackError) {
        console.error("[create_event] hackathon tracks failed", trackError);
      }
    }

    // Versioned legal acceptance for publish (Terms + Organizer Agreement + Content rights).
    if (publishing) {
      if (!formdata.agreeToTerms || !formdata.confirmRights) {
        throw new Error(
          "Accept the Terms, Organizer Agreement, and content-rights statement to publish.",
        );
      }
      const { UserService } = await import("@/src/services/user.service");
      const { recordLegalAcceptance } = await import("@/src/features/website/server");
      const { EVENT_PUBLISH_LEGAL_SLUGS } = await import("@/src/features/website");
      const organizer = await UserService.getUserById(organizer_id).catch(() => null);
      const email = String(organizer?.email || "").trim();
      if (!email.includes("@")) {
        throw new Error("Could not record legal acceptance: organizer email is missing.");
      }
      const legalRes = await recordLegalAcceptance({
        userId: organizer_id,
        email,
        context: "event_publish",
        slugs: EVENT_PUBLISH_LEGAL_SLUGS,
      });
      if (!legalRes.ok) {
        throw new Error(legalRes.error || "Could not record legal acceptance.");
      }
    }

    return id_generated;
  },

  async update_event(event_id: string, patch: Record<string, unknown>): Promise<void> {
    if (!event_id) throw new Error("update_event called without an event id");
    const keys = Object.keys(patch);
    if (!keys.length) throw new Error("update_event called with an empty patch");
    for (const forbidden of ["id", "eventId", "organizerId", "createdAt", "organizer_id"]) {
      if (forbidden in patch) {
        throw new Error(`update_event refuses to change ${forbidden}`);
      }
    }
    const snake: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const map: Record<string, string> = {
      title: "title",
      description: "description",
      shortDescription: "short_description",
      status: "status",
      visibility: "visibility",
      accessType: "visibility",
      waitlistEnabled: "waitlist_enabled",
      approvalRequired: "requires_approval",
      bannerImage: "banner_image",
      galleryImages: "gallery_images",
      startDate: "start_date",
      endDate: "end_date",
      startTime: "start_time",
      endTime: "end_time",
      totalSeats: "total_seats",
      isFree: "is_free",
      pricing: "pricing",
      archivedAt: "archived_at",
      publishedAt: "published_at",
      showSponsors: "show_sponsors",
      showCollaborators: "show_collaborators",
      showPartners: "show_partners",
      paymentInstructions: "payment_instructions",
      extra: "extra",
    };
    for (const [k, v] of Object.entries(patch)) {
      // Nested access flags live in extra.access — never write a fake `access` column.
      if (k === "access") continue;
      // P11: trigger-owned mirror of event_modules — never written from a model.
      if (k === "hackathonEnabled") continue;
      // Access code: keyed hash + encrypted copy, never the plain column (S7).
      if (k === "accessCode") {
        Object.assign(snake, eventAccessCodeColumns(typeof v === "string" ? v : null));
        continue;
      }
      const col = map[k] || k;
      if (col === "visibility" && (v === "tiered" || v === "vip_tiered")) {
        snake.visibility = "vip_tiered";
        continue;
      }
      if ((col === "start_date" || col === "end_date") && typeof v === "string") {
        snake[col] = asIsoDate(v);
      } else {
        snake[col] = v;
      }
    }
    const { error } = await supabaseAdmin.from(TABLES.EVENTS).update(snake).eq("id", event_id);
    if (error) {
      console.error("[update_event] write failed", { event_id, keys, error });
      throw new Error(`Failed to update event ${event_id}`, { cause: error });
    }
  },
};
