import type { HTMLAttributes, ReactNode } from "react";

/**
 * The one card.
 *
 * `rounded-2xl border border-line bg-paper` was written out inline at roughly two
 * hundred sites, which is why every panel in the product had exactly the same
 * weight: when the only card is a hairline box, nothing on a page can be louder
 * than anything else, and hierarchy has to be carried by position alone.
 *
 * So the point of this component is not to save the string — it is `tone`. Three
 * weights, and a screen should use at most two of them:
 *
 *   flat    the default. A hairline box. Most cards.
 *   raised  lifted off the canvas with a contact shadow. The one card that matters.
 *   panel   ink. The single loudest thing on the screen — a hero figure, nothing else.
 *
 * `panel` is `.ink-panel`, which stays dark in BOTH themes (see --panel-bg): --ink
 * is text and resolves to near-white in dark mode, so a panel painted with it would
 * become a white slab carrying white text.
 *
 * A Server Component, and `title`/`action` arrive as rendered nodes, so a page can
 * hand it a <Link> or a client island without a function crossing the RSC boundary —
 * the same contract PageHeader already uses.
 */

export type CardTone = "flat" | "raised" | "panel";
type Tone = CardTone;

const TONE: Record<Tone, string> = {
  flat: "border border-line bg-paper",
  // Cobalt: depth from tone and hairlines — shadow is for overlays only.
  raised: "border border-line-loud bg-paper",
  panel: "ink-panel on-ink",
};

/** Literal classes so Tailwind sees them. `2xl` is the larger radius some sections use. */
const RADIUS = { xl: "rounded-xl", "2xl": "rounded-2xl" } as const;

type CardElement = "div" | "section" | "aside" | "article" | "ul" | "ol" | "li";

export function Card({
  tone = "flat",
  title,
  action,
  interactive = false,
  className = "",
  as: Tag = "div",
  radius = "2xl",
  children,
  ...rest
}: {
  tone?: Tone;
  title?: ReactNode;
  action?: ReactNode;
  /** Adds the hover lift. Only for a card that is itself a link or a button. */
  interactive?: boolean;
  className?: string;
  /** Render as another element (a list, a landmark) without changing the look. */
  as?: CardElement;
  radius?: keyof typeof RADIUS;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "title" | "className" | "children">) {
  return (
    <Tag
      {...rest}
      // min-w-0: inside a grid or flex row a card would otherwise grow to its widest
      // content (a table) and push the page sideways on tablets and phones.
      className={`min-w-0 ${RADIUS[radius]} ${TONE[tone]} ${interactive ? "lift" : ""} ${className}`}
    >
      {title ? (
        // The header rule is inset rather than full-bleed: a line running the
        // full width of a rounded box cuts its corners off visually.
        // Panel titles use currentColor: `text-ink` is near-black in light
        // mode, which vanishes on the dark panel surface.
        <div
          className={`flex items-center justify-between gap-4 border-b px-6 py-4 ${tone === "panel" ? "border-white/10 text-panel-fg" : "border-line text-ink"}`}
        >
          <h2 className="font-display text-lg font-medium tracking-tight">{title}</h2>
          {action ? <div className="shrink-0 text-sm opacity-80">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}

/**
 * Body padding as a separate piece, because a table or a list needs to reach the
 * card's edges while prose must not. Putting padding on Card itself would force
 * every table to undo it with a negative margin.
 */
export function CardBody({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={`p-6 ${className}`}>{children}</div>;
}

/* Header / title / content / footer pieces (from the former src/components/ui form kit). */

export function CardHeader({ className = "", children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`flex flex-col space-y-1.5 p-6 pb-3 ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={`font-display text-lg font-medium leading-tight tracking-tight text-ink ${className}`.trim()}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardDescription({
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`text-sm text-ink-soft ${className}`.trim()} {...props}>
      {children}
    </p>
  );
}

export function CardContent({
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`p-6 pt-0 ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ className = "", children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex items-center border-t border-line p-6 pt-4 ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
