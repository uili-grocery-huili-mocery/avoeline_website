import { notFound } from "next/navigation";
import { AuthService } from "@/src/features/auth/server";
import { assertEventViewer } from "@/src/features/events/server";
import { HandoverPackPanel } from "@/src/features/events/ui";
import { paidForEvent } from "@/src/features/plans/server";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { PageShell } from "@/src/shared_components/ui/PageShell";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";

export const metadata = { title: "Handover pack" };

/** F10 (doc 30 §7): society handover pack — owner only, Event Pass / Pro / Campus. */
export default async function HandoverPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const event = await assertEventViewer(eventId);
  if (!event) notFound();
  const user = await AuthService.getCurrentUser();
  const isOwner = Boolean(user && user.userId === event.organizerId);
  const paid = isOwner ? await paidForEvent(event.organizerId, eventId) : false;
  return (
    <PageShell width="4xl">
      <PageHeader
        eyebrow="Event · Handover"
        title="Handover pack"
        description="Hand the event over to next year's committee in one file."
      />
      <Card className="mt-8">
        <CardBody>
          {!isOwner ? (
            <EmptyState
              title="Owner only"
              description="Only the owner of this workspace can make a handover pack."
            />
          ) : !paid ? (
            <EmptyState
              title="Event Pass, Pro or Campus"
              description="The handover pack comes with Event Pass, Pro and Campus."
            />
          ) : (
            <HandoverPackPanel eventId={eventId} />
          )}
        </CardBody>
      </Card>
    </PageShell>
  );
}
