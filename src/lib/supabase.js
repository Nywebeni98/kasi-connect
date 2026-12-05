import { createClient } from '@supabase/supabase-js'

// Put the Supabase Project URL and publishable (anon) key in .env.local.
// Only public browser-safe values belong here; never expose a service-role key
// or a PostgreSQL connection string through a VITE_ variable.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
// Prefer Supabase's current publishable-key variable, while retaining the legacy anon name.
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey)

// The app stays in setup mode until both public project settings are provided.
// supabase-js also detects and restores the session from the OAuth callback URL.
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey)
  : null
