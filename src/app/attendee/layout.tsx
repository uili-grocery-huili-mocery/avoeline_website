import { redirect } from "next/navigation";
import { AuthService } from "@/src/features/auth/server";
import { DashboardNav } from "@/src/shared_components/DashboardNav";
import { AppFooter } from "@/src/shared_components/chrome/AppFooter";
import { NotificationServices } from "@/src/services/notification.services";

export const metadata = {
  title: "My events — Avoeline",
  robots: { index: false, follow: false },
};

/**
 * The attendee shell: the same sidebar, phone menu, profile box, theme toggle and
 * sign-out as organizer, vendor, club, department and owner accounts.
 *
 * Attendees always see their own account: the path id is never trusted, and other
 * account types are sent to their own dashboards.
 */
export default async function AttendeeLayout({ children }: { children: React.ReactNode }) {
  const user = await AuthService.getCurrentUser();
  if (!user?.userId) redirect("/auth/signin");

  // Organizers and vendors have their own dashboards; send them there rather
  // than rendering an attendee view over their session.
  const role = String(user.userType ?? "")
    .trim()
    .toLowerCase();
  if (role !== "attendee") {
    redirect(role === "admin" ? "/admin" : `/${role}/${user.roleId || user.userId}/dashboard`);
  }

  const basePath = `/attendee/${user.userId}`;
  const unreadCount = await NotificationServices.countUnread(user.userId).catch(() => 0);
  const name = user.name?.trim() || user.email?.split("@")[0] || "";

  return (
    <>
      <DashboardNav
        basePath={basePath}
        name={name}
        unreadCount={unreadCount}
        items={[
          { label: "My events", href: `${basePath}/dashboard`, icon: "events" },
          // The public listing, so an attendee with no tickets yet has somewhere to go.
          { label: "Browse events", href: "/events", icon: "website" },
        ]}
      />
      <div className="flex min-h-screen flex-1 flex-col bg-canvas md:pl-60">
        <main className="flex-1 pb-12">{children}</main>
        <AppFooter compact />
      </div>
    </>
  );
}
