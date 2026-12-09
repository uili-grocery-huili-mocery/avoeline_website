"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ConfirmButton } from "@/src/shared_components/ui/ConfirmDialog";
import { buttonClass } from "@/src/lib/ui";
import { revokeCertificateAction } from "../actions/revokeCertificate.action";

/** S9 · Revoke one issued certificate (confirm first; /verify then shows it as revoked). */
export function RevokeCertificateButton({
  eventId,
  certificateId,
  name,
}: {
  eventId: string;
  certificateId: string;
  name: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <ConfirmButton
        tone="danger"
        title={`Revoke ${name}'s certificate?`}
        description="It can no longer be downloaded or emailed, and anyone checking its code on the verify page will see it was revoked. You can issue a new one afterwards."
        confirmLabel="Revoke certificate"
        disabled={pending}
        className={buttonClass("ghost", "sm")}
        onConfirm={() =>
          start(async () => {
            setError(null);
            const r = await revokeCertificateAction({ eventId, certificateId });
            if (!r.ok) setError(r.error.message);
            else router.refresh();
          })
        }
      >
        {pending ? "Revoking…" : "Revoke"}
      </ConfirmButton>
      {error ? <span className="text-xs text-danger">{error}</span> : null}
    </>
  );
}
