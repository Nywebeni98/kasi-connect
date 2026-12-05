import { createClient } from '@supabase/supabase-js'

// Put the Supabase Project URL and publishable (anon) key in .env.local.
// Only public browser-safe values belong here; never expose a service-role key
// or a PostgreSQL connection string through a VITE_ variable.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

// The app stays in setup mode until both public project settings are provided.
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null
