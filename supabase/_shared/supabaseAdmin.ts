import { createClient } from 'npm:@supabase/supabase-js@2'

// Admin client with secret/service role key - bypasses RLS (Edge Runtime only)
export const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SECRET_KEY') ??
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
    '',
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)
