import { ComingSoonModulePanel } from "@/src/features/permissions/ui";
import { PageShell } from "@/src/shared_components/ui/PageShell";

export const metadata = { title: "Designer" };

/**
 * Phase E: this module is not built yet (COMING_SOON_MODULE_KEYS). The page stays so old
 * links land somewhere honest, whatever the plan includes — no placeholder screen.
 */
export default async function AiDesignerPage({
  params,
}: {
  params: Promise<{ organizer_id: string }>;
}) {
  const { organizer_id } = await params;
  return (
    <PageShell>
      <ComingSoonModulePanel
        moduleKey="ai_designer"
        backHref={`/organizer/${organizer_id}/dashboard`}
      />
    </PageShell>
  );
}
