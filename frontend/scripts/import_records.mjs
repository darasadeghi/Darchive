// One-off: import backend/records.json into a user's Supabase collection.
//
// Usage (from the frontend/ dir, where @supabase/supabase-js is installed):
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... IMPORT_USER_EMAIL=you@example.com \
//     node scripts/import_records.mjs
//
// The service-role key bypasses RLS. Find keys in Supabase → Settings → API.
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const email = process.env.IMPORT_USER_EMAIL
if (!url || !serviceKey || !email) {
  console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and IMPORT_USER_EMAIL')
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

const { data: list, error: listErr } = await admin.auth.admin.listUsers()
if (listErr) throw listErr
const user = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
if (!user) {
  console.error(`No Supabase user with email ${email}. Sign up in the app first.`)
  process.exit(1)
}

const here = dirname(fileURLToPath(import.meta.url))
const file = join(here, '..', '..', 'backend', 'records.json')
const records = JSON.parse(readFileSync(file, 'utf8'))

const rows = records.map((r) => ({
  user_id: user.id,
  artist: r.artist,
  title: r.title,
  section: r.section || 'main',
  year: r.year ?? null,
  cover_image: r.cover_image ?? null,
  thumb: r.thumb ?? null,
  barcode: r.barcode ?? null,
  catno: r.catno ?? null,
  format: r.format ?? null,
  country: r.country ?? null,
  discogs_id: r.discogs_id ?? null,
  genres: r.genres ?? [],
}))

const { error } = await admin.from('records').insert(rows)
if (error) throw error
console.log(`Imported ${rows.length} records for ${email}.`)
