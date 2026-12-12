import { redirect } from "next/navigation";
import { DashboardNav } from "@/src/shared_components/DashboardNav";
import { AppFooter } from "@/src/shared_components/chrome/AppFooter";
import { RequireRole } from "@/src/features/auth/server";
import { AuthService } from "@/src/features/auth/server";
import { isSupportViewer } from "@/src/features/admin/server";
import { departmentChrome } from "@/src/features/department/server";

export default async function DepartmentLayout({ children }: { children: React.ReactNode }) {
  const user = await AuthService.getCurrentUser();
  // S9: platform staff use /admin/departments/[id], not department chrome.
  if (isSupportViewer(user) && user?.role === "platform_admin") {
    redirect(user.orgId ? `/admin/departments/${user.orgId}` : "/admin/orgs");
  }
  const chrome = user?.userId
    ? await departmentChrome({
        userId: user.userId,
        orgId: user.orgId,
        name: user.name,
        email: user.email,
      })
    : { name: "Department", items: [] as Awaited<ReturnType<typeof departmentChrome>>["items"] };

  return (
    <RequireRole allow={["platform_admin", "department_admin"]}>
      <DashboardNav
        basePath="/department"
        homeHref="/department"
        showAccount={false}
        name={chrome.name}
        items={chrome.items}
      />
      <div className="flex flex-1 flex-col md:pl-60">
        <main className="flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
        <AppFooter compact />
      </div>
    </RequireRole>
  );
}
