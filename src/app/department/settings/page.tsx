import { redirect } from "next/navigation";
import Link from "next/link";
import { AuthService } from "@/src/features/auth/server";
import { DeleteAccountPanel } from "@/src/features/auth/ui";
import { canManageOrg, resolveDepartment } from "@/src/features/department/server";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { buttonClass } from "@/src/lib/ui";

export const metadata = { title: "Settings — Department — Avoeline" };

export default async function DepartmentSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ orgId?: string }>;
}) {
  const user = await AuthService.getCurrentUser();
  if (!user) redirect("/auth/signin?next=/department/settings");
  const sp = await searchParams;
  const { department } = await resolveDepartment(sp.orgId);

  if (!(await canManageOrg(user, department.id))) redirect("/access-denied");

  const canSelfDelete =
    !user.isOwner &&
    (department.ownerUid === user.userId ||
      user.orgId === department.id ||
      user.managedOrgIds?.includes(department.id));

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <PageHeader
        title="Department settings"
        description="Connections and account controls for this department."
      />

      <Card title="Connections">
        <CardBody>
          <p className="text-sm text-ink-soft">
            Connect the organization Google account used for department email and grants.
          </p>
          <Link
            href={`/department/settings/connections${sp.orgId ? `?orgId=${encodeURIComponent(sp.orgId)}` : ""}`}
            className={`mt-4 inline-flex ${buttonClass("secondary", "sm")}`}
          >
            Manage connections
          </Link>
        </CardBody>
      </Card>

      {canSelfDelete ? (
        <DeleteAccountPanel
          kind="department"
          targetId={department.id}
          confirmPhrase={department.name}
        />
      ) : null}
    </div>
  );
}
