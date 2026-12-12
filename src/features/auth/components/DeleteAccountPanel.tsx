"use client";

import { Heading } from "@/src/shared_components/ui/Text";
import { useState, useTransition } from "react";
import { deleteOwnAccountAction } from "@/src/features/auth/actions/deleteOwnAccount.action";
import type { DeleteOwnKind } from "@/src/features/auth/deleteOwnAccount.logic";
import { ConfirmDialog } from "@/src/shared_components/ui/ConfirmDialog";
import { buttonClass } from "@/src/lib/ui";

const KIND_COPY: Record<
  DeleteOwnKind,
  { title: string; description: string; confirmLabel: string; phraseLabel: string }
> = {
  organizer: {
    title: "Delete organizer account",
    description:
      "This permanently deletes your Auth login, profile, events, registrations data you own, bookings, certificates, files, and any department or club you lead (including child clubs and those presidents’ logins). This cannot be undone.",
    confirmLabel: "Delete my account",
    phraseLabel: "Type your account email to confirm",
  },
  vendor: {
    title: "Delete vendor account",
    description:
      "This permanently deletes your Auth login, vendor profile, services, quotes, bookings, and stored files. This cannot be undone.",
    confirmLabel: "Delete my account",
    phraseLabel: "Type your account email to confirm",
  },
  department: {
    title: "Delete department",
    description:
      "This permanently deletes this department, all child clubs, related events and data, and the Auth logins for the department admin and club presidents. This cannot be undone.",
    confirmLabel: "Delete department",
    phraseLabel: "Type the exact department name to confirm",
  },
  club: {
    title: "Delete club",
    description:
      "This permanently deletes this club, its events and related data, and the president’s Auth login when linked. This cannot be undone.",
    confirmLabel: "Delete club",
    phraseLabel: "Type the exact club name to confirm",
  },
};

export function DeleteAccountPanel({
  kind,
  targetId,
  confirmPhrase,
}: {
  kind: DeleteOwnKind;
  targetId: string;
  /** Email (organizer/vendor) or exact org name (department/club). */
  confirmPhrase: string;
}) {
  const copy = KIND_COPY[kind];
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <section className="mt-10 rounded-2xl border border-danger-line bg-danger-soft/40 p-5 sm:p-6">
      <Heading level={2} size="lg" tone="inherit" className="text-danger">
        {copy.title}
      </Heading>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">{copy.description}</p>
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      <button
        type="button"
        className={`mt-4 ${buttonClass("destructive", "sm")}`}
        disabled={pending}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {pending ? "Deleting…" : copy.confirmLabel}
      </button>
      <ConfirmDialog
        open={open}
        title={copy.title}
        description={copy.description}
        confirmLabel={copy.confirmLabel}
        tone="danger"
        busy={pending}
        confirmPhrase={confirmPhrase}
        confirmPhraseLabel={copy.phraseLabel}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          startTransition(async () => {
            setError(null);
            const result = await deleteOwnAccountAction({
              kind,
              targetId,
              confirm: confirmPhrase,
            });
            if (result && !result.ok) {
              setError(result.error.message);
              setOpen(false);
            }
          });
        }}
      />
    </section>
  );
}
