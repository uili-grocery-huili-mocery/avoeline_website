"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Trophy } from "lucide-react";
import { setEventHackathonAction } from "@/src/features/hackathon/actions/hackathonModule.action";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { buttonClass } from "@/src/lib/ui";
import { Heading } from "@/src/shared_components/ui/Text";

/**
 * P11 · Overview card: turn the Hackathon module on/off for this event. Existing
 * registrations stay as they are; after turning it on, the organizer adds competitions
 * and assigns registrants from Attendees → "Assign to competitions".
 */
export function HackathonModuleCard({
  eventId,
  organizerId,
  enabled,
  moduleAvailable,
  competitions,
  registrations,
}: {
  eventId: string;
  organizerId: string;
  enabled: boolean;
  moduleAvailable: boolean;
  competitions: number;
  registrations: number;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [pending, startTransition] = useTransition();
  const ev = `/organizer/${organizerId}/events/${eventId}`;

  const toggle = (next: boolean) =>
    startTransition(async () => {
      const res = await setEventHackathonAction({ eventId, enabled: next });
      if (!res.ok) {
        setMsg(res.error.message);
        return;
      }
      setConfirmOff(false);
      setMsg(
        next
          ? "Hackathon is on. Add competitions, then assign people who already registered."
          : "Hackathon is off. Competitions, teams and scores are kept if you turn it back on.",
      );
      router.refresh();
    });

  return (
    <Card>
      <CardBody className="space-y-3">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-ink"
          >
            <Trophy className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <Heading level={3} size="base">
              Hackathon
            </Heading>
            <p className="mt-1 text-sm text-ink-soft">
              {enabled
                ? `On: competitions, teams, submissions and scoreboard. ${competitions} competition${competitions === 1 ? "" : "s"}.`
                : "Run competitions at this event: teams, tasks, submissions, judging and a scoreboard. Everyone already registered stays registered."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {enabled ? (
            <>
              <Link href={`${ev}/competitions`} className={buttonClass("secondary", "sm")}>
                {competitions ? "Manage competitions" : "Add competitions"}
              </Link>
              {registrations > 0 && competitions > 0 ? (
                <Link
                  href={`${ev}/attendees#assign-competitions`}
                  className={buttonClass("secondary", "sm")}
                >
                  Assign to competitions
                </Link>
              ) : null}
              {confirmOff ? (
                <>
                  <button
                    type="button"
                    className={buttonClass("destructive", "sm")}
                    disabled={pending}
                    onClick={() => toggle(false)}
                  >
                    Yes, turn off
                  </button>
                  <button
                    type="button"
                    className={buttonClass("secondary", "sm")}
                    onClick={() => setConfirmOff(false)}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={buttonClass("secondary", "sm")}
                  onClick={() => setConfirmOff(true)}
                >
                  Turn off
                </button>
              )}
            </>
          ) : moduleAvailable ? (
            <button
              type="button"
              className={buttonClass("primary", "sm")}
              disabled={pending}
              onClick={() => toggle(true)}
            >
              Turn on Hackathon
            </button>
          ) : (
            <Link
              href={`/organizer/${organizerId}/modules`}
              className={buttonClass("primary", "sm")}
            >
              Get the Hackathon module
            </Link>
          )}
        </div>
        {confirmOff ? (
          <p className="text-xs text-ink-soft">
            Participants lose access to the compete portal until you turn it back on. Nothing is
            deleted.
          </p>
        ) : null}
        {msg ? (
          <p className="text-xs text-ink-soft" role="status">
            {msg}
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}
