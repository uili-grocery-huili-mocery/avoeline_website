import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/data/supabase";
import { ResetPasswordClient } from "./ResetPasswordClient";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;

  // A page can't write the session cookies a code exchange produces (that crashed with
  // "Cookies can only be modified in a Server Action or Route Handler"), so the
  // exchange happens in the verify route handler, which then returns here.
  if (code) {
    redirect(`/auth/reset-password/verify?code=${encodeURIComponent(code)}`);
  }

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <ResetPasswordClient hasSession={Boolean(user)} />;
}
