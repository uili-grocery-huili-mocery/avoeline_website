import type { ReactNode } from "react";

/**
 * The page frame inside a dashboard layout (Phase U): the standard padding and an
 * optional max width. Pages compose PageShell → PageHeader → Cards.
 * Classes are literal so Tailwind sees them.
 */
const WIDTH = {
  full: "",
  "7xl": "mx-auto max-w-7xl",
  "6xl": "mx-auto max-w-6xl",
  "4xl": "mx-auto max-w-4xl",
  "2xl": "mx-auto max-w-2xl",
  lg: "mx-auto max-w-lg",
} as const;

export function PageShell({
  width = "full",
  className = "",
  children,
}: {
  width?: keyof typeof WIDTH;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={["px-4 py-8 sm:px-6 lg:px-8", WIDTH[width], className].filter(Boolean).join(" ")}
    >
      {children}
    </div>
  );
}
