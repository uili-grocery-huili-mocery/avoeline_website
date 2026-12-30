import { notFound } from "next/navigation";
import {
  assertEventActor,
  eventPageViews,
  listTrackingLinks,
  type TrackingLinkRow,
} from "@/src/features/events/server";
import { deleteTrackingLink } from "@/src/features/events/actions";
import { TrackingLinkForm } from "@/src/features/events/ui";
import { trackingLinkLimitFor } from "@/src/features/plans/server";
import { CopyShortCode } from "@/src/features/registration/ui";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { PageShell } from "@/src/shared_components/ui/PageShell";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { DataTable, type Column } from "@/src/shared_components/ui/DataTable";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { ConfirmSubmit } from "@/src/shared_components/ui/ConfirmDialog";
import { buttonClass } from "@/src/lib/ui";
import { absoluteUrl } from "@/src/lib/appUrl";
import { eventPath } from "@/src/lib/readableUrls.server";
import { conversionPercent } from "@/src/lib/trackingLinks.logic";

export const metadata = { title: "Tracking links" };

/** F6 (doc 30 §7): tracking links with clicks, sign-ups and paid sign-ups per link. */
export default async function TrackingLinksPage({
  params,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
}) {
  const { eventId } = await params;
  const event = await assertEventActor(eventId, "access");
  if (!event) notFound();
  const [links, limit, base, views] = await Promise.all([
    listTrackingLinks(eventId),
    trackingLinkLimitFor(event.organizerId, eventId),
    absoluteUrl(await eventPath(eventId)),
    eventPageViews(eventId),
  ]);
  const linkClicks = links.reduce((s, l) => s + l.clicks, 0);
  const atLimit = limit != null && links.length >= limit;

  const columns: Column<TrackingLinkRow>[] = [
    {
      key: "link",
      header: "Link",
      width: "w-[40%]",
      cell: (l) => (
        <div className="min-w-[14rem]">
          <p className="font-medium text-ink">{l.label || l.code}</p>
          <CopyShortCode code={`${base}?ref=${l.code}`} />
        </div>
      ),
    },
    { key: "clicks", header: "Clicks", align: "right", cell: (l) => l.clicks },
    { key: "signups", header: "Sign-ups", align: "right", cell: (l) => l.signups },
    { key: "paid", header: "Paid sign-ups", align: "right", cell: (l) => l.paidSignups },
    {
      key: "rate",
      header: "Sign-up rate",
      align: "right",
      cell: (l) => `${conversionPercent(l)}%`,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      cell: (l) => (
        <form action={deleteTrackingLink}>
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="id" value={l.id} />
          <ConfirmSubmit
            title={`Delete “${l.label || l.code}”?`}
            description="The link stops counting. Sign-ups it already brought keep their source."
            confirmLabel="Delete"
            className={buttonClass("ghost", "sm")}
          >
            Delete
          </ConfirmSubmit>
        </form>
      ),
    },
  ];

  return (
    <PageShell width="6xl">
      <PageHeader
        eyebrow="Event · Marketing"
        title="Tracking links"
        description="Share a different link on each channel to see which one brings sign-ups. Visitors are not tracked across sites and no cookie is set: each visit adds one to the link's count."
      />
      <p className="mt-6 text-sm text-ink-soft">
        <strong className="font-medium text-ink tabular-nums">{views.toLocaleString("en")}</strong>{" "}
        event page {views === 1 ? "view" : "views"} (each visitor once every 30 minutes; bots and
        your own previews left out) and{" "}
        <span className="tabular-nums">{linkClicks.toLocaleString("en")}</span> visits through
        tracking links (every visit counts).
      </p>
      <Card title="Add a link" className="mt-8">
        <CardBody>
          <TrackingLinkForm eventId={eventId} />
          <p className="mt-3 text-xs text-ink-soft">
            {limit == null
              ? "No limit on your plan."
              : `${links.length} of ${limit} links used on this event.${atLimit ? " Event Pass, Pro and Campus have no limit." : ""}`}
          </p>
        </CardBody>
      </Card>
      <Card title="Your links" className="mt-8">
        {links.length ? (
          <DataTable caption="Tracking links" rows={links} columns={columns} getKey={(l) => l.id} />
        ) : (
          <CardBody>
            <EmptyState
              title="No tracking links yet"
              description="Add one above, then share it instead of the plain event link."
            />
          </CardBody>
        )}
      </Card>
    </PageShell>
  );
}
