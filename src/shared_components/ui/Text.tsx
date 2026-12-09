import type { ReactNode } from "react";

/**
 * Text pieces of the UI kit (Phase U). Use these instead of writing the class strings
 * out per page, so type follows the theme in one place. Pure, no hooks — usable from
 * Server and Client Components.
 *
 * Classes are literal strings (not built from props) so Tailwind sees them.
 */

const SIZE = {
  "5xl": "text-5xl",
  "4xl": "text-4xl",
  "3xl": "text-3xl",
  "2xl": "text-2xl",
  xl: "text-xl",
  lg: "text-lg",
  base: "text-base",
} as const;

export type HeadingSize = keyof typeof SIZE;

/** Default size per level: page title, section, sub-section. */
const DEFAULT_SIZE: Record<1 | 2 | 3 | 4, HeadingSize> = { 1: "3xl", 2: "xl", 3: "lg", 4: "base" };

/**
 * Headings in the display face. `tone="marketing"` uses the marketing ink
 * (--mkt-ink) for .marketing-shell / .public-shell pages.
 */
export function Heading({
  level = 2,
  size,
  tone = "product",
  className = "",
  id,
  children,
}: {
  level?: 1 | 2 | 3 | 4;
  size?: HeadingSize;
  tone?: "product" | "marketing" | "inherit";
  className?: string;
  id?: string;
  children: ReactNode;
}) {
  const Tag = `h${level}` as const;
  const color =
    tone === "marketing" ? "text-[var(--mkt-ink)]" : tone === "inherit" ? "" : "text-ink";
  const cls = ["font-display", SIZE[size ?? DEFAULT_SIZE[level]], color, className]
    .filter(Boolean)
    .join(" ");
  return (
    <Tag id={id} className={cls}>
      {children}
    </Tag>
  );
}

/** Small uppercase label above a value or a title ("EVENT · CONSOLE", "OPENS"). */
export function Eyebrow({
  as: Tag = "p",
  className = "",
  children,
}: {
  as?: "p" | "span" | "div" | "dt";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      className={`text-2xs font-medium uppercase tracking-wide text-ink-soft ${className}`.trim()}
    >
      {children}
    </Tag>
  );
}

/** Secondary body text (descriptions, hints). */
export function Muted({
  as: Tag = "p",
  className = "",
  children,
}: {
  as?: "p" | "span" | "div";
  className?: string;
  children: ReactNode;
}) {
  return <Tag className={`text-sm text-ink-soft ${className}`.trim()}>{children}</Tag>;
}
