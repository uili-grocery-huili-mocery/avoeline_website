import { ModulesPage } from "@/src/features/modules/components/ModulesPage";

export const metadata = { title: "Modules — Avoeline" };

export default async function OrganizerModulesPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string }>;
  searchParams: Promise<{ e?: string; ok?: string; period?: string }>;
}) {
  const [{ organizer_id }, sp] = await Promise.all([params, searchParams]);
  return <ModulesPage audience="organizer" tenantId={organizer_id} searchParams={sp} />;
}
