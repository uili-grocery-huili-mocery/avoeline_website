import type { DbRow, DbValue } from "@/src/lib/dbRow";
import { parseScheduleDateTime, resolveIanaTimeZone } from "@/src/lib/datetime";

// `category` and `eventType` are plain strings because the vocabulary lives in
// Postgres (`event_categories`) and an admin can add to it
// without a deploy. They used to be unions of four and five slugs, which the
// wizard had never once satisfied -- it wrote "Technology & Innovation" and
// "networking" -- so the types were describing a shape no document had.
//
// EventFormat below is a DIFFERENT concept: the `format` field, physical vs
// virtual vs hybrid. The spec's "EventFormat" (Seminar, Hackathon) is the
// `eventType` field. Do not conflate them.
export type EventFormat = "physical" | "virtual" | "hybrid";
export type MeetingPlatform = "Google Meet" | "Zoom" | "Microsoft Teams";
/** Certificates are always digital (on-demand PDF). */
export type CertificateType = "digital";
/** DB intent only (`events_status_check`). Lifecycle (upcoming/ongoing/completed) is derived in `eventLifecycle`. */
export type EventStatus = "draft" | "published" | "archived" | "cancelled";
/**
 * The five access models. `hybrid` and `tiered` are new; the first three were
 * already stored, so existing documents keep working.
 *
 * Lives here rather than in src/features/access because it is the type of a
 * field on this document -- the feature imports it, not the other way round.
 */
export type EventVisibility = "public" | "private" | "invite_only" | "hybrid" | "tiered";

/** Per-event access configuration, stored under `access`. */
export interface EventAccess {
  /** Tiers an attendee can hold on this event. */
  attendeeTiers: string[];
  /** Tiers gated behind the access code or guest list. Only used by `hybrid`. */
  gatedTiers: string[];
  /** Whether an attendee may choose their own tier when registering. */
  allowTierSelfSelect: boolean;
  /** Registrations wait as `pending` until the organizer approves or rejects. */
  requiresApproval: boolean;
  /** Once capacity is reached, later registrants join the waitlist. */
  waitlistEnabled: boolean;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface EventSchedule {
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  isRecurring: boolean;
  recurrencePattern: "weekly" | "monthly" | null;
}

export interface EventLocation {
  // Physical Location
  venueName: string;
  address: string;
  city: string;
  country: string;
  /** @deprecated Phase 4 — maps links only; kept optional for legacy reads */
  coordinates?: Coordinates;

