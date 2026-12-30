import type { Metadata } from "next";
import { DEFAULT_OG_IMAGE } from "@/src/features/website";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { notFound } from "next/navigation";
import { AccessGate } from "@/src/features/access/ui";
import { markInviteOpenedAction } from "@/src/features/access/actions";
import { accessUnlockCookieName } from "@/src/features/access";
import { ReportEvent } from "@/src/features/admin/ui";
import { reportEvent } from "@/src/features/admin/actions";
import { AuthService } from "@/src/features/auth/server";
import { getPublicEventMeta, getPublicEventView } from "@/src/features/events/server";
import { PublicAbout } from "@/src/features/events/ui";
import { PublicAgenda } from "@/src/features/events/ui";
import { PublicEventFacts } from "@/src/features/events/ui";
import { PublicEventHero } from "@/src/features/events/ui";
import { PublicEventQuickBar } from "@/src/features/events/ui";
import { PublicMedia } from "@/src/features/events/ui";
import { PublicOrganizerCard } from "@/src/features/events/ui";
import { PublicRegisterCard } from "@/src/features/events/ui";
import { PublicSpeakers } from "@/src/features/events/ui";
import { PublicSponsorsStrip } from "@/src/features/events/ui";
import { PublicTiersAndDiscounts } from "@/src/features/events/ui";
import { PublicTrackSwitcher } from "@/src/features/events/ui";
import { absoluteUrl } from "@/src/lib/appUrl";
import { eventPath } from "@/src/lib/readableUrls.server";
import { eventInstantIso } from "@/src/lib/datetime";
import { registrationBoundIso } from "@/src/lib/registrationState";
import { countEventView, countTrackingClick } from "@/src/features/events/server";
import { isCountableView, isPrefetch } from "@/src/lib/pageViews.logic";

export const revalidate = 60;

type PageProps = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{
    invite?: string;
    code?: string;
    bad?: string;
    track?: string;
    ref?: string;
  }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { eventId } = await params;
  const meta = await getPublicEventMeta(eventId);
  if (!meta) {
    return { title: "Event — Avoeline", robots: { index: false, follow: false } };
  }
  const title = `${meta.title} — Avoeline`;
  const canonical = await absoluteUrl(await eventPath(eventId));
  const description = meta.description || `Register for ${meta.title} on Avoeline.`;
  const ogImage = meta.bannerImage || DEFAULT_OG_IMAGE;
  return {
    title,
    description,
    robots: meta.indexable ? { index: true, follow: true } : { index: false, follow: false },
    alternates: { canonical },
    openGraph: {
      title: meta.title,
      description,
      type: "website",
      url: canonical,
      siteName: "Avoeline",
      images: [{ url: ogImage }],
    },
    twitter: {
      card: "summary_large_image",
      title: meta.title,
      description,
      images: [ogImage],
    },
  };
}

/**
 * Public event page — consumes allowlisted `getPublicEventView` only.
 * Secrets (access codes, whitelist, meeting passwords, promo codes, contracts)
 * never reach the client.
 */
