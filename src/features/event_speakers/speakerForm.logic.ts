/** Speaker form rules shared by the browser (pattern) and the server. Pure. */

/** HTML pattern: optional +, then digits, spaces, dashes, dots and brackets. */
export const PHONE_INPUT_PATTERN = "\\+?[0-9 \\(\\)\\.\\-]{7,20}";

/** Placeholder the old create form stamped on every speaker. Never shown. */
export const LEGACY_SESSION_TITLE = "Assigned Speaker Session";

/** Error message for a phone value, or null when it is empty or valid. */
export function speakerPhoneError(raw: string): string | null {
  const v = String(raw || "").trim();
  if (!v) return null;
  if (!/^\+?[0-9 ()\-.]{7,20}$/.test(v))
    return "Enter a valid phone number (digits, spaces, dashes).";
  const digits = v.replace(/\D/g, "").length;
  if (digits < 7 || digits > 15) return "Enter a valid phone number (7 to 15 digits).";
  return null;
}
