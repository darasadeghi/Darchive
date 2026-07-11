// One-off: import backend/records.json into a user's Supabase collection.
//
// Uses Node's built-in https (no deps) so it runs on Node 16+. The service-role
// (secret) key bypasses RLS. Find it in Supabase → Settings → API → secret keys.
//
// Usage (from the frontend/ dir):
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=sb_secret_... \
//     IMPORT_USER_EMAIL=you@example.com node scripts/import_records.mjs
import https from 'node:https'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const email = process.env.IMPORT_USER_EMAIL
if (!url || !key || !email) {
  console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and IMPORT_USER_EMAIL')
  process.exit(1)
}

const host = new URL(url).host

function request(method, path, body, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null
    const req = https.request(
      {
        host,
        path,
        method,
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
          ...extraHeaders,
        },
      },
      (res) => {
        let chunks = ''
        res.on('data', (c) => (chunks += c))
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(chunks ? JSON.parse(chunks) : null)
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${chunks}`))
          }
        })
      }
    )
    req.on('error', reject)
    if (data) req.write(data)
    req.end()
  })
}

// Find the target user by email (admin API).
const usersResp = await request('GET', '/auth/v1/admin/users?per_page=200')
const users = usersResp.users || []
const user = users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
if (!user) {
  console.error(`No Supabase user with email ${email}. Sign up in the app first.`)
  process.exit(1)
}

// Read the old JSON collection.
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

await request('POST', '/rest/v1/records', rows, { Prefer: 'return=minimal' })
console.log(`Imported ${rows.length} records for ${email}.`)
