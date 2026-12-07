import { redirect } from "next/navigation";
import { AuthService } from "@/src/features/auth/authService";
import { ModulesPage } from "@/src/features/modules/components/ModulesPage";

export const metadata = { title: "Department modules — Avoeline" };

export default async function DepartmentModulesPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; ok?: string; period?: string }>;
}) {
  const [user, sp] = await Promise.all([AuthService.getCurrentUser(), searchParams]);
  if (!user?.orgId) redirect("/department");
  return <ModulesPage orgId={user.orgId} searchParams={sp} />;
}
