import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anon) {
  // Not fatal at import time — the login screen still renders — but auth/data
  // calls will fail until these are set in frontend/.env.
  console.warn(
    'Missing Supabase env vars. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env'
  )
}

export const supabase = createClient(url || 'http://localhost', anon || 'public-anon-key')
export const supabaseConfigured = Boolean(url && anon)
