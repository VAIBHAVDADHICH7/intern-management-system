/**
 * Supabase Client Configuration
 *
 * TODO: Replace these with your actual Supabase project URLs
 * When you run `supabase start` or create a project at supabase.co,
 * update the VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY env vars.
 */
import { createClient } from '@supabase/supabase-js'

// These should be set as environment variables in your .env file:
// VITE_SUPABASE_URL=your-project-url
// VITE_SUPABASE_ANON_KEY=your-anon-key

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  {
    auth: {
      autoSignIn: true,
      persistSession: true,
      flowType: 'pkce',
    },
  }
)