  // Virtual Location
  meetingPlatform: MeetingPlatform | null;
  meetingLink: string | null;
  meetingId: string | null;
  meetingPassword: string | null;
}

export type CustomFieldType =
  | "dropdown"
  | "text"
  | "long_text"
  | "email"
  | "checkbox"
  | "checkboxes"
  | "radio"
  | "number"
  | "date"
  | "file"
  | "image";

export interface CustomFieldOption {
  fieldId: string;
  label: string;
  type: CustomFieldType | string;
  options: string[];
  required: boolean;
  /** Group events: ask once for the group, or once per member. */
  askOnce?: "group" | "member";
}

export interface EventRegistration {
  registrationOpenDate: string;
  registrationCloseDate: string;
  requiresApproval: boolean;
  customForm: CustomFieldOption[];
}

export interface PriceTier {
  name: string;
  price: number;
  availableUntil: string;
  seats: number;
}

export interface EventPricing {
  isFree: boolean;
  currency: string;
  /** Base "General" entry fee. Tiers (Early Bird, VIP) are offered next to it. */
  basePrice?: number;
  tiers: PriceTier[];
  studentDiscount: {
    enabled: boolean;
    percentage: number;
    requiresVerification: boolean;
  };
  groupDiscount: {
    enabled: boolean;
    minGroupSize: number;
    percentage: number;
  };
}

export interface Speaker {
  speakerId: string;
  name: string;
  designation: string;
  bio: string;
  profileImage: string;
  sessionTitle: string;
  purpose: string;
  start_time: string;
  end_time: string;
  /*
   * The create form has always asked for these five and `createNewSpeaker`
   * always threw them away, so an organizer's typing was silently lost. They
   * are optional because every speaker stored before this carries none of them.
   * `isContactPublic` is the speaker's own answer about their details being
   * shown, and is recorded rather than assumed either way.
   */
  email?: string;
  phone?: string;
  isContactPublic?: boolean;
  linkedin?: string;
  twitter?: string;
  /** Required by the create form, and until now not read from it at all. */
  company?: string;
  website?: string;
}

export interface CertificateConfig {
  issueCertificates: boolean;
  certificateType: CertificateType;
  templateId: string;
  requirements: {
    minAttendance: number;
    mustCompleteSurvey: boolean;
  };
}

export interface EventAnalytics {
  views: number;
  registrations: number;
  checkIns: number;
  completionRate: number;
  revenue: number;
}
export interface AgendaItem {
  sessionId: string;
  title: string;
  type:
    | "Opening"
    | "Talk"
    | "Panel"
    | "Workshop"
    | "Competition"
    | "Break"
    | "Networking"
    | "Closing"
    | "Other"
    /** @deprecated legacy lowercase — normalized at read */
    | "talk"
    | "workshop"
    | "panel"
    | "networking"
    | "break"
    | "keynote"
    | "qna"
    | "registration"
    | "closing";
  status: "confirmed" | "tentative" | "cancelled" | "completed";
  date: string;
  startTime: string;
  endTime: string;
  duration: string;
  timezone: string;
  location: string;
  room: string;
  building: string;
  floor: string;
  capacity: number;
  speakerNames: string[];
  description: string;
  activities: Array<{ time: string; description: string; type: string; requirements?: string[] }>;
  notes: string;
  recordingUrl: string;
  feedbackFormUrl: string;
  isRecordingAvailable: boolean;
  isRegistrationRequired: boolean;
  maxAttendees: number;
  currentAttendees: number;
  customFields: DbRow;
  /** Attendee tiers this session is for. Empty or absent means everyone. */
  tiers?: string[];
  /** Explicit opt-in for calendar sync (default off). */
  addToCalendar?: boolean;
  /** Linked hackathon competition when type is Competition. */
  trackId?: string | null;
}

export interface VendorRequirement {
  requirementId: string;
  serviceCategory: string;
  description: string;
  budget: number;
  status: "open" | "assigned" | "completed" | "cancelled";
  assignedVendorId: string | null;
  requestedBy: string;
  requestedAt: Date;
  assignedAt: Date | null;
  completedAt: Date | null;
  notes: string;
}

export interface TeamMember {
  userId: string;
  role: string;
  permissions: string[];
  addedAt: Date;
  isActive: boolean;
}
export class EventModel {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  shortDescription: string;
  category: string;
  eventType: string;
  format: EventFormat;
  /** Document ids in super_categories / event_formats. The names above are
   *  denormalized copies, so a deactivated category still renders on old
   *  events without a lookup. */
  superCategoryId: string;
  eventFormatId: string;
  categorySuperId?: string;
  categoryFormatId?: string;
  /**
   * P11: mirror of event_modules.hackathon_ops (events.hackathon_enabled, trigger-owned).
   * Undefined when the row was read without that column; never written by the app.
   */
  hackathonEnabled?: boolean;
  /** Answers to the super-category's extra fields, keyed by CustomFieldOption.fieldId. */
  categoryFields: Record<string, string | number | boolean>;
  customFieldValues?: DbRow;
  /** The starter checklist resolved from the category + format templates. */
  checklist: { label: string; done: boolean }[];
  language: "en" | "ur";
  schedule: EventSchedule;
  location: EventLocation & {
    parkingInfo?: string;
    accessibilityInfo?: string;
    nearbyHotels?: string[];
    nearbyRestaurants?: string[];
  };
  bannerImage: string;
  galleryImages: string[];
  promoVideoUrl: string;
  capacity: {
    totalSeats: number;
    reservedSeats: number;
    availableSeats: number;
    waitingListEnabled: boolean;
    waitingListCapacity: number;
    maxRegistrationsPerUser: number;
  };
  registration: EventRegistration & {
    earlyBirdDeadline?: string;
    groupRegistrationEnabled?: boolean;
    groupRegistration?: boolean;
    groupMinSize?: number;
    groupMaxSize?: number;
    groupDiscountEnabled?: boolean;
  };
  pricing: EventPricing;
  speakers: Speaker[];
  agenda: AgendaItem[];
  vendorRequirements: VendorRequirement[];
  teamMembers: TeamMember[];
  certificateConfig: CertificateConfig;
  status: EventStatus;
  visibility: EventVisibility;
  accessType: "public" | "private" | "invite_only" | "hybrid" | "vip_tiered";
  whitelistEmails: string[];
  /** Legacy plain code (rows saved before hashing); new codes live in accessCodeHash. */
  accessCode: string | null;
  /** HMAC of the access code (src/lib/eventAccessCode.ts). Server-side checks only. */
  accessCodeHash: string | null;
  capacityCount?: number;
  waitlistEnabled: boolean;
  approvalRequired: boolean;
  access: EventAccess;
  /**
   * Sponsorship tier names, most significant first. Order is meaning: the public
   * sponsor strip sizes logos by position, so reordering is how an organizer
   * changes who shows largest. Editable per event, per the spec.
   */
  sponsorTiers: string[];
  analytics: EventAnalytics;
  createdAt: Date | string;
  updatedAt: Date | string;
  publishedAt: Date | string | null;
  archivedAt: Date | string | null;
  deletedAt: Date | string | null;
  PriceOfTicket: number;
  /** Google Maps (or other https) share link — DB column `maps_url`. */
  mapsUrl: string;
  /** @deprecated use mapsUrl */
  mapUrl: string;
  requiresRegistration: boolean;
  /** When true, sponsors appear on the public event page. */
  showSponsors: boolean;
  /** When true, collaborators appear on the public event page. */
  showCollaborators: boolean;
  /** When true, partners appear on the public event page. */
  showPartners: boolean;
  /** Plain-text payment instructions for paid public registration. */
  paymentInstructions: string;

