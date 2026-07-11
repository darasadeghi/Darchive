// Data layer: records + profile access via Supabase (RLS enforces ownership
// and public-read sharing, so there's no authorization logic here).
import { supabase } from './supabaseClient'
import { groupBySection } from './sorting'

const RECORD_FIELDS =
  'id, artist, title, section, year, cover_image, thumb, barcode, catno, format, country, discogs_id, genres'

// ── Records ──────────────────────────────────────────────────────────────────
export async function fetchGrouped(userId) {
  let q = supabase.from('records').select(RECORD_FIELDS)
  if (userId) q = q.eq('user_id', userId)
  const { data, error } = await q
  if (error) throw error
  return groupBySection(data || [])
}

export async function addRecord(rec) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('records')
    .insert({ ...rec, user_id: user.id })
    .select(RECORD_FIELDS)
    .single()
  if (error) throw error
  return data
}

export async function updateRecord(id, changes) {
  const { data, error } = await supabase
    .from('records')
    .update(changes)
    .eq('id', id)
    .select(RECORD_FIELDS)
    .single()
  if (error) throw error
  return data
}

export async function deleteRecord(id) {
  const { error } = await supabase.from('records').delete().eq('id', id)
  if (error) throw error
}

// ── Profile / sharing ────────────────────────────────────────────────────────
export async function getMyProfile() {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, share_slug, is_public')
    .eq('id', user.id)
    .single()
  if (error) throw error
  return data
}

export async function updateMyProfile(changes) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('profiles')
    .update(changes)
    .eq('id', user.id)
    .select('id, username, share_slug, is_public')
    .single()
  if (error) throw error
  return data
}

// Public read for the /c/:slug share page (works logged-out via RLS).
export async function getPublicCollection(slug) {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, username, share_slug, is_public')
    .eq('share_slug', slug)
    .eq('is_public', true)
    .maybeSingle()
  if (error) throw error
  if (!profile) return null
  const grouped = await fetchGrouped(profile.id)
  return { profile, grouped }
}
