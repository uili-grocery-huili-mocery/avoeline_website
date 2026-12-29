import { redirect } from "next/navigation";
import { DashboardNav, type NavIcon, type NavItem } from "@/src/shared_components/DashboardNav";
import { AppFooter } from "@/src/shared_components/chrome/AppFooter";
import { PageShell } from "@/src/shared_components/ui/PageShell";
import { AuthService } from "@/src/features/auth/server";
import { areasFor, type AdminArea } from "@/src/features/admin";
import { RequireRole } from "@/src/features/auth/server";

export const metadata = { robots: { index: false, follow: false } };

const AREA_NAV: Record<AdminArea, { label: string; icon: NavIcon }> = {
  orgs: { label: "Departments & clubs", icon: "orgs" },
  organizers: { label: "Organizers", icon: "organizers" },
  events: { label: "Events", icon: "events" },
  vendors: { label: "Vendors", icon: "vendors" },
  support: { label: "Support", icon: "support" },
  categories: { label: "Categories", icon: "categories" },
  tenants: { label: "Tenant accounts", icon: "tenants" },
  plans: { label: "Plans", icon: "plans" },
  website: { label: "Website", icon: "website" },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await AuthService.requireAdmin();

  if (!admin) {
    const current = await AuthService.getCurrentUser();
    if (current?.userId) redirect("/access-denied?required=platform_admin");
    return <>{children}</>;
  }

  const areas = areasFor(admin);
  const items: NavItem[] = [
    { label: "Dashboard", href: "/admin", icon: "dashboard" },
    { label: "Approvals", href: "/admin/approvals", icon: "approvals" },
    ...areas.flatMap((area) => {
      const item: NavItem = {
        label: AREA_NAV[area].label,
        href: area === "orgs" ? "/admin/orgs" : `/admin/${area}`,
        icon: AREA_NAV[area].icon,
        // Department and club detail pages live outside /admin/orgs.
        activePrefixes: area === "orgs" ? ["/admin/departments", "/admin/clubs"] : undefined,
      };
      // P4: module catalog + prices sit next to Plans (same admin area).
      return area === "plans"
        ? [item, { label: "Modules", href: "/admin/modules", icon: "plans" as const }]
        : [item];
    }),
    ...(admin.isOwner
      ? [
          { label: "Billing pending", href: "/admin/billing/pending", icon: "plans" as const },
          { label: "Bank details", href: "/admin/settings/billing", icon: "plans" as const },
          { label: "Platform staff", href: "/admin/admins", icon: "admins" as const },
        ]
      : []),
  ];

  // Same sidebar and page frame as organizer, vendor, club and department accounts.
  return (
    <RequireRole allow={["platform_admin"]}>
      <DashboardNav
        basePath="/admin"
        homeHref="/admin"
        showAccount={false}
        name={admin.isOwner ? `${admin.email} · owner` : admin.email}
        items={items}
      />
      <div className="flex min-h-screen flex-1 flex-col bg-canvas md:pl-60">
        <main className="w-full flex-1">
          <PageShell>{children}</PageShell>
        </main>
        <AppFooter compact />
      </div>
    </RequireRole>
  );
}
