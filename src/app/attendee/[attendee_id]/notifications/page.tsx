import { redirect } from "next/navigation";
import { NotificationsView } from "@/src/features/notifications/server";
import { resolveNotificationRecipient } from "@/src/features/notifications/server";

export const metadata = { title: "Notifications" };

export default async function AttendeeNotificationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ attendee_id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ attendee_id }, { tab }] = await Promise.all([params, searchParams]);
  const me = await resolveNotificationRecipient();
  if (!me) redirect("/auth/signin");
  // The recipient comes from the session, never the path: a foreign id goes to your own page.
  if (attendee_id !== me.ownerId) redirect(`${me.basePath}/notifications`);
  return <NotificationsView userId={me.ownerId} tab={tab} />;
}
