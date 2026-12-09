/**
 * Import FIRST in unit tests whose subject transitively loads the Supabase client
 * (it validates env at import). Placeholders only — such tests never hit the network.
 */
process.env.NEXT_PUBLIC_SUPABASE_URL ||= "http://127.0.0.1:54321";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= "test-anon-key-placeholder-0000";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key-placeholder-0000";

export {};
