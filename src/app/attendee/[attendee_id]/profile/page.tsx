import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthService } from "@/src/features/auth/server";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { PageShell } from "@/src/shared_components/ui/PageShell";
import { buttonClass } from "@/src/lib/ui";

export const metadata = { title: "Profile" };

/** The attendee's own account: who is signed in, password, and where to get help. */
export default async function AttendeeProfilePage({
  params,
}: {
  params: Promise<{ attendee_id: string }>;
}) {
  const { attendee_id } = await params;
  const user = await AuthService.getCurrentUser();
  if (!user?.userId) redirect("/auth/signin");
  // Never show another account because its id was typed into the address bar.
  if (attendee_id !== user.userId) redirect(`/attendee/${user.userId}/profile`);

  return (
    <PageShell width="4xl" className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="Profile"
        description="The account you use to register for events and get your tickets and certificates."
      />
      <Card title="Your account">
        <CardBody>
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs text-ink-soft">Name</dt>
              <dd className="mt-1 break-words text-ink">{user.name?.trim() || "—"}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-ink-soft">Email</dt>
              <dd className="mt-1 break-words text-ink">{user.email || "—"}</dd>
            </div>
          </dl>
        </CardBody>
      </Card>
      <Card title="Password">
        <CardBody className="space-y-3">
          <p className="text-sm text-ink-soft">
            Change the password you use to sign in. If you sign in with Google, manage it in your
            Google account.
          </p>
          <Link href="/auth/change-password?optional=1" className={buttonClass("secondary", "sm")}>
            Change password
          </Link>
        </CardBody>
      </Card>
      <Card title="Your data">
        <CardBody>
          <p className="text-sm text-ink-soft">
            Your registration details belong to each event&apos;s organizer. To correct them, use
            &ldquo;Edit my details&rdquo; on the ticket when the organizer allows it, or contact the
            organizer. To close your account, contact{" "}
            <Link href="/support" className="font-medium text-primary hover:underline">
              support
            </Link>
            .
          </p>
        </CardBody>
      </Card>
    </PageShell>
  );
}