  constructor(raw: DbValue) {
    this.id = String(raw.id || raw.event_id || raw.eventId || "").trim();
    this.organizerId = raw.organizerId || raw.organizer_id || "";
    this.title = raw.title || "Untitled Event";
    this.description = raw.description || "";
    this.shortDescription = raw.shortDescription || raw.short_description || "";
    this.category = raw.category || "";
    this.eventType = raw.eventType || raw.event_type || "";
    this.format = raw.format || "physical";
    // create_event does set({...instance}), so a field missing an assignment
    // here is silently dropped on write -- no type error, no runtime error,
    // just absent data. Add to the declaration AND to this constructor.
    this.superCategoryId =
      raw.superCategoryId || raw.categorySuperId || raw.super_category_id || "";
    this.eventFormatId = raw.eventFormatId || raw.categoryFormatId || raw.event_format_id || "";
    this.categorySuperId = raw.categorySuperId || raw.superCategoryId || "";
    this.categoryFormatId = raw.categoryFormatId || raw.eventFormatId || "";
    {
      const flag = raw.hackathon_enabled ?? raw.hackathonEnabled;
      this.hackathonEnabled = typeof flag === "boolean" ? flag : undefined;
    }
    this.categoryFields =
      raw.categoryFields && typeof raw.categoryFields === "object"
        ? raw.categoryFields
        : raw.customFieldValues || {};
    this.customFieldValues =
      raw.customFieldValues && typeof raw.customFieldValues === "object"
        ? raw.customFieldValues
        : raw.categoryFields || {};
    this.checklist = Array.isArray(raw.checklist)
      ? (raw.checklist as { label?: unknown; done?: unknown }[])
          .filter((c) => c?.label)
          .map((c) => ({ label: String(c.label), done: !!c.done }))
      : [];
    this.language = raw.language || "en";
    // The base fee lives in pricing.basePrice (PriceOfTicket was never a column).
    this.PriceOfTicket = Number(raw?.PriceOfTicket) || Number(raw?.pricing?.basePrice) || 0;
    this.mapsUrl = raw.mapsUrl || raw.maps_url || raw.mapUrl || raw.map_url || "";
    this.mapUrl = this.mapsUrl;
    this.requiresRegistration =
      raw.requiresRegistration !== false && raw.requires_registration !== false;
    this.showSponsors = !!(raw.showSponsors ?? raw.show_sponsors);
    this.showCollaborators = !!(raw.showCollaborators ?? raw.show_collaborators);
    this.showPartners = !!(raw.showPartners ?? raw.show_partners);
    this.paymentInstructions = String(
      raw.paymentInstructions ?? raw.payment_instructions ?? "",
    ).trim();

    this.schedule = {
      startDate: raw.schedule?.startDate || raw.start_date || "",
      endDate: raw.schedule?.endDate || raw.end_date || "",
      startTime: raw.schedule?.startTime || raw.start_time || "",
      endTime: raw.schedule?.endTime || raw.end_time || "",
      // Older events stored wizard labels ("Pakistan Standard Time (PKT, UTC+5)").
      timezone: resolveIanaTimeZone(raw.schedule?.timezone || raw.timezone || "UTC"),
      isRecurring: !!(raw.schedule?.isRecurring ?? raw.is_recurring),
      recurrencePattern: raw.schedule?.recurrencePattern || raw.recurrence_pattern || null,
    };

    this.location = {
      venueName: raw.location?.venueName || raw.venue_name || "",
      address: raw.location?.address || raw.address || "",
      city: raw.location?.city || raw.city || "",
      country: raw.location?.country || raw.country || "",
      meetingPlatform: raw.location?.meetingPlatform || raw.meeting_platform || null,
      meetingLink: raw.location?.meetingLink || raw.meeting_link || null,
      meetingId: raw.location?.meetingId || raw.meeting_id || null,
      meetingPassword: raw.location?.meetingPassword || raw.meeting_password || null,
      parkingInfo: raw.location?.parkingInfo || "",
      accessibilityInfo: raw.location?.accessibilityInfo || "",
      nearbyHotels: Array.isArray(raw.location?.nearbyHotels) ? raw.location.nearbyHotels : [],
      nearbyRestaurants: Array.isArray(raw.location?.nearbyRestaurants)
        ? raw.location.nearbyRestaurants
        : [],
    };

    this.bannerImage = raw.bannerImage || raw.banner_image || "";
    this.galleryImages = Array.isArray(raw.galleryImages)
      ? raw.galleryImages
      : raw.gallery_images || [];
    this.promoVideoUrl = raw.promoVideoUrl || raw.promo_video_url || "";

    this.capacity = {
      totalSeats: raw.capacity?.totalSeats ?? raw.total_seats ?? 0,
      reservedSeats: raw.capacity?.reservedSeats ?? raw.reserved_seats ?? 0,
      availableSeats: raw.capacity?.availableSeats ?? raw.available_seats ?? 0,

      waitingListEnabled: !!(raw.capacity?.waitingListEnabled ?? raw.waitlist_enabled),
      waitingListCapacity: raw.capacity?.waitingListCapacity ?? raw.waitlist_capacity ?? 0,
      maxRegistrationsPerUser:
        raw.capacity?.maxRegistrationsPerUser ?? raw.max_registrations_per_user ?? 1,
    };

    const groupFromColumns = !!(
      raw.allow_group_registration ??
      raw.registration?.groupRegistration ??
      raw.groupRegistration ??
      raw.registration?.groupRegistrationEnabled
    );
    this.registration = {
      registrationOpenDate:
        raw.registration?.registrationOpenDate || raw.registration_open_date || "",
      registrationCloseDate:
        raw.registration?.registrationCloseDate || raw.registration_close_date || "",
      requiresApproval: !!(raw.registration?.requiresApproval ?? raw.requires_approval),
      // Prefer event_form_fields-backed custom_form when present on the payload.
      customForm: Array.isArray(raw.registration?.customForm)
        ? raw.registration.customForm
        : raw.custom_form || [],

      earlyBirdDeadline: raw.registration?.earlyBirdDeadline || "",
      groupRegistrationEnabled: groupFromColumns,
      groupRegistration: groupFromColumns,
      groupMinSize:
        Number(raw.registration?.groupMinSize ?? raw.group_min_size ?? raw.groupMinSize ?? 2) || 2,
      groupMaxSize:
        Number(raw.registration?.groupMaxSize ?? raw.group_max_size ?? raw.groupMaxSize ?? 8) || 8,
      groupDiscountEnabled: !!raw.registration?.groupDiscountEnabled,
    };

    this.pricing = {
      isFree: !!(raw.pricing?.isFree ?? raw.is_free),
      currency: raw.pricing?.currency || raw.currency || "PKR",
      basePrice: Number(raw.pricing?.basePrice) || 0,
      tiers: Array.isArray(raw.pricing?.tiers) ? raw.pricing.tiers : [],
      studentDiscount: {
        enabled: !!raw.pricing?.studentDiscount?.enabled,
        percentage: raw.pricing?.studentDiscount?.percentage ?? 0,
        requiresVerification: !!raw.pricing?.studentDiscount?.requiresVerification,
      },
      groupDiscount: {
        enabled: !!raw.pricing?.groupDiscount?.enabled,
        minGroupSize: raw.pricing?.groupDiscount?.minGroupSize ?? 0,
        percentage: raw.pricing?.groupDiscount?.percentage ?? 0,
      },
    };

    this.speakers = Array.isArray(raw.speakers) ? raw.speakers : [];

    this.agenda = Array.isArray(raw.agenda)
      ? raw.agenda.map((item: DbValue) => ({
          ...item,
          activities: Array.isArray(item.activities) ? item.activities : [],
          customFields: item.customFields || {},
          tiers: Array.isArray(item.tiers) ? item.tiers.map(String) : [],
        }))
      : [];

    const parseDate = (d: DbValue) => (d ? (d.toDate ? d.toDate() : new Date(d)) : new Date());
    const parseOptionalDate = (d: DbValue) => (d ? (d.toDate ? d.toDate() : new Date(d)) : null);

    this.vendorRequirements = Array.isArray(raw.vendorRequirements)
      ? raw.vendorRequirements.map((v: DbValue) => ({
          ...v,
          requestedAt: parseDate(v.requestedAt),
          assignedAt: parseOptionalDate(v.assignedAt),
          completedAt: parseOptionalDate(v.completedAt),
        }))
      : [];

    this.teamMembers = Array.isArray(raw.teamMembers)
      ? raw.teamMembers.map((tm: DbValue) => ({
          ...tm,
          addedAt: parseDate(tm.addedAt),
        }))
      : [];
    // ----------------------------

    this.certificateConfig = {
      issueCertificates: !!raw.certificateConfig?.issueCertificates,
      certificateType: raw.certificateConfig?.certificateType || "digital",
      templateId: raw.certificateConfig?.templateId || "",
      requirements: {
        minAttendance: raw.certificateConfig?.requirements?.minAttendance ?? 0,
        mustCompleteSurvey: !!raw.certificateConfig?.requirements?.mustCompleteSurvey,
      },
    };

    // Normalised, not raw. `statusMeta` lowercases and underscores before it looks a
    // status up, so a document holding "Published" or "Registration Open" renders a
    // perfectly correct badge — while every `status === "published"` comparison in
    // the app misses it. That mismatch put such events in the All tab and no other,
    // and left the per-status counts not adding up to the total. Normalising here
    // fixes it once for every consumer instead of at each comparison.
    this.status = String(raw.status || "draft")
      .toLowerCase()
      .replace(/\s+/g, "_") as EventStatus;
    const rawAccess =
      raw.accessType || (raw.visibility === "tiered" ? "vip_tiered" : raw.visibility) || "public";
    this.accessType = rawAccess === "tiered" ? "vip_tiered" : rawAccess;
    this.visibility = (
      raw.visibility === "tiered" || this.accessType === "vip_tiered"
        ? "tiered"
        : raw.visibility || this.accessType
    ) as EventVisibility;
    this.whitelistEmails = Array.isArray(raw.whitelistEmails)
      ? raw.whitelistEmails.map((e: DbValue) => String(e).trim().toLowerCase()).filter(Boolean)
      : [];
    this.accessCode =
      raw.accessCode || raw.access_code ? String(raw.accessCode || raw.access_code).trim() : null;
    this.accessCodeHash =
      raw.accessCodeHash || raw.access_code_hash
        ? String(raw.accessCodeHash || raw.access_code_hash).trim()
        : null;
    this.waitlistEnabled =
      raw.waitlistEnabled !== undefined
        ? Boolean(raw.waitlistEnabled)
        : (raw.access?.waitlistEnabled ?? !!raw.capacity?.waitingListEnabled);
    this.approvalRequired =
      raw.approvalRequired !== undefined
        ? Boolean(raw.approvalRequired)
        : (raw.access?.requiresApproval ?? !!raw.registration?.requiresApproval);
    // Rows read from Postgres carry total_seats, not capacity/totalSeats. Without this
    // fallback capacityCount was 0 (= uncapped) for every stored event, so public
    // registration never filled up and never used the waitlist (found while building F9).
    this.capacityCount =
      typeof raw.capacity === "number"
        ? raw.capacity
        : (raw.capacity?.totalSeats ?? raw.totalSeats ?? raw.total_seats ?? 0);
    this.sponsorTiers =
      Array.isArray(raw.sponsorTiers) && raw.sponsorTiers.length
        ? raw.sponsorTiers.map(String)
        : ["Title", "Platinum", "Gold", "Silver", "In-Kind"];
    const extraAccess =
      raw.extra && typeof raw.extra === "object" && !Array.isArray(raw.extra)
        ? (raw.extra as { access?: Record<string, unknown> }).access
        : undefined;
    this.access = {
      attendeeTiers:
        Array.isArray(raw.access?.attendeeTiers) && raw.access.attendeeTiers.length
          ? raw.access.attendeeTiers.map(String)
          : Array.isArray(extraAccess?.attendeeTiers) &&
              (extraAccess!.attendeeTiers as unknown[]).length
            ? (extraAccess!.attendeeTiers as unknown[]).map(String)
            : ["General", "Premium", "VIP", "Speaker", "Sponsor"],
      gatedTiers: Array.isArray(raw.access?.gatedTiers)
        ? raw.access.gatedTiers.map(String)
        : Array.isArray(extraAccess?.gatedTiers)
          ? (extraAccess!.gatedTiers as unknown[]).map(String)
          : [],
      allowTierSelfSelect: !!(raw.access?.allowTierSelfSelect ?? extraAccess?.allowTiersSelfSelect),
      // Falls back to the older top-level flag, which is where every event
      // created before this block stored the same setting.
      requiresApproval: !!(
        raw.access?.requiresApproval ??
        extraAccess?.requiresApproval ??
        raw.registration?.requiresApproval ??
        raw.requires_approval
      ),
      waitlistEnabled: !!(
        raw.access?.waitlistEnabled ??
        extraAccess?.waitlistEnabled ??
        raw.capacity?.waitingListEnabled ??
        raw.waitlist_enabled
      ),
    };
    // Rows read from Postgres have no top-level waitlistEnabled / approvalRequired, so those
    // were always false and public registration ignored the organizer's waitlist and
    // approval settings (found while building F9). Use the resolved access flags instead.
    if (raw.waitlistEnabled === undefined) this.waitlistEnabled = this.access.waitlistEnabled;
    if (raw.approvalRequired === undefined) this.approvalRequired = this.access.requiresApproval;
    this.analytics = {
      views: raw.analytics?.views ?? raw.views ?? 0,
      registrations: raw.analytics?.registrations ?? raw.registrations_count ?? 0,
      checkIns: raw.analytics?.checkIns ?? raw.check_ins_count ?? 0,
      completionRate: raw.analytics?.completionRate ?? raw.completion_rate ?? 0,
      revenue: raw.analytics?.revenue ?? raw.revenue ?? 0,
    };

    this.createdAt = parseDate(raw.createdAt || raw.created_at);
    this.updatedAt = parseDate(raw.updatedAt || raw.updated_at);
    this.publishedAt =
      raw.publishedAt || raw.published_at ? parseDate(raw.publishedAt || raw.published_at) : null;
    this.archivedAt =
      raw.archivedAt || raw.archived_at
        ? parseOptionalDate(raw.archivedAt || raw.archived_at)
        : null;
    this.deletedAt =
      raw.deletedAt || raw.deleted_at ? parseOptionalDate(raw.deletedAt || raw.deleted_at) : null;
  }

