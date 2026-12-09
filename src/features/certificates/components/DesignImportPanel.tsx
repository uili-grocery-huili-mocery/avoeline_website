"use client";

import { useRef, useState, useTransition } from "react";
import {
  detectCertificateFieldsAction,
  importCertificateDesignAction,
} from "@/src/features/certificates/actions/designImport.action";
import { FIELD_LABELS, type FieldDetection } from "@/src/features/certificates/designImport.logic";
import type { PageSize } from "@/src/features/certificates/layout.types";
import { buttonClass } from "@/src/lib/ui";

type Page = { size: PageSize; width: number; height: number };

/**
 * P10 · "Use your own design": upload a PNG/JPG as the background, optionally let AI
 * suggest where the name/date/QR go, confirm, then fine-tune in the editor.
 */
export function DesignImportPanel({
  eventId,
  designUrl,
  onImported,
  onAddFields,
  onRemove,
}: {
  eventId: string;
  designUrl: string | null;
  onImported: (url: string, page: Page, clearElements: boolean) => void;
  onAddFields: (detections: FieldDetection[]) => void;
  onRemove: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [clear, setClear] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [proposals, setProposals] = useState<FieldDetection[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [pending, startTransition] = useTransition();

  const upload = () => {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setMsg("Choose an image of your certificate design first.");
      return;
    }
    const fd = new FormData();
    fd.set("eventId", eventId);
    fd.set("file", file);
    startTransition(async () => {
      setMsg("Uploading…");
      const res = await importCertificateDesignAction(fd);
      if (!res.success) {
        setMsg(res.error);
        return;
      }
      onImported(res.url, res.page, clear);
      setProposals(null);
      setMsg(
        `Design added (${res.page.size === "custom" ? "custom size" : res.page.size}). ` +
          "Now detect fields or add text with tokens like {{attendeeName}}.",
      );
      if (fileRef.current) fileRef.current.value = "";
    });
  };

  const detect = () => {
    if (!designUrl) return;
    startTransition(async () => {
      setMsg("Looking for name, date and QR spots…");
      const res = await detectCertificateFieldsAction({ eventId, imageUrl: designUrl });
      if (!res.ok) {
        setMsg(res.error.message);
        return;
      }
      const found = res.data.detections;
      setProposals(found);
      setPicked(new Set(found.map((_, i) => i)));
      setMsg(
        found.length
          ? `Found ${found.length} field${found.length === 1 ? "" : "s"}. Untick any that are wrong.`
          : "No fields found. Add them by hand with the buttons above.",
      );
    });
  };

  const addPicked = () => {
    if (!proposals) return;
    const chosen = proposals.filter((_, i) => picked.has(i));
    if (chosen.length) onAddFields(chosen);
    setProposals(null);
    setMsg(chosen.length ? `Added ${chosen.length} field(s). Drag to fine-tune.` : null);
  };

  return (
    <section className="space-y-3 rounded-lg border border-line p-3">
      <div>
        <p className="text-2xs font-medium uppercase text-ink-soft">Use your own design</p>
        <p className="mt-1 text-xs text-ink-soft">
          Upload your certificate artwork (PNG or JPG, ideally 2480 × 1754 px or larger). It becomes
          the background; names, dates and the verification QR are filled in for each person.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="text-xs text-ink-soft"
          aria-label="Certificate design image"
        />
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          <input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} />
          Remove current text and shapes
        </label>
        <button
          type="button"
          className={buttonClass("primary", "sm")}
          disabled={pending}
          onClick={upload}
        >
          {designUrl ? "Replace design" : "Upload design"}
        </button>
        {designUrl ? (
          <>
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={pending}
              onClick={detect}
            >
              Detect fields (AI)
            </button>
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              disabled={pending}
              onClick={() => {
                onRemove();
                setProposals(null);
                setMsg("Design removed from the template.");
              }}
            >
              Remove design
            </button>
          </>
        ) : null}
      </div>
      {msg ? (
        <p className="text-xs text-ink-soft" role="status">
          {msg}
        </p>
      ) : null}
      {proposals && proposals.length ? (
        <div className="space-y-2">
          <ul className="space-y-1">
            {proposals.map((d, i) => (
              <li key={`${d.field}-${i}`}>
                <label className="flex items-center gap-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    checked={picked.has(i)}
                    onChange={(e) =>
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (e.target.checked) next.add(i);
                        else next.delete(i);
                        return next;
                      })
                    }
                  />
                  {FIELD_LABELS[d.field]}
                  {d.seen ? <span className="text-ink-soft">· saw “{d.seen}”</span> : null}
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className={buttonClass("primary", "sm")} onClick={addPicked}>
            Add {picked.size} field{picked.size === 1 ? "" : "s"}
          </button>
        </div>
      ) : null}
      <p className="text-2xs text-ink-soft">
        Detection sends only the design image to Google Gemini, never attendee data. If your design
        prints placeholder words like “Name”, upload a version without them (or cover them with a
        shape) so they don&apos;t show under the real name.
      </p>
    </section>
  );
}
