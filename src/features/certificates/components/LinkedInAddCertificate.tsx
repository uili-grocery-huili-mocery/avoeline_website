"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { buttonClass } from "@/src/lib/ui";

/**
 * F4: "Add to LinkedIn profile". LinkedIn now opens its form without filling it in
 * (help answer a528030), so each detail is shown with a copy button.
 */
export function LinkedInAddCertificate({
  href,
  fields,
}: {
  href: string;
  fields: Array<{ label: string; value: string }>;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  return (
    <div className="space-y-3 rounded-lg border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ink">Show it on LinkedIn</p>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass("secondary", "sm")}
        >
          Add to LinkedIn profile
        </a>
      </div>
      <p className="text-xs text-ink-soft">
        LinkedIn may ask you to type these in. Copy each one into its form:
      </p>
      <dl className="divide-y divide-line text-sm">
        {fields.map((f) => (
          <div key={f.label} className="flex items-center justify-between gap-3 py-2">
            <dt className="shrink-0 text-ink-soft">{f.label}</dt>
            <dd className="flex min-w-0 items-center gap-1">
              <span className="truncate text-ink">{f.value}</span>
              <button
                type="button"
                className={buttonClass("ghost", "sm")}
                aria-label={`Copy ${f.label}`}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(f.value);
                    setCopied(f.label);
                    window.setTimeout(() => setCopied(null), 1600);
                  } catch {
                    /* ignore */
                  }
                }}
              >
                {copied === f.label ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
