import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Shared Supabase client — the SAME project as the Airdeck management app, so
 * pilots sign in with their existing Airdeck account. Set VITE_SUPABASE_URL and
 * VITE_SUPABASE_ANON_KEY (the anon key is public and safe in the client).
 *
 * When unset, auth features are simply disabled and the free map/planning works
 * as before.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const AUTH_AVAILABLE = Boolean(url && anon);

export const supabase: SupabaseClient | null = AUTH_AVAILABLE
  ? createClient(url!, anon!, {
      auth: { persistSession: true, autoRefreshToken: true },
    })
  : null;
