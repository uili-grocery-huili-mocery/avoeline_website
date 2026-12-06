import Link from "next/link";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { SubmitButton } from "@/src/shared_components/SubmitButton";
import { buttonClass } from "@/src/lib/ui";
import { startDriveBackupAction } from "@/src/features/files/actions/driveBackup.action";
import {
  countFilesNotInDrive,
  getLatestDriveBackup,
} from "@/src/features/files/driveBackup.service";

function when(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** P6 — "Back up to my Drive" for one event (owner view). */
export async function DriveBackupPanel({
  eventId,
  connectionsHref,
  returnTo,
}: {
  eventId: string;
  connectionsHref: string;
  returnTo: string;
}) {
  const [job, pending] = await Promise.all([
    getLatestDriveBackup(eventId).catch(() => null),
    countFilesNotInDrive(eventId),
  ]);
  const inProgress = job?.status === "queued" || job?.status === "running";

  return (
    <Card>
      <CardBody className="space-y-3 text-sm">
        <div>
          <h3 className="font-medium text-ink">Back up to my Drive</h3>
          <p className="mt-1 text-ink-soft">
            Your event files are stored securely in Avoeline. Nothing is copied to Google Drive
            unless you ask. A backup copies them into{" "}
            <span className="font-medium text-ink">
              Avoeline / &lt;Event&gt; / Payment proofs · Certificates · Media · Exports ·
              Submissions
            </span>
            . Running it again copies only new files.
          </p>
        </div>

        <p className="text-ink">
          {pending === 0
            ? "All files are in your Drive (or there are none yet)."
            : `${pending} file${pending === 1 ? "" : "s"} not yet in your Drive.`}
        </p>

        {job ? (
          <p className="text-xs text-ink-soft">
            Last backup:{" "}
            {job.status === "done"
              ? `finished ${when(job.finished_at)} — ${job.files_done} copied${job.files_failed ? `, ${job.files_failed} failed` : ""}`
              : job.status === "failed"
                ? `failed ${when(job.finished_at)}${job.last_error ? ` — ${job.last_error}` : ""}`
                : `in progress — ${job.files_done} of ${job.files_total} copied`}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <form action={startDriveBackupAction}>
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <SubmitButton
              className={buttonClass("primary", "sm")}
              disabled={pending === 0 && !inProgress}
              pendingText="Copying…"
            >
              {inProgress ? "Continue backup" : "Back up to my Drive"}
            </SubmitButton>
          </form>
          <Link href={connectionsHref} className="text-xs text-ink-soft underline">
            Drive connection settings
          </Link>
        </div>
      </CardBody>
    </Card>
  );
}
