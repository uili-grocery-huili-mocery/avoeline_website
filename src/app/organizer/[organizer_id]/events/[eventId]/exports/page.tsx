import { notFound } from "next/navigation";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { assertEventActor } from "@/src/features/events/ownership";
import { ExportPanel } from "@/src/features/exports/components/ExportPanel";
import {
  exportEventSheetAction,
  type StatusFilter,
} from "@/src/features/exports/actions/exportEventSheet.action";
import { isSheetFormat } from "@/src/features/exports/writeSheet";
import { isSheetKind, type SheetKind } from "@/src/features/exports/eventSheets";
import { eventIsHackathon } from "@/src/features/hackathon/hackathon.service";
import { GoogleSheetsExportPanel } from "@/src/features/connections/components/GoogleSheetsExportPanel";
import { AttendeeImportPanel } from "@/src/features/event_attendee/import/AttendeeImportPanel";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = { title: "Exports" };

/**
 * Spec 6.2 -- every export for one event, in one place.
 *
 * Its own tab rather than a button on each of the tabs the data lives on: the
 * financial summary spans registrations and sponsors, so it has no single home,
 * and an organizer who has come to download something wants the four side by
 * side rather than to go looking.
 */
export default async function EventExportsPage({
  params,
}: {
  params: Promise<{ organizer_id: string; eventId: string }>;
}) {
  const { eventId, organizer_id } = await params;

  const event = await assertEventActor(eventId, "attendees");
  if (!event) notFound();

  const hackathon = await eventIsHackathon(event);

  // Bound server-side so the event id never reaches the client, matching the
  // attendees tab. The action re-checks ownership regardless -- this only means
  // a tampered request cannot name a different event in the first place.
  const run = async (kind: SheetKind, format: "csv" | "xlsx", status?: string) => {
    "use server";
    return exportEventSheetAction({
      eventId,
      kind: isSheetKind(kind) ? kind : "attendees",
      format: isSheetFormat(format) ? format : "csv",
      status: (status ?? "all") as StatusFilter,
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="mb-1 text-2xs font-medium uppercase tracking-wider text-ink-soft">
          Event · Exports
        </p>
        <Heading level={2} size="xl">
          Exports & Sheets sync
        </Heading>
        <p className="mt-1 text-sm text-ink-soft">
          Download workbooks, sync to Google Sheets, and import free-event attendees (import UX:
          Stage 8).
        </p>
      </div>
      <Card title="Exports">
        <CardBody>
          <p className="pb-2 text-xs text-ink-soft">
            Each of these downloads as an Excel workbook or a CSV. The links are private and expire
            an hour after you ask for them.
          </p>
          <ExportPanel
            run={run}
            questionCount={(event.registration?.customForm ?? []).length}
            showHackathonTeams={hackathon}
          />
        </CardBody>
      </Card>
      <AttendeeImportPanel eventId={eventId} />
      <GoogleSheetsExportPanel
        eventId={eventId}
        organizerId={organizer_id}
        showHackathonTeams={hackathon}
      />
    </div>
  );
}
