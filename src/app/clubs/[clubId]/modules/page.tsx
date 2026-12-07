import { ModulesPage } from "@/src/features/modules/components/ModulesPage";
import { resolveClub } from "@/src/features/clubs/club.service";

export const metadata = { title: "Club modules — Avoeline" };

export default async function ClubModulesPage({
  params,
  searchParams,
}: {
  params: Promise<{ clubId: string }>;
  searchParams: Promise<{ e?: string; ok?: string; period?: string }>;
}) {
  const [{ clubId }, sp] = await Promise.all([params, searchParams]);
  const club = await resolveClub(clubId);
  return <ModulesPage orgId={club.id} searchParams={sp} />;
}
