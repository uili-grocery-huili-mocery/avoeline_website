/**
 * The one button look.
 *
 * A string rather than a <Button> component, deliberately. This app's buttons are
 * a mix of <button>, <Link>, <a> and <SubmitButton> (which carries no styling of
 * its own by design), so a component would need an `asChild` escape hatch, and
 * that means a dependency the project has ruled out. A string composes with all
 * four for free.
 *
 *   <button className={buttonClass()}>Save</button>
 *   <Link href="/x" className={buttonClass("secondary")}>Cancel</Link>
 *   <SubmitButton className={buttonClass("primary", "lg")}>Publish</SubmitButton>
 *
 * Cobalt design system (DESIGN.md): primary is filled Royal Cobalt (`--primary`), flat —
 * depth comes from tone, never shadow. Secondary is paper with a visible border and a
 * soft-blue hover; ghost is cobalt text. Destructive is outlined in danger. Confirm
 * dialogs carry the real safety for destructive acts — do not use brightness()
 * filters (they invert wrong in dark mode).
 */

type Variant = "primary" | "secondary" | "ghost" | "destructive";
type Size = "sm" | "md" | "lg";

/**
 * Semantic tokens from theme.css. Primary hover uses --primary-hover (not
 * brightness). Destructive stays outlined so the filled primary stays the safe path.
 */
const VARIANT: Record<Variant, string> = {
  primary:
    "border border-primary bg-primary text-primary-foreground hover:bg-primary-hover hover:border-primary-hover",
  secondary: "border border-line-loud bg-paper text-ink hover:bg-primary-soft",
  ghost: "border border-transparent bg-transparent text-accent hover:bg-primary-soft",
  destructive: "border border-danger-line bg-paper text-danger hover:bg-danger-soft",
};

const SIZE: Record<Size, string> = {
  sm: "h-8 gap-1.5 px-3 text-xs tracking-[0.02em]",
  md: "h-10 gap-2 px-[18px] text-sm tracking-[0.01em]",
  lg: "h-11 gap-2 px-5 text-sm tracking-[0.01em]",
};

const BASE =
  "inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition duration-150 disabled:pointer-events-none disabled:opacity-50";

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = ""): string {
  return `${BASE} ${VARIANT[variant]} ${SIZE[size]}${extra ? ` ${extra}` : ""}`;
}

/**
 * The one form-field look. Strings again, for the same reason as buttonClass:
 * <input>, <select> and <textarea> all take it as-is.
 *
 * border-line-loud, not border-line: the faint hairline disappears as a field
 * boundary. Focus: cobalt border plus a soft primary-line halo (outline, not ring, so
 * layout never reflows).
 */
export const fieldClass =
  "w-full rounded-lg border border-line-loud bg-paper px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:outline-2 focus:outline-offset-0 focus:outline-primary-line disabled:opacity-50";

/** label-sm: 12px medium, sentence case. ink-soft clears AA — labels are read. */
export const labelClass = "block text-xs font-medium tracking-[0.02em] text-ink-soft";

/**
 * The table recipe (Cobalt): a quiet tinted header row and 16px cell padding on both
 * sides — the horizontal padding is the gutter between columns.
 */
export const tableHead =
  "border-b border-line bg-muted px-4 py-3 text-left text-xs font-medium tracking-[0.02em] text-ink-soft";
export const tableCell = "px-4 py-3 text-sm text-ink";
/** Muted hover is affordance only — below contrast floors on purpose. */
export const tableRow = "border-b border-line transition-colors last:border-b-0 hover:bg-muted";
