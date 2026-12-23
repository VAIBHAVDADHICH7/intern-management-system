import { createClient } from '@supabase/supabase-js'

// Admin client with service role key - bypasses RLS
export const supabaseAdmin = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoSignIn: false,
      persistSession: false,
    },
  }
)