  static fromJson(json: DbValue): EventModel {
    return new EventModel(json);
  }
  get registrationProgress(): number {
    if (!this.capacity.totalSeats) return 0;
    return (this.analytics.registrations / this.capacity.totalSeats) * 100;
  }

  // Derived from `schedule` (not stored). createdAt/updatedAt are timestamptz;
  // event start/end live in schedule as DD/MM/YYYY + 12h.
  get eventStartTime(): Date | null {
    return parseScheduleDateTime(this.schedule?.startDate, this.schedule?.startTime);
  }

  get eventEndTime(): Date | null {
    return parseScheduleDateTime(this.schedule?.endDate, this.schedule?.endTime);
  }

  get isPastEvent(): boolean {
    const end = this.eventEndTime;
    return end ? new Date() > end : false;
  }

  get formattedRevenue(): string {
    return `${this.pricing.currency} ${this.analytics.revenue.toLocaleString()}`;
  }
}

export interface CreateEventDTO {
  title: string;
  description: string;
  category: string;
  date: string;
  time: string;
  location: string;
  capacity: number;
  ticketPrice: number;
  imageUrl?: string;
  tags?: string[];
}

export interface UpdateEventDTO extends Partial<CreateEventDTO> {
  status?: EventStatus;
}

export interface EventStats {
  totalEvents: number;
  activeEvents: number;
  totalRegistrations: number;
  totalRevenue: number;
  avgRating: number;
  publishedCount: number;
  draftCount: number;
  ongoingCount: number;
  completedCount: number;
  cancelledCount: number;
}

// --- Types ---
export interface TicketTier {
  id: string;
  name: string;
  price: number;
  /** null / empty = unlimited for this tier */
  seatsAvailable: number | null;
  availableFrom: string;
  availableUntil: string;
  description: string;
  active: boolean;
  isEarlyBird: boolean;
}

export interface WizardPromoDraft {
  id: string;
  code: string;
  discountType: "percent" | "flat";
  value: number;
  trackId: string | null;
  usageLimit: number | null;
  expiresAt: string;
  active: boolean;
}

export interface WizardTrackDraft {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
  fee: number;
  discountPercent: number;
  discountNote: string;
  discountExpiresAt: string;
  policies: string;
  instructions: string;
  minTeamSize: number;
  maxTeamSize: number;
  kind: string;
  rulesText: string;
}

export interface CustomField {
  id: string;
  label: string;
  type: CustomFieldType | string;
  options?: string[];
  required: boolean;
  askOnce?: "group" | "member";
}

export interface EventFormData {
  // Step 1: Basic Info
  /** Display name of the chosen event format. Re-resolved from eventFormatId
   *  on the server -- what the client sends here is never trusted. */
  eventType: string;
  eventTitle: string;
  description: string;
  /** Display name of the chosen super category. Same caveat as eventType. */
  category: string;
  superCategoryId: string;
  eventFormatId: string;
  categorySuperId?: string;
  categoryFormatId?: string;
  categoryFields: Record<string, string | number | boolean>;
  customFieldValues?: DbRow;
  shortDescription: string;
  tags: string[];
  bannerImage: string | null;
  galleryImages: string[];
  videoUrl: string;