export default async function PublicEventPage({ params, searchParams }: PageProps) {
  const { eventId } = await params;
  const { invite, code, bad, track, ref } = await searchParams;

  const jar = await cookies();
  const unlockToken = jar.get(accessUnlockCookieName(eventId))?.value ?? null;

  const viewer = await AuthService.getCurrentUser().catch(() => null);
  const view = await getPublicEventView(
    eventId,
    viewer
      ? {
          userId: viewer.userId,
          email: viewer.email,
          name: viewer.name,
          role: viewer.role,
          userType: viewer.userType,
          managedOrgIds: viewer.managedOrgIds,
          presidentOfOrgIds: viewer.presidentOfOrgIds,
        }
      : null,
    { token: invite, code, unlockToken },
  );

  if (view.kind === "unavailable") notFound();

  if (view.kind === "gated") {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-16 sm:px-6">
        <p className="mb-6 text-center font-display text-xl text-[var(--mkt-ink)]">{view.title}</p>
        <AccessGate
          eventId={view.eventId}
          inviteToken={view.inviteToken ?? invite ?? null}
          wrongCode={view.reason === "bad_code" || bad === "1"}
          reason={
            view.reason === "rate_limited" || view.reason === "closed" ? "needs_code" : view.reason
          }
        />
        {view.reason === "rate_limited" ? (
          <p className="mt-4 text-center text-sm text-[var(--mkt-muted)]">
            Too many attempts. Please wait a minute and try again.
          </p>
        ) : null}
      </main>
    );
  }

  const { dto, preview } = view;

  // F6: a visit through a tracking link (?ref=code) counts one click. No cookie, nothing
  // stored about the visitor; the code rides along in the registration form.
  if (ref && !preview) await countTrackingClick(dto.id, ref);
  // Page views: real visitors only (no bots, prefetches or the organizer's previews),
  // once per visitor per 30 minutes, counted after the page is sent.
  const h = await headers();
  const userAgent = h.get("user-agent");
  if (isCountableView({ userAgent, prefetch: isPrefetch((n) => h.get(n)), preview })) {
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
    after(() => countEventView(dto.id, { ip, userAgent }));
  }
  if (invite) {
    await markInviteOpenedAction(invite);
  }

  const qs = [invite ? `invite=${encodeURIComponent(invite)}` : ""].filter(Boolean).join("&");
  const qsSuffix = qs ? `?${qs}` : "";

  // Event JSON-LD (doc 27 §2.4): real times with the event timezone, the regular ticket
  // price, full address, and the readable page URL as the offer URL.
  const tz = dto.schedule.timezone || dto.timezone;
  const availability =
    dto.registerState === "full"
      ? "https://schema.org/SoldOut"
      : dto.registerState === "not_open"
        ? "https://schema.org/PreOrder"
        : dto.registerState === "closed" || dto.registerState === "event_ended"
          ? "https://schema.org/SoldOut"
          : "https://schema.org/InStock";
  const validFrom = registrationBoundIso(dto.registrationOpenDate, "start", tz);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: dto.title,
    description: dto.shortDescription || undefined,
    image: dto.bannerImage ? [dto.bannerImage] : undefined,
    eventStatus:
      dto.lifecycle === "cancelled"
        ? "https://schema.org/EventCancelled"
        : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    startDate: eventInstantIso(dto.schedule.startDate, dto.schedule.startTime, tz) ?? undefined,
    endDate:
      eventInstantIso(dto.schedule.endDate || dto.schedule.startDate, dto.schedule.endTime, tz) ??
      undefined,
    location: dto.location.venueName
      ? {
          "@type": "Place",
          name: dto.location.venueName,
          address: {
            "@type": "PostalAddress",
            streetAddress: dto.location.address || undefined,
            addressLocality: dto.location.city || undefined,
            addressCountry: "PK",
          },
        }
      : undefined,
    organizer: dto.organizerChip.name
      ? { "@type": "Organization", name: dto.organizerChip.name }
      : undefined,
    offers: {
      "@type": "Offer",
      url: dto.sharePath,
      price: String(dto.isFree ? 0 : dto.basePrice || 0),
      priceCurrency: dto.currency || "PKR",
      availability,
      ...(validFrom ? { validFrom } : {}),
    },
  };

  return (
    <main className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {preview ? (
        <p
          role="status"
          className="border-b border-warning-line bg-warning-soft px-4 py-3 text-center text-sm font-medium text-[var(--mkt-ink)]"
        >
          {"notPublic" in view && view.notPublic
            ? "Preview — this event is not published, so guests cannot see this page."
            : "You are viewing your own event. Guests see this page; the registration form here is a preview only."}
        </p>
      ) : null}

      <PublicEventHero dto={dto} preview={preview} />
      <PublicEventQuickBar dto={dto} />

      <div className="mx-auto w-full max-w-[var(--mkt-max,80rem)] px-6 py-10 sm:py-14 lg:px-10">
        <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.9fr)] lg:gap-12">
          <aside
            id="register"
            className="order-1 scroll-mt-24 lg:order-2 lg:sticky lg:top-24 lg:h-fit"
          >
            <PublicRegisterCard
              dto={dto}
              preview={preview}
              inviteToken={invite ?? null}
              accessCode={code ?? null}
              initialTrackId={track ?? null}
              attendee={
                viewer?.userId ? { name: viewer.name ?? "", email: viewer.email ?? "" } : null
              }
            />
          </aside>

          <div className="order-2 space-y-12 lg:order-1">
            {dto.isHackathon ? (
              <PublicTrackSwitcher
                eventId={dto.id}
                competitions={dto.competitions}
                qsSuffix={qsSuffix}
                initialTrackId={track ?? null}
              />
            ) : null}
            <PublicMedia dto={dto} />
            <PublicAbout dto={dto} />
            <PublicTiersAndDiscounts dto={dto} />
            <PublicAgenda items={dto.agenda} />
            <PublicSpeakers speakers={dto.speakers} isHackathon={dto.isHackathon} />
            <PublicSponsorsStrip
              sponsors={dto.sponsors}
              collaborators={dto.collaborators}
              partners={dto.partners}
              sponsorTiers={dto.sponsorTiers}
            />
            <PublicEventFacts dto={dto} />
            <PublicOrganizerCard dto={dto} />
            <ReportEvent action={reportEvent.bind(null, dto.id)} />
          </div>
        </div>
      </div>
    </main>
  );
}
