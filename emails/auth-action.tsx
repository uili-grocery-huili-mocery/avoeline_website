import { TransactionalEmail, BodyText } from "./layout";

export type AuthActionEmailProps = {
  heading: string;
  preview: string;
  intro: string;
  name?: string;
  actionUrl?: string;
  actionLabel?: string;
  code?: string;
};

/**
 * Supabase Auth emails (confirm signup, reset password, magic link, email
 * change, reauthentication) sent from aroxes.com via the Send Email Hook.
 * Never contains a password.
 */
export function AuthActionEmail({
  heading,
  preview,
  intro,
  name,
  actionUrl,
  actionLabel,
  code,
}: AuthActionEmailProps) {
  return (
    <TransactionalEmail
      preview={preview}
      heading={heading}
      actionUrl={actionUrl}
      actionLabel={actionUrl ? actionLabel : undefined}
    >
      <BodyText>Hello {name || "there"},</BodyText>
      <BodyText>{intro}</BodyText>
      {code ? (
        <BodyText>
          {actionUrl ? "Or enter this code: " : "Your code: "}
          <strong style={{ fontSize: "18px", letterSpacing: "2px" }}>{code}</strong>
        </BodyText>
      ) : null}
      <BodyText>If you didn&apos;t request this, you can safely ignore this email.</BodyText>
    </TransactionalEmail>
  );
}

export default AuthActionEmail;
