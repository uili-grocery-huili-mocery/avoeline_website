import { askPlannerAction } from "@/src/features/ai_planner/server";
import { hasModuleAccess } from "@/src/features/permissions/server";
import { LockedModulePanel } from "@/src/features/permissions/ui";
import { PageShell } from "@/src/shared_components/ui/PageShell";
import OrganizerChatBotClient from "./ChatBotClient";

export const metadata = { title: "AI assistant" };

/** AI Planner (Phase E): gated by the `ai_planner` plan module; the action re-checks. */
export default async function OrganizerChatBot({
  params,
}: {
  params: Promise<{ organizer_id: string }>;
}) {
  const { organizer_id } = await params;
  if (!(await hasModuleAccess(organizer_id, "ai_planner"))) {
    return (
      <PageShell>
        <LockedModulePanel moduleKey="ai_planner" />
      </PageShell>
    );
  }
  return <OrganizerChatBotClient ask={askPlannerAction} />;
}
