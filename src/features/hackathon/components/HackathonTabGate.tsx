import Link from "next/link";
import { LockedModulePanel } from "@/src/features/permissions/components/LockedModulePanel";
import { getModuleAccessLevel } from "@/src/features/permissions/permissions.service";
import { eventIsHackathon } from "@/src/features/hackathon/hackathon.service";
import { EventService } from "@/src/services/event.service";
import { notFound } from "next/navigation";

export async function HackathonTabGate({
  organizerId,
  eventId,
  children,
}: {
  organizerId: string;
  eventId: string;
  children: React.ReactNode;
}) {
  const event = await EventService.getEventCore(eventId);
  if (!event || !(await eventIsHackathon(event))) notFound();
  const level = await getModuleAccessLevel(organizerId, "hackathon_ops");
  if (level === "none") return <LockedModulePanel moduleKey="hackathon_ops" />;
  if (level === "read") {
    return (
      <>
        <p
          role="status"
          className="mb-4 rounded-lg border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning"
        >
          The Hackathon module has lapsed, so this is read-only: you can view competitions,
          submissions and scores, but changes are blocked.{" "}
          <Link href={`/organizer/${organizerId}/modules`} className="font-semibold underline">
            Renew it
          </Link>{" "}
          to make changes again.
        </p>
        {children}
      </>
    );
  }
  return children;
}