  // Step 2: Schedule & Location
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  isAllDay: boolean;
  timezone: string;
  isRecurring: boolean;
  recurrenceType: "daily" | "weekly" | "monthly" | "custom";
  locationType: "physical" | "virtual" | "hybrid";
  venueName: string;
  address: string;
  city: string;
  postalCode: string;
  country?: string;
  /** Google Maps share link (https). */
  mapsUrl: string;
  /** @deprecated use mapsUrl */
  mapUrl?: string;
  meetingLink: string;
  totalSeats: number;
  reservedSeats: number;
  enableWaitingList: boolean;
  waitingListCapacity: number;
  PriceOfTicket: number;
  minSizeForGroupDiscounts: number;

  // Step 3: Registration & Tickets
  ticketType: "free" | "paid";
  ticketTiers: TicketTier[];
  studentDiscount: boolean;
  studentDiscountPercent: number;
  groupDiscount: boolean;
  groupDiscountPercent: number;
  groupRegistration: boolean;
  groupMinSize: number;
  groupMaxSize: number;
  isHackathon: boolean;
  promoCodes: WizardPromoDraft[];
  customFields: CustomField[];
  requiresRegistration: boolean;
  multiTrack: boolean;
  wizardTracks: WizardTrackDraft[];

  registrationOpenDate: string;
  registrationCloseDate: string;

  requiresApproval: boolean;
  maxTicketsPerPerson: number;

  // Step 4: Review & Publish
  visibility: "public" | "private" | "invite_only";
  accessType?: "public" | "private" | "invite_only" | "hybrid" | "vip_tiered";
  whitelistEmails?: string[];
  inviteEmails?: string[];
  accessCode?: string;
  waitlistEnabled?: boolean;
  approvalRequired?: boolean;
  eventTiers?: Array<{ id?: string; name: string; description: string; order: number }>;
  gatedTiers?: string[];
  publishImmediately: boolean;
  /** Public page: show sponsors strip (default off). */
  showSponsors?: boolean;
  showCollaborators?: boolean;
  showPartners?: boolean;
  agreeToTerms: boolean;
  confirmRights: boolean;
  isDraft: boolean;
}
