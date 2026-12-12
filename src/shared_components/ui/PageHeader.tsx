import { ReactNode } from "react";

/**
 * The organizer dashboard's masthead, lifted verbatim so every other page can
 * stop re-inventing its own title block. Server Component: `actions` arrives as
 * already-rendered children, so a page can hand it a <Link> or a client island
 * without either crossing the RSC boundary as a function.
 */
export default function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Optional console label above the title (Stage 3 design parity). */
  eyebrow?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b border-line pb-7 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow ? <p className="mb-1.5 text-xs font-medium text-accent">{eyebrow}</p> : null}
        {/* Titles are data -- an organizer with no organization name
                    falls back to their email address, which has no space to
                    break at and pushed every page sideways on a phone. */}
        <h1 className="font-display text-3xl font-bold break-words text-ink sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-base text-ink-soft">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}
