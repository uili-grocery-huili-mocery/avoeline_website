import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { assertOwnedEvent } from "@/src/features/events/server";
import { ensureTemplateForEvent } from "@/src/features/certificates/server";
import { CertificateEditorLazy } from "@/src/features/certificates/ui";
import { Heading } from "@/src/shared_components/ui/Text";

export const metadata = { title: "Certificate template" };

export default async function MakingTemplate({
  params,
}: {
  params: Promise<{ eventId: string; organizer_id: string }>;
}) {
  const { eventId, organizer_id } = await params;

  const event = await assertOwnedEvent(eventId);
  if (!event) notFound();

  const { hasEventModuleAccess } = await import("@/src/features/permissions/server");
  // The design editor is the full level (doc 30 §2.2); Free uses the built-in designs.
  if (!(await hasEventModuleAccess(organizer_id, eventId, "certificates_full"))) {
    const { LockedModulePanel } = await import("@/src/features/permissions/ui");
    return (
      <LockedModulePanel
        moduleKey="certificates_full"
        title="Your own certificate design"
        description="Designing your own certificate, importing a design and removing the small Avoeline mark are part of the full Certificates module. You can still issue certificates with a built-in design."
        ctaHref={`/organizer/${organizer_id}/modules`}
        ctaLabel="See modules"
      />
    );
  }

  const { listActiveFields } = await import("@/src/features/registration/server");
  const [template, fields] = await Promise.all([
    ensureTemplateForEvent(eventId, event.organizerId),
    listActiveFields(eventId).catch(() => []),
  ]);
  const formFieldKeys = fields
    .map((f) => f.key)
    .filter((k) => k && k !== "name" && k !== "email" && k !== "phone");

  const backHref = `/organizer/${organizer_id}/events/${eventId}/certificates`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 text-xs text-ink-soft hover:text-ink"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Certificates
        </Link>
        <p className="mb-1 mt-3 text-xs font-medium text-ink-soft">Event · Certificate template</p>
        <Heading level={2} size="xl">
          Template editor
        </Heading>
        <p className="mt-1 text-sm text-ink-soft">
          Layout and fields for issued certificates. No dedicated design PNG — shell only.
        </p>
      </div>
      <CertificateEditorLazy eventId={eventId} initial={template} formFieldKeys={formFieldKeys} />
    </div>
  );
}
